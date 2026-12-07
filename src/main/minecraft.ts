import { MinecraftFolder, Version, launch } from "@xmcl/core";
import {
  createDefaultNodeInstallRuntime,
  executeInstallManifest,
  resolveAssetInstallFiles,
  resolveAssetMetadataInstallManifest,
  resolveAssetObjectInstallFiles,
  resolveLibraryInstallFiles,
  resolveMinecraftJarInstallFile,
  resolveMinecraftVersionJsonInstallFile,
  type InstallManifest
} from "@xmcl/installer";
import { execFile, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, rm } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { promisify } from "node:util";
import type {
  CreateInstanceInput,
  InstanceConfig,
  InstallProgress,
  MinecraftVersionInfo,
  UpdateInstanceInput,
  VersionCatalog
} from "../shared/types";
import {
  getInstances,
  getPaths,
  getSettings,
  readJson,
  saveInstances,
  writeJson
} from "./store";

const execFileAsync = promisify(execFile);
const MANIFEST_URL =
  "https://piston-meta.mojang.com/mc/game/version_manifest_v2.json";

interface MojangVersionManifest {
  latest: { release: string; snapshot: string };
  versions: MinecraftVersionInfo[];
}

const running = new Map<string, ChildProcess>();
const activeOperations = new Map<string, AbortController>();

async function fetchManifest(signal?: AbortSignal): Promise<MojangVersionManifest> {
  const requestSignal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(20000)])
    : AbortSignal.timeout(20000);

  const response = await fetch(MANIFEST_URL, {
    signal: requestSignal,
    headers: { "User-Agent": "ZentrixPad/1.0.0" }
  });
  if (!response.ok) {
    throw new Error(`Could not load Mojang's version list (HTTP ${response.status}).`);
  }
  const manifest = (await response.json()) as MojangVersionManifest;
  if (!manifest.latest?.release || !Array.isArray(manifest.versions)) {
    throw new Error("Mojang returned an invalid Minecraft version manifest.");
  }
  await writeJson(getPaths().manifestFile, manifest);
  return manifest;
}

async function getManifest(
  force = false,
  signal?: AbortSignal
): Promise<MojangVersionManifest> {
  if (!force) {
    try {
      return await fetchManifest(signal);
    } catch (error) {
      if (signal?.aborted) throw error;
      const cached = await readJson<MojangVersionManifest | null>(
        getPaths().manifestFile,
        null
      );
      if (cached?.latest?.release && Array.isArray(cached.versions)) return cached;
      throw error;
    }
  }
  return fetchManifest(signal);
}

export async function getVersionCatalog(force = false): Promise<VersionCatalog> {
  const manifest = await getManifest(force);
  return {
    latest: manifest.latest,
    versions: manifest.versions
  };
}

function isSafeInstanceId(id: string): boolean {
  return /^[a-f0-9-]{36}$/i.test(id);
}

export async function createInstance(
  input: CreateInstanceInput
): Promise<InstanceConfig> {
  const name = String(input.name || "").trim();
  if (name.length < 2 || name.length > 32 || /[<>:"/\\|?*]/.test(name)) {
    throw new Error("Choose a name between 2 and 32 characters without reserved file characters.");
  }

  const manifest = await getManifest();
  const version = manifest.versions.find((entry) => entry.id === input.version);
  if (!version) throw new Error("That Minecraft version is not in the official version list.");

  const id = randomUUID();
  const gameDirectory = join(getPaths().instances, id, "game");
  await Promise.all([
    mkdir(join(gameDirectory, "mods"), { recursive: true }),
    mkdir(join(gameDirectory, "saves"), { recursive: true }),
    mkdir(join(gameDirectory, "resourcepacks"), { recursive: true }),
    mkdir(join(gameDirectory, "shaderpacks"), { recursive: true }),
    mkdir(join(gameDirectory, "config"), { recursive: true }),
    mkdir(join(gameDirectory, "screenshots"), { recursive: true })
  ]);

  const settings = await getSettings();
  const instance: InstanceConfig = {
    id,
    name,
    version: version.id,
    versionType: version.type,
    createdAt: new Date().toISOString(),
    installed: false,
    gameDirectory,
    minMemory: settings.minMemory,
    maxMemory: settings.maxMemory,
    javaPath: settings.javaPath,
    extraJvmArgs: settings.extraJvmArgs
  };

  const instances = await getInstances();
  await saveInstances([instance, ...instances]);
  return instance;
}

export async function updateInstance(
  input: UpdateInstanceInput
): Promise<InstanceConfig> {
  const instances = await getInstances();
  const index = instances.findIndex((instance) => instance.id === input.id);
  if (index < 0) throw new Error("Instance not found.");

  const current = instances[index];
  const patch = input.patch;
  const next: InstanceConfig = {
    ...current,
    name: patch.name === undefined ? current.name : String(patch.name).trim(),
    minMemory: patch.minMemory === undefined
      ? current.minMemory
      : Math.max(512, Math.min(16384, Math.floor(patch.minMemory))),
    maxMemory: patch.maxMemory === undefined
      ? current.maxMemory
      : Math.max(1024, Math.min(32768, Math.floor(patch.maxMemory))),
    javaPath: patch.javaPath === undefined ? current.javaPath : String(patch.javaPath).trim(),
    extraJvmArgs: patch.extraJvmArgs === undefined
      ? current.extraJvmArgs
      : String(patch.extraJvmArgs).slice(0, 4000)
  };

  if (next.name.length < 2 || next.name.length > 32 || /[<>:"/\\|?*]/.test(next.name)) {
    throw new Error("Instance name must be 2–32 characters and cannot contain reserved file characters.");
  }
  if (next.maxMemory < next.minMemory + 256) {
    throw new Error("Maximum memory must be at least 256 MB higher than minimum memory.");
  }

  instances[index] = next;
  await saveInstances(instances);
  return next;
}

export async function deleteInstance(id: string): Promise<void> {
  if (!isSafeInstanceId(id)) throw new Error("Invalid instance identifier.");
  if (running.has(id) || activeOperations.has(id)) {
    throw new Error("Stop the game or cancel the current installation before deleting this instance.");
  }

  const instances = await getInstances();
  const target = instances.find((instance) => instance.id === id);
  if (!target) throw new Error("Instance not found.");

  const root = resolve(getPaths().instances);
  const directory = resolve(dirname(target.gameDirectory));
  const relativePath = relative(root, directory);
  if (!relativePath || relativePath.startsWith("..") || isAbsolute(relativePath)) {
    throw new Error("Refusing to delete a folder outside the ZentrixPad instances directory.");
  }

  await rm(directory, { recursive: true, force: true });
  await saveInstances(instances.filter((instance) => instance.id !== id));
}

export function cancelInstance(id: string): boolean {
  const operation = activeOperations.get(id);
  if (operation) {
    operation.abort();
    return true;
  }

  const child = running.get(id);
  if (child) return child.kill();
  return false;
}

function report(
  callback: (progress: InstallProgress) => void,
  instanceId: string,
  phase: string,
  message: string,
  percent: number
): void {
  callback({
    instanceId,
    phase,
    message,
    percent: Math.max(0, Math.min(100, percent))
  });
}

async function installMinecraft(
  instance: InstanceConfig,
  onProgress: (progress: InstallProgress) => void,
  signal: AbortSignal
): Promise<InstanceConfig> {
  const manifest = await getManifest(false, signal);
  const metadata = manifest.versions.find((entry) => entry.id === instance.version);
  if (!metadata) throw new Error("The selected Minecraft version is no longer available.");

  const runtimePath = getPaths().runtime;
  const minecraft = MinecraftFolder.from(runtimePath);
  const runtime = createDefaultNodeInstallRuntime({
    signal,
    maxConcurrency: 8
  });

  report(onProgress, instance.id, "metadata", "Preparing official version files…", 4);
  const versionJson = resolveMinecraftVersionJsonInstallFile(metadata, minecraft);
  await executeInstallManifest({
    schemaVersion: 1,
    tasks: [{ id: "version-json", type: "files", files: [versionJson] }]
  }, runtime);
  signal.throwIfAborted();

  const resolvedVersion = await Version.parse(minecraft, instance.version);
  const clientJar = resolveMinecraftJarInstallFile(resolvedVersion);
  if (!clientJar) {
    throw new Error("Mojang did not provide a Minecraft Java client download for this version.");
  }

  report(onProgress, instance.id, "libraries", "Downloading Minecraft client and libraries…", 16);
  const libraryFiles = resolveLibraryInstallFiles(
    resolvedVersion.libraries,
    minecraft
  );
  const assetMetadata = resolveAssetMetadataInstallManifest(resolvedVersion, minecraft);
  const mainTasks: InstallManifest["tasks"] = [
    { id: "client-jar", type: "files", files: [clientJar] },
    { id: "libraries", type: "files", files: libraryFiles },
    ...assetMetadata.tasks
  ];

  await executeInstallManifest({
    schemaVersion: 1,
    tasks: mainTasks
  }, runtime);
  signal.throwIfAborted();

  report(onProgress, instance.id, "assets", "Downloading game assets…", 68);
  const assetObjects = await resolveAssetObjectInstallFiles(resolvedVersion, minecraft);
  const assetFiles = resolveAssetInstallFiles(assetObjects, minecraft);
  await executeInstallManifest({
    schemaVersion: 1,
    tasks: [{ id: "asset-objects", type: "files", files: assetFiles }]
  }, runtime);
  signal.throwIfAborted();

  const instances = await getInstances();
  const updated = instances.map((item) =>
    item.id === instance.id ? { ...item, installed: true } : item
  );
  await saveInstances(updated);

  const result = updated.find((item) => item.id === instance.id);
  if (!result) throw new Error("Instance disappeared during installation.");

  report(onProgress, instance.id, "complete", "Minecraft is ready to launch.", 100);
  return result;
}

async function findJavaPath(preferredPath: string): Promise<string> {
  if (preferredPath && existsSync(preferredPath)) return preferredPath;

  const command = process.platform === "win32" ? "where.exe" : "which";
  let output = "";
  try {
    const result = await execFileAsync(command, ["java"], { windowsHide: true });
    output = result.stdout;
  } catch {
    throw new Error("Java was not found. Install a runtime compatible with this Minecraft version, or choose java.exe in Settings.");
  }

  const detected = output.split(/\r?\n/).map((line) => line.trim()).find(Boolean);
  if (!detected) {
    throw new Error("Java was not found. Install a runtime compatible with this Minecraft version, or choose java.exe in Settings.");
  }

  if (process.platform === "win32" && detected.toLowerCase().endsWith("java.exe")) {
    const javaw = join(dirname(detected), "javaw.exe");
    if (existsSync(javaw)) return javaw;
  }
  return detected;
}

async function checkJavaVersion(
  javaPath: string,
  requiredMajor?: number
): Promise<void> {
  if (!requiredMajor) return;
  const executable = process.platform === "win32" && javaPath.toLowerCase().endsWith("javaw.exe")
    ? join(dirname(javaPath), "java.exe")
    : javaPath;

  let output = "";
  try {
    const result = await execFileAsync(executable, ["-version"], {
      windowsHide: true,
      timeout: 8000
    });
    output = `${result.stdout}\n${result.stderr}`;
  } catch (error) {
    const candidate = error as { stdout?: string; stderr?: string };
    output = `${candidate.stdout || ""}\n${candidate.stderr || ""}`;
  }

  const match = output.match(/version "(\d+)(?:\.(\d+))?/i);
  if (!match) return;
  const major = Number(match[1]) === 1 ? Number(match[2]) : Number(match[1]);
  if (major && major < requiredMajor) {
    throw new Error(
      `This Minecraft version requires Java ${requiredMajor} or newer. The selected Java runtime is ${major}.`
    );
  }
}

export async function launchInstance(
  id: string,
  accessToken: string,
  onProgress: (progress: InstallProgress) => void,
  onExit: (event: { instanceId: string; code: number | null; signal: NodeJS.Signals | null }) => void
): Promise<void> {
  if (running.has(id) || activeOperations.has(id)) {
    throw new Error("This instance is already running or being prepared.");
  }

  let instances = await getInstances();
  let instance = instances.find((item) => item.id === id);
  if (!instance) throw new Error("Instance not found.");

  const controller = new AbortController();
  activeOperations.set(id, controller);

  try {
    if (!instance.installed) {
      report(onProgress, id, "installing", "Installing Minecraft for this instance…", 1);
      instance = await installMinecraft(instance, onProgress, controller.signal);
    }

    controller.signal.throwIfAborted();
    report(onProgress, id, "launching", "Preparing Java and game settings…", 94);
    const resolved = await Version.parse(
      MinecraftFolder.from(getPaths().runtime),
      instance.version
    );
    controller.signal.throwIfAborted();
    const javaPath = await findJavaPath(instance.javaPath || (await getSettings()).javaPath);
    await checkJavaVersion(javaPath, resolved.javaVersion?.majorVersion);
    controller.signal.throwIfAborted();

    const child = await launch({
      gamePath: instance.gameDirectory,
      resourcePath: getPaths().runtime,
      javaPath,
      version: resolved,
      accessToken,
      gameProfile: { id: await getPublicAccountId(), name: await getPublicAccountName() },
      launcherName: "ZentrixPad",
      launcherBrand: "ZentrixPad",
      versionType: "ZentrixPad 1.0.0",
      minMemory: instance.minMemory,
      maxMemory: instance.maxMemory,
      extraJVMArgs: instance.extraJvmArgs
        .split(/\r?\n/)
        .map((arg) => arg.trim())
        .filter(Boolean)
    });

    activeOperations.delete(id);
    running.set(id, child);
    instances = await getInstances();
    await saveInstances(instances.map((item) =>
      item.id === id ? { ...item, lastPlayedAt: new Date().toISOString() } : item
    ));

    child.once("error", (error) => {
      running.delete(id);
      report(onProgress, id, "error", error.message, 0);
      onExit({ instanceId: id, code: null, signal: null });
    });
    child.once("exit", (code, signal) => {
      running.delete(id);
      onExit({ instanceId: id, code, signal });
    });

    report(onProgress, id, "started", "Minecraft has started. Have fun!", 100);
  } catch (error) {
    const cancelled = controller.signal.aborted;
    report(
      onProgress,
      id,
      cancelled ? "cancelled" : "error",
      cancelled
        ? "The operation was cancelled."
        : error instanceof Error ? error.message : "Minecraft could not be launched.",
      0
    );
    throw error;
  } finally {
    activeOperations.delete(id);
  }
}

async function getPublicAccountId(): Promise<string> {
  const account = await readJson<{ id: string } | null>(
    getPaths().accountFile,
    null
  );
  if (!account?.id) throw new Error("Sign in to your Microsoft account before launching.");
  return account.id;
}

async function getPublicAccountName(): Promise<string> {
  const account = await readJson<{ name: string } | null>(
    getPaths().accountFile,
    null
  );
  if (!account?.name) throw new Error("Sign in to your Microsoft account before launching.");
  return account.name;
}

export async function openInstanceDirectory(id: string): Promise<string> {
  const instance = (await getInstances()).find((item) => item.id === id);
  if (!instance) throw new Error("Instance not found.");
  return instance.gameDirectory;
}

export async function getJavaCandidates(): Promise<string[]> {
  const command = process.platform === "win32" ? "where.exe" : "which";
  try {
    const result = await execFileAsync(command, ["java"], { windowsHide: true });
    return result.stdout.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  } catch {
    return [];
  }
}
