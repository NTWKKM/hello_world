// Realmwalker: level data shared by physics (Node-safe, no three.js) and rendering.
// Units are metres. x runs right, y up, the play plane is z = 0. Everything stands on y >= 0.
//
// Six original realms, walked left to right in one continuous world:
//   Bloomvale          sunny route of tall grass and round critters        (creature-collector RPG mood)
//   Skyglass Reach     floating crystals, white ruins and a small airship  (classic crystal JRPG mood)
//   Crimson Keep       a gothic castle under a red moon, spikes, chandeliers (gothic castle-crawler mood)
//   The Hushed Deep    a dim bug-kingdom cavern of pale lanterns and caps   (melancholic cave metroidvania mood)
//   Threadspire        a red-silk citadel of bells and rising winds        (silk-and-bells climber mood)
//   The Clockwork Gate gears, a giant clock and the portal at the end      (time-travel JRPG mood)

// Solid boxes: [x0, x1, y0, y1, kind]. Hazard kinds send the player back to the last lantern.
const SOLIDS = [
  // ---- Bloomvale --------------------------------------------------------------------------
  [-24, 0, 0, 40, 'cliff'],
  [0, 24, 0, 10, 'grass'],
  [24, 32, 0, 11.5, 'grass'],
  [32, 40, 0, 10, 'grass'],
  [40, 44, 0, 7, 'pond'],
  [44, 58, 0, 10, 'grass'],
  [58, 64, 0, 12, 'grass'],
  [64, 70, 0, 14, 'grass'],
  [70, 88, 0, 10, 'grass'],
  [88, 100, 0, 13, 'grass'],
  [100, 104, 0, 7, 'pond'],
  [104, 118, 0, 12, 'grass'],
  [118, 132, 0, 14, 'grass'],

  // ---- Skyglass Reach (three jumps) -------------------------------------------------------
  [132, 142, 0, 15, 'stone'],
  [142, 150, 0, 18, 'stone'],
  [150, 182, 0, 4, 'mist'],
  [155, 159, 16, 18, 'crystal'],
  [163, 167, 19, 21, 'crystal'],
  [171, 175, 21.5, 23.5, 'crystal'],
  [182, 198, 0, 24, 'stone'],
  [198, 232, 0, 4, 'mist'],
  [232, 246, 0, 22, 'stone'],
  [246, 252, 0, 25.5, 'stone'],
  [252, 270, 0, 24, 'stone'],

  // ---- Crimson Keep -----------------------------------------------------------------------
  [270, 290, 0, 24, 'brick'],
  [290, 296, 0, 26.5, 'brick'],
  [296, 302, 0, 29, 'brick'],
  [302, 312, 0, 20, 'spikes'],
  [312, 330, 0, 29, 'brick'],
  [330, 346, 0, 26, 'brick'],
  [346, 357, 0, 18, 'spikes'],
  [357, 372, 0, 27, 'brick'],
  [372, 390, 0, 25, 'brick'],
  [390, 398, 0, 28.5, 'brick'],
  [398, 420, 0, 31, 'brick'],

  // ---- The Hushed Deep (a cavern under the keep) ------------------------------------------
  [420, 560, 47, 72, 'roof'],
  [420, 432, 0, 26, 'cavern'],
  [432, 446, 0, 20, 'cavern'],
  [446, 470, 0, 6, 'thorns'],
  [470, 486, 0, 18, 'cavern'],
  [486, 494, 0, 21.5, 'cavern'],
  [494, 510, 0, 19, 'cavern'],
  [510, 524, 0, 6, 'thorns'],
  [524, 544, 0, 21, 'cavern'],
  [544, 560, 0, 23.5, 'cavern'],

  // ---- Threadspire (glide) ----------------------------------------------------------------
  [560, 572, 0, 24, 'marble'],
  [572, 578, 0, 22, 'marble'],
  [578, 596, 0, 48, 'marble'],
  [596, 640, 0, 8, 'thorns'],
  [608, 614, 0, 42, 'marble'],
  [626, 632, 0, 38, 'marble'],
  [640, 660, 0, 34, 'marble'],
  [660, 672, 0, 36, 'marble'],
  [672, 678, 0, 34, 'marble'],
  [678, 700, 0, 58, 'marble'],

  // ---- The Clockwork Gate (light time) ----------------------------------------------------
  [700, 716, 0, 58, 'clock'],
  [716, 746, 0, 10, 'void'],
  [746, 752, 0, 59, 'clock'],
  [752, 762, 0, 10, 'void'],
  [762, 790, 0, 58, 'clock'],
  [790, 830, 0, 60, 'clock'],
  [830, 852, 0, 96, 'clock'],
];
export const HAZARDS = new Set(['pond', 'mist', 'spikes', 'thorns', 'void']);

// One-way platforms (land from above, pass from below, Down + Jump to drop): [x0, x1, y, kind].
const ONEWAYS = [
  [72, 76, 14.6, 'branch'],
  [79, 83, 17, 'branch'],
  [318, 322, 33, 'balcony'],
  [349.5, 353.5, 25, 'beam'],
  [374, 378, 28.5, 'beam'],
  [380, 384, 31.5, 'beam'],
  [500, 504, 24, 'shelf'],
  [664, 668, 40, 'beam'],
  [804, 808, 64, 'beam'],
];

// Moving platforms: x2 slides there and back in x, y2 in y; bounce throws the player up.
const MOVERS = [
  { kind: 'puff', x: 111, y: 12, w: 1.8, bounce: 16 },
  { kind: 'airship', x: 203, x2: 227, y: 23, w: 6, period: 10 },
  { kind: 'chandelier', x: 305, x2: 309, y: 28.5, w: 3, period: 4.5 },
  { kind: 'cap', x: 452, y: 13, w: 2.6, bounce: 16 },
  { kind: 'cap', x: 461, y: 15, w: 2.6, bounce: 16 },
  { kind: 'cap', x: 517, y: 15, w: 2.6, bounce: 19 },
  { kind: 'gear', x: 722, y: 55, y2: 60, w: 3.4, period: 5 },
  { kind: 'gear', x: 731, y: 60, y2: 55, w: 3.4, period: 5 },
  { kind: 'gear', x: 740, y: 56, y2: 61, w: 3.4, period: 5, phase: 0.25 },
  { kind: 'gear', x: 757, y: 57, y2: 60, w: 3.4, period: 4 },
];

// Updrafts: rising columns that lift the player and refill jumps. [x0, x1, y0, y1, lift, max].
const VENTS = [
  [572.3, 577.7, 22, 52, 62, 9],
  [672.3, 677.7, 34, 62, 62, 9],
];

// Collectible motes of light.
export const GEMS = [
  // Bloomvale
  [12, 11.5], [28, 13.5], [51, 11.5], [67, 15.5], [81, 18.5], [94, 14.5], [111, 19.5], [125, 15.5],
  // Skyglass Reach
  [146, 19.5], [157, 19.5], [165, 22.5], [173, 25], [190, 25.5], [215, 27], [249, 27], [262, 25.5],
  // Crimson Keep
  [299, 30.5], [307, 33], [320, 34.5], [338, 27.5], [351.5, 26.5], [376, 30], [382, 33], [409, 32.5],
  // The Hushed Deep
  [426, 27.5], [452, 19], [461, 21], [478, 19.5], [502, 25.5], [517, 20], [534, 22.5], [552, 25],
  // Threadspire
  [575, 40], [587, 49.5], [611, 43.5], [629, 39.5], [650, 35.5], [666, 41.5], [675, 52], [690, 59.5],
  // The Clockwork Gate
  [708, 59.5], [722, 63], [731, 64], [740, 65], [749, 60.5], [757, 63], [776, 59.5], [806, 65.5],
];

// Lanterns: checkpoints. The first is the start.
export const LANTERNS = [
  [3, 10], [48, 10], [136, 15], [186, 24], [274, 24], [360, 27], [424, 26], [474, 18],
  [564, 24], [644, 34], [704, 58], [766, 58],
];

export const GATE = { x: 818, y: 60 };          // the portal at the end of the journey
export const SPAWN = { x: 3, y: 10 };
export const VOID_Y = -6;                       // falling below this: back to the last lantern

// Each zone names the form the player takes (what they can do) and the hero's look.
export const ZONES = [
  { x: -1e9, name: 'Bloomvale', sub: 'Tall grass hums with small round lives', form: 'meadow' },
  { x: 132, name: 'Skyglass Reach', sub: 'Crystals older than the sky hold it up', form: 'crystal' },
  { x: 270, name: 'Crimson Keep', sub: 'The red moon never sets on these walls', form: 'keep' },
  { x: 420, name: 'The Hushed Deep', sub: 'A kingdom of shells, asleep under the stone', form: 'hollow' },
  { x: 560, name: 'Threadspire', sub: 'Every bell is tied to a thread of red silk', form: 'silk' },
  { x: 700, name: 'The Clockwork Gate', sub: 'Here every hour is open at once', form: 'time' },
];

// Forms: what the player can do in each realm. Physics reads these; the hero draws them.
export const FORMS = {
  meadow: { name: 'Wayfarer', airJumps: 1 },
  crystal: { name: 'Crystalbearer', airJumps: 2 },
  keep: { name: 'Moonhunter', airJumps: 1 },
  hollow: { name: 'Lanternkin', airJumps: 1 },
  silk: { name: 'Silkwing', airJumps: 1, glide: -2.4 },
  time: { name: 'Timeweaver', airJumps: 1, gScale: 0.72 },
};

export function zoneAt(x) {
  let z = ZONES[0];
  for (const it of ZONES) if (x >= it.x) z = it;
  return z;
}
export const formAt = (x) => zoneAt(x).form;
export const lookAt = (x) => zoneAt(x).form;

export function buildLevel() {
  const solids = SOLIDS.map(([x0, x1, y0, y1, kind]) => ({ x0, x1, y0, y1, kind, hazard: HAZARDS.has(kind) }));
  const oneways = ONEWAYS.map(([x0, x1, y, kind]) => ({ x0, x1, y, kind }));
  const movers = MOVERS.map((m, i) => ({ id: i, phase: 0, ...m, x0: 0, x1: 0, cx: m.x, top: m.y, px: m.x, py: m.y, dx: 0, dy: 0, squash: 0 }));
  const vents = VENTS.map(([x0, x1, y0, y1, lift, max]) => ({ x0, x1, y0, y1, lift, max }));
  const level = { solids, oneways, movers, vents };
  updateMovers(level, 0);
  for (const m of movers) { m.dx = 0; m.dy = 0; }
  return level;
}

// Places every mover at time t and records how far it moved since the last call.
export function updateMovers(level, t) {
  for (const m of level.movers) {
    let cx = m.x, top = m.y;
    const s = m.period ? (1 - Math.cos((t / m.period + m.phase) * Math.PI * 2)) / 2 : 0;
    if (m.x2 !== undefined) cx = m.x + (m.x2 - m.x) * s;
    if (m.y2 !== undefined) top = m.y + (m.y2 - m.y) * s;
    if (m.bounce) top = m.y + 0.18 * Math.sin(t * 2.2 + m.id);
    else if (m.kind === 'airship') top = m.y + 0.2 * Math.sin(t * 1.3);
    m.dx = cx - m.px; m.dy = top - m.py;
    m.px = m.cx = cx; m.py = m.top = top;
    m.x0 = cx - m.w / 2; m.x1 = cx + m.w / 2;
  }
}
