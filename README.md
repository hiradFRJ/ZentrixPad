# ZentrixPad

A modern Minecraft Java Edition launcher built with Electron, React and TypeScript.

> Independent community launcher. Not affiliated with Mojang Studios or Microsoft.

## Version

Stable target: 1.0.0

## Features

- Light and dark themes
- Isolated Minecraft instances
- Official Mojang version manifest
- Vanilla installation and launch through XMCL
- Microsoft account authentication integration points
- Per-instance Java, memory and JVM options
- Windows NSIS installer through GitHub Actions

## Development

```bash
npm install
npm run dev
npm run build
npm run dist:win
```

## Authentication setup

Set MICROSOFT_CLIENT_ID in the build environment to the public client ID for your Microsoft Entra application. The launcher never asks users to enter their Microsoft password inside ZentrixPad.

## Legal

Minecraft is a trademark of Mojang Synergies AB. ZentrixPad is an independent third-party project and is not approved by or associated with Mojang or Microsoft. Users must own Minecraft Java Edition and comply with the applicable terms.
