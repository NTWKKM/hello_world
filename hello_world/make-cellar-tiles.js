// Generates the 16-bit 2D Old Aqueduct & Wine Cellar tile sheet (16x16 px, 4x4 grid):
//   node hello_world/make-cellar-tiles.js
// Writes hello_world/assets/tiles/cellar.png (zero packages, pure Node).
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, "assets", "tiles", "cellar.png");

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

function put(n, x, y, c, a = 255) {
  const tx = ((n - 1) % COLS) * T;
  const ty = Math.floor((n - 1) / COLS) * T;
  const i = ((ty + y) * W + tx + x) * 4;
  px[i] = clamp(c[0]);
  px[i + 1] = clamp(c[1]);
  px[i + 2] = clamp(c[2]);
  px[i + 3] = clamp(a);
}

function tile(n, fn) {
  for (let y = 0; y < T; y++) {
    for (let x = 0; x < T; x++) {
      const c = fn(x, y);
      if (c === null) put(n, x, y, [0, 0, 0], 0);
      else put(n, x, y, c);
    }
  }
}

const BRICK = [128, 72, 54];
const BRICK_DARK = [74, 42, 34];
const STONE = [126, 114, 98];
const STONE_DARK = [76, 68, 58];
const WOOD = [132, 92, 58];
const WOOD_DARK = [76, 52, 34];
const CISTERN_DEEP = [26, 78, 96];
const CISTERN_GLOW = [52, 134, 146];

// 1..2: terracotta brick floor (walkable gallery)
tile(1, (x, y) => {
  const row = Math.floor(y / 8);
  const bx = (x + row * 4) % 8;
  const by = y % 8;
  if (bx === 0 || by === 0) return BRICK_DARK;
  return add(BRICK, (hash(Math.floor(x / 4), row) - 0.5) * 18);
});
tile(2, (x, y) => {
  const row = Math.floor(y / 8);
  const bx = (x + row * 4) % 8;
  const by = y % 8;
  if (bx === 0 || by === 0) return STONE_DARK;
  return add(STONE, (hash(Math.floor(x / 4) + 3, row) - 0.5) * 18);
});
// 3: upper stone curb bordering cellar backdrop
tile(3, (x, y) => {
  if (y < 4) return add(BRICK_DARK, -8);
  if (y === 4) return [156, 140, 120];
  if (y < 8) return add(STONE, 10);
  if (y === 8) return STONE_DARK;
  return add(BRICK, (hash(x, y) - 0.5) * 14);
});
// 4: heavy oak catwalk planks
tile(4, (x, y) => {
  if (y % 4 === 0) return WOOD_DARK;
  if ((x === 1 || x === 14) && y % 4 === 2) return [60, 56, 54];
  return add(WOOD, (hash(x, Math.floor(y / 4)) - 0.5) * 16);
});
// 5: shimmering underground cistern water
tile(5, (x, y) => {
  if (y % 4 === 1 && (x + y * 2) % 7 < 3) return [96, 184, 192];
  return add(CISTERN_GLOW, (hash(x, y) - 0.5) * 16);
});
// 6: deep subterranean cistern water
tile(6, (x, y) => {
  if (y % 6 === 2 && (x + y) % 9 < 2) return [66, 142, 152];
  return add(CISTERN_DEEP, (hash(x + 7, y + 3) - 0.5) * 12);
});
// 7: cistern stone rim edge
tile(7, (x, y) => {
  if (y < 5) return add(STONE, -8);
  if (y === 5) return [94, 146, 148];
  if (y < 8) return [124, 198, 202];
  return add(CISTERN_GLOW, (hash(x, y) - 0.5) * 14);
});
// 8: lower brick arch retaining wall
tile(8, (x, y) => {
  const row = Math.floor(y / 4);
  const bx = (x + (row & 1) * 4) % 8;
  const by = y % 4;
  if (bx === 0 || by === 0) return BRICK_DARK;
  return add(BRICK, -18 + (hash(Math.floor(x / 4), row) - 0.5) * 16);
});
// 9: deep limestone bedrock
tile(9, (x, y) => {
  const n = hash(x + 11, y + 17);
  return add([58, 48, 44], (n - 0.5) * 16);
});
// 10..12: transparent backing tiles so cellar-bg parallax vault renders behind!
tile(10, () => null);
tile(11, (x, y) => {
  const row = Math.floor(y / 8);
  const bx = (x + row * 4) % 8;
  const by = y % 8;
  if (bx === 0 || by === 0) return [54, 52, 46];
  const moss = hash(x + 9, y + 2) > 0.72 && y < 7;
  return moss ? [78, 108, 66] : add(STONE, -14 + (hash(x, y) - 0.5) * 14);
});
tile(12, () => null);
// 13: warm torch-lit brick floor accent
tile(13, (x, y) => {
  const row = Math.floor(y / 8);
  const bx = (x + row * 4) % 8;
  const by = y % 8;
  if (bx === 0 || by === 0) return [92, 54, 38];
  return add([164, 104, 72], (hash(Math.floor(x / 4), row) - 0.5) * 16);
});
// 14: cobble archway threshold
tile(14, (x, y) => {
  const row = Math.floor(y / 8);
  const bx = (x + row * 4) % 8;
  if (bx === 0 || y % 8 === 0) return [68, 58, 50];
  return add([146, 130, 108], (hash(x, y) - 0.5) * 16);
});
// 15: iron cellar drain grate
tile(15, (x, y) => {
  if (x < 2 || y < 2 || x > 13 || y > 13) return add(STONE, -10);
  if (x === 2 || y === 2 || x === 13 || y === 13) return [64, 56, 52];
  return x % 3 === 1 ? [24, 22, 24] : [96, 86, 78];
});
// 16: submerged stone step under water
tile(16, (x, y) => {
  const step = y % 5 === 0 ? [34, 86, 98] : [58, 122, 132];
  return add(step, (hash(x, y) - 0.5) * 10);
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
