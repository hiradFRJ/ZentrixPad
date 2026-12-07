import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowDownToLine,
  ArrowRight,
  Boxes,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  Clock3,
  Cpu,
  ExternalLink,
  FolderOpen,
  Gamepad2,
  Code2,
  HardDrive,
  Home,
  Loader2,
  Maximize2,
  Minus,
  Moon,
  MoreHorizontal,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Terminal,
  Trash2,
  UserRound,
  X,
  Zap
} from "lucide-react";
import type {
  BootstrapData,
  InstanceConfig,
  InstallProgress,
  LauncherSettings,
  MinecraftVersionInfo,
  ThemeMode,
  ZentrixApi
} from "../../shared/types";

declare global {
  interface Window {
    zentrix: ZentrixApi;
  }
}

type Page = "home" | "instances" | "settings";
type Toast = { type: "success" | "error" | "info"; message: string };

const initialSettings: LauncherSettings = {
  theme: "dark",
  minMemory: 1024,
  maxMemory: 4096,
  javaPath: "",
  extraJvmArgs: ""
};

function formatDate(value?: string): string {
  if (!value) return "Never played";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Never played";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric"
  }).format(date);
}

function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

function App() {
  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(null);
  const [page, setPage] = useState<Page>("home");
  const [instances, setInstances] = useState<InstanceConfig[]>([]);
  const [settings, setSettings] = useState<LauncherSettings>(initialSettings);
  const [versions, setVersions] = useState<MinecraftVersionInfo[]>([]);
  const [latestRelease, setLatestRelease] = useState("Loading…");
  const [account, setAccount] = useState<BootstrapData["account"]>(null);
  const [localAccountName, setLocalAccountName] = useState("Player");
  const [localAccountBusy, setLocalAccountBusy] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [instanceJvmDraft, setInstanceJvmDraft] = useState("");
  const [instanceMinMemoryDraft, setInstanceMinMemoryDraft] = useState(1024);
  const [createOpen, setCreateOpen] = useState(false);
  const [createName, setCreateName] = useState("My Minecraft");
  const [createVersion, setCreateVersion] = useState("");
  const [versionFilter, setVersionFilter] = useState<"release" | "snapshot" | "all">("release");
  const [versionSearch, setVersionSearch] = useState("");
  const [installProgress, setInstallProgress] = useState<InstallProgress | null>(null);
  const [busyInstanceId, setBusyInstanceId] = useState<string | null>(null);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [booting, setBooting] = useState(true);

  const selectedInstance = instances.find((item) => item.id === selectedId) ?? null;
  const installedCount = instances.filter((item) => item.installed).length;

  useEffect(() => {
    setRenameDraft(selectedInstance?.name ?? "");
    setInstanceJvmDraft(selectedInstance?.extraJvmArgs ?? "");
    setInstanceMinMemoryDraft(selectedInstance?.minMemory ?? 1024);
  }, [selectedInstance?.id]);

  const filteredVersions = useMemo(() => {
    const query = versionSearch.trim().toLowerCase();
    return versions.filter((version) => {
      const matchType =
        versionFilter === "all" ||
        version.type === versionFilter ||
        (versionFilter === "snapshot" && version.type !== "release") ||
        (versionFilter === "release" && version.type === "release");
      return matchType && (!query || version.id.toLowerCase().includes(query));
    });
  }, [versions, versionFilter, versionSearch]);

  function notify(message: string, type: Toast["type"] = "info") {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 4200);
  }

  function applyTheme(theme: ThemeMode) {
    document.documentElement.dataset.theme = theme;
  }

  async function refreshInstances() {
    const data = await window.zentrix.getBootstrap();
    setInstances(data.instances);
    setAccount(data.account);
    setLatestRelease(data.latestRelease);
  }

  useEffect(() => {
    let active = true;
    const removeInstallListener = window.zentrix.onInstallProgress((progress) => {
      if (!active) return;
      setInstallProgress(progress);
      if (progress.phase === "complete") {
        void refreshInstances().catch(() => undefined);
        window.setTimeout(() => {
          setInstallProgress((current) =>
            current?.instanceId === progress.instanceId ? null : current
          );
        }, 4500);
      }
    });
    const removeExitListener = window.zentrix.onGameExit((event) => {
      if (!active) return;
      setBusyInstanceId(null);
      setInstallProgress(null);
      notify(
        event.code === 0
          ? "Minecraft closed normally."
          : "Minecraft has closed. Check the game log if it did not exit as expected.",
        event.code === 0 ? "success" : "info"
      );
    });

    async function boot() {
      try {
        const data = await window.zentrix.getBootstrap();
        if (!active) return;
        setBootstrap(data);
        setSettings(data.settings);
        setInstances(data.instances);
        setAccount(data.account);
        setLocalAccountName(data.account?.name ?? "Player");
        setLatestRelease(data.latestRelease);
        setSelectedId(data.instances[0]?.id ?? null);
        applyTheme(data.settings.theme);

        setBooting(false);
        void window.zentrix.getVersions().then((catalog) => {
          if (!active) return;
          setVersions(catalog.versions);
          setLatestRelease(catalog.latest.release);
          setCreateVersion(catalog.latest.release);
        }).catch(() => {
          if (active) notify("Could not reach Mojang right now. Your saved instances are still available.", "info");
        });
      } catch (error) {
        notify(error instanceof Error ? error.message : "ZentrixPad could not initialize.", "error");
      } finally {
        if (active) setBooting(false);
      }
    }

    void boot();
    return () => {
      active = false;
      removeInstallListener();
      removeExitListener();
    };
  }, []);

  async function openCreateDialog() {
    setCreateName(`Minecraft ${instances.length + 1}`);
    setVersionSearch("");
    if (versions.length === 0) {
      try {
        const catalog = await window.zentrix.getVersions();
        setVersions(catalog.versions);
        setLatestRelease(catalog.latest.release);
        setCreateVersion(catalog.latest.release);
      } catch (error) {
        notify(error instanceof Error ? error.message : "Could not load Minecraft versions.", "error");
        return;
      }
    } else if (!createVersion) {
      setCreateVersion(latestRelease);
    }
    setCreateOpen(true);
  }

  async function handleCreateInstance() {
    if (!createName.trim() || !createVersion) return;
    try {
      const instance = await window.zentrix.createInstance({
        name: createName.trim(),
        version: createVersion
      });
      setInstances((current) => [instance, ...current]);
      setSelectedId(instance.id);
      setCreateOpen(false);
      setPage("instances");
      notify("Your new instance is ready to install.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not create the instance.", "error");
    }
  }

  async function handleLaunch(instance: InstanceConfig) {
    if (!account) {
      notify("Create a Local Account in Settings before launching Minecraft.", "info");
      setPage("settings");
      return;
    }
    if (busyInstanceId) return;
    setBusyInstanceId(instance.id);
    setSelectedId(instance.id);
    setInstallProgress({
      instanceId: instance.id,
      phase: "starting",
      message: instance.installed ? "Starting Minecraft…" : "Preparing first-time installation…",
      percent: 0
    });
    try {
      await window.zentrix.launchInstance(instance.id);
      notify(`Launching ${instance.name}…`, "success");
    } catch (error) {
      setBusyInstanceId(null);
      setInstallProgress(null);
      notify(error instanceof Error ? error.message : "Minecraft could not be launched.", "error");
    }
  }

  async function saveInstanceMinimum(value: number) {
    if (!selectedInstance) return;
    try {
      const updated = await window.zentrix.updateInstance({
        id: selectedInstance.id,
        patch: { minMemory: value }
      });
      setInstances((current) => current.map((item) => item.id === updated.id ? updated : item));
      setInstanceMinMemoryDraft(updated.minMemory);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not update minimum memory.", "error");
      setInstanceMinMemoryDraft(selectedInstance.minMemory);
    }
  }

  async function handleRenameInstance() {
    if (!selectedInstance) return;
    const name = renameDraft.trim();
    if (name === selectedInstance.name) return;
    try {
      const updated = await window.zentrix.updateInstance({
        id: selectedInstance.id,
        patch: { name }
      });
      setInstances((current) => current.map((item) => item.id === updated.id ? updated : item));
      notify("Instance renamed.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not rename this instance.", "error");
    }
  }

  async function handleSaveInstanceJvm() {
    if (!selectedInstance || instanceJvmDraft === selectedInstance.extraJvmArgs) return;
    try {
      const updated = await window.zentrix.updateInstance({
        id: selectedInstance.id,
        patch: { extraJvmArgs: instanceJvmDraft }
      });
      setInstances((current) => current.map((item) => item.id === updated.id ? updated : item));
      notify("Instance JVM arguments saved.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not save JVM arguments.", "error");
    }
  }

  async function handleDelete(instance: InstanceConfig) {
    const accepted = window.confirm(`Delete “${instance.name}” and its local game data? This cannot be undone.`);
    if (!accepted) return;
    try {
      await window.zentrix.deleteInstance(instance.id);
      setInstances((current) => current.filter((item) => item.id !== instance.id));
      if (selectedId === instance.id) {
        setSelectedId(instances.find((item) => item.id !== instance.id)?.id ?? null);
      }
      notify("Instance deleted.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not delete the instance.", "error");
    }
  }

  async function handleCreateLocalAccount() {
    setLocalAccountBusy(true);
    try {
      const nextAccount = await window.zentrix.createLocalAccount(localAccountName);
      setAccount(nextAccount);
      setLocalAccountName(nextAccount.name);
      notify(`Local profile ${nextAccount.name} is ready.`, "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not create the Local Account.", "error");
    } finally {
      setLocalAccountBusy(false);
    }
  }

  async function handleSignOut() {
    try {
      await window.zentrix.signOut();
      setAccount(null);
      notify("You have been signed out.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not sign out.", "error");
    }
  }

  async function handleSettingsSave() {
    setSettingsSaving(true);
    try {
      const saved = await window.zentrix.saveSettings(settings);
      setSettings(saved);
      applyTheme(saved.theme);
      notify("Settings saved successfully.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not save settings.", "error");
    } finally {
      setSettingsSaving(false);
    }
  }

  async function chooseGlobalJava() {
    const path = await window.zentrix.chooseJava();
    if (path) setSettings((current) => ({ ...current, javaPath: path }));
  }

  async function chooseInstanceJava() {
    if (!selectedInstance) return;
    const path = await window.zentrix.chooseJava();
    if (!path) return;
    try {
      const updated = await window.zentrix.updateInstance({
        id: selectedInstance.id,
        patch: { javaPath: path }
      });
      setInstances((current) => current.map((item) => item.id === updated.id ? updated : item));
      notify("Instance Java path updated.", "success");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not update Java path.", "error");
    }
  }

  async function saveInstanceMemory(value: number) {
    if (!selectedInstance) return;
    try {
      const updated = await window.zentrix.updateInstance({
        id: selectedInstance.id,
        patch: { maxMemory: value }
      });
      setInstances((current) => current.map((item) => item.id === updated.id ? updated : item));
    } catch (error) {
      notify(error instanceof Error ? error.message : "Could not update instance memory.", "error");
    }
  }

  function toggleTheme() {
    const theme = settings.theme === "dark" ? "light" : "dark";
    setSettings((current) => ({ ...current, theme }));
    applyTheme(theme);
    void window.zentrix.saveSettings({ ...settings, theme }).catch(() => {
      notify("Theme could not be saved.", "error");
    });
  }

  if (booting) {
    return (
      <div className="boot-screen">
        <div className="boot-mark"><Sparkles size={25} /></div>
        <div className="boot-title">ZentrixPad</div>
        <Loader2 className="spin boot-spinner" size={20} />
        <span>Preparing your workspace</span>
      </div>
    );
  }

  const greetingName = account?.name ?? "Player";
  const activeProgress = installProgress && installProgress.instanceId === selectedId
    ? installProgress
    : null;

  return (
    <div className="app-shell">
      <header className="titlebar">
        <div className="brand-lockup">
          <div className="brand-mark"><Sparkles size={18} strokeWidth={2.2} /></div>
          <span className="brand-name">Zentrix<span>Pad</span></span>
          <span className="brand-version">1.0.1</span>
        </div>
        <div className="titlebar-center"><span className="titlebar-dot" /> MINECRAFT JAVA LAUNCHER</div>
        <div className="window-actions">
          <button aria-label="Minimize" onClick={() => window.zentrix.minimizeWindow()}><Minus size={15} /></button>
          <button aria-label="Maximize" onClick={() => window.zentrix.toggleMaximizeWindow()}><Maximize2 size={13} /></button>
          <button aria-label="Close" className="close-window" onClick={() => window.zentrix.closeWindow()}><X size={15} /></button>
        </div>
      </header>

      <div className="workspace">
        <aside className="sidebar">
          <div className="sidebar-top">
            <div className="workspace-label">WORKSPACE</div>
            <nav className="nav-list">
              <button className={page === "home" ? "nav-item active" : "nav-item"} onClick={() => setPage("home")}>
                <Home size={17} /><span>Overview</span>
              </button>
              <button className={page === "instances" ? "nav-item active" : "nav-item"} onClick={() => setPage("instances")}>
                <Boxes size={17} /><span>Instances</span><span className="nav-count">{instances.length}</span>
              </button>
              <button className={page === "settings" ? "nav-item active" : "nav-item"} onClick={() => setPage("settings")}>
                <Settings2 size={17} /><span>Settings</span>
              </button>
            </nav>

            <div className="sidebar-divider" />
            <div className="workspace-label sidebar-section-label">YOUR INSTANCES <button onClick={openCreateDialog} aria-label="Create instance"><Plus size={14} /></button></div>
            <div className="sidebar-instances">
              {instances.slice(0, 5).map((instance) => (
                <button
                  key={instance.id}
                  className={selectedId === instance.id ? "mini-instance selected" : "mini-instance"}
                  onClick={() => { setSelectedId(instance.id); setPage("instances"); }}
                >
                  <span className="mini-cube"><Gamepad2 size={14} /></span>
                  <span className="mini-instance-copy"><strong>{instance.name}</strong><small>{instance.version}</small></span>
                  <span className={instance.installed ? "mini-status ready" : "mini-status"} />
                </button>
              ))}
              {instances.length === 0 && <div className="sidebar-empty">Your worlds start here.</div>}
              {instances.length > 5 && <button className="view-all" onClick={() => setPage("instances")}>View all {instances.length} instances <ChevronRight size={13} /></button>}
            </div>
          </div>

          <div className="sidebar-bottom">
            <div className="sidebar-tip">
              <div className="tip-icon"><ShieldCheck size={17} /></div>
              <div><strong>Play with confidence</strong><span>Official game files. Isolated worlds.</span></div>
            </div>
            <button className="sidebar-github" onClick={() => void window.zentrix.openExternal("https://github.com/hiradFRJ/ZentrixPad")}>
              <Code2 size={15} /> <span>Project on GitHub</span><ExternalLink size={12} />
            </button>
          </div>
        </aside>

        <main className="main-content">
          <div className="main-scroll">
            <div className="page-topline">
              <div className="breadcrumb"><span>ZENTRIXPAD</span><ChevronRight size={13} /><strong>{page === "home" ? "OVERVIEW" : page === "instances" ? "INSTANCES" : "SETTINGS"}</strong></div>
              <div className="topline-actions">
                <button className="icon-button" title="Toggle theme" onClick={toggleTheme}>{settings.theme === "dark" ? <Sun size={17} /> : <Moon size={17} />}</button>
                <div className="topline-divider" />
                <div className="version-pill"><span /> Minecraft {latestRelease}</div>
              </div>
            </div>

            {page === "home" && (
              <section className="page-section">
                <div className="welcome-row">
                  <div>
                    <div className="eyebrow"><span className="eyebrow-line" /> YOUR ADVENTURE STARTS HERE</div>
                    <h1>{greeting()}, <span>{greetingName}</span></h1>
                    <p className="page-subtitle">A cleaner home for every Minecraft world you play.</p>
                  </div>
                  <button className="primary-button" onClick={openCreateDialog}><Plus size={17} /> New instance</button>
                </div>

                <div className="hero-card">
                  <div className="hero-glow hero-glow-one" />
                  <div className="hero-glow hero-glow-two" />
                  <div className="hero-content">
                    <div className="hero-tag"><Sparkles size={13} /> ZENTRIXPAD 1.0.1</div>
                    <h2>One launcher.<br /><span>Every adventure.</span></h2>
                    <p>Keep versions, settings and game files organized in one beautifully simple place.</p>
                    <button className="hero-button" onClick={openCreateDialog}>Create your first instance <ArrowRight size={16} /></button>
                  </div>
                  <div className="hero-art" aria-hidden="true">
                    <div className="orbit orbit-one" /><div className="orbit orbit-two" />
                    <div className="hero-cube"><div className="cube-top" /><div className="cube-left" /><div className="cube-right" /><Sparkles className="cube-spark" size={24} /></div>
                    <div className="floating-chip chip-one"><Gamepad2 size={15} /> Vanilla</div>
                    <div className="floating-chip chip-two"><ShieldCheck size={15} /> Isolated</div>
                    <div className="floating-dot dot-one" /><div className="floating-dot dot-two" />
                  </div>
                </div>

                <div className="stats-grid">
                  <div className="stat-card"><div className="stat-icon purple"><Boxes size={18} /></div><div><span>YOUR INSTANCES</span><strong>{instances.length.toString().padStart(2, "0")}</strong><small>Game profiles created</small></div></div>
                  <div className="stat-card"><div className="stat-icon green"><CheckCircle2 size={18} /></div><div><span>READY TO PLAY</span><strong>{installedCount.toString().padStart(2, "0")}</strong><small>Installed game versions</small></div></div>
                  <div className="stat-card"><div className="stat-icon blue"><ArrowDownToLine size={18} /></div><div><span>LATEST RELEASE</span><strong className="stat-version">{latestRelease}</strong><small>Official Mojang metadata</small></div></div>
                </div>

                {activeProgress && <ProgressPanel progress={activeProgress} onCancel={() => {
                  void window.zentrix.cancelInstance(activeProgress.instanceId)
                    .catch((error) => notify(error instanceof Error ? error.message : "Could not cancel this operation.", "error"));
                }} />}

                <div className="section-heading">
                  <div><h3>Recent instances</h3><p>Jump back into a world you already know.</p></div>
                  <button className="text-button" onClick={() => setPage("instances")}>All instances <ArrowRight size={14} /></button>
                </div>
                {instances.length > 0 ? (
                  <div className="instance-grid">
                    {instances.slice(0, 3).map((instance) => (
                      <InstanceCard
                        key={instance.id}
                        instance={instance}
                        busy={busyInstanceId === instance.id}
                        onSelect={() => { setSelectedId(instance.id); setPage("instances"); }}
                        onLaunch={() => void handleLaunch(instance)}
                      />
                    ))}
                  </div>
                ) : (
                  <EmptyState onCreate={openCreateDialog} />
                )}
              </section>
            )}

            {page === "instances" && (
              <section className="page-section">
                <div className="welcome-row compact">
                  <div><div className="eyebrow"><span className="eyebrow-line" /> YOUR GAME LIBRARY</div><h1>Instances <span className="title-count">{instances.length}</span></h1><p className="page-subtitle">Every profile gets its own saves, settings and game configuration.</p></div>
                  <button className="primary-button" onClick={openCreateDialog}><Plus size={17} /> Create instance</button>
                </div>

                {activeProgress && <ProgressPanel progress={activeProgress} onCancel={() => {
                  void window.zentrix.cancelInstance(activeProgress.instanceId)
                    .catch((error) => notify(error instanceof Error ? error.message : "Could not cancel this operation.", "error"));
                }} />}

                {instances.length > 0 ? (
                  <div className="instances-layout">
                    <div className="instance-list-panel">
                      <div className="list-panel-heading"><span>ALL INSTANCES</span><span>{instances.length} TOTAL</span></div>
                      {instances.map((instance) => (
                        <button key={instance.id} className={selectedId === instance.id ? "instance-row selected" : "instance-row"} onClick={() => setSelectedId(instance.id)}>
                          <div className="instance-row-icon"><Gamepad2 size={19} /></div>
                          <div className="instance-row-copy"><strong>{instance.name}</strong><span>{instance.version} · {instance.versionType}</span></div>
                          <div className={instance.installed ? "status-tag ready-tag" : "status-tag"}>{instance.installed ? "READY" : "NOT INSTALLED"}</div>
                          <ChevronRight size={15} className="row-chevron" />
                        </button>
                      ))}
                    </div>
                    <div className="instance-detail-panel">
                      {selectedInstance ? (
                        <>
                          <div className="detail-top">
                            <div className="detail-icon"><Gamepad2 size={27} /></div>
                            <div className="detail-title"><span>SELECTED INSTANCE</span><div className="detail-name-edit"><input aria-label="Instance name" value={renameDraft} maxLength={32} onChange={(event) => setRenameDraft(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") void handleRenameInstance(); if (event.key === "Escape") setRenameDraft(selectedInstance.name); }} /><button title="Save instance name" onClick={() => void handleRenameInstance()} disabled={!renameDraft.trim() || renameDraft.trim() === selectedInstance.name}><Check size={13} /></button></div><p>Minecraft {selectedInstance.version}</p></div>
                            <button className="more-button" title="Delete instance" onClick={() => void handleDelete(selectedInstance)}><MoreHorizontal size={19} /></button>
                          </div>
                          <div className="detail-status-line"><span className={selectedInstance.installed ? "status-dot ready" : "status-dot"} />{selectedInstance.installed ? "Installed and ready to play" : "Game files will be installed on first launch"}</div>
                          <div className="detail-stats">
                            <div><span>CREATED</span><strong>{formatDate(selectedInstance.createdAt)}</strong></div>
                            <div><span>LAST PLAYED</span><strong>{formatDate(selectedInstance.lastPlayedAt)}</strong></div>
                          </div>
                          <div className="detail-divider" />
                          <div className="detail-section-title"><SlidersHorizontal size={15} /> Instance settings</div>
                          <label className="field-label">Java executable</label>
                          <div className="path-field"><span>{selectedInstance.javaPath || "Use global Java / system PATH"}</span><button onClick={() => void chooseInstanceJava()}><FolderOpen size={15} /> Browse</button></div>
                          <div className="memory-row"><label className="field-label">Minimum memory</label><strong>{instanceMinMemoryDraft} MB</strong></div>
                          <input className="range-input" type="range" min="512" max={Math.max(512, selectedInstance.maxMemory - 256)} step="256" value={Math.min(instanceMinMemoryDraft, Math.max(512, selectedInstance.maxMemory - 256))} onChange={(event) => setInstanceMinMemoryDraft(Number(event.target.value))} onMouseUp={(event) => void saveInstanceMinimum(Number((event.target as HTMLInputElement).value))} onTouchEnd={(event) => void saveInstanceMinimum(Number((event.target as HTMLInputElement).value))} />
                          <div className="memory-row memory-row-max"><label className="field-label">Maximum memory</label><strong>{selectedInstance.maxMemory} MB</strong></div>
                          <input className="range-input" type="range" min={Math.max(1024, selectedInstance.minMemory + 256)} max="16384" step="512" value={selectedInstance.maxMemory} onChange={(event) => {
                            const value = Number(event.target.value);
                            setInstances((current) => current.map((item) => item.id === selectedInstance.id ? { ...item, maxMemory: value } : item));
                          }} onMouseUp={(event) => void saveInstanceMemory(Number((event.target as HTMLInputElement).value))} onTouchEnd={(event) => void saveInstanceMemory(Number((event.target as HTMLInputElement).value))} />
                          <p className="field-hint">Memory is reserved for Minecraft when it starts.</p>
                          <label className="field-label instance-jvm-label">Additional JVM arguments</label>
                          <textarea className="detail-jvm-textarea" rows={2} value={instanceJvmDraft} onChange={(event) => setInstanceJvmDraft(event.target.value)} onBlur={() => void handleSaveInstanceJvm()} placeholder="-XX:+UseG1GC" />
                          <p className="field-hint">One JVM argument per line. This instance overrides the global default.</p>
                          <div className="detail-actions">
                            <button className="primary-button launch-detail" onClick={() => void handleLaunch(selectedInstance)} disabled={busyInstanceId !== null}>{busyInstanceId === selectedInstance.id ? <Loader2 className="spin" size={16} /> : <Play size={16} fill="currentColor" />} {selectedInstance.installed ? "Play now" : "Install & play"}</button>
                            <button className="secondary-button" onClick={() => void window.zentrix.openInstanceFolder(selectedInstance.id).catch((error) => notify(error.message, "error"))}><FolderOpen size={16} /> Open folder</button>
                          </div>
                        </>
                      ) : <div className="detail-placeholder"><Boxes size={25} /><strong>Select an instance</strong><span>Choose an instance to see its settings and actions.</span></div>}
                    </div>
                  </div>
                ) : <EmptyState onCreate={openCreateDialog} />}
              </section>
            )}

            {page === "settings" && (
              <section className="page-section">
                <div className="welcome-row compact"><div><div className="eyebrow"><span className="eyebrow-line" /> MAKE IT YOURS</div><h1>Settings</h1><p className="page-subtitle">Tune ZentrixPad to your computer and the way you play.</p></div></div>
                <div className="settings-layout">
                  <div className="settings-card">
                    <div className="settings-card-heading"><div className="settings-card-icon"><Sun size={18} /></div><div><h3>Appearance</h3><p>Choose the look that feels right.</p></div></div>
                    <div className="theme-choices">
                      <button className={settings.theme === "dark" ? "theme-choice chosen" : "theme-choice"} onClick={() => { setSettings((current) => ({ ...current, theme: "dark" })); applyTheme("dark"); }}><div className="theme-preview dark-preview"><div /><div /><div /></div><span>Dark mode</span>{settings.theme === "dark" && <Check size={15} />}</button>
                      <button className={settings.theme === "light" ? "theme-choice chosen" : "theme-choice"} onClick={() => { setSettings((current) => ({ ...current, theme: "light" })); applyTheme("light"); }}><div className="theme-preview light-preview"><div /><div /><div /></div><span>Light mode</span>{settings.theme === "light" && <Check size={15} />}</button>
                    </div>
                  </div>

                  <div className="settings-card">
                    <div className="settings-card-heading"><div className="settings-card-icon blue"><Cpu size={18} /></div><div><h3>Java & memory</h3><p>Global defaults for newly created instances.</p></div></div>
                    <label className="field-label">Java executable path</label>
                    <div className="path-field"><span>{settings.javaPath || "Automatically detect Java from PATH"}</span><button onClick={() => void chooseGlobalJava()}><FolderOpen size={15} /> Browse</button></div>
                    <div className="two-fields">
                      <div><label className="field-label">Minimum RAM (MB)</label><input className="number-input" type="number" min="512" max="16384" step="256" value={settings.minMemory} onChange={(event) => setSettings((current) => ({ ...current, minMemory: Number(event.target.value) }))} /></div>
                      <div><label className="field-label">Maximum RAM (MB)</label><input className="number-input" type="number" min="1024" max="32768" step="512" value={settings.maxMemory} onChange={(event) => setSettings((current) => ({ ...current, maxMemory: Number(event.target.value) }))} /></div>
                    </div>
                    <div className="field-hint">The maximum must be at least 256 MB above the minimum. Changes apply as defaults to new instances.</div>
                  </div>

                  <div className="settings-card">
                    <div className="settings-card-heading"><div className="settings-card-icon purple"><Terminal size={18} /></div><div><h3>Advanced JVM arguments</h3><p>Optional flags, one argument per line.</p></div></div>
                    <textarea className="jvm-textarea" rows={4} value={settings.extraJvmArgs} onChange={(event) => setSettings((current) => ({ ...current, extraJvmArgs: event.target.value }))} placeholder="-XX:+UseG1GC&#10;-XX:MaxGCPauseMillis=50" />
                    <div className="field-hint">Only use JVM options you understand. Invalid arguments can prevent the game from starting.</div>
                  </div>

                  <div className="settings-card account-settings">
                    <div className="settings-card-heading"><div className="settings-card-icon green"><UserRound size={18} /></div><div><h3>Local Account</h3><p>Create an offline player profile. No Microsoft login, email, or password.</p></div></div>
                    {account ? (
                      <div className="connected-account">
                        <div className="account-avatar"><UserRound size={18} /></div>
                        <div><strong>{account.name}</strong><span>Local profile · Offline UUID active</span></div>
                        <button className="secondary-button" onClick={() => void handleSignOut()}>Remove profile</button>
                      </div>
                    ) : (
                      <div className="local-account-form">
                        <div className="local-account-description"><strong>Choose your player name</strong><span>Use 3–16 letters, numbers, or underscores.</span></div>
                        <div className="local-account-controls">
                          <input
                            className="number-input"
                            type="text"
                            autoComplete="off"
                            maxLength={16}
                            value={localAccountName}
                            onChange={(event) => setLocalAccountName(event.target.value)}
                            onKeyDown={(event) => { if (event.key === "Enter") void handleCreateLocalAccount(); }}
                            placeholder="PlayerName"
                          />
                          <button className="secondary-button" disabled={localAccountBusy || !localAccountName.trim()} onClick={() => void handleCreateLocalAccount()}>
                            {localAccountBusy ? <Loader2 size={15} className="spin" /> : <Plus size={15} />}
                            Create Local Account
                          </button>
                        </div>
                      </div>
                    )}
                    <div className="field-hint local-account-note">Local profiles work in single-player and on servers configured for offline-mode. Servers requiring Microsoft authentication will not accept this profile.</div>
                  </div>

                  <div className="settings-footer"><span><ShieldCheck size={14} /> Your tokens are encrypted using Windows secure credential storage.</span><button className="primary-button" onClick={() => void handleSettingsSave()} disabled={settingsSaving}>{settingsSaving ? <Loader2 size={16} className="spin" /> : <Check size={16} />} Save settings</button></div>
                </div>
              </section>
            )}

            <footer className="app-footer"><span>ZENTRIXPAD <b>1.0.1</b></span><span>Independent community project · Not affiliated with Mojang or Microsoft</span><button onClick={() => void window.zentrix.openExternal("https://github.com/hiradFRJ/ZentrixPad")}>Help & feedback <ExternalLink size={12} /></button></footer>
          </div>
        </main>
      </div>

      {createOpen && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setCreateOpen(false); }}>
          <div className="create-modal">
            <div className="modal-heading"><div className="modal-icon"><Plus size={19} /></div><button className="icon-button" aria-label="Close" onClick={() => setCreateOpen(false)}><X size={18} /></button></div>
            <div className="eyebrow"><span className="eyebrow-line" /> NEW GAME PROFILE</div>
            <h2>Create an instance</h2><p>Give this world a name and choose the Minecraft version to install.</p>
            <label className="field-label">Instance name</label>
            <input className="modal-input" autoFocus maxLength={32} value={createName} onChange={(event) => setCreateName(event.target.value)} placeholder="My Minecraft world" />
            <div className="field-label version-label">Minecraft version</div>
            <div className="version-filter">
              <button className={versionFilter === "release" ? "chosen" : ""} onClick={() => setVersionFilter("release")}>Releases</button>
              <button className={versionFilter === "snapshot" ? "chosen" : ""} onClick={() => setVersionFilter("snapshot")}>Snapshots</button>
              <button className={versionFilter === "all" ? "chosen" : ""} onClick={() => setVersionFilter("all")}>All</button>
            </div>
            <div className="version-search"><Search size={15} /><input value={versionSearch} onChange={(event) => setVersionSearch(event.target.value)} placeholder="Search versions…" /></div>
            <div className="version-list">
              {filteredVersions.length > 0 ? filteredVersions.map((version) => (
                <button key={version.id} className={createVersion === version.id ? "version-option selected" : "version-option"} onClick={() => setCreateVersion(version.id)}>
                  <span className="version-option-icon"><Gamepad2 size={15} /></span><span><strong>{version.id}</strong><small>{version.type} · {formatDate(version.releaseTime)}</small></span>{createVersion === version.id && <Check size={16} />}
                </button>
              )) : <div className="version-none">No matching versions found.</div>}
            </div>
            <div className="modal-actions"><button className="secondary-button" onClick={() => setCreateOpen(false)}>Cancel</button><button className="primary-button" disabled={!createName.trim() || !createVersion} onClick={() => void handleCreateInstance()}>Create instance <ArrowRight size={15} /></button></div>
            <div className="modal-footnote"><ShieldCheck size={13} /> Version metadata is provided by Mojang's official manifest.</div>
          </div>
        </div>
      )}

      {toast && <div className={`toast toast-${toast.type}`}>{toast.type === "success" ? <CheckCircle2 size={17} /> : toast.type === "error" ? <AlertCircle size={17} /> : <CircleHelp size={17} />}<span>{toast.message}</span><button onClick={() => setToast(null)}><X size={14} /></button></div>}
    </div>
  );
}

function ProgressPanel({ progress, onCancel }: { progress: InstallProgress; onCancel: () => void }) {
  return (
    <div className="progress-panel">
      <div className="progress-icon"><Loader2 size={17} className="spin" /></div>
      <div className="progress-copy"><strong>{progress.message}</strong><span>{progress.phase.toUpperCase()} · ZentrixPad is preparing your game</span><div className="progress-track"><div style={{ width: `${progress.percent}%` }} /></div></div>
      <strong className="progress-percent">{progress.percent}%</strong>
      <button className="progress-cancel" onClick={onCancel}>{progress.phase === "started" ? "Stop game" : "Cancel"}</button>
    </div>
  );
}

function InstanceCard({
  instance,
  busy,
  onSelect,
  onLaunch
}: {
  instance: InstanceConfig;
  busy: boolean;
  onSelect: () => void;
  onLaunch: () => void;
}) {
  return (
    <div className="instance-card">
      <div className="instance-card-top"><div className="instance-cover"><div className="cover-grid" /><Gamepad2 size={27} /></div><span className={instance.installed ? "card-status ready-tag" : "card-status"}>{instance.installed ? "INSTALLED" : "NEW"}</span></div>
      <div className="instance-card-body"><div className="instance-card-kicker">MINECRAFT JAVA</div><h4>{instance.name}</h4><p>Version {instance.version} <span>·</span> {formatDate(instance.lastPlayedAt)}</p><div className="instance-card-actions"><button className="secondary-button" onClick={onSelect}>Manage <ChevronRight size={14} /></button><button className="play-button" onClick={onLaunch} disabled={busy}>{busy ? <Loader2 size={15} className="spin" /> : <Play size={15} fill="currentColor" />}{instance.installed ? "Play" : "Install"}</button></div></div>
    </div>
  );
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <div className="empty-state"><div className="empty-graphic"><Boxes size={29} /></div><h3>Nothing here. Yet.</h3><p>Create your first instance and ZentrixPad will keep its files and settings neatly organized.</p><button className="primary-button" onClick={onCreate}><Plus size={16} /> Create your first instance</button></div>
  );
}

export default App;
