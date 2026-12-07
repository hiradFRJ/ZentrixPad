# ZentrixPad

**A clean, modern Minecraft Java Edition launcher for Windows.**

ZentrixPad is an independent Electron launcher with isolated instances, Mojang's official version catalog, Vanilla installation, Microsoft account sign-in, and per-instance Java and memory settings.

> ZentrixPad is a community project. It is not affiliated with, endorsed by, or sponsored by Mojang Studios or Microsoft.

## 1.0.0

| Area | Included in 1.0.0 |
|---|---|
| Interface | Responsive desktop UI, Light and Dark themes |
| Version catalog | Mojang's official manifest: releases, snapshots, old beta and old alpha |
| Instances | Create, select, rename, delete, open folder, independent game data |
| Installation | Vanilla client, libraries and assets with checksum validation |
| Launch | XMCL launch core, Java executable selection and version compatibility check |
| Memory | Per-instance minimum/maximum RAM and global defaults |
| JVM | Optional extra JVM arguments |
| Progress | Install stages, cancel installation and stop a launched game |
| Account | Microsoft device-code sign-in, Xbox authentication and Minecraft entitlement/profile checks |
| Security | Isolated renderer, typed preload API, encrypted local access-token storage |
| Distribution | Windows x64 NSIS installer (.exe) |

### Current 1.0.0 boundaries

This release focuses on a reliable Vanilla installation and launch path. Forge, NeoForge, Fabric, Quilt, OptiFine, Modrinth/CurseForge modpacks, skin/cape management, Java runtime auto-download and automatic session refresh are not included in 1.0.0. Java must be installed separately, and an expired Minecraft session requires signing in again.

## Requirements

- Windows 10/11 x64 for the packaged build.
- Node.js 24 or newer for development.
- A Java runtime compatible with the selected Minecraft version.
- A Microsoft account that owns Minecraft: Java Edition.
- A Microsoft Entra public-client application configured for the Xbox Live sign-in scope to enable account sign-in.

## Development

```bash
git clone https://github.com/hiradFRJ/ZentrixPad.git
cd ZentrixPad
npm install
```

Create a local environment file:

```powershell
Copy-Item .env.example .env.local
```

Set MICROSOFT_CLIENT_ID in .env.local, then start the app:

```bash
npm run dev
```

Quality and packaging commands:

```bash
npm run typecheck
npm run build
npm run dist:win
```

The installer is written to the release/ directory.

## Microsoft sign-in setup

1. Register a public-client/desktop application in Microsoft Entra.
2. Configure the application to use the device-code flow.
3. Add the delegated XboxLive.signin permission required by the Xbox authentication flow.
4. Copy the application (client) ID into .env.local as MICROSOFT_CLIENT_ID.
5. Restart the development app.

No Microsoft client secret is embedded or requested. During sign-in the launcher opens Microsoft's device-code page. The access token is stored using Electron safeStorage; the renderer never receives the raw token. ZentrixPad then checks the Minecraft Store entitlements and the Minecraft profile before enabling launch.

For a packaged build from GitHub Actions, add a repository Actions secret named MICROSOFT_CLIENT_ID. Without it, the app still builds and can be explored, but Microsoft sign-in remains disabled.

## Windows EXE via GitHub Actions

The workflow at .github/workflows/build-windows.yml runs on pushes to main, version tags (v*) and manual dispatch.

- Build output: ZentrixPad-1.0.0-Setup-x64.exe
- Build artifact: the ZentrixPad-Windows-Installer Actions artifact.
- To publish a GitHub Release, push a tag such as v1.0.0.

```bash
git tag v1.0.0
git push origin v1.0.0
```

## Data locations

The launcher stores its settings, instances, version-manifest cache and shared Minecraft libraries under Electron's per-user userData directory, inside launcher-data/. Each instance has its own game directory, including saves, mods, config, resourcepacks, shaderpacks and screenshots. Shared libraries and asset objects are stored once to avoid duplicate downloads.

## Architecture

- Electron main process: file access, IPC validation, installation, account flow and process launching.
- Preload: small typed bridge exposed with contextBridge.
- Renderer: React + TypeScript + Vite, with no Node integration.
- Minecraft: @xmcl/core, @xmcl/installer and @xmcl/user.
- Official version metadata: Mojang's version manifest.

## Launcher comparison

ZentrixPad's first release deliberately targets the core launcher workflow rather than claiming feature parity with mature launchers:

| Capability | ZentrixPad 1.0.0 | PhoenixLauncher | TLauncher |
|---|---|---|---|
| Independent instances | Yes | Yes | Version/profile workflows |
| Light/Dark desktop UI | Yes | Launcher UI | Launcher UI |
| Official version catalog | Yes | Supported versions | Releases and snapshots |
| Vanilla install and launch | Yes | Yes | Yes |
| Built-in mod loader / modpack ecosystem | Not in 1.0.0 | Broader integration | Launcher-specific support |
| Per-instance memory / Java | Yes | Launcher settings | Launcher settings |

The comparison is intentionally high-level; availability varies by launcher release. ZentrixPad does not copy their branding or claim compatibility with their account systems.

## License

MIT. See LICENSE.
