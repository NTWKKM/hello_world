// Platformer controller: land running and jumping, floating at the surface, and floaty
// underwater movement with a limited number of swim strokes. Above the sea the form of the
// current realm adds its ability: glide (sky), a third jump (ember), ice running (frost).
// Pure JS so Node can test it.
import { wave, formAt, FORMS } from './level.js';

export const P = {
  w: 0.62, h: 1.5,
  gAir: -34, gWater: -9.5, dragWater: 1.0,
  run: 7.2, swim: 5.2,
  jump: 12.8, airJump: 11, surfJump: 14.5, seaJump: 8.8, stroke: 6.6, strokes: 3,
  coyote: 0.1, buffer: 0.13, maxFall: -22, maxSink: -4.2, ventLift: 30, ventMax: 7.5,
};

export function makeBody(x, y) {
  return {
    x, y, vx: 0, vy: 0, facing: 1, ground: null, water: false, float: false,
    coyote: 0, buf: 0, airJumps: 1, strokes: P.strokes, cut: false, drop: 0, events: [],
    form: formAt(x), glide: false,
  };
}

const approach = (v, to, d) => (v < to ? Math.min(v + d, to) : Math.max(v - d, to));
const overlaps = (b, s) => b.x + P.w / 2 > s.x0 && b.x - P.w / 2 < s.x1 && b.y + P.h > s.y0 && b.y < s.y1;

function refill(b) { b.airJumps = FORMS[b.form].airJumps; b.strokes = P.strokes; }

export function step(b, inp, dt, level, t) {
  b.events.length = 0;
  if (b.ground?.mover) { b.x += b.ground.dx; b.y += b.ground.dy; }
  b.form = formAt(b.x);
  const form = FORMS[b.form];

  const surf = wave(b.x, t);
  const cy = b.y + P.h / 2;
  const wasWater = b.water;
  b.water = cy < surf;
  // Moving fast upward near the surface means leaping out: use air physics for that arc.
  const breaching = b.water && b.vy > 5 && cy > surf - 1.6;
  b.float = b.water && !breaching && !inp.down && cy > surf - 1.15 && !b.ground;
  if (!wasWater && b.water) { b.vy *= 0.35; b.events.push('splash'); }
  if (wasWater && !b.water && b.vy > 0) { b.airJumps = 1; b.events.push('breach'); }

  let pressed = !!inp.jumpPressed;
  b.buf = pressed ? P.buffer : b.buf - dt;
  b.drop -= dt;
  if (b.ground) { b.coyote = P.coyote; refill(b); } else b.coyote -= dt;
  const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  if (dir) b.facing = dir;

  // Down + Jump on a one-way platform drops through it; the drop uses up this press,
  // so it cannot also fire an air jump or a swim stroke below.
  if (b.buf > 0 && inp.down && b.ground?.oneway) {
    b.drop = 0.25; b.buf = 0; b.ground = null; b.vy = -2; pressed = false;
  }

  if (!b.water || breaching) {
    // On ice a Frostbound runner builds speed slowly up to a higher top speed, and keeps it
    // in the air: the long leaps of the Aurora Steppe need that run-up.
    const ice = b.ground?.kind === 'ice';
    const top = ice && form.iceRun ? form.iceRun : P.run;
    const keep = !b.ground && dir && Math.sign(b.vx) === dir && Math.abs(b.vx) > top;
    if (!keep) b.vx = approach(b.vx, dir * top, (b.ground ? (ice ? (dir ? 14 : 5) : 70) : 40) * dt);
    if (b.buf > 0 && (b.ground || b.coyote > 0)) {
      b.vy = P.jump; b.buf = 0; b.coyote = 0; b.ground = null; b.cut = true; b.events.push('jump');
    } else if (pressed && b.airJumps > 0 && !b.ground) {
      b.vy = P.airJump; b.airJumps--; b.buf = 0; b.cut = true; b.events.push('airjump');
    }
    if (!inp.jump && b.cut && b.vy > 0) { b.vy *= 0.45; b.cut = false; }
    if (b.vy <= 0) b.cut = false;
    b.vy = Math.max(b.vy + P.gAir * dt, P.maxFall);
    // Featherwake: holding Jump while falling spreads the wings.
    b.glide = !!(form.glide && inp.jump && !b.ground && b.vy < form.glide);
    if (b.glide) b.vy = form.glide;
  } else if (b.float) {
    refill(b);
    b.vx = approach(b.vx, dir * P.swim, 18 * dt);
    b.vy += ((surf - 0.75) - cy) * 40 * dt;
    b.vy *= Math.exp(-6 * dt);
    if (b.buf > 0) { b.vy = P.surfJump; b.buf = 0; b.cut = true; b.events.push('leap'); }
  } else {
    b.vx = approach(b.vx, dir * P.swim, 16 * dt);
    if (b.buf > 0 && b.ground) {
      b.vy = P.seaJump; b.buf = 0; b.ground = null; b.events.push('seajump');
    } else if (pressed && b.strokes > 0) {
      b.vy = Math.max(b.vy, 0) * 0.3 + P.stroke; b.strokes--; b.buf = 0; b.events.push('stroke');
    }
    b.vy += (P.gWater - (inp.down ? 9 : 0)) * dt;
    b.vy *= Math.exp(-P.dragWater * dt);
    b.vy = Math.max(b.vy, inp.down ? -7 : P.maxSink);
  }

  for (const v of level.vents) {
    if (b.x > v.x0 && b.x < v.x1 && b.y + P.h > v.y0 && b.y < v.y1) {
      b.vy = Math.min(b.vy + (v.lift ?? P.ventLift) * dt, v.max ?? P.ventMax);
      b.glide = false;
      refill(b);
    }
  }

  move(b, level, b.vx * dt, b.vy * dt);
}

function move(b, level, dx, dy) {
  b.x += dx;
  for (const s of level.solids) {
    if (!overlaps(b, s)) continue;
    if (dx > 0) b.x = s.x0 - P.w / 2; else if (dx < 0) b.x = s.x1 + P.w / 2;
    b.vx = 0;
  }

  const prevY = b.y;
  b.y += dy;
  b.ground = null;
  for (const s of level.solids) {
    if (!overlaps(b, s)) continue;
    if (dy <= 0) { b.y = s.y1; b.ground = s; } else b.y = s.y0 - P.h;
    b.vy = 0;
    if (s.kind === 'lava') b.events.push('burn');
  }
  if (dy > 0 || b.drop > 0) return;

  const land = (p, top, prevTop) => {
    if (b.x + P.w / 2 <= p.x0 || b.x - P.w / 2 >= p.x1) return false;
    if (prevY < prevTop - 0.06 || b.y > top) return false;
    b.y = top;
    if (p.bounce) {
      b.vy = p.bounce; refill(b); b.events.push('bounce'); p.squash = 1;
    } else { b.vy = 0; b.ground = p; }
    return true;
  };
  for (const p of level.oneways) {
    p.oneway = true;
    if (land(p, p.y, p.y)) return;
  }
  for (const m of level.movers) {
    m.oneway = true; m.mover = true;
    if (land(m, m.top, m.top - m.dy)) return;
  }
}
