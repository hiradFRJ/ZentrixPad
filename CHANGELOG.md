# ZentrixPad 1.2.0

## Added
- Multi-account manager for multiple offline Local Account profiles.
- Account switching, profile removal and safe Local Account renaming.
- Fabric, Quilt, Forge and NeoForge loader installation.
- Local Modrinth `.mrpack` import with client overrides and archive/path validation.
- Distinct entrance and hover animations, including reduced-motion support.
- Persian documentation updates across the guide pages.

## Improved
- Preserve account selection when adding and renaming Local profiles.
- Copy player data, statistics and advancements to the new offline UUID when renaming; keep original files as recoverable backups.
- Keep Local Account data in a token-free local database.
- Migrate previous saved account names to Local Accounts and discard old online credential fields.
- Verify Modrinth pack paths, archive entries, file sizes, CRC and declared SHA hashes before applying files.

## Authentication
- Removed Microsoft OAuth and device-code sign-in.
- ZentrixPad now uses Local Accounts only. These profiles are designed for single-player and servers configured for offline-mode; authenticated online-mode servers require an official Minecraft session.
