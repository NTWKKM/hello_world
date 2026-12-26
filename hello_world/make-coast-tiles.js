// Generates the 16-bit Belvedere Coast / Harbor Plaza tile sheet (16x16 px, 4x4 grid):
//   node hello_world/make-coast-tiles.js
// Writes hello_world/assets/tiles/coast.png (zero packages, pure Node).
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, "assets", "tiles", "coast.png");

const T = 16;
const COLS = 4;
const ROWS = 4;
const W = T * COLS;
const H = T * ROWS;
const px = Buffer.alloc(W * H * 4);

function hash(x, y) {
  let h = (Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77)) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39) >>> 0;
  h ^= h >>> 15;
  return (h & 0xffff) / 65535;
}

const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
const add = (c, d) => [clamp(c[0] + d), clamp(c[1] + d), clamp(c[2] + d)];

function put(n, x, y, c) {
  const tx = ((n - 1) % COLS) * T;
  const ty = Math.floor((n - 1) / COLS) * T;
  const i = ((ty + y) * W + tx + x) * 4;
  px[i] = clamp(c[0]);
  px[i + 1] = clamp(c[1]);
  px[i + 2] = clamp(c[2]);
  px[i + 3] = 255;
}

function tile(n, fn) {
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < T; x++) {
      put(n, x, y, fn(x, y));
    }
  }
}

const QUAY = [[224, 212, 188], [214, 200, 174], [204, 190, 166], [232, 220, 196]];
const JOINT = [152, 138, 118];
const SAND = [[236, 214, 164], [228, 204, 154], [242, 222, 174]];
const CLAYS = [[198, 116, 78], [186, 104, 68], [208, 126, 86]];
const GRASS = [[124, 154, 84], [116, 144, 78], [134, 162, 92]];

function limestone(x, y, seed = 0) {
  const row = Math.floor(y / 8);
  const ax = (x + (row % 2 ? 4 : 0)) % 16;
  if (y % 8 === 0 || ax % 8 === 0) return JOINT;
  let c = QUAY[Math.floor(hash(Math.floor(ax / 8) + seed * 3, row + seed * 7) * QUAY.length)];
  if (y % 8 === 1 || ax % 8 === 1) c = add(c, 8);
  if (y % 8 === 7) c = add(c, -8);
  const s = hash(x + seed * 19, y + seed * 11);
  if (s > 0.92) c = add(c, 8);
  else if (s < 0.08) c = add(c, -10);
  return c;
}

// 1: turquoise shallow Mediterranean sea
tile(1, (x, y) => {
  const wave = Math.sin((x + y * 0.5) * 0.8) > 0.72;
  const base = [58, 166, 184];
  if (wave && y % 4 === 1) return [124, 214, 224];
  return add(base, (hash(x, y) - 0.5) * 14);
});
// 2: mid cerulean coastal water with crest sparkle
tile(2, (x, y) => {
  const base = [42, 138, 172];
  if (y % 5 === 2 && (x + (y / 5) * 3) % 7 < 3) return [104, 194, 214];
  return add(base, (hash(x + 9, y + 4) - 0.5) * 14);
});
// 3: gentle white surf foam edge over shallow aqua
tile(3, (x, y) => {
  const lim = 7 + Math.round(Math.sin(x * 0.7) * 1.8);
  if (y < lim - 2) return add([234, 212, 162], (hash(x, y) - 0.5) * 12);
  if (y < lim) return [242, 246, 244];
  if (y === lim && hash(x, y) > 0.35) return [192, 232, 236];
  return add([66, 174, 190], (hash(x, y) - 0.5) * 12);
});
// 4: sunlit golden beach sand
tile(4, (x, y) => {
  let c = SAND[Math.floor(hash(Math.floor(x / 2), Math.floor(y / 2)) * SAND.length)];
  const n = hash(x + 17, y + 5);
  if (n > 0.94) c = add(c, 12);
  else if (n < 0.08) c = add(c, -12);
  return c;
});
// 5: limestone harbor quay flagstones
tile(5, (x, y) => limestone(x, y, 0));
// 6: worn harbor flagstone variation
tile(6, (x, y) => {
  if ((x === 5 && y > 1 && y < 7) || (x === 6 && y > 5 && y < 10)) return JOINT;
  return limestone(x, y, 3);
});
// 7: stone harbor sea-wall curb (south edge facing sea)
tile(7, (x, y) => {
  if (y < 10) return limestone(x, y, 1);
  if (y === 10) return [240, 232, 214];
  if (y < 14) return x % 8 === 0 ? [102, 92, 82] : [148, 138, 122];
  return [88, 102, 106];
});
// 8: weathered wooden pier planks
tile(8, (x, y) => {
  const plank = y % 4 === 0;
  if (plank) return [92, 66, 46];
  let c = (Math.floor(y / 4) % 2 === 0) ? [168, 128, 86] : [156, 118, 78];
  if ((x === 2 || x === 13) && y % 4 === 2) return [74, 62, 54]; // iron nail
  if (hash(x, Math.floor(y / 4)) > 0.8) c = add(c, 10);
  if (hash(x + 3, y) < 0.1) c = add(c, -12);
  return c;
});
// 9: terracotta café patio
tile(9, (x, y) => {
  if ((x + y) % 8 === 0 || (x - y + 16) % 8 === 0) return [126, 74, 52];
  let c = CLAYS[(Math.floor(x / 4) + Math.floor(y / 4)) % CLAYS.length];
  return add(c, (hash(x, y) - 0.5) * 14);
});
// 10: terracotta patio border
tile(10, (x, y) => {
  if (y < 2) return [122, 70, 48];
  if (y === 2) return [224, 152, 112];
  return add(CLAYS[(Math.floor(x / 4) + Math.floor(y / 4)) % CLAYS.length], (hash(x, y) - 0.5) * 12);
});
// 11: sunlit coastal thyme & olive grass
tile(11, (x, y) => {
  let c = GRASS[Math.floor(hash(Math.floor(x / 2), Math.floor(y / 2)) * GRASS.length)];
  if (y % 4 === 1 && hash(x + 4, y) > 0.8) c = [148, 174, 96];
  return add(c, (hash(x, y) - 0.5) * 12);
});
// 12: coastal meadow with bougainvillea & chamomile dots
tile(12, (x, y) => {
  const n = hash(x + 41, y + 13);
  if (n > 0.968) return [224, 92, 128];
  if (n > 0.945) return [246, 232, 148];
  return add(GRASS[Math.floor(hash(Math.floor(x / 2), Math.floor(y / 2)) * GRASS.length)], (hash(x, y) - 0.5) * 12);
});
// 13: coastal gravel/cobble lane (west link to Via della Valle)
tile(13, (x, y) => {
  const n = hash(x + 7, y + 19);
  return add([212, 188, 144], (n - 0.5) * 24);
});
// 14: inlaid nautical compass rose medallion
tile(14, (x, y) => {
  const dx = Math.abs(x - 7.5), dy = Math.abs(y - 7.5);
  const d = dx + dy;
  if (d > 5.2 && d < 7.0) return [52, 128, 152];
  if (dx < 1.3 && dy < 6.0 || dy < 1.3 && dx < 6.0) return [196, 108, 72];
  if (d <= 2.2) return [242, 224, 172];
  return limestone(x, y, 5);
});
// 15: cool dark sea-cave cellar threshold
tile(15, (x, y) => {
  if (y < 4) return [36, 30, 28];
  if (y === 4) return [84, 72, 62];
  const shade = -34 + Math.min(34, (y - 4) * 3);
  return add(limestone(x, y, 8), shade);
});
// 16: deep cobalt offshore Mediterranean sea
tile(16, (x, y) => {
  const base = [28, 98, 142];
  if (y % 6 === 3 && (x + y) % 9 < 2) return [64, 148, 186];
  return add(base, (hash(x + 3, y + 17) - 0.5) * 12);
});

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const b = Buffer.alloc(12 + data.length);
  b.writeUInt32BE(data.length, 0);
  b.write(type, 4, 4, "ascii");
  data.copy(b, 8);
  b.writeUInt32BE(crc32(b.subarray(4, 8 + data.length)), 8 + data.length);
  return b;
}
const raw = Buffer.alloc((W * 4 + 1) * H);
for (let y = 0; y < H; y++) {
  raw[y * (W * 4 + 1)] = 0;
  px.copy(raw, y * (W * 4 + 1) + 1, y * W * 4, (y + 1) * W * 4);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8;
ihdr[9] = 6;
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(
  OUT,
  Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]),
);
console.log(`wrote ${path.relative(process.cwd(), OUT)} (${W}x${H})`);
