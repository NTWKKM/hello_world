// Checks that every climb on the main route fits the controller's real reach.
// Run: node tools/check_level.mjs
import { P, makeBody, step } from '../src/physics.js';
import { buildLevel, PEARLS, SHELLS, SHRINE, SPAWN, CAVE_X, updateMovers, REALM_SHELL, VOID_Y, CROWN, formAt } from '../src/level.js';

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

// ---- The realms above ------------------------------------------------------------------
// Reach of each form on flat ground high in the sky (no water up there).
function realmReach(x, script) {
  const lv = { solids: [{ x0: x - 50, x1: x + 50, y0: 190, y1: 200, kind: 'cloud' }], oneways: [], movers: [], vents: [] };
  const b = makeBody(x, 200);
  for (let i = 0; i < 30; i++) step(b, {}, DT, lv, 0);
  let top = b.y, prev = 0;
  for (let i = 0; i < 600; i++) { const inp = script(i, b, prev); prev = b.vy; step(b, inp, DT, lv, 0); top = Math.max(top, b.y); }
  return top - 200;
}
const apexJumps = (i, b, prev) => ({ jump: true, jumpPressed: i === 0 || (prev > 0 && b.vy <= 0) });
const emberReach = realmReach(650, apexJumps);
ok(formAt(650) === 'ember' && emberReach > 5.5, `Emberheart triple jump reaches ${emberReach.toFixed(2)} m`);
const skyReach = realmReach(480, apexJumps);
ok(skyReach < 4.6, `Featherwake keeps a double jump: ${skyReach.toFixed(2)} m`);

// Glide: from the high cloud, the jump to the next one is too far without wings.
function gap(x, y, hold, form = 'sky') {
  const lv = buildLevel();
  const b = makeBody(x, y);
  let t = 0, prev = 0, used = false;
  for (let i = 0; i < 120 * 12; i++) {
    t += DT; updateMovers(lv, t);
    const ground = !!b.ground;
    const edge = ground && !lv.solids.some((s) => b.x + 0.6 > s.x0 && b.x + 0.6 < s.x1 && Math.abs(s.y1 - b.y) < 0.05);
    const apex = !ground && prev > 0 && b.vy <= 0 && !used;
    if (apex) used = true;
    prev = b.vy;
    step(b, { right: true, jump: hold || b.vy > 0 || edge || apex, jumpPressed: edge || apex }, DT, lv, t);
    if ((b.ground && b.x > 551) || b.y < 190) break;
  }
  void form;
  return b;
}
{
  const flap = gap(545, 213.5, false);
  ok(!(flap.ground && flap.x > 560), `without gliding the sky gap is too far (landed at x ${flap.x.toFixed(1)}, y ${flap.y.toFixed(1)})`);
  const glide = gap(545, 213.5, true);
  ok(glide.ground && glide.x > 560, `gliding crosses the sky gap (landed at x ${glide.x.toFixed(1)}, y ${glide.y.toFixed(1)})`);
}

// Ice: the Steppe's long leap needs the ice run-up.
{
  const lv = buildLevel();
  const runLeap = (startX) => {
    const b = makeBody(startX, 191.5);
    let prev = 0, used = false;
    for (let i = 0; i < 120 * 8; i++) {
      const edge = b.ground && b.x > 811.4;
      const apex = !b.ground && prev > 0 && b.vy <= 0 && !used;
      if (apex) used = true;
      prev = b.vy;
      step(b, { right: true, jump: true, jumpPressed: edge || apex }, DT, lv, 0);
      if (b.y < 185 || (b.ground && b.x > 820)) break;
    }
    return b;
  };
  const fast = runLeap(786);
  ok(fast.ground && fast.x > 824, `a run along the ice clears the 12 m gap (x ${fast.x.toFixed(1)})`);
  const slow = runLeap(809);
  ok(!(fast.ground && slow.ground && slow.x > 824), `a standing start does not (x ${slow.x.toFixed(1)}, y ${slow.y.toFixed(1)})`);
}

// Lava burns; a burn or a fall sends the player back, so the game must see the event.
{
  const lv = buildLevel();
  const b = makeBody(700, 196);
  let burned = false;
  for (let i = 0; i < 240 && !burned; i++) { step(b, {}, DT, lv, 0); burned = b.events.includes('burn'); }
  ok(burned, 'falling into the lava lake raises a burn event');
}
ok(SHELLS.slice(REALM_SHELL).every(([, y]) => y > VOID_Y + 20), 'every realm shell sits well above the void line');
ok(!inside(CROWN.x, CROWN.y + 0.5), 'the Aurora Crown stands in open space');

// The Lightwell: the way from the sea to the realms is a place, not a teleport. From the
// shrine, walk into the column, ride it out of the sea and up past the clouds, step onto the stack.
{
  const lv = buildLevel();
  const b = makeBody(SHRINE.x, SHRINE.y);
  let t = 0, top = -1e9, landed = false, ride = 0;
  for (let i = 0; i < 120 * 40 && !landed; i++) {
    t += DT; updateMovers(lv, t);
    const rising = b.x > 433.5 && b.y < 204;
    if (rising) ride += DT;
    top = Math.max(top, b.y);
    step(b, { right: !rising || b.vy < 0, jump: false }, DT, lv, t);
    landed = !!b.ground && b.y > 190 && b.x > 438;
  }
  ok(landed, `walking from the shrine, the Lightwell carries the player up to the sea stack (${landed ? `x ${b.x.toFixed(1)}, y ${b.y.toFixed(1)}, ${ride.toFixed(1)} s riding` : `stopped at x ${b.x.toFixed(1)}, y ${b.y.toFixed(1)}`})`);
  // Held against the stack wall the whole way, the player still rises.
  const w = makeBody(436, -19);
  for (let i = 0; i < 120 * 12; i++) step(w, { right: true }, DT, lv, 0);
  ok(w.y > 190, `pressed against the wall, the column still lifts to y ${w.y.toFixed(1)}`);
  // The tower top is one jump below Cloudreach's first cloud.
  ok(200 - 197 < landReach - 0.4, 'sea stack -> first cloud is one double jump');
}

// Realm playthrough: a bot from the Cloudreach shell to the Aurora Crown. Waypoints are
// [x, y, how]: 'land' (reach and stand), 'lift' (hover in an updraft until above y),
// or a mover id (wait at the edge until it comes, then jump on).
{
  const ROUTE = [
    [484, 202, 'land'], [496, 204.5, 'land'], [0, 0, 7], [530, 203, 'land'],
    [537.7, 214.5, 'lift'], [545, 213.5, 'land'], [567, 208, 'land'], [600, 206, 'land'],
    [622, 203, 'land'], [631, 206.5, 'land'], [641, 201, 'land'], [649, 190, 'land'], [660, 197, 'land'],
    [670, 201, 'land'], [681, 205.5, 'land'], [693, 202, 'land'], [0, 0, 9], [724.5, 191, 'land'],
    [745, 194.5, 'land'], [775, 192, 'land'], [829, 190, 'land'], [0, 0, 10], [862, 191, 'land'], [888, 193.5, 'land'],
  ];
  const lv = buildLevel();
  const [sx, sy] = SHELLS[REALM_SHELL];
  const b = makeBody(sx, sy);
  let t = 0, k = 0, prevVy = 0, reached = false, lost = '', usedApex = false, launch = 0;
  const groundBelow = (x, y, depth = 14) => [...lv.solids, ...lv.movers].some((s) => s.kind !== 'lava' && x > s.x0 && x < s.x1 && (s.y1 ?? s.top) <= y + 0.05 && (s.y1 ?? s.top) > y - depth);
  for (let i = 0; i < 120 * 300 && !reached && !lost; i++) {
    t += DT;
    updateMovers(lv, t);
    let [tx, ty, how] = ROUTE[k] ?? [CROWN.x, CROWN.y, 'land'];
    let mover = null;
    if (typeof how === 'number') { mover = lv.movers[how]; tx = mover.cx; ty = mover.top; }
    const dx = tx - b.x;
    const near = Math.abs(dx) < (mover ? mover.w / 2 - 0.3 : 1.2);
    if (how === 'lift' ? (near && b.y > ty) : (near && b.y > ty - 0.3 && (b.ground || b.events.includes('bounce')) && (!mover || b.ground === mover))) { k++; launch = 0; }
    if (b.ground) usedApex = false;
    const apex = prevVy > 0 && b.vy <= 0.3 && !usedApex;
    prevVy = b.vy;
    // Mover waypoints: wait on the ledge until the mover is close, then go.
    let hold = false;
    if (mover && b.ground && b.ground !== mover && launch <= 0 && b.x > b.ground.x1 - 0.9) {
      const gapToMover = mover.x0 - b.ground.x1;
      if (gapToMover > 0 && gapToMover < 4.6 && mover.dx <= 0.0001) launch = 1.4; else hold = true;
    }
    // Riding a mover: stay on until it carries you close to the next ledge.
    if (!mover && b.ground?.mover && launch <= 0) {
      const dest = lv.solids.find((s) => tx >= s.x0 && tx <= s.x1 && Math.abs(s.y1 - ty) < 0.1);
      if (dest && dest.x0 - b.ground.x1 > 4.6) hold = true; else launch = 1.4;
    }
    // While riding, stand near the front of the mover, like a player would.
    const ride = hold && b.ground?.mover ? Math.sign(b.ground.x1 - 0.7 - b.x) : 0;
    launch -= DT;
    const below = b.y < ty - 0.3;
    const blocked = Math.abs(b.vx) < 0.5 && b.ground && Math.abs(dx) > 1.2;
    const ahead = b.x + Math.sign(dx) * 0.7;
    const edge = b.ground && !groundBelow(ahead, b.y) && Math.abs(dx) > 1;
    const wait = (how === 'lift' && near) || (below && near && !b.ground);
    const noFloor = !groundBelow(b.x + Math.sign(dx) * 2.5, b.y - 0.4, 24);
    const press = !hold && (
      (b.ground && (blocked || edge || (below && Math.abs(dx) < 6))) ||
      (!b.ground && apex && (below || noFloor) && how !== 'lift'));
    if (press && !b.ground) usedApex = b.airJumps <= 1;
    step(b, { right: ride > 0 || (!hold && !wait && dx > 0.4), left: ride < 0 || (!hold && !wait && dx < -0.4), jump: true, jumpPressed: press }, DT, lv, t);
    if (b.events.includes('burn')) lost = 'burned';
    if (b.y < VOID_Y) lost = 'fell';
    if (Math.abs(b.x - CROWN.x) < 2.5 && Math.abs(b.y - CROWN.y) < 4) reached = true;
  }
  ok(reached, `bot crosses the realms to the Aurora Crown ${reached ? `in ${t.toFixed(0)} s` : `(${lost || 'stalled'} at x ${b.x.toFixed(1)}, y ${b.y.toFixed(1)}, waypoint ${k})`}`);
}

process.exit(failed ? 1 : 0);
