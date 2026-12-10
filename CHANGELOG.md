# ZentrixPad 2.0.1

## Fixed
- Prevented concurrent account-database migrations during application bootstrap, avoiding competing writes to `accounts.json`.
- Added bounded retries for transient Windows file-lock errors (`EPERM`, `EACCES`, and `EBUSY`) during atomic JSON replacement.
- Cleaned up temporary JSON files after unsuccessful writes while preserving the previous saved file.

## Compatibility
- Preserved existing Local Accounts and the current account database format.
- No account data is deleted as part of this fix.

---

# ZentrixPad 2.0.0

## Minecraft · Overworld Edition
- Rebuilt the Electron renderer around the same Minecraft-inspired visual identity as the ZentrixPad website.
- Added pixel-art grass, dirt, stone, diamond, crafting table, chest, furnace, Creeper, Enderman, Nether Portal, Redstone and End Crystal visuals.
- Reworked the title bar, brand mark, sidebar, navigation, hero panel, instance cards, status badges, settings, mod browser, loaders, progress panel and dialogs with block-inspired surfaces and pixel borders.
- Added a custom Overworld scene to the launcher home screen and an item-inspired navigation system.
- Replaced the Windows executable icon generator with a pixel-art grass block icon.
- Added custom Minecraft-themed NSIS installer and uninstaller artwork with pixel-font labels: Overworld sidebar scenes, branded wizard header, version text and a dedicated uninstall message.
- Added a deterministic SVG-to-24-bit-BMP asset generator so the editable SVG artwork is retained while NSIS receives its required bitmap format.
- Preserved English/Persian UI, RTL layout, Light/Dark preference, interface zoom and reduced-motion support.

## Version
- Bumped the Electron application version to 2.0.0.
- Updated the renderer version labels, window title, README and build artifact versioning.

## Compatibility
- Retained Minecraft instance creation, installation and launch flows.
- Retained Local Account management, player-data migration, Fabric/Quilt/Forge/NeoForge loaders, Modrinth mod search, mod installation and .mrpack import.
- No changes to the main-process, preload IPC contracts or local account storage format.

---

# ZentrixPad 1.2.0

## Added
- Multi-account manager for multiple offline Local Account profiles.
- Account switching, profile removal and safe Local Account renaming.
- Fabric, Quilt, Forge and NeoForge loader installation.
- Local Modrinth `.mrpack` import with client overrides and archive/path validation.
- Distinct entrance and hover animations, including reduced-motion support.

## Improved
- Preserve account selection when adding and renaming Local profiles.
- Copy player data, statistics and advancements to the new offline UUID when renaming; keep original files as recoverable backups.
- Keep Local Account data in a token-free local database.
- Migrate previous saved account names to Local Accounts and discard old online credential fields.
- Verify Modrinth pack paths, archive entries, file sizes, CRC and declared SHA hashes before applying files.

## Authentication
- Removed Microsoft OAuth and device-code sign-in.
- ZentrixPad now uses Local Accounts only. These profiles are designed for single-player and servers configured for offline-mode; authenticated online-mode servers require an official Minecraft session.
