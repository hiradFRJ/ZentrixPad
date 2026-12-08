<p align="center">
  <img src="docs/assets/minecraft/grass-block.svg" width="112" alt="ZentrixPad logo">
</p>

<h1 align="center">ZentrixPad</h1>
<p align="center"><strong>Your worlds. Built block by block.</strong><br>A pixel-art Windows launcher for Minecraft Java Edition.</p>
<p align="center">
  <a href="https://hiradfrj.github.io/ZentrixPad/">Website</a> ·
  <a href="https://hiradfrj.github.io/ZentrixPad/guide/">Documentation</a> ·
  <a href="https://github.com/hiradFRJ/ZentrixPad/actions/workflows/build-windows.yml">Builds</a> ·
  <a href="https://github.com/hiradFRJ/ZentrixPad/issues">Issues</a>
</p>

ZentrixPad is an independent Windows desktop launcher built with Electron, React, TypeScript and the XMCL Minecraft core. It organizes separate Minecraft Java instances, supports Fabric, Quilt, Forge and NeoForge, imports Modrinth modpacks, and manages multiple offline Local Account profiles.

> ZentrixPad is an independent community project. It is not affiliated with Mojang Studios, Microsoft, FabricMC, QuiltMC or Modrinth.

## ZentrixPad 2.0.0 · Overworld Edition

Version 2.0.0 brings the Minecraft world directly into the Electron app: a block-built interface, grass-and-dirt surfaces, a pixel-art Overworld scene, an item-inspired navigation system, and a matching Windows application icon. The redesigned renderer keeps the existing instance, Local Account, loader, mod and modpack workflows intact.

## Features

| Area | Included |
|---|---|
| Interface | English and Persian UI, RTL layout, Minecraft-inspired Light/Dark themes, adjustable interface zoom and reduced-motion support |
| Instances | Independent game directories with separate saves, mods, configs, resource packs and shader packs |
| Version catalogue | Mojang's official version manifest with release, snapshot and older version entries |
| Mod loaders | Compatible installation for Fabric, Quilt, Forge and NeoForge |
| Mod discovery | Modrinth search filtered for the selected Minecraft version and loader |
| Modpacks | Import local Modrinth `.mrpack` archives with manifest validation and client overrides |
| Search sorting | Relevance, downloads, newest and recently updated |
| Mod installation | Selects a compatible version and installs required declared dependencies |
| Integrity | Verifies downloaded Modrinth files against published hashes |
| Mod management | List managed mods, remove them and update all managed mods |
| Accounts | Multiple offline Local Accounts, account switching, rename and local-world player-data migration |
| Settings | Java executable, memory defaults, extra JVM arguments, language, theme and zoom |
| Diagnostics | Launch error details are written to the launcher log |

## Download

Open the [ZentrixPad website](https://hiradfrj.github.io/ZentrixPad/) and choose a successful, unexpired Windows x64 artifact. Each download entry opens the corresponding GitHub Actions artifact page. Download the ZIP, extract it, then run the included setup executable.

GitHub Actions artifacts are retained for 30 days and may expire. The website lists only artifacts that are still available.

## Documentation

The versioned user guide is published at **[hiradfrj.github.io/ZentrixPad/guide](https://hiradfrj.github.io/ZentrixPad/guide/)**. It is maintained as regular HTML pages in `docs/guide/` with shared CSS and JavaScript assets. The Pages workflow validates and deploys these files directly; no archive extraction is required.

The guide includes dedicated pages for [getting started](https://hiradfrj.github.io/ZentrixPad/guide/getting-started.html), [Local Accounts](https://hiradfrj.github.io/ZentrixPad/guide/accounts.html), [loaders and mods](https://hiradfrj.github.io/ZentrixPad/guide/loaders.html), [Modrinth modpacks](https://hiradfrj.github.io/ZentrixPad/guide/modpacks.html), and [troubleshooting](https://hiradfrj.github.io/ZentrixPad/guide/troubleshooting.html).

## Mod Installer

1. Create a Minecraft instance and open **Mods**.
2. Install **Fabric**, **Quilt**, **Forge** or **NeoForge** for that instance.
3. Search Modrinth. Results are filtered for the instance's Minecraft version and loader.
4. Sort by relevance, downloads, newest or recently updated.
5. Install a result. Required dependencies declared by Modrinth are resolved automatically.
6. Manage installed mods, remove them or use **Update all**.

### Modpack import

Choose **Import Modrinth modpack** and select a local `.mrpack` file. ZentrixPad validates the pack manifest and archive paths, downloads compatible client files, verifies declared hashes, and applies supported overrides to a new instance. Server-only and unsupported optional entries are skipped.

### Compatibility notes

- The integrated mod-loader installer supports **Fabric**, **Quilt**, **Forge** and **NeoForge**.
- Modrinth `.mrpack` files can be imported from a local file.
- Mods must match the instance's Minecraft version and loader.
- Only dependencies declared as required by Modrinth are installed automatically.
- Hash verification checks file integrity against the hash supplied by Modrinth; it is not a malware scan.

## Local Accounts

ZentrixPad uses **Local Accounts only**. Microsoft OAuth, Microsoft device-code sign-in, and online account-token storage are not part of the launcher.

A Local Account is an offline Minecraft player profile. Names must contain 3–16 letters, numbers or underscores. The launcher generates Java's offline UUID for `OfflinePlayer:` followed by the selected player name. You can create multiple profiles, switch the active profile, rename a profile, or remove it.

Local Accounts are intended for single-player and servers explicitly configured for offline-mode. Servers that require an authenticated Minecraft session will not accept these offline profiles.

Renaming a Local Account changes its offline UUID. ZentrixPad copies matching playerdata, statistics and advancements files to the new UUID in each instance world. Original files are retained as recoverable backups, and existing destination files are not overwritten.

When upgrading from a previous build, saved account names are migrated to Local Accounts. Previous Microsoft token fields are discarded; the migrated profiles use offline UUIDs and do not retain online sign-in sessions.

## Requirements

- Windows 10/11 x64 for the packaged installer.
- A Java runtime compatible with the selected Minecraft version.
- Internet access for Mojang metadata and game files, loader metadata and Modrinth search/downloads.

## Troubleshooting

### Minecraft downloads fail or time out

Check that your connection can reach Mojang's metadata, resources.download.minecraft.net and libraries.minecraft.net. Incomplete downloads fail integrity checks and must be fetched again.

### Loader metadata request fails

The launcher reports the loader, request stage, endpoint path and HTTP response when a metadata API rejects a request. Include the complete error text when reporting the issue.

### Find the launcher log

On Windows, open Run (Win + R) and enter:

    %APPDATA%\zentrixpad\launcher-data\logs\launcher.log

Attach the relevant launch error block when opening a GitHub issue. Remove personal information from logs before sharing them publicly.

## Development

    git clone https://github.com/hiradFRJ/ZentrixPad.git
    cd ZentrixPad
    npm install
    npm run dev

Quality and packaging commands:

    npm run typecheck
    npm run build
    npm run build:icon
    npm run build:installer-assets
    npm run dist:win

The Windows installer is written to `release/`. The branded 256×256 `.ico` is generated by `scripts/build-icon.mjs`. The NSIS wizard artwork is generated by `scripts/build-installer-assets.mjs`: it writes editable SVG source files to `assets/installer/` and matching 24-bit BMP images to `build/` before packaging. The header is 150×57 pixels and each wizard sidebar is 164×314 pixels.

## Architecture

- **Electron main process:** filesystem access, validated IPC handlers, Minecraft installation, loader profiles, Local Account storage and modpack import.
- **Preload:** typed API bridge exposed through Electron contextBridge.
- **Renderer:** React, TypeScript, Vite and Lucide icons; Node integration is disabled.
- **Minecraft:** @xmcl/core and @xmcl/installer.
- **Mod catalogue:** Modrinth public API.
- **Vanilla metadata:** Mojang's official version manifest.
- **Modpack format:** Modrinth `.mrpack` format version 1 with path validation, trusted HTTPS hosts and declared hash checks.

## License

MIT. See LICENSE.
