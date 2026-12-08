export type ThemeMode = "dark" | "light";
export type AppLanguage = "en" | "fa";
export type ModLoaderType = "fabric" | "quilt" | "forge" | "neoforge";
export type ModSearchSort = "relevance" | "downloads" | "newest" | "updated";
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
  modLoader?: "vanilla" | ModLoaderType;
  loaderVersion?: string;
  runtimeVersionId?: string;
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

export interface MicrosoftAccount {
  id: string;
  name: string;
  type: "microsoft";
  createdAt: string;
}

export type LauncherAccount = LocalAccount | MicrosoftAccount;

export interface AccountState {
  accounts: LauncherAccount[];
  activeAccountId: string | null;
  account: LauncherAccount | null;
}

export interface MicrosoftLoginPrompt {
  loginId: string;
  userCode: string;
  verificationUri: string;
  expiresIn: number;
  message: string;
}

export interface LaunchAccount {
  id: string;
  name: string;
  type: "local" | "microsoft";
  accessToken?: string;
}

export interface RenameLocalAccountResult {
  account: LocalAccount;
  scannedWorlds: number;
  migratedFiles: number;
  skippedExistingFiles: number;
}

export interface BootstrapData {
  settings: LauncherSettings;
  instances: InstanceConfig[];
  accounts: LauncherAccount[];
  activeAccountId: string | null;
  account: LauncherAccount | null;
  microsoftClientConfigured: boolean;
  appVersion: string;
  latestRelease: string;
}

export interface CreateInstanceInput {
  name: string;
  version: string;
}

export interface ModrinthProject {
  project_id: string;
  project_type: string;
  title: string;
  description: string;
  author: string;
  icon_url: string | null;
  downloads: number;
  categories: string[];
  slug: string;
  latest_version: string;
}

export interface InstalledMod {
  projectId: string;
  versionId: string;
  versionNumber: string;
  title: string;
  filename: string;
  sha1: string;
  installedAt: string;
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
  createLocalAccount(name: string): Promise<AccountState>;
  renameLocalAccount(accountId: string, name: string): Promise<RenameLocalAccountResult>;
  removeAccount(accountId: string): Promise<AccountState>;
  setActiveAccount(accountId: string): Promise<AccountState>;
  beginMicrosoftLogin(): Promise<MicrosoftLoginPrompt>;
  completeMicrosoftLogin(loginId: string): Promise<AccountState>;
  installModLoader(instanceId: string, loader: ModLoaderType, loaderVersion?: string): Promise<InstanceConfig>;
  importModrinthPack(): Promise<InstanceConfig | null>;
  searchMods(instanceId: string, query: string, sort?: ModSearchSort): Promise<ModrinthProject[]>;
  installMod(instanceId: string, projectId: string): Promise<InstalledMod[]>;
  removeMod(instanceId: string, projectId: string): Promise<InstalledMod[]>;
  getInstalledMods(instanceId: string): Promise<InstalledMod[]>;
  updateAllMods(instanceId: string): Promise<InstalledMod[]>;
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
