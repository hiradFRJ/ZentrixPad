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

// Paint the dark rounded tile with a soft violet-blue highlight.
for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
  const dx = (x / SCALE - 174) / 190, dy = (y / SCALE - 66) / 180;
  const glow = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy));
  const cx = x / SCALE, cy = y / SCALE, radius = 54;
  const rx = Math.max(12 + radius - cx, 0, cx - (244 - radius));
  const ry = Math.max(12 + radius - cy, 0, cy - (244 - radius));
  const inside = rx * rx + ry * ry <= radius * radius;
  setPixel(x, y, inside
    ? [Math.round(8 + 22 * glow), Math.round(13 + 13 * glow), Math.round(35 + 66 * glow), 255]
    : [8, 13, 35, 0]);
}

// Geometric Z mark, violet-to-cyan gradient.
const z = [[51,48],[202,48],[190,78],[105,78],[194,167],[194,207],[48,207],[59,176],[138,176],[51,82]].map(([x,y]) => [x*SCALE,y*SCALE]);
polygon(z, (x,y) => {
  const t = Math.max(0, Math.min(1, (x / S) * .70 + (y / S) * .30));
  const stops = [[225,170,255],[142,112,255],[58,205,255]];
  const scaled = t * 2, idx = Math.min(1, Math.floor(scaled)), local = scaled - idx;
  return [0,1,2].map(k => Math.round(stops[idx][k] * (1-local) + stops[idx+1][k] * local)).concat(255);
});
polygon([[145,78],[190,78],[194,167],[173,146],[130,107]].map(([x,y]) => [x*SCALE,y*SCALE]), [62,207,255,255]);
polygon([[207,27],[214,44],[231,51],[214,58],[207,75],[200,58],[183,51],[200,44]].map(([x,y]) => [x*SCALE,y*SCALE]), [248,247,255,255]);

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
