// Checks the level against the real controller.
//   1. Reach: how high and far each form can jump.
//   2. Placement: motes and lanterns are not buried, lanterns stand on ground.
//   3. Route: a planning bot walks from the spawn to the Gate with the real physics,
//      trying waits, run-ups and air-jump timings at every stop, and reports where it gets stuck.
// Run: node tools/check_level.mjs
import { P, makeBody, step } from '../src/physics.js';
import { buildLevel, updateMovers, GEMS, LANTERNS, GATE, SPAWN, VOID_Y, FORMS } from '../src/level.js';

const DT = 1 / 120;
let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'ok  ' : 'FAIL'} ${msg}`); if (!cond) failed++; };

// ---- 1. reach -----------------------------------------------------------------------------
// Highest feet position from a flat floor, using every air jump at its apex. The form is
// picked by placing the floor inside that realm.
const FORM_X = { meadow: 10, crystal: 200, keep: 300, hollow: 500, silk: 600, time: 760 };
function reach(form) {
  const x = FORM_X[form];
  const level = { solids: [{ x0: x - 50, x1: x + 50, y0: 90, y1: 100 }], oneways: [], movers: [], vents: [] };
  const b = makeBody(x, 100);
  for (let i = 0; i < 30; i++) step(b, {}, DT, level);
  let top = b.y, prev = 0;
  for (let i = 0; i < 900; i++) {
    const apex = i > 0 && prev > 0 && b.vy <= 0;
    prev = b.vy;
    step(b, { jump: true, jumpPressed: i === 0 || apex }, DT, level);
    top = Math.max(top, b.y);
  }
  return top - 100;
}
for (const f of Object.keys(FORMS)) {
  const r = reach(f);
  ok(r > 4 + FORMS[f].airJumps - 1, `${FORMS[f].name.padEnd(14)} reaches ${r.toFixed(2)} m`);
}

const level = buildLevel();

// ---- 2. placement -------------------------------------------------------------------------
const inside = (x, y) => level.solids.some((s) => x > s.x0 && x < s.x1 && y > s.y0 && y < s.y1);
GEMS.forEach(([x, y], i) => ok(!inside(x, y), `mote ${i} at (${x}, ${y}) is in the open`));
LANTERNS.forEach(([x, y], i) => {
  const on = level.solids.find((s) => !s.hazard && x > s.x0 && x < s.x1 && Math.abs(s.y1 - y) < 0.01);
  ok(!!on && !inside(x, y + 0.5), `lantern ${i} at (${x}, ${y}) stands on ground`);
});

// ---- 3. route -----------------------------------------------------------------------------
// The level's movers depend only on time, so a plan can be tried on a copy and replayed.
function cloneLevel(src) {
  return { solids: src.solids, oneways: src.oneways, vents: src.vents, movers: src.movers.map((m) => ({ ...m })) };
}
const clone = (b) => ({ ...b, events: [], ground: b.ground });

// Runs a plan from (body, t). Returns the end state when the body stands on new ground
// further right, or null when it gets hurt, falls out or times out.
function tryPlan(body, t, plan, lv, record) {
  const b = clone(body);
  // Re-link the ground to this copy's movers.
  if (b.ground?.mover) b.ground = lv.movers[b.ground.id];
  const start = b.ground;
  const startRight = start ? (start.mover ? start.x1 : start.x1) : b.x;
  let prev = 0, jumps = 0;
  const frames = Math.round((plan.wait + plan.run + 6) / DT);
  for (let i = 0; i < frames; i++) {
    const tt = t + i * DT;
    const k = i * DT;
    const moving = k >= plan.wait;
    const jumpAt = plan.wait + plan.run;
    let jumpPressed = false;
    if (Math.abs(k - jumpAt) < DT / 2 && plan.jump) { jumpPressed = true; jumps = 1; }
    if (plan.jump && k > jumpAt && !b.ground && jumps <= plan.air) {
      const apex = prev > 0 && b.vy <= 0;
      const early = plan.early && k > jumpAt + plan.early * jumps;
      if ((plan.early ? early : apex) && jumps <= plan.air) { jumpPressed = true; jumps++; }
    }
    prev = b.vy;
    updateMovers(lv, tt + DT);
    step(b, { right: moving, jump: plan.jump && k >= jumpAt, jumpPressed }, DT, lv);
    record?.(b);
    if (b.events.includes('hurt') || b.y < VOID_Y) return null;
    if (b.x > GATE.x - 1 && b.ground) return { b, t: tt + DT };
    if (b.ground && b.ground !== start && k > jumpAt) {
      const right = b.ground.mover ? b.ground.x1 : b.ground.x1;
      if (right > startRight + 0.01) return { b, t: tt + DT };
    }
  }
  return null;
}

function* plans() {
  for (let wait = 0; wait <= 10; wait += 0.25) {
    yield { wait, run: 0, jump: false, air: 0 };
    for (let run = 0; run <= 3; run += 0.05) {
      for (const air of [0, 1, 2]) {
        yield { wait, run, jump: true, air };
        if (air) for (const early of [0.18, 0.3]) yield { wait, run, jump: true, air, early };
      }
    }
  }
}

let body = makeBody(SPAWN.x, SPAWN.y);
let t = 0;
const lv = cloneLevel(level);
for (let i = 0; i < 30; i++) { updateMovers(lv, t + DT); step(body, {}, DT, lv); t += DT; }
let hops = 0, stuck = null;
const visited = new Set();
while (body.x < GATE.x - 1 && hops < 400) {
  let done = null;
  for (const plan of plans()) {
    const res = tryPlan(body, t, plan, cloneLevel(lv));
    if (res) { done = res; break; }
  }
  if (!done) { stuck = body; break; }
  body = done.b; t = done.t;
  updateMovers(lv, t);
  if (body.ground?.mover) body.ground = lv.movers[body.ground.id];
  const key = `${Math.round(body.x)}:${Math.round(body.y)}`;
  if (visited.has(key) && !body.ground?.mover) { stuck = body; break; }
  visited.add(key);
  hops++;
}
const reachedGate = body.x >= GATE.x - 1;
ok(
  !stuck && reachedGate,
  stuck
    ? `route stuck at x ${stuck.x.toFixed(1)}, y ${stuck.y.toFixed(1)}`
    : !reachedGate
      ? `route hit ${hops}-hop limit without reaching the Gate (x ${body.x.toFixed(1)}, y ${body.y.toFixed(1)})`
      : `route reaches the Gate in ${hops} hops, ${t.toFixed(0)} s of game time`
);

process.exitCode = failed ? 1 : 0;
console.log(failed ? `${failed} check(s) failed` : 'all checks passed');
