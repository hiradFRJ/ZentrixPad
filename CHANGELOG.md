# ZentrixPad 1.2.0

## Added
- Multi-account manager with multiple Local profiles and Microsoft accounts.
- Microsoft Device Code sign-in, Minecraft Java profile verification, secure refresh-token storage and token renewal.
- Forge and NeoForge installation alongside Fabric and Quilt.
- Local Modrinth `.mrpack` import with client overrides and integrity checks.
- Distinct entrance and hover animations, including reduced-motion support.
- Persian documentation updates across all eight guide pages.

## Improved
- Preserve account selection when adding and renaming Local profiles.
- Verify Modrinth pack paths, archive entries, file sizes, CRC, SHA-1 and SHA-512 before applying files.
- Keep the original account/world player data as a backup when renaming offline profiles.

## Configuration
- Microsoft sign-in requires a Microsoft Entra public-client Application ID with Device Code Flow enabled.
- Set `MICROSOFT_CLIENT_ID` in a local `.env` file or as a GitHub Actions repository secret.
