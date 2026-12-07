import { contextBridge, ipcRenderer } from "electron";
import type {
  AuthProgress,
  BootstrapData,
  CreateInstanceInput,
  GameExitEvent,
  InstallProgress,
  InstanceConfig,
  LauncherSettings,
  PublicAccount,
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
  signIn: () => ipcRenderer.invoke("auth:sign-in") as Promise<PublicAccount>,
  signOut: () => ipcRenderer.invoke("auth:sign-out") as Promise<void>,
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
  onAuthProgress: (callback: (progress: AuthProgress) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, value: AuthProgress) => callback(value);
    ipcRenderer.on("auth:progress", listener);
    return () => ipcRenderer.removeListener("auth:progress", listener);
  },
  onGameExit: (callback: (event: GameExitEvent) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, value: GameExitEvent) => callback(value);
    ipcRenderer.on("game:exit", listener);
    return () => ipcRenderer.removeListener("game:exit", listener);
  }
};

contextBridge.exposeInMainWorld("zentrix", api);
