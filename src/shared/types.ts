export type ThemeMode = "dark" | "light";
export type AppLanguage = "en" | "fa";
export type MinecraftVersionType = "release" | "snapshot" | "old_beta" | "old_alpha";

export interface MinecraftVersionInfo {
  id: string;
  type: MinecraftVersionType;
  releaseTime: string;
  url: string;
}

export interface VersionCatalog {
  latest: {
    release: string;
    snapshot: string;
  };
  versions: MinecraftVersionInfo[];
}

export interface InstanceConfig {
  id: string;
  name: string;
  version: string;
  versionType: MinecraftVersionType;
  createdAt: string;
  lastPlayedAt?: string;
  installed: boolean;
  gameDirectory: string;
  minMemory: number;
  maxMemory: number;
  javaPath: string;
  extraJvmArgs: string;
}

export interface LauncherSettings {
  theme: ThemeMode;
  language: AppLanguage;
  zoom: number;
  minMemory: number;
  maxMemory: number;
  javaPath: string;
  extraJvmArgs: string;
}

export interface LocalAccount {
  id: string;
  name: string;
  type: "local";
  createdAt: string;
}

export interface BootstrapData {
  settings: LauncherSettings;
  instances: InstanceConfig[];
  account: LocalAccount | null;
  appVersion: string;
  latestRelease: string;
}

export interface CreateInstanceInput {
  name: string;
  version: string;
}

export interface UpdateInstanceInput {
  id: string;
  patch: Partial<Pick<
    InstanceConfig,
    "name" | "minMemory" | "maxMemory" | "javaPath" | "extraJvmArgs"
  >>;
}

export interface InstallProgress {
  instanceId: string;
  phase: string;
  message: string;
  percent: number;
}

export interface GameExitEvent {
  instanceId: string;
  code: number | null;
  signal: NodeJS.Signals | null;
}

export interface ZentrixApi {
  getBootstrap(): Promise<BootstrapData>;
  getVersions(force?: boolean): Promise<VersionCatalog>;
  createInstance(input: CreateInstanceInput): Promise<InstanceConfig>;
  updateInstance(input: UpdateInstanceInput): Promise<InstanceConfig>;
  deleteInstance(id: string): Promise<void>;
  launchInstance(id: string): Promise<void>;
  cancelInstance(id: string): Promise<void>;
  createLocalAccount(name: string): Promise<LocalAccount>;
  signOut(): Promise<void>;
  saveSettings(settings: LauncherSettings): Promise<LauncherSettings>;
  chooseJava(): Promise<string | null>;
  openInstanceFolder(id: string): Promise<void>;
  openExternal(url: string): Promise<void>;
  minimizeWindow(): void;
  toggleMaximizeWindow(): void;
  closeWindow(): void;
  onInstallProgress(callback: (progress: InstallProgress) => void): () => void;
  onGameExit(callback: (event: GameExitEvent) => void): () => void;
}
