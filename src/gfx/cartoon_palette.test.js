import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PX, HERO_PALETTE, snapPx,
  celShadeHex, mixHex, getInkColor, colorHoldInk, softenGouacheHex, hash2, selectHeroClip,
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
  assert.equal(selectHeroClip({ grounded: true, vx: 180, vy: 0, squashY: 1 }).clip, 'run_side');
  assert.equal(selectHeroClip({ grounded: true, vx: 300, vy: 0, squashY: 1 }).clip, 'run_reach_side');
  assert.equal(selectHeroClip({ grounded: false, vx: 120, vy: -320, squashY: 1 }).clip, 'jump_side');
  assert.equal(selectHeroClip({ grounded: false, vx: 120, vy: 220, squashY: 1 }).clip, 'fall_side');
  assert.equal(selectHeroClip({ grounded: true, vx: 0, vy: 0, squashY: 0.82 }).clip, 'land_side');
});
