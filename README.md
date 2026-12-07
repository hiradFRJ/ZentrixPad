# ZentrixPad

**A clean, modern Minecraft Java Edition launcher for Windows.**

ZentrixPad is an independent Electron launcher with isolated instances, Mojang's official version catalog, Vanilla installation, Local Accounts and per-instance Java and memory settings.

> ZentrixPad is a community project. It is not affiliated with, endorsed by, or sponsored by Mojang Studios or Microsoft.

## 1.0.2

| Area | Included in 1.0.2 |
|---|---|
| Interface | Responsive UI, Persian/English with RTL, improved Light/Dark themes, adjustable 80–125% zoom, animations and a first-run tutorial |
| Version catalog | Mojang's official manifest: releases, snapshots, old beta and old alpha |
| Instances | Create, select, rename, delete, open folder, independent game data |
| Installation | Vanilla client, libraries and assets |
| Launch | XMCL launch core, Java executable selection and version compatibility check |
| Accounts | Local Account profiles, offline UUID generation, no Microsoft login or credentials |
| Memory | Per-instance minimum/maximum RAM and global defaults |
| JVM | Optional extra JVM arguments |
| Progress | Install stages, cancel installation and stop a launched game |
| Security | Isolated renderer, typed preload API, no password or OAuth-token storage |
| Distribution | Windows x64 NSIS installer (.exe) |

### Local Account behavior

A Local Account is an offline Minecraft player profile name. ZentrixPad validates a 3–16 character name, creates the standard Java offline UUID for `OfflinePlayer:<name>`, and launches the game using XMCL's legacy/offline profile mode.

Local Accounts are intended for single-player and servers explicitly configured for offline-mode. They do not authenticate with Microsoft or Mojang and cannot access multiplayer servers that require an authenticated Microsoft/Minecraft session. The account name is not proof of game ownership.

Forge, NeoForge, Fabric, Quilt, OptiFine, Modrinth/CurseForge modpacks, skin/cape management and Java runtime auto-download are not included in 1.0.2. Java must be installed separately.

## Requirements

- Windows 10/11 x64 for the packaged build.
- Node.js 24 or newer for development.
- A Java runtime compatible with the selected Minecraft version.

## Development

```bash
git clone https://github.com/hiradFRJ/ZentrixPad.git
cd ZentrixPad
npm install
npm run dev
```

Quality and packaging commands:

```bash
npm run typecheck
npm run build
npm run dist:win
```

The installer is written to the `release/` directory.

## Windows EXE via GitHub Actions

The workflow at `.github/workflows/build-windows.yml` runs on pushes to `main`, version tags (`v*`) and manual dispatch.

- Build output: `ZentrixPad-1.0.2-Setup-x64.exe`
- Build artifact: the `ZentrixPad-Windows-Installer` Actions artifact.
- The build uses `--publish never` so packaging does not require a separate `GH_TOKEN`.
- To publish a GitHub Release, push a tag such as `v1.0.2`.

```bash
git tag v1.0.2
git push origin v1.0.2
```

## Data locations

The launcher stores the Local Account, settings, instances, version-manifest cache and shared Minecraft libraries under Electron's per-user `userData` directory, inside `launcher-data/`. Each instance has its own game directory, including `saves`, `mods`, `config`, `resourcepacks`, `shaderpacks` and screenshots. Shared libraries and asset objects are stored once to avoid duplicate downloads.

## Architecture

- Electron main process: file access, IPC validation, installation, Local Account profile and process launching.
- Preload: small typed bridge exposed with `contextBridge`.
- Renderer: React + TypeScript + Vite, with no Node integration.
- Minecraft: `@xmcl/core` and `@xmcl/installer`.
- Official version metadata: Mojang's version manifest.

## Launcher comparison

ZentrixPad's first release deliberately targets the core launcher workflow rather than claiming feature parity with mature launchers:

| Capability | ZentrixPad 1.0.2 | PhoenixLauncher | TLauncher |
|---|---|---|---|
| Independent instances | Yes | Yes | Yes |
| Light/Dark desktop UI | Yes | Yes | Yes |
| Official version catalog | Yes | Supported versions | Releases and snapshots |
| Vanilla install and launch | Yes | Yes | Yes |
| Local/offline profile | Yes | Varies by release | Varies by release |
| Built-in mod loader / modpack ecosystem | Not in 1.0.2 | Broader integration | Launcher-specific support |
| Per-instance memory / Java | Yes | Yes | Yes |

The comparison is intentionally high-level; availability varies by launcher release. ZentrixPad does not copy their branding or claim compatibility with their account systems.

## License

MIT. See [LICENSE](LICENSE).
