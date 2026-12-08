import { MinecraftFolder, Version, launch } from "@xmcl/core";
import { installTask, type MinecraftVersion } from "@xmcl/installer";
import { execFile, type ChildProcess } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { appendFile, mkdir, rm } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { promisify } from "node:util";
import type {
  CreateInstanceInput,
  InstanceConfig,
  InstallProgress,
  LaunchAccount,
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

function formatErrorTree(error: unknown, depth = 0, seen = new Set<object>()): string {
  const indent = "  ".repeat(depth);
  if (error === null || error === undefined) return `${indent}Unknown error.`;
  if (typeof error !== "object") return `${indent}${String(error)}`;
  if (seen.has(error)) return `${indent}[Circular error reference]`;
  seen.add(error);

  if (error instanceof AggregateError) {
    const nested = Array.from(error.errors);
    const heading = error.message
      ? `${error.name}: ${error.message}`
      : `${error.name}: ${nested.length} parallel operation(s) failed.`;
    const children = nested.slice(0, 12).map((item, index) =>
      `${indent}  ${index + 1}. ${formatErrorTree(item, depth + 1, seen)}`
    );
    if (nested.length > 12) children.push(`${indent}  … ${nested.length - 12} more error(s)`);
    return [`${indent}${heading}`, ...children].join("\n");
  }

  if (error instanceof Error) {
    const heading = `${error.name}: ${error.message || "No error message was provided."}`;
    const cause = (error as Error & { cause?: unknown }).cause;
    return cause === undefined
      ? `${indent}${heading}`
      : `${indent}${heading}\n${indent}Caused by:\n${formatErrorTree(cause, depth + 1, seen)}`;
  }

  try {
    return `${indent}${JSON.stringify(error)}`;
  } catch {
    return `${indent}${String(error)}`;
  }
}

export function formatLaunchError(error: unknown): string {
  return formatErrorTree(error).slice(0, 6000);
}

async function saveLaunchErrorLog(instanceId: string, error: unknown): Promise<void> {
  const paths = getPaths();
  await mkdir(paths.logs, { recursive: true });
  const stack = error instanceof Error ? error.stack : String(error);
  const entry = [
    "",
    `[${new Date().toISOString()}] Launch failed for instance ${instanceId}`,
    formatLaunchError(error),
    stack || "",
    "-".repeat(72),
    ""
  ].join("\n");
  await appendFile(join(paths.logs, "launcher.log"), entry, "utf8");
}

async function fetchManifest(signal?: AbortSignal): Promise<MojangVersionManifest> {
  const requestSignal = signal
    ? AbortSignal.any([signal, AbortSignal.timeout(20000)])
    : AbortSignal.timeout(20000);

  const response = await fetch(MANIFEST_URL, {
    signal: requestSignal,
    headers: { "User-Agent": "ZentrixPad/1.1.4" }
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

function isRetryableDownloadFailure(error: unknown, seen = new Set<object>()): boolean {
  if (error && typeof error === "object") {
    if (seen.has(error)) return false;
    seen.add(error);

    if (error instanceof AggregateError) {
      return Array.from(error.errors).some((item) => isRetryableDownloadFailure(item, seen));
    }

    const cause = (error as Error & { cause?: unknown }).cause;
    if (cause !== undefined && isRetryableDownloadFailure(cause, seen)) return true;
  }

  const message = error instanceof Error
    ? `${error.name} ${error.message}`
    : String(error ?? "");

  return /ConnectTimeoutError|UND_ERR_CONNECT_TIMEOUT|ECONNRESET|ECONNABORTED|ETIMEDOUT|EAI_AGAIN|ENETUNREACH|UND_ERR_SOCKET|ChecksumNotMatchError|fetch failed/i.test(message);
}

async function installMinecraft(
  instance: InstanceConfig,
  onProgress: (progress: InstallProgress) => void,
  signal: AbortSignal
): Promise<InstanceConfig> {
  const manifest = await getManifest(false, signal);
  const metadata = manifest.versions.find((entry) => entry.id === instance.version);
  if (!metadata) throw new Error("The selected Minecraft version is no longer available.");

  const minecraft = MinecraftFolder.from(getPaths().runtime);
  const installerMetadata: MinecraftVersion = {
    id: metadata.id,
    type: metadata.type,
    time: metadata.releaseTime,
    releaseTime: metadata.releaseTime,
    url: metadata.url
  };

  report(onProgress, instance.id, "installing", "Preparing official Minecraft files…", 5);

  // Keep the official asset CDN load modest: XMCL can otherwise open hundreds
  // of simultaneous requests, which is fragile on slower or filtered networks.
  // Retry transient network/checksum failures so interrupted files are verified
  // and fetched again instead of aborting the whole installation immediately.
  const maxDownloadAttempts = 3;
  for (let attempt = 1; attempt <= maxDownloadAttempts; attempt += 1) {
    const task = installTask(installerMetadata, minecraft, {
      assetsDownloadConcurrency: 6,
      librariesDownloadConcurrency: 6
    });
    const abortTask = () => {
      void task.cancel(5000).catch(() => undefined);
    };
    signal.addEventListener("abort", abortTask, { once: true });

    try {
      await task.startAndWait({
        onStart: (childTask) => {
          report(
            onProgress,
            instance.id,
            "installing",
            `Downloading ${childTask.name || "Minecraft files"}…`,
            12
          );
        },
        onUpdate: () => {
          const ratio = task.total > 0 ? task.progress / task.total : 0;
          const percent = 12 + Math.round(Math.max(0, Math.min(1, ratio)) * 76);
          report(
            onProgress,
            instance.id,
            "installing",
            "Downloading and verifying Minecraft libraries and assets…",
            percent
          );
        },
        onFailed: (_childTask, error) => {
          report(
            onProgress,
            instance.id,
            "installing",
            error instanceof Error
              ? `A file download failed; checking whether it can be retried: ${error.message}`
              : "A Minecraft file download failed; checking whether it can be retried…",
            12
          );
        },
        onCancelled: () => {
          report(onProgress, instance.id, "cancelled", "Installation cancelled.", 0);
        }
      });
      break;
    } catch (error) {
      const shouldRetry =
        attempt < maxDownloadAttempts &&
        !signal.aborted &&
        isRetryableDownloadFailure(error);

      if (!shouldRetry) throw error;

      report(
        onProgress,
        instance.id,
        "installing",
        `Network interrupted. Retrying Minecraft downloads (${attempt + 1}/${maxDownloadAttempts})…`,
        12
      );
      await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
      signal.throwIfAborted();
    } finally {
      signal.removeEventListener("abort", abortTask);
    }
  }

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
  account: LaunchAccount,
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
      instance.runtimeVersionId || instance.version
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
      userType: account.type === "local" ? "legacy" : "mojang",
      ...(account.accessToken ? { accessToken: account.accessToken } : {}),
      gameProfile: { id: account.id, name: account.name },
      launcherName: "ZentrixPad",
      launcherBrand: "ZentrixPad",
      versionType: "ZentrixPad 1.2.0",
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
    const details = cancelled ? "The operation was cancelled." : formatLaunchError(error);
    if (!cancelled) {
      try {
        await saveLaunchErrorLog(id, error);
      } catch {
        // Preserve the original launch failure if writing the diagnostic log is unavailable.
      }
    }
    report(onProgress, id, cancelled ? "cancelled" : "error", details, 0);
    throw new Error(details);
  } finally {
    activeOperations.delete(id);
  }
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
