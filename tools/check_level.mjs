// Checks that every climb on the main route fits the controller's real reach.
// Run: node tools/check_level.mjs
import { P, makeBody, step } from '../src/physics.js';
import { buildLevel, PEARLS, SHELLS, SHRINE, SPAWN, CAVE_X, updateMovers } from '../src/level.js';

const DT = 1 / 120;
let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) failed++; };

// Measures the highest feet position reached from a flat floor at y = floorY with a script.
function reach(floorY, script, { water = false } = {}) {
  const level = { solids: [{ x0: -50, x1: 50, y0: floorY - 10, y1: floorY }], oneways: [], movers: [], vents: [] };
  const b = makeBody(0, floorY);
  const surfY = water ? 0 : -1e6;
  // Put the floor deep under water or far above it.
  const shift = water ? -30 : 30;
  for (const s of level.solids) { s.y0 += shift; s.y1 += shift; }
  b.y += shift;
  for (let i = 0; i < 30; i++) step(b, {}, DT, level, 0);   // settle on the floor first
  let top = b.y, prevVy = 0;
  for (let i = 0; i < 600; i++) {
    const inp = script(i, b, prevVy);
    prevVy = b.vy;
    step(b, inp, DT, level, 0);
    top = Math.max(top, b.y);
  }
  void surfY;
  return top - (floorY + shift);
}

const hold = (i, b, prev) => ({ jump: true, jumpPressed: i === 0 || (prev > 0 && b.vy <= 0 && !b._used && (b._used = true)) });
const landReach = reach(0, hold);
ok(landReach > 4, `land jump + air jump reaches ${landReach.toFixed(2)} m`);
const single = reach(0, (i) => ({ jump: true, jumpPressed: i === 0 }));
ok(single > 2.3, `single land jump reaches ${single.toFixed(2)} m`);

// Under water: jump, then stroke each time the diver stops rising.
const seaScript = (i, b, prev) => {
  const apex = prev > 0 && b.vy <= 0.4;
  return { jump: true, jumpPressed: i === 0 || apex };
};
const seaReach = reach(0, seaScript, { water: true });
ok(seaReach > 7, `under water jump + ${P.strokes} strokes reaches ${seaReach.toFixed(2)} m`);

// Floating at the surface, then leaping out and using the air jump.
{
  const level = { solids: [], oneways: [], movers: [], vents: [] };
  const b = makeBody(0, -1.5);
  for (let i = 0; i < 240; i++) step(b, {}, DT, level, 0);
  const floatFeet = b.y;
  let top = b.y, prev = 0, used = false;
  for (let i = 0; i < 300; i++) {
    const apex = prev > 0 && b.vy <= 0 && !b.water && !used;
    if (apex) used = true;
    prev = b.vy;
    step(b, { jump: true, jumpPressed: i === 0 || apex }, DT, level, 0);
    top = Math.max(top, b.y);
  }
  ok(top > 2.6, `surface leap + air jump lifts the feet from ${floatFeet.toFixed(2)} to ${top.toFixed(2)} m`);
}

// Jellyfish bounce height under water.
{
  const level = { solids: [], oneways: [], movers: [{ kind: 'jelly', x0: -1, x1: 1, top: -30, dx: 0, dy: 0, bounce: 13.5 }], vents: [] };
  const b = makeBody(0, -28);
  let top = -1e9, bounced = false;
  for (let i = 0; i < 600; i++) {
    step(b, {}, DT, level, 0);
    if (b.events.includes('bounce')) bounced = true;
    if (bounced) top = Math.max(top, b.y);
  }
  ok(bounced && top + 30 > 4.8, `jelly bounce lifts ${(top + 30).toFixed(2)} m`);
}

// Data sanity: pickups and checkpoints must not sit inside solid rock.
const level = buildLevel();
updateMovers(level, 0);
const inside = (x, y) => level.solids.some((s) => x > s.x0 && x < s.x1 && y > s.y0 + 0.01 && y < s.y1 - 0.01);
ok(!PEARLS.some(([x, y]) => inside(x, y)), `${PEARLS.length} pearls are in open space`);
ok(!SHELLS.some(([x, y]) => inside(x, y + 0.2)), `${SHELLS.length} shells stand on open ground`);
ok(!inside(SHRINE.x, SHRINE.y + 0.5), 'the shrine stands in open space');

// Main-route climbs: [label, rise in metres, mode]. Mode reach is measured above.
const climbs = [
  ['beach -> pier', 1.4, 'land'],
  ['buoy -> far pier (wave trough)', 2.4 - (0.25 - 0.5), 'land'],
  ['crate -> crow\'s nest', 8.6 - 6, 'land'],
  ['seabed -> tall coral', -4.6 - -9, 'sea'],
  ['kelp floor -> first kelp top', -15 - -18, 'sea'],
  ['kelp top -> rock ledge', -8 - -9.8, 'sea'],
  ['galleon floor -> barrel', -22 - -24, 'sea'],
  ['barrel -> galleon deck', -17 - -22, 'sea'],
  ['trench floor -> first jelly (bob high)', -34.05 - -38, 'sea'],
];
const limit = { land: landReach, sea: seaReach };
for (const [label, rise, mode] of climbs) ok(rise < limit[mode] - 0.4, `${label}: ${rise.toFixed(2)} m of ${limit[mode].toFixed(2)} m`);

const vent = level.vents[0];
const pillar = level.solids.find((s) => s.kind === 'rock' && s.x0 === 147);
ok(vent.y1 > pillar.y1 + 0.5, `vent top ${vent.y1} clears the pillar top ${pillar.y1}`);

// The surface is no shortcut: a swimmer who never dives stops at Gullhorn Isle.
{
  const lv = buildLevel();
  const b = makeBody(160, -1);
  let t = 0;
  for (let i = 0; i < 120 * 30; i++) { t += DT; updateMovers(lv, t); step(b, { right: true, jump: true, jumpPressed: i % 50 === 0 }, DT, lv, t); }
  ok(b.x < CAVE_X, `surface swimmer stops at x ${b.x.toFixed(1)}, before the cave at ${CAVE_X}`);
}

// Playthrough: a bot walks right, jumping or swimming up toward route waypoints where a
// plain run would stall. It must reach the shrine from the spawn without teleporting.
{
  const ROUTE = [
    [216, -15], [221.2, -12.4], [226.2, -9.8], [236, -8],
    [345, -34.5], [352, -30], [359, -25.5], [366, -21.5], [378, -18],
  ];
  const lv = buildLevel();
  const b = makeBody(SPAWN.x, SPAWN.y);
  let t = 0, k = 0, prevVy = 0, dive = 0, reached = false;
  for (let i = 0; i < 120 * 400 && !reached; i++) {
    t += DT;
    updateMovers(lv, t);
    const [tx, ty] = ROUTE[k] ?? [1e9, -1e9];
    const dx = tx - b.x;
    const near = Math.abs(dx) < 1.2;
    if (near && b.y > ty - 0.3 && (b.ground || b.events.includes('bounce'))) k++;
    const below = b.y < ty - 0.3 && Math.abs(dx) < 7;
    const blocked = Math.abs(b.vx) < 0.5 && !b.float;
    if (b.float && Math.abs(b.vx) < 0.5) dive = 2.5;
    dive -= DT;
    const apex = prevVy > 0 && b.vy <= 0.3;
    prevVy = b.vy;
    // While climbing to a waypoint, hold position under it until high enough.
    const wait = below && near && !b.ground;
    const press = i % 6 === 0 && dive <= 0 && (
      (b.ground && (blocked || below)) || (b.water && !b.ground && !b.float && (apex || b.vy < -2) && (below || blocked)) ||
      (b.float && i % 90 === 0) || (!b.water && !b.ground && blocked));
    step(b, { right: !wait && dx > 0.4, left: !wait && dx < -0.4, down: dive > 0, jump: true, jumpPressed: press }, DT, lv, t);
    if (Math.abs(b.x - SHRINE.x) < 2.5 && Math.abs(b.y - SHRINE.y) < 6) reached = true;
  }
  ok(reached, `bot reaches the shrine from the spawn ${reached ? `in ${t.toFixed(0)} s` : `(stopped at x ${b.x.toFixed(1)}, y ${b.y.toFixed(1)}, next waypoint ${k})`}`);
}

process.exit(failed ? 1 : 0);
