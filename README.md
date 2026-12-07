# ZentrixPad

![ZentrixPad logo](docs/assets/zentrixpad-logo.svg)

**A modern Minecraft Java launcher with isolated profiles and a built-in Modrinth mod manager.**

ZentrixPad is an independent Windows desktop launcher built with Electron, React and the XMCL Minecraft core. It keeps Minecraft versions and game directories separate, offers Persian/English UI, and installs compatible mods from Modrinth.

> ZentrixPad is a community project. It is not affiliated with Mojang Studios, Microsoft, FabricMC, QuiltMC or Modrinth.

## 1.1.2 features

| Area | Included |
|---|---|
| Interface | Persian/English, RTL, Light/Dark themes, adjustable 80–125% zoom, first-run guide, animations |
| Profiles | Independent Minecraft instances with separate worlds, configs and mods folders |
| Minecraft versions | Official Mojang version manifest; newest stable release selected automatically |
| Mod loaders | Automatic stable-version installation for Fabric and Quilt |
| Mod Installer | Modrinth search filtered by Minecraft version and loader, sortable by relevance, downloads, newest and recently updated |
| Mod downloads | Downloads primary JARs and verifies SHA-1 before installation |
| Dependencies | Automatically installs required Modrinth dependencies |
| Mod management | List, remove and update managed mods |
| Auto version matching | Selects the newest compatible mod release and loader version |
| Local Account | Offline profiles with rename support and clear offline-mode limitations |
| Installer | Windows x64 NSIS installer with a generated 256×256 ZentrixPad icon |

## Download

The download-page source is [docs/index.html](docs/index.html). It automatically lists successful, unexpired Windows build artifacts from GitHub Actions. Each version links directly to its matching artifact download page.

To publish with GitHub Pages, open **Settings → Pages**, choose **GitHub Actions** as the source, then run the **Deploy ZentrixPad download page** workflow. For private repositories, Pages availability and visibility depend on the repository plan and settings. This project does not change repository visibility.

A Windows release is published when a version tag is pushed:

    git tag v1.1.2
    git push origin v1.1.2

## Mod Installer

1. Create a Minecraft instance and open **Mods**.
2. Choose **Fabric** or **Quilt**. The compatible stable loader version is selected automatically.
3. Search Modrinth. Results are filtered by the instance's Minecraft version and loader.
4. Choose **Install**. ZentrixPad chooses the newest compatible mod build and installs required dependencies.
5. Manage installed mods or select **Update all**.

### Compatibility

The integrated loader installer supports **Fabric** and **Quilt** in 1.1.2. Forge and NeoForge profiles are not implemented in this release. Do not mix mods built for different loaders. Some Fabric mods also require Fabric API or other dependencies; required Modrinth dependencies are installed when declared by the project.

Modrinth metadata is retrieved through its public API. Files are downloaded from HTTPS Modrinth CDN URLs and verified against the supplied SHA-1 hash.

## Local Account behavior

A Local Account is an offline Minecraft player profile name. ZentrixPad validates 3–16 characters containing letters, numbers or underscores and generates Java's offline UUID for OfflinePlayer:<name>.

Local Accounts are intended for single-player and servers explicitly configured for offline-mode. They do not authenticate with Microsoft or Mojang and cannot access multiplayer servers that require an authenticated Minecraft session.

Changing a local account name changes its offline UUID. ZentrixPad now copies matching playerdata, statistics and advancements files to the new UUID in each instance world. Original files are intentionally kept as a recoverable backup; existing destination files are never overwritten.

## Requirements

- Windows 10/11 x64 for the packaged build.
- A Java runtime compatible with the selected Minecraft version and loader.
- Internet access for version metadata, loader installation and Modrinth downloads.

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

The installer is written to release/. The Windows `.ico` is generated from the launcher mark by `scripts/build-icon.mjs` before packaging.

## Architecture

- Electron main process: file access, IPC validation, Minecraft installation, Fabric/Quilt profiles and Modrinth downloads.
- Preload: typed API bridge exposed with contextBridge.
- Renderer: React + TypeScript + Vite, without Node integration.
- Minecraft: @xmcl/core and @xmcl/installer.
- Mod catalogue: Modrinth public API.
- Vanilla metadata: Mojang's official version manifest.

## License

MIT. See [LICENSE](LICENSE).
