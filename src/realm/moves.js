// Side-view movement as plain data, with no Phaser import: the game and tools/check_realm.mjs
// run exactly the same code, so a level that passes the checker is passable in the game.
export const T = 16;
export const BODY = { w: 14, h: 40 };
export const TILE = { air: 0, solid: 1, oneway: 2, spike: 3 };
export const MOVE = {
  run: 190, accel: 1500, gravity: 1150, fall: 620, jump: -445, airJump: -400,
  dash: 430, dashTime: 0.17, dashCool: 0.38, slide: 85, wallX: 185, wallY: -425, wallLock: 0.1,
  coyote: 0.1, wallCoyote: 0.09, buffer: 0.12, dropTime: 0.2, cut: -170,
};
const HALF = BODY.w / 2, EPS = 0.01;
const maxAirJumps = (can) => (can?.updraft ? 2 : 1);

export const fresh = (x, y, can) => ({
  x, y, vx: 0, vy: 0, face: 1, floor: false, wall: 0, lastWall: 0, wallT: 0, coyote: 0, buffer: 0,
  dash: 0, dashCool: 0, dashes: 1, airJumps: maxAirJumps(can), lock: 0, drop: 0, free: false, events: [],
});

const cell = (v) => Math.floor(v / T);

function solidColumn(at, px, y) {
  for (let ty = cell(y - BODY.h + EPS); ty <= cell(y - EPS); ty++) if (at(cell(px), ty) === TILE.solid) return true;
  return false;
}

// What the feet would rest on at height y: a solid row, or a one-way row they started above.
function floorRow(at, s, y) {
  const ty = cell(y), x0 = cell(s.x - HALF + EPS), x1 = cell(s.x + HALF - EPS);
  let oneway = false;
  for (let tx = x0; tx <= x1; tx++) {
    const t = at(tx, ty);
    if (t === TILE.solid) return TILE.solid;
    if (t === TILE.oneway && s.drop <= 0 && s.y <= ty * T + EPS) oneway = true;
  }
  return oneway ? TILE.oneway : 0;
}

function move(s, dt, at) {
  const nx = s.x + s.vx * dt, dir = Math.sign(s.vx);
  if (dir && solidColumn(at, nx + dir * HALF - (dir < 0 ? 0 : EPS), s.y)) {
    const edge = cell(nx + dir * HALF - (dir < 0 ? 0 : EPS));
    s.x = dir > 0 ? edge * T - HALF : (edge + 1) * T + HALF;
    s.vx = 0;
  } else s.x = nx;

  const ny = s.y + s.vy * dt;
  s.floor = false;
  s.on = 0;
  if (s.vy >= 0) {
    const on = floorRow(at, s, ny + EPS);
    if (on) { s.y = cell(ny + EPS) * T; s.floor = true; s.on = on; s.hit = s.vy; s.vy = 0; } else s.y = ny;
  } else {
    const head = cell(ny - BODY.h), x0 = cell(s.x - HALF + EPS), x1 = cell(s.x + HALF - EPS);
    let bump = false;
    for (let tx = x0; tx <= x1; tx++) bump ||= at(tx, head) === TILE.solid;
    if (bump) { s.y = (head + 1) * T + BODY.h; s.vy = 0; } else s.y = ny;
  }

  s.wall = 0;
  for (const d of [1, -1]) {
    const tx = cell(s.x + d * (HALF + 1));
    if (at(tx, cell(s.y - 30)) === TILE.solid && at(tx, cell(s.y - 10)) === TILE.solid) s.wall = d;
  }
}

// inp: left right down jump jumpPressed dashPressed still. can: { dash, grip, updraft }.
export function step(s, inp, dt, can, at) {
  const want = inp.still ? 0 : inp.right - inp.left, M = MOVE;
  for (const k of ['coyote', 'buffer', 'wallT', 'dashCool', 'lock', 'drop']) s[k] -= dt;
  if (s.floor) { s.coyote = M.coyote; s.airJumps = maxAirJumps(can); s.dashes = 1; }
  if (inp.jumpPressed) s.buffer = M.buffer;

  if (inp.dashPressed && can.dash && !inp.still && s.dash <= 0 && s.dashCool <= 0 && s.dashes > 0) {
    if (want) s.face = want;
    Object.assign(s, { dash: M.dashTime, dashCool: M.dashCool + M.dashTime, dashes: 0, free: false, lock: 0 });
    s.events.push('dash');
  }
  if (s.dash > 0) {
    s.dash -= dt;
    s.vx = s.face * M.dash;
    s.vy = 0;
  } else {
    if (s.lock <= 0) {
      const dv = want * M.run - s.vx, lim = M.accel * dt * (s.floor ? 1 : 0.7);
      s.vx = Math.abs(dv) <= lim ? want * M.run : s.vx + Math.sign(dv) * lim;
      if (want) s.face = want;
    }
    s.vy = Math.min(s.vy + M.gravity * dt, M.fall);
    s.sliding = !!(can.grip && !s.floor && s.wall && want === s.wall && s.vy > 0);
    if (s.sliding) s.vy = Math.min(s.vy, M.slide);
    if (can.grip && s.wall && !s.floor) { s.lastWall = s.wall; s.wallT = M.wallCoyote; }
    if (s.buffer > 0 && !inp.still) {
      if (inp.down && s.floor && s.on === TILE.oneway) { s.drop = M.dropTime; s.buffer = s.coyote = 0; }
      else if (s.coyote > 0) { s.vy = M.jump; s.free = false; s.buffer = s.coyote = 0; s.events.push('jump'); }
      else if (s.wallT > 0) {
        Object.assign(s, { vy: M.wallY, vx: -s.lastWall * M.wallX, lock: M.wallLock, face: -s.lastWall, buffer: 0, wallT: 0, airJumps: maxAirJumps(can), dashes: 1, free: false });
        s.events.push('wall');
      } else if (s.airJumps > 0) { s.vy = M.airJump; s.airJumps--; s.buffer = 0; s.free = false; s.events.push('air'); }
    }
    if (s.vy >= 0) s.free = false;
    if (!inp.jump && s.vy < M.cut && !s.free) s.vy = M.cut;       // short hop on early release
  }
  const was = s.floor;
  move(s, dt, at);
  if (s.floor && !was) s.events.push('land');
}

// Tile type under any part of the body (used for spikes).
export function touching(s, type, at) {
  for (let ty = cell(s.y - BODY.h + 6); ty <= cell(s.y - 1); ty++) {
    for (let tx = cell(s.x - 4); tx <= cell(s.x + 4); tx++) if (at(tx, ty) === type) return true;
  }
  return false;
}
