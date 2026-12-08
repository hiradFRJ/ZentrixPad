<p align="center">
  <img src="docs/assets/zentrixpad-logo.svg" width="112" alt="ZentrixPad logo">
</p>

<h1 align="center">ZentrixPad</h1>
<p align="center"><strong>Your worlds. In perfect orbit.</strong><br>A modern Windows launcher for Minecraft Java Edition.</p>
<p align="center">
  <a href="https://hiradfrj.github.io/ZentrixPad/">Website</a> ·
  <a href="https://hiradfrj.github.io/ZentrixPad/guide/">Documentation</a> ·
  <a href="https://github.com/hiradFRJ/ZentrixPad/actions/workflows/build-windows.yml">Builds</a> ·
  <a href="https://github.com/hiradFRJ/ZentrixPad/issues">Issues</a>
</p>

ZentrixPad is an independent Windows desktop launcher built with Electron, React, TypeScript and the XMCL Minecraft core. It helps organize separate Minecraft Java setups, install Fabric or Quilt, and manage compatible mods from Modrinth.

> ZentrixPad is an independent community project. It is not affiliated with Mojang Studios, Microsoft, FabricMC, QuiltMC or Modrinth.

## Features

| Area | Included |
|---|---|
| Interface | English and Persian UI, RTL layout, Light/Dark themes, adjustable interface zoom |
| Instances | Independent Minecraft game directories with separate saves, mods, configs, resource packs and shader packs |
| Version catalogue | Mojang's official version manifest with release, snapshot and older version entries |
| Mod loaders | Automatic compatible stable-loader selection and installation for Fabric and Quilt |
| Mod discovery | Modrinth search filtered for the selected Minecraft version and loader |
| Search sorting | Relevance, downloads, newest and recently updated |
| Mod installation | Selects a compatible version and installs required declared dependencies |
| Integrity | Verifies downloaded Modrinth mod files against the published SHA-1 hash |
| Mod management | List managed mods, remove them and update all managed mods |
| Local Account | Offline profile creation, rename and local-world player-data migration |
| Settings | Java executable, memory defaults, extra JVM arguments, language, theme and zoom |
| Diagnostics | Launch error details are written to the launcher log |

## Download

Open the [ZentrixPad website](https://hiradfrj.github.io/ZentrixPad/) and choose a successful, unexpired Windows x64 artifact. Each download entry opens the corresponding GitHub Actions artifact page. Download the ZIP, extract it, then run the included setup executable.

GitHub Actions artifacts are currently retained for 30 days and may expire. The website lists only artifacts that are still available.

## Documentation

The user guide is published at **[hiradfrj.github.io/ZentrixPad/guide](https://hiradfrj.github.io/ZentrixPad/guide/)** and covers installation, instances, Local Accounts, Fabric/Quilt, Modrinth, settings and troubleshooting.

The multi-page documentation source bundle is stored at `.github/doc-source/zentrixpad-guide.tar.xz`. The GitHub Pages workflow extracts it into `docs/guide/` before deployment, so the website serves normal HTML pages and shared CSS/JavaScript assets.

## Mod Installer

1. Create a Minecraft instance and open **Mods**.
2. Install **Fabric** or **Quilt** for that instance.
3. Search Modrinth. Results are filtered by the instance's Minecraft version and loader.
4. Sort by relevance, downloads, newest or recently updated.
5. Install a result. Required dependencies declared by Modrinth are resolved automatically.
6. Manage installed mods, remove them or use **Update all**.

### Compatibility notes

- The integrated mod-loader installer supports **Fabric** and **Quilt**.
- Forge and NeoForge are not currently supported.
- Direct Modrinth .mrpack import is not currently supported.
- Mods must match the instance's Minecraft version and loader.
- Only dependencies declared as required by Modrinth are installed automatically.
- SHA-1 verification checks file integrity against the hash supplied by Modrinth; it is not a malware scan.

## Local Account behavior

A Local Account is an offline Minecraft player profile. Names must contain 3–16 letters, numbers or underscores. The launcher generates Java's offline UUID for OfflinePlayer followed by the selected player name.

Local Accounts do not authenticate with Microsoft or Mojang. They are intended for single-player and servers explicitly configured for offline-mode; servers requiring an authenticated Minecraft session will not accept them.

Renaming a Local Account changes its offline UUID. ZentrixPad copies matching playerdata, statistics and advancements files to the new UUID in each instance world. Original files are retained as recoverable backups, and existing destination files are not overwritten.

## Requirements

- Windows 10/11 x64 for the packaged installer.
- A Java runtime compatible with the selected Minecraft version.
- Internet access for Mojang metadata and game files, Fabric/Quilt metadata, and Modrinth search and downloads.

## Troubleshooting

### Minecraft downloads fail or time out

Check that your connection can reach Mojang's metadata, resources.download.minecraft.net and libraries.minecraft.net. Incomplete downloads fail integrity checks and must be fetched again.

### Fabric or Quilt metadata request fails

The launcher reports the loader, request stage, endpoint path and HTTP response when the metadata API rejects a request. Include the complete error text when reporting an issue.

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
    npm run dist:win

The Windows installer is written to release/. The branded 256×256 .ico is generated by scripts/build-icon.mjs before packaging.

## Architecture

- **Electron main process:** filesystem access, validated IPC handlers, Minecraft installation, Fabric/Quilt profiles and Modrinth downloads.
- **Preload:** typed API bridge exposed through Electron contextBridge.
- **Renderer:** React, TypeScript, Vite and Lucide icons; Node integration is disabled.
- **Minecraft:** @xmcl/core and @xmcl/installer.
- **Mod catalogue:** Modrinth public API.
- **Vanilla metadata:** Mojang's official version manifest.

## License

MIT. See LICENSE.
