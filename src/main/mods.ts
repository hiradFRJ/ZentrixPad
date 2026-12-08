import { createHash, randomUUID } from "node:crypto";
import { basename, extname, join } from "node:path";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import type { InstalledMod, InstanceConfig, ModrinthProject, ModSearchSort } from "../shared/types";
import { getInstances } from "./store";

const API = "https://api.modrinth.com/v2";
const USER_AGENT = "ZentrixPad/1.2.0 (github.com/hiradFRJ/ZentrixPad)";
const MAX_MOD_BYTES = 250 * 1024 * 1024;

interface ModrinthFile {
  hashes: { sha1?: string; sha512?: string };
  url: string;
  filename: string;
  primary?: boolean;
  size?: number;
}
interface ModrinthDependency {
  version_id?: string | null;
  project_id?: string | null;
  dependency_type: "required" | "optional" | "incompatible" | "embedded";
}
interface ModrinthVersion {
  id: string;
  project_id: string;
  version_number: string;
  name: string;
  game_versions: string[];
  loaders: string[];
  files: ModrinthFile[];
  dependencies: ModrinthDependency[];
}
interface SearchResponse { hits: ModrinthProject[]; }
interface Manifest { mods: InstalledMod[]; }

async function getInstance(instanceId: string): Promise<InstanceConfig> {
  const item = (await getInstances()).find((entry) => entry.id === instanceId);
  if (!item) throw new Error("Instance not found.");
  if (item.modLoader !== "fabric" && item.modLoader !== "quilt" && item.modLoader !== "forge" && item.modLoader !== "neoforge") {
    throw new Error("Install Fabric, Quilt, Forge, or NeoForge for this instance before adding mods.");
  }
  return item;
}

function manifestPath(instance: InstanceConfig): string {
  return join(instance.gameDirectory, ".zentrixpad-mods.json");
}
async function readManifest(instance: InstanceConfig): Promise<Manifest> {
  try {
    const parsed = JSON.parse(await readFile(manifestPath(instance), "utf8")) as Manifest;
    return parsed && Array.isArray(parsed.mods) ? parsed : { mods: [] };
  } catch {
    return { mods: [] };
  }
}
async function saveManifest(instance: InstanceConfig, manifest: Manifest): Promise<void> {
  const target = manifestPath(instance);
  const temporary = `${target}.${randomUUID()}.tmp`;
  await writeFile(temporary, JSON.stringify(manifest, null, 2), "utf8");
  await rename(temporary, target);
}
async function apiJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    signal: AbortSignal.timeout(25000),
    headers: { "User-Agent": USER_AGENT }
  });
  if (response.status === 429) throw new Error("Modrinth rate limit reached. Wait a moment and try again.");
  if (!response.ok) throw new Error(`Modrinth request failed (HTTP ${response.status}).`);
  return response.json() as Promise<T>;
}
function versionsPath(projectId: string, instance: InstanceConfig): string {
  const params = new URLSearchParams({
    game_versions: JSON.stringify([instance.version]),
    loaders: JSON.stringify([instance.modLoader])
  });
  return `/project/${encodeURIComponent(projectId)}/version?${params.toString()}`;
}
function choosePrimaryFile(version: ModrinthVersion): ModrinthFile {
  const file = version.files.find((candidate) => candidate.primary) ?? version.files[0];
  if (!file || !file.hashes?.sha1 || !file.filename) throw new Error("This Modrinth version has no usable primary file.");
  const url = new URL(file.url);
  if (url.protocol !== "https:" || url.hostname !== "cdn.modrinth.com") throw new Error("Modrinth returned an untrusted file host.");
  if (file.size && file.size > MAX_MOD_BYTES) throw new Error("This mod file is larger than the allowed 250 MB limit.");
  return file;
}
function safeFilename(filename: string): string {
  const name = basename(filename).replace(/[<>:"/\\|?*\x00-\x1F]/g, "_");
  if (!name || name === "." || name === ".." || !name.toLowerCase().endsWith(".jar")) {
    throw new Error("Modrinth returned an invalid mod filename.");
  }
  return name.slice(0, 180);
}
async function downloadVerifiedFile(file: ModrinthFile, directory: string): Promise<string> {
  const original = safeFilename(file.filename);
  const url = new URL(file.url);
  if (url.hostname !== "cdn.modrinth.com" || url.protocol !== "https:") throw new Error("Untrusted mod download host.");
  const response = await fetch(url, { signal: AbortSignal.timeout(120000), headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) throw new Error(`Mod download failed (HTTP ${response.status}).`);
  const declaredSize = Number(response.headers.get("content-length") || file.size || 0);
  if (declaredSize > MAX_MOD_BYTES) throw new Error("This mod file is larger than the allowed 250 MB limit.");
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > MAX_MOD_BYTES) throw new Error("This mod file is larger than the allowed 250 MB limit.");
  const sha1 = createHash("sha1").update(bytes).digest("hex");
  if (sha1.toLowerCase() !== file.hashes.sha1!.toLowerCase()) throw new Error("Mod file checksum verification failed.");

  await mkdir(directory, { recursive: true });
  let filename = original;
  let destination = join(directory, filename);
  try {
    const current = createHash("sha1").update(await readFile(destination)).digest("hex");
    if (current === sha1) return filename;
    filename = `${basename(original, extname(original))}-${sha1.slice(0, 8)}.jar`;
    destination = join(directory, filename);
  } catch { /* Destination does not exist yet. */ }

  const temporary = `${destination}.${randomUUID()}.part`;
  await writeFile(temporary, bytes, { flag: "wx" });
  await rename(temporary, destination);
  return filename;
}
async function getCompatibleVersion(projectId: string, instance: InstanceConfig): Promise<ModrinthVersion> {
  const versions = await apiJson<ModrinthVersion[]>(versionsPath(projectId, instance));
  const selected = versions[0];
  if (!selected) throw new Error(`No compatible version was found for Minecraft ${instance.version} and ${instance.modLoader}.`);
  if (!selected.game_versions.includes(instance.version) || !selected.loaders.includes(instance.modLoader!)) {
    throw new Error("Modrinth returned a version that does not match this instance.");
  }
  return selected;
}
async function installVersion(
  instance: InstanceConfig,
  version: ModrinthVersion,
  visiting: Set<string>,
  depth: number
): Promise<InstalledMod[]> {
  if (depth > 8) throw new Error("This mod has too many nested dependencies.");
  if (visiting.has(version.project_id)) return [];
  visiting.add(version.project_id);
  const originalManifest = await readManifest(instance);
  if (originalManifest.mods.some((mod) => mod.projectId === version.project_id && mod.versionId === version.id)) return [];

  const installed: InstalledMod[] = [];
  for (const dependency of version.dependencies || []) {
    if (dependency.dependency_type !== "required") continue;
    if (dependency.version_id) {
      const exact = await apiJson<ModrinthVersion>(`/version/${encodeURIComponent(dependency.version_id)}`);
      if (!exact.game_versions.includes(instance.version) || !exact.loaders.includes(instance.modLoader!)) {
        throw new Error("A required dependency is not compatible with this Minecraft version.");
      }
      installed.push(...await installVersion(instance, exact, visiting, depth + 1));
    } else if (dependency.project_id) {
      const compatible = await getCompatibleVersion(dependency.project_id, instance);
      installed.push(...await installVersion(instance, compatible, visiting, depth + 1));
    } else {
      throw new Error("A required Modrinth dependency could not be resolved.");
    }
  }

  const file = choosePrimaryFile(version);
  const filename = await downloadVerifiedFile(file, join(instance.gameDirectory, "mods"));
  const project = await apiJson<{ title: string }>(`/project/${encodeURIComponent(version.project_id)}`);
  const entry: InstalledMod = {
    projectId: version.project_id,
    versionId: version.id,
    versionNumber: version.version_number,
    title: project.title || version.name,
    filename,
    sha1: file.hashes.sha1!,
    installedAt: new Date().toISOString()
  };

  const latestManifest = await readManifest(instance);
  const previous = latestManifest.mods.find((mod) => mod.projectId === version.project_id);
  await saveManifest(instance, {
    mods: [...latestManifest.mods.filter((mod) => mod.projectId !== version.project_id), entry]
  });
  if (previous && previous.filename !== filename) {
    await rm(join(instance.gameDirectory, "mods", safeFilename(previous.filename)), { force: true }).catch(() => undefined);
  }
  installed.push(entry);
  visiting.delete(version.project_id);
  return installed;
}

export async function searchMods(instanceId: string, query: string, sort: ModSearchSort = "relevance"): Promise<ModrinthProject[]> {
  const instance = await getInstance(instanceId);
  const params = new URLSearchParams();
  params.set("query", String(query || "").slice(0, 120));
  params.set("limit", "24");
  const allowedSorts: ModSearchSort[] = ["relevance", "downloads", "newest", "updated"];
  params.set("index", allowedSorts.includes(sort) ? sort : "relevance");
  params.set("facets", JSON.stringify([
    ["project_type:mod"],
    [`versions:${instance.version}`],
    [`categories:${instance.modLoader}`]
  ]));
  const result = await apiJson<SearchResponse>(`/search?${params.toString()}`);
  return (result.hits || []).filter((hit) => hit.project_type === "mod");
}
export async function getInstalledMods(instanceId: string): Promise<InstalledMod[]> {
  const instance = (await getInstances()).find((item) => item.id === instanceId);
  if (!instance) throw new Error("Instance not found.");
  return (await readManifest(instance)).mods;
}
export async function installMod(instanceId: string, projectId: string): Promise<InstalledMod[]> {
  const instance = await getInstance(instanceId);
  if (!/^[A-Za-z0-9]{8}$/.test(projectId)) throw new Error("Invalid Modrinth project ID.");
  await installVersion(instance, await getCompatibleVersion(projectId, instance), new Set<string>(), 0);
  return getInstalledMods(instanceId);
}
export async function removeMod(instanceId: string, projectId: string): Promise<InstalledMod[]> {
  const instance = (await getInstances()).find((item) => item.id === instanceId);
  if (!instance) throw new Error("Instance not found.");
  if (!/^[A-Za-z0-9]{8}$/.test(projectId)) throw new Error("Invalid Modrinth project ID.");
  const manifest = await readManifest(instance);
  const entry = manifest.mods.find((mod) => mod.projectId === projectId);
  if (entry) {
    const directory = join(instance.gameDirectory, "mods");
    const file = join(directory, safeFilename(entry.filename));
    if (!file.startsWith(directory + (process.platform === "win32" ? "\\" : "/"))) {
      throw new Error("Refusing to remove a file outside the mods folder.");
    }
    await rm(file, { force: true });
  }
  await saveManifest(instance, { mods: manifest.mods.filter((mod) => mod.projectId !== projectId) });
  return getInstalledMods(instanceId);
}
export async function updateAllMods(instanceId: string): Promise<InstalledMod[]> {
  const instance = await getInstance(instanceId);
  for (const current of await getInstalledMods(instanceId)) {
    const latest = await getCompatibleVersion(current.projectId, instance);
    if (latest.id !== current.versionId) await installVersion(instance, latest, new Set<string>(), 0);
  }
  return getInstalledMods(instanceId);
}
