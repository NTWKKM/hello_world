// Tidewake: level data shared by physics (Node-safe, no three.js) and rendering.
// Units are metres. x runs right, y up, the play plane is z = 0 and the sea surface rests at y = 0.

// Sea waves: direction (dx, dz), wavenumber k, amplitude a, angular speed w, phase p.
// Physics samples them at z = 0; the ocean shader uses the same list in x and z.
export const WAVES = [
  { dx: 1, dz: 0.18, k: 0.32, a: 0.24, w: 1.25, p: 0 },
  { dx: 0.8, dz: -0.6, k: 0.83, a: 0.1, w: 1.9, p: 1.7 },
  { dx: -0.3, dz: 0.95, k: 0.55, a: 0.12, w: 1.4, p: 4.1 },
  { dx: 0.95, dz: 0.31, k: 1.6, a: 0.035, w: 3.1, p: 2.3 },
];

export function wave(x, t, z = 0) {
  let h = 0;
  for (const v of WAVES) h += v.a * Math.sin(v.k * (v.dx * x + v.dz * z) - v.w * t + v.p);
  return h;
}

// Solid boxes: [x0, x1, y0, y1, kind]. Kinds pick the look only.
const SOLIDS = [
  // Lighthouse Bluff
  [-44, -34, -80, 34, 'rock'],
  [-34, 14, -80, 6, 'grass'],
  [8, 9.6, 6, 7, 'rock'],
  [14, 22, -80, 4.5, 'grass'],
  [22, 34, -80, 2.6, 'grass'],
  [34, 44, -80, 1, 'sand'],
  // Gull Pier (seabed and pier crates)
  [44, 58, -80, -3, 'sand'],
  [58, 100, -80, -7, 'sand'],
  [62, 65, -7, -5, 'rock'],
  [84, 85.8, 2.4, 4.2, 'crate'],
  [85.8, 87.6, 2.4, 6, 'crate'],
  // Coral Shallows
  [100, 122, -80, -9, 'sand'],
  [122, 142, -80, -12, 'sand'],
  [142, 176, -80, -14, 'sand'],
  [106, 109, -9, -6.6, 'coral'],
  [113, 116, -9, -4.6, 'coral'],
  [126, 129, -12, -8.4, 'coral'],
  [133, 135.5, -12, -10, 'coral'],
  [147, 151, -80, -3.2, 'rock'],
  [158, 161, -14, -10.5, 'coral'],
  [166, 169, -14, -7.5, 'coral'],
  // Gullhorn Isle: its sea cave roofs every zone from here to the shrine, so the
  // surface is no shortcut: the only way on is down.
  [172, 444, -3, 7, 'cave'],
  // Kelp Cathedral
  [176, 232, -80, -18, 'sand'],
  [232, 262, -80, -8, 'rock'],
  // Sunken Galleon
  [262, 334, -80, -24, 'sand'],
  [266, 268, -24, -22, 'crate'],
  [272, 310, -24, -17, 'hull'],
  [300, 306, -17, -13.5, 'hull'],
  // Lantern Trench and the Pearl Shrine
  [334, 372, -90, -38, 'abyss'],
  [372, 430, -90, -18, 'abyss'],
  [430, 444, -90, 22, 'rock'],
];

// One-way platforms (land from above, pass from below, Down + Jump to drop): [x0, x1, y, kind].
const ONEWAYS = [
  [16, 19.5, 7.4, 'ledge'],
  [24, 27, 9.6, 'ledge'],
  [42, 66, 2.4, 'pier'],
  [56, 59, 1, 'pier'],
  [77, 98, 2.4, 'pier'],
  [77, 80, 1, 'pier'],
  [89.5, 92, 8.6, 'nest'],
  [196, 198.5, -15.2, 'kelp'],
  [201, 203.5, -12.6, 'kelp'],
  [206, 208.5, -10, 'kelp'],
  [215, 217.5, -15, 'kelp'],
  [220, 222.5, -12.4, 'kelp'],
  [225, 227.5, -9.8, 'kelp'],
  [279, 283, -12.6, 'yard'],
  [284.5, 290.5, -9, 'yard'],
  [330, 334, -16, 'shelf'],
];

// Moving platforms. Buoys ride the waves, turtles swim a path, jellyfish bob and bounce.
const MOVERS = [
  { kind: 'buoy', x: 69.5, y: 0.25, w: 2.2 },
  { kind: 'buoy', x: 74.5, y: 0.25, w: 2.2, phase: 1.3 },
  { kind: 'turtle', x: 312, x2: 327, y: -17.5, w: 3.2, period: 9 },
  { kind: 'jelly', x: 345, y: -34.5, w: 2.0, bounce: 13.5, hue: 0xff7ad9 },
  { kind: 'jelly', x: 352, y: -30, w: 2.0, bounce: 13.5, hue: 0x7ae8ff, phase: 1.1 },
  { kind: 'jelly', x: 359, y: -25.5, w: 2.0, bounce: 13.5, hue: 0xb08cff, phase: 2.3 },
  { kind: 'jelly', x: 366, y: -21.5, w: 2.0, bounce: 13.5, hue: 0x8affc4, phase: 3.4 },
];

// Bubble vents: rising water columns that lift the diver and refill strokes. [x0, x1, y0, y1].
const VENTS = [
  [143, 145.5, -14, -1.2],
];

export const PEARLS = [
  [-6, 7], [25.5, 10.3], [36, 2], [50, 3.4], [52, -1.5], [61, -4.5], [72, 2.2], [90.7, 9.3], [94, -3],
  [107.5, -5.8], [114.5, -3.8], [127.5, -7.6], [144.2, -6], [149, -2.4], [167.5, -6.7],
  [190, -16.6], [207.2, -8.6], [212, -6], [221.2, -11.2], [245, -7],
  [267, -21], [285, -16], [287.5, -8.2], [303, -12.7], [319, -15.2], [332, -15.2],
  [345, -36.4], [352, -27.6], [359, -23], [366, -19.2], [390, -17],
];

export const SHELLS = [
  [2, 6], [39, 1], [94, 2.4], [103, -9], [180, -18], [240, -8], [264, -24], [339, -38],
];

export const SHRINE = { x: 412, y: -18 };
export const SPAWN = { x: 2, y: 6 };
export const CAVE_X = 172;

export const ZONES = [
  { x: -1e9, name: 'Lighthouse Bluff', sub: 'Where the land listens to the tide' },
  { x: 44, name: 'Gull Pier', sub: 'Planks, rope and restless buoys' },
  { x: 100, name: 'Coral Shallows', sub: 'Sunlight breaks into a thousand rings' },
  { x: 176, name: 'Kelp Cathedral', sub: 'Green pillars sway in the slow current' },
  { x: 250, name: 'The Sunken Galleon', sub: 'A ship that chose the sea' },
  { x: 334, name: 'Lantern Trench', sub: 'Below the light, the sea glows by itself' },
  { x: 386, name: 'Pearl Shrine', sub: 'The tide keeps what it loves' },
];

export function zoneAt(x) {
  let z = ZONES[0];
  for (const it of ZONES) if (x >= it.x) z = it;
  return z;
}

export function buildLevel() {
  const solids = SOLIDS.map(([x0, x1, y0, y1, kind]) => ({ x0, x1, y0, y1, kind }));
  const oneways = ONEWAYS.map(([x0, x1, y, kind]) => ({ x0, x1, y, kind }));
  const movers = MOVERS.map((m, i) => ({ id: i, phase: 0, ...m, x0: 0, x1: 0, top: m.y, px: m.x, py: m.y, dx: 0, dy: 0 }));
  const vents = VENTS.map(([x0, x1, y0, y1]) => ({ x0, x1, y0, y1 }));
  const level = { solids, oneways, movers, vents };
  updateMovers(level, 0);
  for (const m of movers) { m.dx = 0; m.dy = 0; }
  return level;
}

// Places every mover at time t and records how far it moved since the last call.
export function updateMovers(level, t) {
  for (const m of level.movers) {
    let cx = m.x, top = m.y;
    if (m.kind === 'buoy') top = m.y + wave(m.x, t) + 0.05 * Math.sin(t * 2.1 + m.phase);
    else if (m.kind === 'turtle') {
      const s = (1 - Math.cos((t / m.period) * Math.PI * 2)) / 2;
      cx = m.x + (m.x2 - m.x) * s;
      top = m.y + 0.18 * Math.sin(t * 1.7);
    } else if (m.kind === 'jelly') top = m.y + 0.45 * Math.sin(t * 1.25 + m.phase);
    m.dx = cx - m.px; m.dy = top - m.py;
    m.px = m.cx = cx; m.py = m.top = top;
    m.x0 = cx - m.w / 2; m.x1 = cx + m.w / 2;
  }
}
