import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  resolveHeroViewDirection,
  resolveSpriteRenderFlip,
  selectOpenWorldHeroClip,
} from './hero_direction.js';

// Camera looking along -Z (camYaw = PI -> actualViewYaw = -PI/2)
const VIEW_NORTH = -Math.PI / 2;

test('resolveHeroViewDirection maps straight front, back, side (faceZ=0), and diagonals accurately', () => {
  // Walking straight toward camera (+Z) -> front
  const front = resolveHeroViewDirection(0, 1, VIEW_NORTH, 'side', 1);
  assert.equal(front.dir, 'front');

  // Walking straight away from camera (-Z) -> back
  const back = resolveHeroViewDirection(0, -1, VIEW_NORTH, 'side', 1);
  assert.equal(back.dir, 'back');

  // Walking pure right (+X, faceZ=0) -> side, flip +1
  const right = resolveHeroViewDirection(1, 0, VIEW_NORTH, 'front', 1);
  assert.equal(right.dir, 'side');
  assert.equal(right.flip, 1);

  // Walking pure left (-X, faceZ=0) -> side, flip -1
  const left = resolveHeroViewDirection(-1, 0, VIEW_NORTH, 'front', 1);
  assert.equal(left.dir, 'side');
  assert.equal(left.flip, -1);

  // Diagonal front-right & back-left
  const diagFront = resolveHeroViewDirection(1, 1, VIEW_NORTH, 'side', 1);
  assert.equal(diagFront.dir, 'diag_front');
  assert.equal(diagFront.flip, 1);

  const diagBackLeft = resolveHeroViewDirection(-1, -1, VIEW_NORTH, 'side', 1);
  assert.equal(diagBackLeft.dir, 'diag_back');
  assert.equal(diagBackLeft.flip, -1);
});

test('selectOpenWorldHeroClip picks dedicated straight run_front and run_back clips', () => {
  const runningPlayer = { grounded: true, gliding: false, vx: 0, vz: 7.4, vy: 0, sprinting: false, bowTimer: 0 };
  const idlePlayer = { grounded: true, gliding: false, vx: 0, vz: 0, vy: 0, sprinting: false, bowTimer: 0 };

  assert.equal(selectOpenWorldHeroClip(runningPlayer, 'front', true).clip, 'run_front');
  assert.equal(selectOpenWorldHeroClip(runningPlayer, 'back', true).clip, 'run_back');
  assert.equal(selectOpenWorldHeroClip(runningPlayer, 'diag_front', true).clip, 'run_diag_front');
  assert.equal(selectOpenWorldHeroClip(runningPlayer, 'diag_back', true).clip, 'run_diag_back');
  assert.equal(selectOpenWorldHeroClip(runningPlayer, 'side', true).clip, 'run_side');

  assert.equal(selectOpenWorldHeroClip(idlePlayer, 'front', true).clip, 'idle_front');
  assert.equal(selectOpenWorldHeroClip(idlePlayer, 'back', true).clip, 'idle_back');
  assert.equal(selectOpenWorldHeroClip(idlePlayer, 'side', true).clip, 'idle_side');
});

test('resolveSpriteRenderFlip locks straight front and back sprites to +1 while allowing side/diag flips', () => {
  assert.equal(resolveSpriteRenderFlip('front', -1), 1);
  assert.equal(resolveSpriteRenderFlip('back', -1), 1);
  assert.equal(resolveSpriteRenderFlip('side', -1), -1);
  assert.equal(resolveSpriteRenderFlip('diag_front', -1), -1);
  assert.equal(resolveSpriteRenderFlip('diag_back', 1), 1);
});

test('hero_dirs.json and side.json define valid frames for all natural locomotion, glide, and landing clips', () => {
  const dirsMeta = JSON.parse(fs.readFileSync(new URL('../../assets/sprites/hd/hero_dirs.json', import.meta.url), 'utf8'));
  assert.equal(dirsMeta.frames.length, 40);
  for (const clipName of ['idle_front', 'idle_back', 'run_front', 'run_back', 'run_diag_front', 'run_diag_back']) {
    const clip = dirsMeta.clips[clipName];
    assert.ok(clip && Array.isArray(clip.frames) && clip.frames.length >= 4, `Expected 4+ frames in ${clipName}`);
    for (const idx of clip.frames) {
      assert.ok(idx >= 0 && idx < dirsMeta.frames.length, `Frame ${idx} out of bounds in ${clipName}`);
    }
  }
  for (const clipName of ['glide_front', 'glide_back', 'jump_front', 'jump_back', 'fall_front', 'fall_back', 'land_front', 'land_back']) {
    const clip = dirsMeta.clips[clipName];
    assert.ok(clip && Array.isArray(clip.frames) && clip.frames.length >= 1, `Expected clip ${clipName} in hero_dirs.json`);
  }

  const sideMeta = JSON.parse(fs.readFileSync(new URL('../../assets/sprites/hd/side.json', import.meta.url), 'utf8'));
  assert.equal(sideMeta.frames.length, 32);
  for (const clipName of ['idle_side', 'run_side', 'run_reach_side', 'glide_side', 'jump_side', 'fall_side', 'land_side', 'inspect_side']) {
    const clip = sideMeta.clips[clipName];
    assert.ok(clip && Array.isArray(clip.frames) && clip.frames.length >= 1, `Expected clip ${clipName} in side.json`);
    for (const idx of clip.frames) {
      assert.ok(idx >= 0 && idx < sideMeta.frames.length, `Frame ${idx} out of bounds in ${clipName}`);
    }
  }
});

test('selectOpenWorldHeroClip selects dedicated glide clips, cushioned landing recovery, and speed-scaled cadence', () => {
  const glidingPlayer = { grounded: false, gliding: true, vx: 0, vz: -6, vy: -1.5, sprinting: false, bowTimer: 0, landTimer: 0 };
  assert.equal(selectOpenWorldHeroClip(glidingPlayer, 'back', true).clip, 'glide_back');
  assert.equal(selectOpenWorldHeroClip(glidingPlayer, 'front', true).clip, 'glide_front');
  assert.equal(selectOpenWorldHeroClip(glidingPlayer, 'side', true).clip, 'glide_side');

  const landingPlayer = { grounded: true, gliding: false, vx: 0.4, vz: 0, vy: 0, sprinting: false, bowTimer: 0, landTimer: 0.14 };
  assert.equal(selectOpenWorldHeroClip(landingPlayer, 'back', true).clip, 'land_back');
  assert.equal(selectOpenWorldHeroClip(landingPlayer, 'side', true).clip, 'land_side');

  const strolling = selectOpenWorldHeroClip({ grounded: true, gliding: false, vx: 2.0, vz: 0, vy: 0, sprinting: false, bowTimer: 0, landTimer: 0 }, 'side', true);
  const sprinting = selectOpenWorldHeroClip({ grounded: true, gliding: false, vx: 11.5, vz: 0, vy: 0, sprinting: true, bowTimer: 0, landTimer: 0 }, 'side', true);
  assert.equal(strolling.clip, 'run_side');
  assert.equal(sprinting.clip, 'run_reach_side');
  assert.ok(strolling.speed < sprinting.speed, `Expected stroll speed (${strolling.speed}) < sprint speed (${sprinting.speed})`);
});
