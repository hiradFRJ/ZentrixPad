# ZentrixPad NSIS artwork

Run `npm run build:installer-assets` to generate three editable SVG sources in this directory: `installerHeader.svg` (150×57), `installerSidebar.svg` (164×314) and `uninstallerSidebar.svg` (164×314). The images use custom pixel-glyph text and an Overworld scene. The same generator writes matching 24-bit, non-alpha BMP files into `build/` for the assisted NSIS wizard. The SVGs remain the scalable source artwork; no third-party rasterizer or extra npm dependency is required.
