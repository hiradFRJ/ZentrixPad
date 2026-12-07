import { contextBridge, ipcRenderer } from "electron";
import type {
  BootstrapData,
  CreateInstanceInput,
  InstalledMod,
  ModLoaderType,
  ModSearchSort,
  ModrinthProject,
  GameExitEvent,
  InstallProgress,
  InstanceConfig,
  LauncherSettings,
  LocalAccount,
  UpdateInstanceInput,
  VersionCatalog,
  ZentrixApi
} from "../shared/types";

const api: ZentrixApi = {
  getBootstrap: () => ipcRenderer.invoke("app:bootstrap") as Promise<BootstrapData>,
  getVersions: (force = false) =>
    ipcRenderer.invoke("minecraft:versions", force) as Promise<VersionCatalog>,
  createInstance: (input: CreateInstanceInput) =>
    ipcRenderer.invoke("instance:create", input) as Promise<InstanceConfig>,
  updateInstance: (input: UpdateInstanceInput) =>
    ipcRenderer.invoke("instance:update", input) as Promise<InstanceConfig>,
  deleteInstance: (id: string) =>
    ipcRenderer.invoke("instance:delete", id) as Promise<void>,
  launchInstance: (id: string) =>
    ipcRenderer.invoke("instance:launch", id) as Promise<void>,
  cancelInstance: (id: string) =>
    ipcRenderer.invoke("instance:cancel", id) as Promise<void>,
  createLocalAccount: (name: string) =>
    ipcRenderer.invoke("account:create-local", name) as Promise<LocalAccount>,
  renameLocalAccount: (name: string) =>
    ipcRenderer.invoke("account:rename-local", name) as Promise<import("../shared/types").RenameLocalAccountResult>,
  installModLoader: (instanceId: string, loader: ModLoaderType) =>
    ipcRenderer.invoke("mods:install-loader", instanceId, loader) as Promise<InstanceConfig>,
  searchMods: (instanceId: string, query: string, sort: ModSearchSort = "relevance") =>
    ipcRenderer.invoke("mods:search", instanceId, query, sort) as Promise<ModrinthProject[]>,
  installMod: (instanceId: string, projectId: string) =>
    ipcRenderer.invoke("mods:install", instanceId, projectId) as Promise<InstalledMod[]>,
  removeMod: (instanceId: string, projectId: string) =>
    ipcRenderer.invoke("mods:remove", instanceId, projectId) as Promise<InstalledMod[]>,
  getInstalledMods: (instanceId: string) =>
    ipcRenderer.invoke("mods:list", instanceId) as Promise<InstalledMod[]>,
  updateAllMods: (instanceId: string) =>
    ipcRenderer.invoke("mods:update-all", instanceId) as Promise<InstalledMod[]>,
  signOut: () => ipcRenderer.invoke("account:clear") as Promise<void>,
  saveSettings: (settings: LauncherSettings) =>
    ipcRenderer.invoke("settings:save", settings) as Promise<LauncherSettings>,
  chooseJava: () => ipcRenderer.invoke("system:choose-java") as Promise<string | null>,
  openInstanceFolder: (id: string) =>
    ipcRenderer.invoke("system:open-instance-folder", id) as Promise<void>,
  openExternal: (url: string) =>
    ipcRenderer.invoke("system:open-external", url) as Promise<void>,
  minimizeWindow: () => { void ipcRenderer.invoke("window:minimize"); },
  toggleMaximizeWindow: () => { void ipcRenderer.invoke("window:toggle-maximize"); },
  closeWindow: () => { void ipcRenderer.invoke("window:close"); },
  onInstallProgress: (callback: (progress: InstallProgress) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, value: InstallProgress) => callback(value);
    ipcRenderer.on("install:progress", listener);
    return () => ipcRenderer.removeListener("install:progress", listener);
  },
  onGameExit: (callback: (event: GameExitEvent) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, value: GameExitEvent) => callback(value);
    ipcRenderer.on("game:exit", listener);
    return () => ipcRenderer.removeListener("game:exit", listener);
  }
};

contextBridge.exposeInMainWorld("zentrix", api);
