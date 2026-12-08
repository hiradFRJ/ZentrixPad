import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const output = join(root, "build", "icon.ico");
const SIZE = 256;
const SCALE = 3;
const S = SIZE * SCALE;
const pixels = new Uint8Array(S * S * 4);

function setPixel(x, y, color) {
  if (x < 0 || y < 0 || x >= S || y >= S) return;
  const offset = (y * S + x) * 4;
  pixels[offset] = color[0]; pixels[offset + 1] = color[1];
  pixels[offset + 2] = color[2]; pixels[offset + 3] = color[3] ?? 255;
}

function insidePolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i], [xj, yj] = points[j];
    if (((yi > y) !== (yj > y)) && x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-9) + xi) inside = !inside;
  }
  return inside;
}

function polygon(points, colorAt) {
  const minX = Math.max(0, Math.floor(Math.min(...points.map(p => p[0]))));
  const maxX = Math.min(S - 1, Math.ceil(Math.max(...points.map(p => p[0]))));
  const minY = Math.max(0, Math.floor(Math.min(...points.map(p => p[1]))));
  const maxY = Math.min(S - 1, Math.ceil(Math.max(...points.map(p => p[1]))));
  for (let y = minY; y <= maxY; y++) for (let x = minX; x <= maxX; x++) {
    if (insidePolygon(x + .5, y + .5, points)) setPixel(x, y, typeof colorAt === "function" ? colorAt(x, y) : colorAt);
  }
}

// Paint a Minecraft-inspired isometric grass block with crisp pixel edges.
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) setPixel(x, y, [0, 0, 0, 0]);
const px = value => value * SCALE;
const poly = (points, color) => polygon(points.map(([x, y]) => [px(x), px(y)]), color);
const rect = (x, y, width, height, color) => {
  for (let yy = px(y); yy < px(y + height); yy++) {
    for (let xx = px(x); xx < px(x + width); xx++) setPixel(xx, yy, color);
  }
};
poly([[30,80],[128,24],[226,80],[226,184],[128,238],[30,184]], [17,27,15,255]);
poly([[36,82],[128,135],[128,228],[36,175]], [119,78,43,255]);
poly([[128,135],[220,82],[220,175],[128,228]], [91,59,34,255]);
poly([[36,82],[128,30],[220,82],[128,136]], [104,164,54,255]);
poly([[42,83],[128,35],[214,83],[128,131]], [128,190,69,255]);
poly([[36,82],[128,132],[128,151],[36,101]], [77,128,40,255]);
poly([[128,132],[220,82],[220,101],[128,151]], [63,107,35,255]);
rect(68,74,16,7,[150,207,82,255]);rect(91,61,12,6,[158,213,91,255]);
rect(151,59,18,7,[91,149,47,255]);rect(177,75,13,6,[151,205,80,255]);
rect(117,92,12,6,[79,139,47,255]);
poly([[47,113],[62,121],[62,131],[47,123]], [157,110,62,255]);
poly([[84,144],[99,152],[99,164],[84,156]], [88,53,31,255]);
poly([[48,157],[63,165],[63,175],[48,167]], [83,52,31,255]);
poly([[76,177],[89,184],[89,195],[76,188]], [160,111,63,255]);
poly([[153,159],[168,151],[168,163],[153,171]], [159,109,60,255]);
poly([[183,140],[198,132],[198,144],[183,152]], [49,38,27,255]);
poly([[146,190],[160,182],[160,194],[146,202]], [137,88,47,255]);
poly([[36,82],[128,132],[128,136],[36,86]], [41,79,31,255]);
poly([[128,132],[220,82],[220,87],[128,137]], [42,80,32,255]);
poly([[41,81],[128,34],[128,39],[45,84]], [174,222,106,255]);
poly([[128,34],[214,81],[210,85],[128,39]], [157,213,87,255]);

// Downsample 3×3 for smooth, anti-aliased edges.
const rgba = Buffer.alloc(SIZE * SIZE * 4);
for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
  const sums = [0,0,0,0];
  for (let sy = 0; sy < SCALE; sy++) for (let sx = 0; sx < SCALE; sx++) {
    const source = (((y * SCALE + sy) * S) + (x * SCALE + sx)) * 4;
    for (let c = 0; c < 4; c++) sums[c] += pixels[source + c];
  }
  const target = (y * SIZE + x) * 4;
  for (let c = 0; c < 4; c++) rgba[target + c] = Math.round(sums[c] / (SCALE * SCALE));
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = (crc & 1) ? (0xedb88320 ^ (crc >>> 1)) : (crc >>> 1);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function pngChunk(type, data) {
  const name = Buffer.from(type, "ascii"), length = Buffer.alloc(4), checksum = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, checksum]);
}
const scanlines = Buffer.alloc((SIZE * 4 + 1) * SIZE);
for (let y = 0; y < SIZE; y++) {
  const line = y * (SIZE * 4 + 1);
  scanlines[line] = 0;
  rgba.copy(scanlines, line + 1, y * SIZE * 4, (y + 1) * SIZE * 4);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0); ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; ihdr[9] = 6;
const png = Buffer.concat([
  Buffer.from([137,80,78,71,13,10,26,10]),
  pngChunk("IHDR", ihdr),
  pngChunk("IDAT", deflateSync(scanlines, { level: 9 })),
  pngChunk("IEND", Buffer.alloc(0))
]);

// A standards-compliant 256×256 PNG-backed Windows ICO.
const iconHeader = Buffer.alloc(6);
iconHeader.writeUInt16LE(0, 0); iconHeader.writeUInt16LE(1, 2); iconHeader.writeUInt16LE(1, 4);
const iconEntry = Buffer.alloc(16);
iconEntry.writeUInt16LE(1, 4); iconEntry.writeUInt16LE(32, 6);
iconEntry.writeUInt32LE(png.length, 8); iconEntry.writeUInt32LE(22, 12);
mkdirSync(dirname(output), { recursive: true });
writeFileSync(output, Buffer.concat([iconHeader, iconEntry, png]));
console.log(`Generated ${output} (${SIZE}×${SIZE}, ${png.length} PNG bytes)`);
