import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PX, HERO_PALETTE, snapPx,
  celShadeHex, mixHex, getInkColor, colorHoldInk, softenGouacheHex, hash2, selectHeroClip,
  detectSpriteHeadAnchor,
} from './cartoon_palette.js';

test('Hero-aligned pixel palette math produces chromatic shadows, warm highlights, and color-held ink', () => {
  assert.equal(PX, 2);
  assert.equal(HERO_PALETTE.ink, '#0c0e1e');
  assert.equal(snapPx(11.4), 12);
  assert.equal(snapPx(10.1), 10);

  const shadow = celShadeHex('#d97b58', -0.4);
  const highlight = celShadeHex('#d97b58', 0.4);
  assert.ok(shadow.startsWith('rgb('));
  assert.ok(highlight.startsWith('rgb('));
  assert.notEqual(shadow, highlight);
  assert.equal(mixHex('#000000', '#ffffff', 0.5), 'rgb(128,128,128)');

  // Midnight-navy ink adapts across day and night
  const dayInk = getInkColor(0, 0, 0.85);
  const nightInk = getInkColor(1, 0.5, 0.85);
  assert.ok(dayInk.startsWith('rgba('));
  assert.notEqual(dayInk, nightInk);

  // Color-held ink adapts to local surface color
  const warmHold = colorHoldInk('#d97b58', 0, 0.82);
  const coolHold = colorHoldInk('#3c9cb8', 0, 0.82);
  assert.notEqual(warmHold, coolHold);
  assert.ok(softenGouacheHex('#e05348', 0.16).startsWith('rgb('));
  assert.equal(hash2(10, 20), hash2(10, 20));
});

test('selectHeroClip maps player velocity and air state to sprite-sheet clips', () => {
  assert.equal(selectHeroClip({ grounded: true, vx: 0, vy: 0, squashY: 1 }).clip, 'idle_side');
  const jog = selectHeroClip({ grounded: true, vx: 180, vy: 0, squashY: 1 });
  assert.equal(jog.clip, 'run_side');
  assert.ok(jog.speed >= 0.65 && jog.speed <= 1.05);
  const sprint = selectHeroClip({ grounded: true, vx: 300, vy: 0, squashY: 1 });
  assert.equal(sprint.clip, 'run_reach_side');
  assert.equal(sprint.speed, 1.0);
  assert.equal(selectHeroClip({ grounded: false, vx: 120, vy: -320, squashY: 1 }).clip, 'jump_side');
  assert.equal(selectHeroClip({ grounded: false, vx: 120, vy: -320, airJumpsLeft: 0, squashY: 1 }).clip, 'double_jump_side');
  assert.equal(selectHeroClip({ grounded: false, vx: 120, vy: -320, springLaunch: true, squashY: 1 }).clip, 'spring_launch_side');
  assert.equal(selectHeroClip({ grounded: false, vx: 660, vy: 0, dashTimer: 0.12, squashY: 1 }).clip, 'dash_side');
  assert.equal(selectHeroClip({ grounded: false, vx: 120, vy: 220, squashY: 1 }).clip, 'fall_side');
  assert.equal(selectHeroClip({ grounded: true, vx: 0, vy: 0, squashY: 0.82 }).clip, 'land_side');
});

test('detectSpriteHeadAnchor tracks standing, forward-leaning, crouched, and empty sprite frames', () => {
  const makeFrame = (w, h, rects) => {
    const buf = new Uint8ClampedArray(w * h * 4);
    for (const [rx, ry, rw, rh] of rects) {
      for (let y = ry; y < ry + rh; y++) {
        for (let x = rx; x < rx + rw; x++) {
          buf[(y * w + x) * 4 + 3] = 255;
        }
      }
    }
    return buf;
  };

  // Standing frame: head at x=40..56, y=14..30; wider body below at y=32..90
  const stand = detectSpriteHeadAnchor(makeFrame(96, 96, [[40, 14, 17, 16], [28, 32, 42, 58]]), 96, 96);
  assert.equal(stand.x, 48);
  assert.equal(stand.y, 14);

  // Sprinting forward lean: head shifts right to x=52..68, y=18..34
  const lean = detectSpriteHeadAnchor(makeFrame(96, 96, [[52, 18, 17, 16], [24, 38, 50, 52]]), 96, 96);
  assert.equal(lean.x, 60);
  assert.equal(lean.y, 18);

  // Land crouch: head drops low to y=42
  const crouch = detectSpriteHeadAnchor(makeFrame(96, 96, [[44, 42, 17, 16], [30, 58, 40, 34]]), 96, 96);
  assert.equal(crouch.x, 52);
  assert.equal(crouch.y, 42);

  // Empty frame falls back safely
  const empty = detectSpriteHeadAnchor(new Uint8ClampedArray(96 * 96 * 4), 96, 96);
  assert.equal(empty.x, 48);
  assert.equal(empty.y, 24);
});
