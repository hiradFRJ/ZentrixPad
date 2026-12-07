import { MinecraftFolder } from "@xmcl/core";
import { installTask, type MinecraftVersion } from "@xmcl/installer";
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { InstanceConfig, ModLoaderType } from "../shared/types";
import { getPaths, getInstances, saveInstances, writeJson } from "./store";

interface LoaderVersionEntry {
  loader?: { version?: string; stable?: boolean };
}
interface LoaderLibrary {
  name: string;
  url?: string;
  downloads?: { artifact?: { path?: string; url?: string } };
}
interface LoaderProfile {
  id: string;
  inheritsFrom: string;
  libraries: LoaderLibrary[];
  [key: string]: unknown;
}

async function requestJson<T>(url: string, stage: string): Promise<T> {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(25000),
    headers: {
      "User-Agent": "ZentrixPad/1.1.5 (github.com/hiradFRJ/ZentrixPad)",
      "Accept": "application/json"
    }
  });
  const body = await response.text();
  const endpoint = new URL(url).pathname;

  if (!response.ok) {
    const detail = body.trim().replace(/\\s+/g, " ").slice(0, 500);
    throw new Error(
      `${stage} failed (HTTP ${response.status}) at ${endpoint}${detail ? `: ${detail}` : "."}`
    );
  }

  try {
    return JSON.parse(body) as T;
  } catch {
    throw new Error(`${stage} returned invalid JSON at ${endpoint}.`);
  }
}

function mavenPath(coordinate: string): string {
  // Maven coordinates may include an optional classifier and artifact extension:
  // group:artifact:version[:classifier][@extension].
  const value = coordinate.trim();
  const match = value.match(/^([^:@]+):([^:@]+):([^:@]+)(?::([^:@]+))?(?:@([A-Za-z0-9.]+))?$/);
  if (!match) {
    throw new Error(`Invalid loader library coordinate: ${value.slice(0, 180)}`);
  }

  const [, group, artifact, version, classifier, extension = "jar"] = match;
  const validGroup = group.split(".").every((part) => /^[A-Za-z0-9_-]+$/.test(part));
  const validToken = /^[A-Za-z0-9_.+~-]+$/;
  if (
    !validGroup ||
    !validToken.test(artifact) ||
    !validToken.test(version) ||
    (classifier !== undefined && !validToken.test(classifier)) ||
    !/^[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*$/.test(extension)
  ) {
    throw new Error(`Unsafe loader library coordinate: ${value.slice(0, 180)}`);
  }

  const fileName = `${artifact}-${version}${classifier ? `-${classifier}` : ""}.${extension}`;
  return `${group.split(".").join("/")}/${artifact}/${version}/${fileName}`;
}

async function downloadLibrary(library: LoaderLibrary): Promise<void> {
  const artifact = library.downloads?.artifact;
  const relativePath = artifact?.path || mavenPath(library.name);
  if (relativePath.includes("..") || relativePath.includes("\\")) throw new Error("Unsafe loader library path.");
  const target = join(getPaths().runtime, "libraries", relativePath);
  if (existsSync(target)) return;
  const base = (library.url || "https://libraries.minecraft.net/").replace(/\/?$/, "/");
  const url = artifact?.url || new URL(relativePath, base).toString();
  const parsed = new URL(url);
  if (parsed.protocol !== "https:") throw new Error("Loader library must use HTTPS.");
  const response = await fetch(parsed, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) throw new Error(`Could not download loader library (HTTP ${response.status}).`);
  const data = Buffer.from(await response.arrayBuffer());
  if (data.byteLength < 32 || data.byteLength > 120 * 1024 * 1024) throw new Error("Loader library size is invalid.");
  await mkdir(join(target, ".."), { recursive: true });
  await writeFile(target, data);
}

async function ensureBaseMinecraft(instance: InstanceConfig): Promise<void> {
  const current = (await getInstances()).find((item) => item.id === instance.id);
  if (!current) throw new Error("Instance not found.");
  if (current.installed) return;
  const response = await fetch("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json", {
    signal: AbortSignal.timeout(20000),
    headers: { "User-Agent": "ZentrixPad/1.1.4" }
  });
  if (!response.ok) throw new Error("Could not retrieve the Minecraft version list.");
  const manifest = await response.json() as { versions: Array<{ id: string; type: string; releaseTime: string; time: string; url: string }> };
  const entry = manifest.versions.find((item) => item.id === current.version);
  if (!entry) throw new Error("The Minecraft version for this instance is no longer available.");
  const version: MinecraftVersion = {
    id: entry.id,
    type: entry.type as MinecraftVersion["type"],
    time: entry.time,
    releaseTime: entry.releaseTime,
    url: entry.url
  };
  const task = installTask(version, MinecraftFolder.from(getPaths().runtime));
  await task.startAndWait();
  const refreshed = await getInstances();
  await saveInstances(refreshed.map((item) => item.id === current.id ? { ...item, installed: true } : item));
}

export async function installModLoader(instanceId: string, loader: ModLoaderType): Promise<InstanceConfig> {
  if (loader !== "fabric" && loader !== "quilt") throw new Error("This mod loader is not supported yet.");
  const instances = await getInstances();
  const instance = instances.find((item) => item.id === instanceId);
  if (!instance) throw new Error("Instance not found.");
  if (instance.modLoader && instance.modLoader !== "vanilla" && instance.modLoader !== loader) {
    throw new Error("This instance already uses a different mod loader. Create another instance to use a different loader.");
  }
  if (instance.modLoader === loader && instance.runtimeVersionId) return instance;

  await ensureBaseMinecraft(instance);
  const metadataRoot = loader === "fabric" ? "https://meta.fabricmc.net/v2" : "https://meta.quiltmc.org/v3";
  const versions = await requestJson<LoaderVersionEntry[]>(
    `${metadataRoot}/versions/loader/${encodeURIComponent(instance.version)}`,
    `${loader === "fabric" ? "Fabric" : "Quilt"} compatible-loader lookup for Minecraft ${instance.version}`
  );
  if (!Array.isArray(versions)) {
    throw new Error(`${loader === "fabric" ? "Fabric" : "Quilt"} returned an invalid compatible-loader list.`);
  }
  const selected = versions.find((entry) => entry.loader?.stable) ?? versions[0];
  const loaderVersion = selected?.loader?.version;
  if (!loaderVersion) throw new Error(`No compatible ${loader} loader was found for Minecraft ${instance.version}.`);

  const profile = await requestJson<LoaderProfile>(
    `${metadataRoot}/versions/loader/${encodeURIComponent(instance.version)}/${encodeURIComponent(loaderVersion)}/profile/json`,
    `${loader === "fabric" ? "Fabric" : "Quilt"} installation-profile lookup for Minecraft ${instance.version} (loader ${loaderVersion})`
  );
  if (!/^[A-Za-z0-9._+\-]{1,160}$/.test(profile.id) || profile.inheritsFrom !== instance.version || !Array.isArray(profile.libraries)) {
    throw new Error("The mod loader returned an invalid installation profile.");
  }

  for (const library of profile.libraries) await downloadLibrary(library);
  const versionDirectory = join(getPaths().runtime, "versions", profile.id);
  await mkdir(versionDirectory, { recursive: true });
  await writeJson(join(versionDirectory, `${profile.id}.json`), profile);

  const refreshed = await getInstances();
  const updated = refreshed.map((item) => item.id === instanceId ? {
    ...item, installed: true, modLoader: loader, loaderVersion, runtimeVersionId: profile.id
  } : item);
  await saveInstances(updated);
  return updated.find((item) => item.id === instanceId)!;
}
