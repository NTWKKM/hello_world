// Platformer controller: run, jump, air jumps, one-way platforms, moving and bouncing
// platforms, updrafts and hazards. The form of the current realm adds its ability:
// a third jump (crystal), glide (silk) or light time (time). Pure JS so Node can test it.
import { formAt, FORMS } from './level.js';

export const P = {
  w: 0.62, h: 1.5,
  g: -34, run: 7.2, jump: 12.8, airJump: 11,
  coyote: 0.1, buffer: 0.13, maxFall: -22, ventLift: 30, ventMax: 7.5,
};

export function makeBody(x, y) {
  return {
    x, y, vx: 0, vy: 0, facing: 1, ground: null, water: false,
    coyote: 0, buf: 0, airJumps: 1, cut: false, drop: 0, events: [],
    form: formAt(x), glide: false,
  };
}

const approach = (v, to, d) => (v < to ? Math.min(v + d, to) : Math.max(v - d, to));
const overlaps = (b, s) => b.x + P.w / 2 > s.x0 && b.x - P.w / 2 < s.x1 && b.y + P.h > s.y0 && b.y < s.y1;

function refill(b) { b.airJumps = FORMS[b.form].airJumps; }

export function step(b, inp, dt, level) {
  b.events.length = 0;
  if (b.ground?.mover) { b.x += b.ground.dx; b.y += b.ground.dy; }
  b.form = formAt(b.x);
  const form = FORMS[b.form];
  const g = P.g * (form.gScale ?? 1);

  let pressed = !!inp.jumpPressed;
  b.buf = pressed ? P.buffer : b.buf - dt;
  b.drop -= dt;
  if (b.ground) { b.coyote = P.coyote; refill(b); } else b.coyote -= dt;
  const dir = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
  if (dir) b.facing = dir;

  // Down + Jump on a one-way platform drops through it; the drop uses up this press.
  if (b.buf > 0 && inp.down && b.ground?.oneway) {
    b.drop = 0.25; b.buf = 0; b.ground = null; b.vy = -2; pressed = false;
  }

  b.vx = approach(b.vx, dir * P.run, (b.ground ? 70 : 40) * dt);
  if (b.buf > 0 && (b.ground || b.coyote > 0)) {
    b.vy = P.jump; b.buf = 0; b.coyote = 0; b.ground = null; b.cut = true; b.events.push('jump');
  } else if (pressed && b.airJumps > 0 && !b.ground) {
    b.vy = P.airJump; b.airJumps--; b.buf = 0; b.cut = true; b.events.push('airjump');
  }
  if (!inp.jump && b.cut && b.vy > 0) { b.vy *= 0.45; b.cut = false; }
  if (b.vy <= 0) b.cut = false;
  b.vy = Math.max(b.vy + g * dt, P.maxFall);
  // Silkwing: holding Jump while falling spreads the wings.
  b.glide = !!(form.glide && inp.jump && !b.ground && b.vy < form.glide);
  if (b.glide) b.vy = form.glide;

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
    if (s.hazard) { b.events.push('hurt'); continue; }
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
    if (s.hazard) b.events.push('hurt');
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
