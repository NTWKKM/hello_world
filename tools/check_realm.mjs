// Plays maps/realm.json with the game's own movement code and checks the ability gates:
//   node tools/check_realm.mjs
// Every standing tile is a node; every jump the sampled inputs can make is an edge.
import { readFileSync } from 'node:fs';
import { T, TILE, fresh, step, touching } from '../src/realm/moves.js';

const R = JSON.parse(readFileSync(new URL('../maps/realm.json', import.meta.url)));
const DT = 1 / 60;
const tileOf = (o) => [Math.floor(o.x / T), Math.round(o.y / T)];
const key = (tx, row) => row * R.w + tx;
const name = (k) => {
  const x = k % R.w, y = Math.floor(k / R.w), r = R.rooms.find((q) => x >= q.x && x < q.x + q.w && y >= q.y && y < q.y + q.h);
  return `${r?.id}(${x},${y})`;
};

function policies(can) {
  const list = [];
  for (const dir of [-1, 1]) list.push({ dir, jump: false });                      // walk off
  for (const dir of [-1, 0, 1]) {
    list.push({ dir, jump: true, drop: true });
    for (const edge of dir ? [false, true] : [false]) {
      for (const hold of [0.06, 0.16, 0.6]) {
        for (const turn of dir ? [9, 0.3, 0.6] : [9]) {
          for (const air of can.updraft ? [9, 0.25, 0.4, 0.6, 0.8] : [9]) {
            for (const dash of can.dash && dir ? [9, 0.2, 0.38, 0.55, 0.75] : [9]) list.push({ dir, jump: true, edge, hold, turn, air, dash });
          }
        }
      }
    }
    if (can.grip && dir) for (const bail of [9, 0.6, 1.2, 2]) list.push({ dir, jump: true, climb: true, hold: 0.6, turn: 9, air: 9, dash: 9, bail });
  }
  return list;
}

function* fly(node, p, can, at) {
  const s = fresh((node % R.w) * T + 8, Math.floor(node / R.w) * T);
  s.floor = true;
  s.on = at(node % R.w, Math.floor(node / R.w));
  s.face = p.dir || 1;
  s.vx = p.jump && !p.drop ? p.dir * 190 : 0;
  const inp = { left: false, right: false, down: !!p.drop, jump: false, jumpPressed: false, dashPressed: false, still: false };
  let left = false, t = 0, air = 0, launched = !p.jump, dir = p.dir, pressed = 0;
  for (let i = 0; i < (p.climb ? 420 : 170); i++, t += DT) {
    inp.jumpPressed = inp.dashPressed = false;
    if (!launched && (!p.edge || (!s.floor && s.coyote < 0.03) || t > 1.2)) { inp.jumpPressed = true; launched = true; air = t; }
    const ta = t - air;
    if (launched && p.jump) {
      inp.jump = p.drop ? false : ta < p.hold || ta > p.air || p.climb;
      if (p.air < 9 && ta >= p.air && pressed < 1) { inp.jumpPressed = true; pressed = 1; }
      if (p.dash < 9 && Math.abs(ta - p.dash) < DT / 2 + 1e-9) inp.dashPressed = true;
      if (p.turn < 9 && ta > p.turn) dir = -p.dir;
      if (p.climb) {                                   // hug a wall and kick off it again and again
        if (s.wall) dir = s.wall;
        if (ta > p.bail) dir = -p.dir;
        if (s.wall && s.vy > -60 && !s.floor) inp.jumpPressed = true;
      }
    }
    inp.left = dir < 0;
    inp.right = dir > 0;
    step(s, inp, DT, can, at);
    if (touching(s, TILE.spike, at)) return;
    if (!s.floor) left = true;
    else {
      for (const dx of [-6, 0, 6]) {
        const tx = Math.floor((s.x + dx) / T), row = Math.round(s.y / T), k = at(tx, row);
        if (k === TILE.solid || k === TILE.oneway) yield key(tx, row);
      }
      if (left) return;
    }
  }
}

function explore(start, can, open) {
  const grid = Uint8Array.from(R.solid);
  for (const d of R.doors) if (open.has(d.id)) for (let y = d.y; y < d.y + d.h; y++) grid.fill(0, y * R.w + d.x, y * R.w + d.x + d.w);
  const at = (x, y) => (x < 0 || y < 0 || x >= R.w || y >= R.h ? TILE.solid : grid[y * R.w + x]);
  const P = policies(can), edges = new Map(), queue = [start];
  edges.set(start, new Set());
  for (let i = 0; i < queue.length; i++) {
    const n = queue[i], out = edges.get(n);
    for (const p of P) for (const m of fly(n, p, can, at)) {
      out.add(m);
      if (!edges.has(m)) { edges.set(m, new Set()); queue.push(m); }
    }
  }
  return edges;
}

// Nodes of the graph that can get to one of the goals.
function returns(edges, goals) {
  const back = new Map();
  for (const [a, out] of edges) for (const b of out) (back.get(b) ?? back.set(b, []).get(b)).push(a);
  const ok = new Set(goals), queue = [...goals];
  for (let i = 0; i < queue.length; i++) for (const a of back.get(queue[i]) ?? []) if (!ok.has(a)) { ok.add(a); queue.push(a); }
  return ok;
}

let failed = 0;
const check = (ok, text) => { console.log(`  ${ok ? 'ok  ' : 'FAIL'} ${text}`); if (!ok) failed++; };
// A pickup counts as reached from any standing tile close enough to touch it.
const has = (edges, o) => { const [x, y] = tileOf(o); return [0, 1, -1].some((d) => edges.has(key(x + d, y))); };
const shrine = (id) => R.shrines.find((s) => s.id === id);
const lamp = (id) => R.lamps.find((s) => s.id === id);
const vessel = (id) => R.vessels.find((s) => s.id === id);

const STAGES = [
  { can: {}, reach: { shrine: ['dash'], lamp: ['town', 'roots'], vessel: ['roots'] }, never: { shrine: ['grip', 'updraft'], lamp: ['archive', 'keep', 'reach'], vessel: ['sump', 'well'] } },
  { can: { dash: true }, reach: { shrine: ['grip'], lamp: ['archive'], vessel: ['sump'] }, never: { shrine: ['updraft'], lamp: ['keep', 'reach'], vessel: ['well'] } },
  { can: { dash: true, grip: true }, reach: { shrine: ['updraft'], lamp: ['keep'], vessel: ['well'] }, never: { lamp: ['reach'] } },
  { can: { dash: true, grip: true, updraft: true }, reach: { lamp: ['reach'] }, never: {} },
];
const find = { shrine, lamp, vessel };
const open = new Set(), [sx, sy] = tileOf(R.spawn), home = key(sx, sy), order = ['dash', 'grip', 'updraft'];
STAGES.forEach((st, i) => {
  console.log(`abilities: ${Object.keys(st.can).join(' + ') || 'none'}`);
  let edges;
  for (let again = true; again;) {                      // levers open doors, doors open the map
    again = false;
    edges = explore(home, st.can, open);
    for (const l of R.levers) if (!open.has(l.id) && has(edges, l)) { open.add(l.id); again = true; }
  }
  console.log(`  ${edges.size} standing tiles, open doors: ${[...open].join(' ') || '-'}`);
  for (const [k, ids] of Object.entries(st.reach)) for (const id of ids) check(has(edges, find[k](id)), `${k} ${id} is reachable`);
  for (const [k, ids] of Object.entries(st.never)) for (const id of ids) check(!has(edges, find[k](id)), `${k} ${id} is still locked`);
  // No dead ends: every reachable tile leads home, or to the next ability.
  const goals = [home];
  const next = order[i] && shrine(order[i]);
  if (next) { const [x, y] = tileOf(next); if (edges.has(key(x, y))) goals.push(key(x, y)); }
  const ok = returns(edges, goals), stuck = [...edges.keys()].filter((k) => !ok.has(k));
  check(!stuck.length, `no dead ends${stuck.length ? `: ${stuck.length} tiles, e.g. ${stuck.slice(0, 6).map(name).join(' ')}` : ''}`);
  if (i === STAGES.length - 1) {
    open.add('dark');
    edges = explore(home, st.can, open);
    check(has(edges, R.boss), 'boss is reachable once the dark door opens');
    const lost = R.embers.filter((e) => { const [x, y] = [Math.floor(e.x / T), Math.floor(e.y / T) + 1]; return ![-3, -2, -1, 0, 1, 2, 3].some((dx) => [0, 1, 2, 3, 4].some((dy) => edges.has(key(x + dx, y + dy)))); });
    check(!lost.length, `all ${R.embers.length} embers are in reach${lost.length ? ` (not: ${lost.map((e) => [Math.floor(e.x / T), Math.floor(e.y / T)]).join(" | ")})` : ''}`);
  }
});
process.exit(failed ? 1 : 0);
