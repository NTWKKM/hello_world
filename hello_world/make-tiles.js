// Draws Realmwalker's 16-bit Tuscany ground tile sheet (16x16 px, 4x4 grid):
//   node realmwalker/make-tiles.js
// Writes realmwalker/assets/tiles/ground.png (zero packages, pure Node).
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, "assets", "tiles", "ground.png");

const T = 16;
const COLS = 4;
const ROWS = 5;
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
      if (c) put(n, x, y, c, c[3] === undefined ? 255 : c[3]);
    }
  }
}

// Warm travertine Tuscan piazza flagstones (8x8 staggered blocks)
const COBBLE_JOINT = [156, 134, 108];
const COBBLE_RIM = [118, 96, 74];
const COBBLES = [
  [214, 194, 162],
  [222, 202, 170],
  [202, 180, 148],
  [208, 186, 156],
];
function cobble(x, y, seed = 0) {
  const row = Math.floor(y / 8);
  const along = (x + (row % 2 ? 4 : 0)) % 16;
  if (y % 8 === 0 || along % 8 === 0) return COBBLE_JOINT;
  let c = COBBLES[Math.floor(hash(Math.floor(along / 8) + seed * 3, row + seed * 7) * COBBLES.length) % COBBLES.length];
  if (y % 8 === 1 || along % 8 === 1) c = add(c, 10);
  if (y % 8 === 7) c = add(c, -9);
  const speck = hash(x + seed * 31, y + seed * 17);
  if (speck > 0.92) c = add(c, 10);
  else if (speck < 0.08) c = add(c, -12);
  return c;
}

// Warm ochre-sand Tuscan gravel lane (cypress avenue)
const GRAVEL = [
  [208, 178, 130],
  [196, 166, 118],
  [218, 190, 142],
  [184, 154, 108],
];
function gravel(x, y, seed = 0) {
  const h = hash(x + seed * 19, y + seed * 23);
  let c = GRAVEL[Math.floor(h * GRAVEL.length) % GRAVEL.length];
  const p = hash(Math.floor(x / 2) + seed * 7, Math.floor(y / 2) + seed * 11);
  if (p > 0.85) c = add(c, 8);
  else if (p < 0.14) c = add(c, -10);
  return c;
}

// Terracotta herringbone / courtyard clay tiles (villa terrace)
const CLAY_JOINT = [128, 74, 52];
const CLAYS = [
  [194, 112, 74],
  [182, 100, 64],
  [204, 124, 84],
];
function terracotta(x, y, seed = 0) {
  const bx = Math.floor(x / 4);
  const by = Math.floor(y / 4);
  const diag = (x + y) % 8 === 0 || (x - y + 16) % 8 === 0;
  if (diag) return CLAY_JOINT;
  let c = CLAYS[(bx + by + seed) % CLAYS.length];
  const speck = hash(x + seed * 13, y + seed * 29);
  if (speck > 0.9) c = add(c, 10);
  else if (speck < 0.1) c = add(c, -12);
  return c;
}

// Warm sienna vineyard soil furrows
function furrow(x, y, seed = 0) {
  const ridge = y % 4;
  let c = ridge === 0 ? [126, 86, 56] : ridge === 1 ? [146, 104, 68] : ridge === 2 ? [158, 114, 76] : [136, 94, 62];
  const speck = hash(x + seed * 17, y + seed * 41);
  if (speck > 0.88) c = add(c, 10);
  else if (speck < 0.1) c = add(c, -12);
  return c;
}

function cut(n, fillFn, rimCol, inside) {
  const at = (x, y) => x < 0 || y < 0 || x >= T || y >= T || inside(x, y);
  tile(n, (x, y) => {
    if (!at(x, y)) return null;
    const inner = at(x - 1, y) && at(x + 1, y) && at(x, y - 1) && at(x, y + 1);
    return inner ? fillFn(x, y) : rimCol;
  });
}

// Tile 1: piazza travertine cobble
tile(1, (x, y) => cobble(x, y, 0));
// Tile 2: cobble with subtle worn crack / warm variation
tile(2, (x, y) => {
  if ((x === 4 && y >= 2 && y <= 6) || (x === 5 && y >= 5 && y <= 8)) return COBBLE_JOINT;
  return cobble(x, y, 4);
});
// Tile 3: cobble north edge (borders Tuscan meadow grass)
const edge = (v) => 3 + (hash(v, 77) > 0.65 ? 1 : 0);
cut(3, (x, y) => cobble(x, y, 2), COBBLE_RIM, (x, y) => y >= edge(x));
// Tile 4: cobble NW corner
cut(4, (x, y) => cobble(x, y, 3), COBBLE_RIM, (x, y) => x >= edge(y + 40) && y >= edge(x + 40) && !(x < 8 && y < 8 && Math.hypot(x - 8.5, y - 8.5) > 5.4));
// Tile 5: cypress gravel lane
tile(5, (x, y) => gravel(x, y, 1));
// Tile 6: gravel north edge (soft dusty transition)
tile(6, (x, y) => {
  const lim = 3 + (hash(x, 91) > 0.5 ? 1 : 0) - (hash(x, 92) > 0.8 ? 1 : 0);
  if (y < lim) return null;
  if (y === lim && hash(x, y + 12) < 0.45) return null;
  return gravel(x, y, 2);
});
// Tile 7: gravel NW corner
tile(7, (x, y) => {
  const d = Math.hypot(Math.max(0, 8 - x), Math.max(0, 8 - y));
  if (d > 5.2) return null;
  if (x < 3 && hash(x, y + 3) < 0.5) return null;
  if (y < 3 && hash(x + 9, y) < 0.5) return null;
  return gravel(x, y, 3);
});
// Tile 8: terracotta villa terrace tiles
tile(8, (x, y) => terracotta(x, y, 0));
// Tile 9: vineyard plowed soil
tile(9, (x, y) => furrow(x, y, 2));
// Tile 10: terracotta patio border (north edge)
cut(10, (x, y) => terracotta(x, y, 1), [128, 72, 48], (x, y) => y >= 2);
// Tile 11: sunlit Tuscan sage-olive meadow with tiny wildflowers (poppies & chamomile)
const GRASS = [
  [116, 146, 78],
  [124, 154, 82],
  [108, 138, 72],
  [132, 160, 88],
];
function meadowGrass(x, y, seed = 0) {
  const n = hash(x + seed * 17, y + seed * 31);
  let c = GRASS[Math.floor(hash(Math.floor(x / 2) + seed * 5, Math.floor(y / 2) + seed * 11) * GRASS.length) % GRASS.length];
  if (n > 0.92) c = add(c, 12);
  else if (n < 0.08) c = add(c, -10);
  // Subtle woven grass blade highlights
  if (y % 4 === 1 && hash(x + seed * 3, y) > 0.78) c = [144, 170, 92];
  return c;
}
tile(11, (x, y) => {
  const h = hash(x + 31, y + 57);
  if (h > 0.975) return [242, 224, 134]; // chamomile speck
  if (h > 0.958) return [224, 108, 82]; // Tuscan poppy
  return meadowGrass(x, y, 2);
});
// Tile 16: calm base sunlit Tuscan sage-olive grass
tile(16, (x, y) => meadowGrass(x, y, 0));
// Tile 12: travertine stepping stones on meadow/gravel
tile(12, (x, y) => {
  for (const [cx, cy, r, k] of [[4.8, 5.2, 3.2, 0], [11.2, 10.8, 3.6, 1]]) {
    const d = Math.hypot(x - cx, (y - cy) * 1.15);
    if (d < r) {
      if (d > r - 1.0 && y > cy) return COBBLE_RIM;
      const base = COBBLES[k];
      return add(base, y < cy ? 8 : hash(x, y + 7) > 0.85 ? 8 : 0);
    }
  }
  return null;
});
// Tile 13: warm travertine-and-terracotta piazza inlaid medallion edge
tile(13, (x, y) => {
  const d = Math.abs(x - 7.5) + Math.abs(y - 7.5);
  if (d > 4.2 && d < 6.4) return [186, 98, 62];
  if (d <= 2.2) return [230, 214, 182];
  return cobble(x, y, 5);
});
// Tile 14: weathered cobblestone with tiny olive/moss seams
tile(14, (x, y) => {
  const m = hash(Math.floor(x / 2) + 9, Math.floor(y / 2) + 4) + (y % 8 < 2 ? 0.35 : 0);
  return m > 1.08 ? (hash(x, y) > 0.5 ? [112, 132, 74] : [96, 114, 62]) : cobble(x, y, 8);
});
// Tile 15: wrought-iron piazza drain
tile(15, (x, y) => {
  if (x < 2 || y < 2 || x > 13 || y > 13) return cobble(x, y, 0);
  if (x === 2 || y === 2 || x === 13 || y === 13) return [84, 76, 68];
  return x % 3 === 1 ? [36, 32, 30] : [118, 108, 98];
});
// Tile 17: soft dusty gravel-to-furrow transition (east seam in vineyard, gravel on left, soil on right)
tile(17, (x, y) => {
  const edge = 7 + Math.round((hash(0, y) - 0.5) * 4) + (y % 4 === 1 ? 1 : -1);
  if (x < edge - 1) return gravel(x, y, 6);
  if (x <= edge + 1) {
    return hash(x + 9, y + 3) > 0.45 ? add(gravel(x, y, 7), -18) : add(furrow(x, y, 5), 14);
  }
  return furrow(x, y, 2);
});
// Tile 18: gravel-to-furrow top/bottom edge (gravel on bottom, soil on top)
tile(18, (x, y) => {
  const edge = 7 + Math.round((hash(x, 0) - 0.5) * 4);
  if (y < edge - 1) return furrow(x, y, 2);
  if (y <= edge + 1) {
    return hash(x + 5, y + 11) > 0.48 ? add(gravel(x, y, 8), -16) : add(furrow(x, y, 6), 12);
  }
  return gravel(x, y, 1);
});
// Tile 19: sunlit meadow with Tuscan lavender & rosemary flecks
tile(19, (x, y) => {
  const h = hash(x + 71, y + 19);
  if (h > 0.968) return [156, 126, 198]; // lavender blossom
  if (h > 0.946) return [124, 96, 166];
  if (h > 0.935) return [242, 224, 134];
  return meadowGrass(x, y, 5);
});
// Tile 20: cool limestone cellar stairway threshold
tile(20, (x, y) => {
  if (y < 3) return [42, 34, 30];
  if (y === 3) return [92, 74, 62];
  if (y % 4 === 0) return [108, 92, 76];
  const shade = -36 + Math.min(36, y * 3);
  return add(cobble(x, y, 9), shade);
});

// Pure Node PNG writer
const crcTable = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type, data) {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, tail]);
}
function writePng(out, rgba, w, h) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(w, 0);
  head.writeUInt32BE(h, 4);
  head[8] = 8;
  head[9] = 6;
  const raw = Buffer.alloc(h * (w * 4 + 1));
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(
    out,
    Buffer.concat([
      Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      chunk("IHDR", head),
      chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );
}

writePng(OUT, px, W, H);
console.log(`wrote ${path.relative(path.join(here, ".."), OUT)} (${W}x${H}, ${COLS}x${ROWS} tiles)`);
