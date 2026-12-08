import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import { join } from "node:path";
import type {
  CreateInstanceInput,
  LauncherSettings,
  ModLoaderType,
  UpdateInstanceInput
} from "../shared/types";
import {
  activateAccount,
  completeMicrosoftLogin,
  createLocalAccount,
  getAccounts,
  getActiveAccount,
  getActiveAccountForLaunch,
  removeAccount,
  renameLocalAccount,
  signOut,
  startMicrosoftLogin
} from "./auth";
import {
  cancelInstance,
  createInstance,
  deleteInstance,
  getJavaCandidates,
  getVersionCatalog,
  launchInstance,
  openInstanceDirectory,
  updateInstance
} from "./minecraft";
import {
  getInstalledMods,
  installMod,
  removeMod,
  searchMods,
  updateAllMods
} from "./mods";
import { installModLoader } from "./loaders";
import { importModrinthModpack } from "./modpacks";
import {
  getInstances,
  getSettings,
  initializeStore,
  saveSettings
} from "./store";

let mainWindow: BrowserWindow | null = null;

function send(channel: string, payload: unknown): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

async function createWindow(): Promise<void> {
  const preload = join(app.getAppPath(), "out", "preload", "index.cjs");
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1050,
    minHeight: 700,
    show: false,
    backgroundColor: "#0b0d12",
    title: "ZentrixPad",
    autoHideMenuBar: true,
    titleBarStyle: "hidden",
    titleBarOverlay: false,
    webPreferences: {
      preload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.once("ready-to-show", () => mainWindow?.show());
  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    await mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    await mainWindow.loadFile(join(app.getAppPath(), "out", "renderer", "index.html"));
  }
}

function registerIpc(): void {
  ipcMain.handle("app:bootstrap", async () => {
    const [settings, instances, account, accounts] = await Promise.all([
      getSettings(),
      getInstances(),
      getActiveAccount(),
      getAccounts()
    ]);

    return {
      settings,
      instances,
      account,
      accounts,
      appVersion: app.getVersion(),
      latestRelease: "Loading…"
    };
  });

  ipcMain.handle("minecraft:versions", async (_event, force?: boolean) => {
    return getVersionCatalog(Boolean(force));
  });

  ipcMain.handle("instance:create", async (_event, input: CreateInstanceInput) => {
    return createInstance(input);
  });

  ipcMain.handle("instance:update", async (_event, input: UpdateInstanceInput) => {
    return updateInstance(input);
  });

  ipcMain.handle("instance:delete", async (_event, id: string) => {
    await deleteInstance(id);
  });

  ipcMain.handle("instance:launch", async (_event, id: string) => {
    const account = await getActiveAccountForLaunch();
    if (!account) {
      throw new Error("Add or select a Local or Microsoft Account before launching Minecraft.");
    }
    await launchInstance(
      id,
      account,
      (progress) => send("install:progress", progress),
      (event) => send("game:exit", event)
    );
  });

  ipcMain.handle("instance:cancel", async (_event, id: string) => {
    cancelInstance(id);
  });

  ipcMain.handle("account:create-local", async (_event, name: string) => {
    return createLocalAccount(name);
  });

  ipcMain.handle("account:rename-local", async (_event, name: string) => {
    return renameLocalAccount(name);
  });

  ipcMain.handle("account:switch", async (_event, id: string) => activateAccount(String(id)));
  ipcMain.handle("account:remove", async (_event, id: string) => removeAccount(String(id)));
  ipcMain.handle("account:start-microsoft-login", async () => startMicrosoftLogin());
  ipcMain.handle("account:complete-microsoft-login", async (_event, sessionId: string) => completeMicrosoftLogin(String(sessionId)));
  ipcMain.handle("account:clear", async () => {
    await signOut();
  });

  ipcMain.handle("mods:install-loader", async (_event, instanceId: string, loader: ModLoaderType, version?: string) => installModLoader(instanceId, loader, version));
  ipcMain.handle("mods:import-modpack", async () => {
    const result = await dialog.showOpenDialog({
      title: "Import Modrinth modpack",
      properties: ["openFile"],
      filters: [{ name: "Modrinth modpack", extensions: ["mrpack"] }]
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return importModrinthModpack(result.filePaths[0]);
  });
  ipcMain.handle("mods:search", async (_event, instanceId: string, query: string, sort?: "relevance" | "downloads" | "newest" | "updated") => searchMods(instanceId, query, sort));
  ipcMain.handle("mods:install", async (_event, instanceId: string, projectId: string) => installMod(instanceId, projectId));
  ipcMain.handle("mods:remove", async (_event, instanceId: string, projectId: string) => removeMod(instanceId, projectId));
  ipcMain.handle("mods:list", async (_event, instanceId: string) => getInstalledMods(instanceId));
  ipcMain.handle("mods:update-all", async (_event, instanceId: string) => updateAllMods(instanceId));

  ipcMain.handle("settings:save", async (_event, settings: LauncherSettings) => {
    return saveSettings(settings);
  });

  ipcMain.handle("system:choose-java", async () => {
    const result = await dialog.showOpenDialog({
      title: "Choose Java executable",
      properties: ["openFile"],
      filters: process.platform === "win32"
        ? [{ name: "Java executable", extensions: ["exe"] }, { name: "All files", extensions: ["*"] }]
        : [{ name: "All files", extensions: ["*"] }]
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle("system:open-instance-folder", async (_event, id: string) => {
    const directory = await openInstanceDirectory(id);
    const error = await shell.openPath(directory);
    if (error) throw new Error(error);
  });

  ipcMain.handle("system:open-external", async (_event, value: string) => {
    const url = new URL(value);
    if (url.protocol !== "https:") {
      throw new Error("Only secure HTTPS links can be opened.");
    }
    await shell.openExternal(url.toString());
  });

  ipcMain.handle("window:minimize", () => mainWindow?.minimize());
  ipcMain.handle("window:toggle-maximize", () => {
    if (!mainWindow) return;
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    else mainWindow.maximize();
  });
  ipcMain.handle("window:close", () => mainWindow?.close());

  ipcMain.handle("system:java-candidates", async () => getJavaCandidates());
}

app.whenReady().then(async () => {
  app.setAppUserModelId("ir.zentrixpad.launcher");
  await initializeStore();
  registerIpc();
  await createWindow();

  app.on("activate", async () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      await createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
