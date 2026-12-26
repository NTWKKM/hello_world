// Generates the 16-bit 2D Side-Scrolling Tuscan Valley tile sheet (16x16 px, 4x4 grid):
//   node hello_world/make-valley-tiles.js
// Writes hello_world/assets/tiles/valley.png (zero packages, pure Node).
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, "assets", "tiles", "valley.png");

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
const mix = (a, b, t) => [
  clamp(a[0] + (b[0] - a[0]) * t),
  clamp(a[1] + (b[1] - a[1]) * t),
  clamp(a[2] + (b[2] - a[2]) * t),
];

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
      else put(n, x, y, c, c[3] === undefined ? 255 : c[3]);
    }
  }
}

const SKY_TOP = [116, 166, 214];
const SKY_MID = [156, 198, 228];
const SKY_HORIZON = [232, 210, 172];
const CLOUD_HI = [248, 242, 228];
const CLOUD_SH = [214, 216, 220];
const FAR_HILL = [138, 158, 180];
const MID_HILL = [110, 142, 104];
const MEADOW = [138, 160, 96];
const WALL_STONE = [194, 174, 146];
const WALL_DARK = [138, 120, 96];
const ROAD_MAIN = [214, 194, 160];
const ROAD_WARM = [204, 182, 146];
const SOIL_TOP = [156, 112, 78];
const SOIL_DEEP = [118, 84, 58];

// 1..4: transparent tiles (parallax backdrop renders smooth sky, clouds & mountains in Play::frame)
tile(1, () => null);
tile(2, () => null);
tile(3, () => null);
tile(4, () => null);

// 5: vine-draped Tuscan garden wall
tile(5, (x, y) => {
  const row = Math.floor((y - 2) / 4);
  const bx = (x + (row & 1) * 4) % 8;
  const by = (y - 2) % 4;
  let c = y < 2 ? add(WALL_STONE, 22) : y === 2 ? WALL_DARK : bx === 0 || by === 0 ? WALL_DARK : add(WALL_STONE, (hash(Math.floor(x / 4), row) - 0.5) * 18);
  const vine = hash(x + 21, y + 7);
  if ((x > 2 && x < 13 && y < 7 + ((x * 5) % 5) && vine > 0.35) || (y > 6 && x > 5 && x < 11 && vine > 0.65)) {
    c = vine > 0.72 ? [102, 138, 72] : [68, 98, 52];
  }
  return c;
});

// 6: sunlit cobble road accented with fallen olive leaves
tile(6, (x, y) => {
  const row = Math.floor(y / 8);
  const bx = (x + row * 4) % 8;
  const by = y % 8;
  if (bx === 0 || by === 0) return [168, 148, 120];
  const n = hash(x + 15, y + 29);
  if (n > 0.965) return [196, 148, 72];
  if (n > 0.95) return [124, 148, 86];
  return add(ROAD_MAIN, (hash(Math.floor(x / 4), row) - 0.5) * 14);
});

// 7: Sunlit Tuscan terraced hillside meadow
tile(7, (x, y) => {
  const n = hash(x + 11, y + 3);
  let c = add(MEADOW, (n - 0.5) * 14);
  if (y % 8 === 0 && hash(x, y) > 0.55) c = add(c, -10);
  return c;
});

// 8: Hillside meadow with poppy & daisy wildflowers
tile(8, (x, y) => {
  const n = hash(x + 31, y + 17);
  if ((x === 4 && y === 5) || (x === 12 && y === 11)) return [218, 86, 68];
  if ((x === 9 && y === 4) || (x === 3 && y === 12)) return [246, 224, 126];
  return add(MEADOW, (n - 0.5) * 14);
});

// 9: Low Tuscan stone garden wall (backdrop behind the 2D road)
tile(9, (x, y) => {
  if (y < 3) return add(WALL_STONE, 20);
  if (y === 3) return WALL_DARK;
  const row = Math.floor((y - 4) / 4);
  const bx = (x + (row & 1) * 4) % 8;
  const by = (y - 4) % 4;
  if (bx === 0 || by === 0) return WALL_DARK;
  return add(WALL_STONE, (hash(Math.floor(x / 4), row) - 0.5) * 18);
});

// 10: Upper grass verge & travertine road curb
tile(10, (x, y) => {
  if (y < 6) return add(MEADOW, (hash(x, y) - 0.5) * 12);
  if (y === 6) return [104, 124, 72];
  if (y < 10) return add(WALL_STONE, 12);
  if (y === 10) return WALL_DARK;
  return add(ROAD_MAIN, (hash(x, y) - 0.5) * 12);
});

// 11: Main 2D Tuscan cobblestone/limestone road
tile(11, (x, y) => {
  const row = Math.floor(y / 8);
  const bx = (x + row * 4) % 8;
  const by = y % 8;
  if (bx === 0 || by === 0) return [168, 148, 120];
  return add(ROAD_MAIN, (hash(Math.floor(x / 4), row) - 0.5) * 14);
});

// 12: Warm sunlit gravel road variation
tile(12, (x, y) => {
  const n = hash(x + 7, y + 19);
  if (n > 0.86) return add(ROAD_WARM, 18);
  if (n < 0.14) return add(ROAD_WARM, -18);
  return add(ROAD_WARM, (n - 0.5) * 12);
});

// 13: Lower road edge + mossy grass lip (classic 2D floor top edge)
tile(13, (x, y) => {
  if (y < 4) return add(ROAD_MAIN, (hash(x, y) - 0.5) * 10);
  if (y === 4) return WALL_DARK;
  if (y < 9 + ((x * 3) % 3)) return add([116, 148, 82], (hash(x, y) - 0.5) * 14);
  if (y === 9 + ((x * 3) % 3)) return [84, 108, 60];
  return add(WALL_STONE, -16);
});

// 14: Tuscan stone retaining wall blocks (underground cross-section)
tile(14, (x, y) => {
  const row = Math.floor(y / 8);
  const bx = (x + row * 4) % 8;
  const by = y % 8;
  if (bx === 0 || by === 0) return [102, 86, 68];
  if (by === 1) return add(WALL_STONE, -8);
  return add(WALL_STONE, -26 + (hash(Math.floor(x / 4), row) - 0.5) * 16);
});

// 15: Warm terracotta earth cross-section
tile(15, (x, y) => {
  const n = hash(x + 5, y + 23);
  if (n > 0.9) return add(SOIL_TOP, 18);
  if (n < 0.12) return add(SOIL_DEEP, -12);
  return add(SOIL_TOP, (n - 0.5) * 14);
});

// 16: Deep earth & stone base
tile(16, (x, y) => {
  const n = hash(x + 41, y + 13);
  return add(SOIL_DEEP, (n - 0.5) * 14);
});

// Minimal zero-dep PNG writer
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
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", zlib.deflateSync(raw)),
  chunk("IEND", Buffer.alloc(0)),
]);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, png);
console.log(`wrote ${path.relative(process.cwd(), OUT)} (${W}x${H})`);
