import { app } from "electron";
import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import type { InstanceConfig, LauncherSettings } from "../shared/types";

export interface LauncherPaths {
  root: string;
  instances: string;
  runtime: string;
  cache: string;
  logs: string;
  settingsFile: string;
  instancesFile: string;
  accountFile: string;
  accountsFile: string;
  manifestFile: string;
}

export const DEFAULT_SETTINGS: LauncherSettings = {
  theme: "dark",
  language: "en",
  zoom: 100,
  minMemory: 1024,
  maxMemory: 4096,
  javaPath: "",
  extraJvmArgs: ""
};

export function getPaths(): LauncherPaths {
  const root = join(app.getPath("userData"), "launcher-data");
  return {
    root,
    instances: join(root, "instances"),
    runtime: join(root, "runtime"),
    cache: join(root, "cache"),
    logs: join(root, "logs"),
    settingsFile: join(root, "settings.json"),
    instancesFile: join(root, "instances.json"),
    accountFile: join(root, "account.json"),
    accountsFile: join(root, "accounts.json"),
    manifestFile: join(root, "cache", "version_manifest_v2.json")
  };
}

export async function initializeStore(): Promise<void> {
  const paths = getPaths();
  await Promise.all([
    mkdir(paths.root, { recursive: true }),
    mkdir(paths.instances, { recursive: true }),
    mkdir(paths.runtime, { recursive: true }),
    mkdir(paths.cache, { recursive: true }),
    mkdir(paths.logs, { recursive: true })
  ]);
}

export async function readJson<T>(filePath: string, fallback: T): Promise<T> {
  try {
    const raw = await readFile(filePath, "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function writeJson<T>(filePath: string, value: T): Promise<void> {
  await mkdir(join(filePath, ".."), { recursive: true });
  const temporary = join(
    filePath.substring(0, filePath.length - basename(filePath).length),
    `.${basename(filePath)}.${randomUUID()}.tmp`
  );
  await writeFile(temporary, JSON.stringify(value, null, 2), "utf8");
  await rename(temporary, filePath);
}

export async function getSettings(): Promise<LauncherSettings> {
  const saved = await readJson<Partial<LauncherSettings>>(
    getPaths().settingsFile,
    {}
  );
  return { ...DEFAULT_SETTINGS, ...saved };
}

export async function saveSettings(
  settings: LauncherSettings
): Promise<LauncherSettings> {
  const next: LauncherSettings = {
    theme: settings.theme === "light" ? "light" : "dark",
    language: settings.language === "fa" ? "fa" : "en",
    zoom: Math.max(80, Math.min(125, Math.round(Number(settings.zoom) / 5) * 5 || 100)),
    minMemory: Math.max(512, Math.min(16384, Math.floor(settings.minMemory || 1024))),
    maxMemory: Math.max(
      Math.max(1024, Math.floor(settings.minMemory || 1024) + 512),
      Math.min(32768, Math.floor(settings.maxMemory || 4096))
    ),
    javaPath: String(settings.javaPath || "").trim(),
    extraJvmArgs: String(settings.extraJvmArgs || "").slice(0, 4000)
  };
  await writeJson(getPaths().settingsFile, next);
  return next;
}

export async function getInstances(): Promise<InstanceConfig[]> {
  return readJson<InstanceConfig[]>(getPaths().instancesFile, []);
}

export async function saveInstances(instances: InstanceConfig[]): Promise<void> {
  await writeJson(getPaths().instancesFile, instances);
}
