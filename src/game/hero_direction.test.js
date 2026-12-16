import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveHeroViewDirection, selectDirectionalHeroClip } from './hero_direction.js';

function moveVec(fwd, str, yaw) {
  const cosY = Math.cos(yaw);
  const sinY = Math.sin(yaw);
  return [fwd * cosY - str * sinY, fwd * sinY + str * cosY];
}

test('resolveHeroViewDirection maps all 8 camera-relative directions across arbitrary camera yaws', () => {
  for (const yaw of [0, -0.46, 1.15, -2.3]) {
    // Pure W (away from camera -> back)
    const [bx, bz] = moveVec(1, 0, yaw);
    assert.equal(resolveHeroViewDirection(bx, bz, yaw, 'side', 1).dir, 'back');

    // Pure S (toward camera -> front)
    const [fx, fz] = moveVec(-1, 0, yaw);
    assert.equal(resolveHeroViewDirection(fx, fz, yaw, 'side', 1).dir, 'front');

    // Pure D (screen right -> side, flip +1)
    const [rx, rz] = moveVec(0, 1, yaw);
    const rightRes = resolveHeroViewDirection(rx, rz, yaw, 'back', -1);
    assert.equal(rightRes.dir, 'side');
    assert.equal(rightRes.flip, 1);

    // Pure A (screen left -> side, flip -1)
    const [lx, lz] = moveVec(0, -1, yaw);
    const leftRes = resolveHeroViewDirection(lx, lz, yaw, 'back', 1);
    assert.equal(leftRes.dir, 'side');
    assert.equal(leftRes.flip, -1);

    // W+D -> diag_back, flip +1
    const [brx, brz] = moveVec(1, 1, yaw);
    const brRes = resolveHeroViewDirection(brx, brz, yaw, 'side', -1);
    assert.equal(brRes.dir, 'diag_back');
    assert.equal(brRes.flip, 1);

    // W+A -> diag_back, flip -1
    const [blx, blz] = moveVec(1, -1, yaw);
    const blRes = resolveHeroViewDirection(blx, blz, yaw, 'side', 1);
    assert.equal(blRes.dir, 'diag_back');
    assert.equal(blRes.flip, -1);

    // S+D -> diag_front, flip +1
    const [frx, frz] = moveVec(-1, 1, yaw);
    const frRes = resolveHeroViewDirection(frx, frz, yaw, 'side', -1);
    assert.equal(frRes.dir, 'diag_front');
    assert.equal(frRes.flip, 1);

    // S+A -> diag_front, flip -1
    const [flx, flz] = moveVec(-1, -1, yaw);
    const flRes = resolveHeroViewDirection(flx, flz, yaw, 'side', 1);
    assert.equal(flRes.dir, 'diag_front');
    assert.equal(flRes.flip, -1);
  }
});

test('resolveHeroViewDirection preserves hysteresis near sector boundaries and deadzone flip', () => {
  const yaw = 0;
  // Just past 22.5 deg (by 3 deg) stays 'side' when previously 'side'
  const nearBoundary = Math.PI / 8 + 0.05;
  const fx = Math.sin(nearBoundary);
  const fz = Math.cos(nearBoundary);
  const stayed = resolveHeroViewDirection(fx, fz, yaw, 'side', 1);
  assert.equal(stayed.dir, 'side');

  // Clearly past hysteresis switches to 'diag_back'
  const pastBoundary = Math.PI / 8 + 0.16;
  const switched = resolveHeroViewDirection(Math.sin(pastBoundary), Math.cos(pastBoundary), yaw, 'side', 1);
  assert.equal(switched.dir, 'diag_back');

  // Pure forward preserves previous flip (-1)
  const pureFwd = resolveHeroViewDirection(1, 0, yaw, 'diag_back', -1);
  assert.equal(pureFwd.dir, 'back');
  assert.equal(pureFwd.flip, -1);
});

test('selectDirectionalHeroClip routes clips across side and dirs sheets with consistent action groups', () => {
  const idlePlayer = { grounded: true, vx: 0, vz: 0, vy: 0, squashY: 1, dashTimer: 0 };
  const runPlayer = { grounded: true, vx: 180, vz: 90, vy: 0, squashY: 1, dashTimer: 0 };
  const jumpPlayer = { grounded: false, vx: 120, vz: 0, vy: -300, squashY: 1, dashTimer: 0, airJumpsLeft: 1 };
  const fallPlayer = { grounded: false, vx: 0, vz: 0, vy: 120, squashY: 1, dashTimer: 0, airJumpsLeft: 1 };
  const dashPlayer = { grounded: true, vx: 600, vz: 0, vy: 0, squashY: 1, dashTimer: 0.1 };

  assert.deepEqual(selectDirectionalHeroClip(idlePlayer, 'side', true), {
    sheet: 'side', clip: 'idle_side', speed: 1, actionGroup: 'idle',
  });
  assert.equal(selectDirectionalHeroClip(idlePlayer, 'front', true).clip, 'idle_front');
  assert.equal(selectDirectionalHeroClip(idlePlayer, 'back', true).clip, 'idle_back');
  assert.equal(selectDirectionalHeroClip(idlePlayer, 'diag_front', true).clip, 'idle_diag_front');
  assert.equal(selectDirectionalHeroClip(idlePlayer, 'diag_back', true).clip, 'idle_diag_back');

  // Running shares actionGroup='run' across all directions for continuous stride phase
  for (const dir of ['side', 'front', 'diag_front', 'diag_back', 'back']) {
    assert.equal(selectDirectionalHeroClip(runPlayer, dir, true).actionGroup, 'run');
  }
  assert.equal(selectDirectionalHeroClip(runPlayer, 'front', true).clip, 'run_diag_front');
  assert.equal(selectDirectionalHeroClip(runPlayer, 'back', true).clip, 'run_diag_back');

  // Air and dash choose front/back variants cleanly
  assert.equal(selectDirectionalHeroClip(jumpPlayer, 'front', true).clip, 'jump_front');
  assert.equal(selectDirectionalHeroClip(jumpPlayer, 'back', true).clip, 'jump_back');
  assert.equal(selectDirectionalHeroClip(fallPlayer, 'diag_back', true).clip, 'fall_back');
  assert.equal(selectDirectionalHeroClip(dashPlayer, 'diag_front', true).clip, 'dash_front');
  assert.equal(selectDirectionalHeroClip(dashPlayer, 'back', true).clip, 'dash_back');

  // Graceful fallback to side sheet if directional atlas is not yet loaded
  const fallback = selectDirectionalHeroClip(idlePlayer, 'back', false);
  assert.equal(fallback.sheet, 'side');
  assert.equal(fallback.clip, 'idle_side');
});
