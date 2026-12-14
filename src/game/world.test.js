import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createWorld,
  stepWorld,
  getActiveZone,
  getSupportYBelow,
  fastTravelToShrine,
  serializeSave,
  applySave,
} from './simulation.js';
import { WORLD_WIDTH, ZONES, isChasmAt, isWalkableGroundAt } from './level.js';

const NO_INPUT = {
  moveForward: 0,
  moveRight: 0,
  cameraYaw: 0,
  jumpHeld: false,
  jumpPressed: false,
  dashPressed: false,
  actPressed: false,
};

function stepFrames(world, input, frames = 30, dt = 1 / 60) {
  const allEvents = [];
  for (let i = 0; i < frames; i++) {
    const frameInput = i === 0
      ? input
      : { ...input, jumpPressed: false, dashPressed: false, actPressed: false };
    stepWorld(world, frameInput, dt);
    allEvents.push(...world.events);
  }
  return allEvents;
}

test('9-chapter 3D world initializes safely and survives idle frames', () => {
  const w = createWorld();
  assert.equal(WORLD_WIDTH, 18000);
  assert.equal(ZONES.length, 9);
  assert.equal(w.shrines.length, 9);
  assert.equal(w.chimes.length, 72);
  assert.equal(w.relics.length, 9);
  assert.equal(w.cats.length, 6);
  assert.equal(w.player.grounded, true);
  assert.equal(w.player.z, 0);
  assert.equal(getActiveZone(w).id, 'blossom_promenade');

  stepFrames(w, NO_INPUT, 120);
  assert.equal(w.player.grounded, true);
  assert.equal(w.respawns, 0);
  assert.equal(w.victory, false);
});

test('camera-relative 3D movement steers across X and Z axes and supports 3D dash', () => {
  const w = createWorld();
  const startX = w.player.x;
  const startZ = w.player.z;

  // Move forward (yaw=0 -> +X)
  stepFrames(w, { ...NO_INPUT, moveForward: 1, cameraYaw: 0 }, 24);
  assert.ok(w.player.x > startX + 40, 'forward moves along +X');
  assert.ok(Math.abs(w.player.z - startZ) < 1, 'pure forward keeps Z steady');

  // Strafe right (yaw=0 -> +Z)
  stepFrames(w, { ...NO_INPUT, moveRight: 1, cameraYaw: 0 }, 24);
  assert.ok(w.player.z > startZ + 35, 'strafe right moves along +Z');

  // 3D Dash diagonally
  const preDashZ = w.player.z;
  const evs = stepFrames(w, { ...NO_INPUT, moveForward: 0, moveRight: -1, cameraYaw: 0, dashPressed: true }, 10);
  assert.ok(evs.some((e) => e.type === 'dash'), 'dash event should fire');
  assert.ok(w.player.z < preDashZ - 40, 'dash should propel along Z direction');
});

test('spring canopy launches hero upward in 3D and refreshes mid-air dash', () => {
  const w = createWorld();
  const sp = w.springs[0];
  w.player.x = sp.x;
  w.player.z = sp.z;
  w.player.y = sp.y - 34;
  w.player.vy = 180;
  w.player.grounded = false;
  w.player.dashAvailable = false;

  const evs = stepFrames(w, NO_INPUT, 8);
  assert.ok(evs.some((e) => e.type === 'spring'), 'spring event should fire');
  assert.ok(w.player.vy < -500, 'player should launch high upward');
  assert.equal(w.player.dashAvailable, true, 'spring bounce must refresh dash');
});

test('crumbling 3D slab shakes when stepped on, breaks, and reforms cleanly', () => {
  const w = createWorld();
  const cm = w.crumblers[0];
  assert.equal(cm.state, 'solid');

  w.player.x = (cm.x0 + cm.x1) * 0.5;
  w.player.z = cm.z;
  w.player.y = cm.y - 4;
  w.player.vy = 120;
  w.player.grounded = false;

  const warnEvs = stepFrames(w, NO_INPUT, 4);
  assert.ok(warnEvs.some((e) => e.type === 'crumble_warn'));
  assert.equal(cm.state, 'shaking');

  const breakEvs = stepFrames(w, NO_INPUT, 45);
  assert.ok(breakEvs.some((e) => e.type === 'crumble_break'));
  assert.equal(cm.state, 'broken');

  w.player.x = 130;
  w.player.y = 0;
  w.player.z = 0;
  stepFrames(w, NO_INPUT, 155);
  assert.equal(cm.state, 'solid');
});

test('moving 3D platform carries player smoothly along its (dx, dy, dz) motion delta', () => {
  const w = createWorld();
  const mp = w.movingPlatforms[0];
  w.player.x = mp.x;
  w.player.y = mp.y;
  w.player.z = mp.z;
  w.player.vy = 0;
  w.player.grounded = true;
  w.player.onPlatformId = mp.id;

  const startX = w.player.x;
  const startZ = w.player.z;
  stepFrames(w, NO_INPUT, 30);
  assert.ok(Math.abs(w.player.x - mp.x) < 2, 'player should ride moving platform X');
  assert.ok(Math.abs(w.player.z - mp.z) < 2, 'player should ride moving platform Z');
  assert.ok(Math.abs(w.player.x - startX) > 10, 'moving platform should travel along X');
  assert.ok(Math.abs(w.player.z - startZ) > 1, 'moving platform should travel along Z');
});

test('getSupportYBelow detects elevated 3D platform vs promenade floor for landing shadows', () => {
  const w = createWorld();
  const pl = w.platforms[0];
  const onPl = getSupportYBelow(w, (pl.x0 + pl.x1) * 0.5, pl.y - 40, pl.z);
  assert.equal(onPl, pl.y);
  const offPl = getSupportYBelow(w, (pl.x0 + pl.x1) * 0.5, pl.y - 40, pl.z + 120);
  assert.equal(offPl, 0);
  assert.equal(isWalkableGroundAt(3050, 0), false);
});

test('touching hazard spike dissolves and respawns hero at active checkpoint lantern', () => {
  const w = createWorld();
  const cp = w.checkpoints[6];
  w.player.x = cp.x;
  w.player.y = cp.y;
  w.player.z = cp.z;
  stepFrames(w, NO_INPUT, 4);
  assert.equal(cp.lit, true);
  assert.equal(w.checkpoint.x, cp.x);

  const hz = w.hazards[0];
  w.player.x = hz.x;
  w.player.y = hz.y;
  w.player.z = hz.z;
  w.player.invulnTimer = 0;
  const evs = stepFrames(w, NO_INPUT, 40);
  assert.ok(evs.some((e) => e.type === 'respawn_start'));
  assert.ok(evs.some((e) => e.type === 'respawn_complete'));
  assert.equal(w.respawns, 1);
  assert.equal(w.player.x, cp.x);
});

test('falling into open chasm triggers zero-friction respawn at checkpoint', () => {
  const w = createWorld();
  assert.equal(isChasmAt(3050), true);
  w.player.x = 3050;
  w.player.y = 140;
  w.player.z = 0;
  w.player.grounded = false;
  const evs = stepFrames(w, NO_INPUT, 40);
  assert.ok(evs.some((e) => e.type === 'respawn_start' && e.reason === 'chasm'));
  assert.ok(evs.some((e) => e.type === 'respawn_complete'));
  assert.equal(w.player.x, w.checkpoint.x);
});

test('hidden 3D sky relic awards bonus points and tracks completion', () => {
  const w = createWorld();
  const rl = w.relics[0];
  w.player.x = rl.x;
  w.player.y = rl.y + 32;
  w.player.z = rl.z;
  const evs = stepFrames(w, NO_INPUT, 2);
  assert.ok(evs.some((e) => e.type === 'relic'));
  assert.equal(w.relicsCollected, 1);
  assert.equal(w.score, 750);
});

test('awakening shrines unlocks fast travel and save/load restores full 3D campaign progress', () => {
  const w = createWorld();
  assert.equal(fastTravelToShrine(w, 0), false, 'locked shrine refuses fast travel');

  for (let i = 0; i < 2; i++) {
    w.hitstop = 0;
    w.player.x = w.shrines[i].x;
    w.player.y = w.shrines[i].y;
    w.player.z = w.shrines[i].z;
    stepFrames(w, NO_INPUT, 2);
  }
  assert.equal(w.beaconsLit, 2);
  assert.equal(fastTravelToShrine(w, 0), true, 'awakened shrine allows fast travel');
  assert.equal(w.player.x, w.shrines[0].x);

  const saved = serializeSave(w);
  const restored = createWorld();
  assert.equal(applySave(restored, saved), true);
  assert.equal(restored.beaconsLit, 2);
  assert.equal(restored.shrines[0].lit, true);
  assert.equal(restored.shrines[1].lit, true);
  assert.equal(restored.shrines[2].lit, false);
  assert.equal(restored.player.x, w.shrines[0].x);
});

test('awakening all 9 lantern shrines triggers grand victory state', () => {
  const w = createWorld();
  for (const sh of w.shrines) {
    w.hitstop = 0;
    w.player.x = sh.x;
    w.player.y = sh.y;
    w.player.z = sh.z;
    stepFrames(w, NO_INPUT, 2);
  }
  assert.equal(w.beaconsLit, 9);
  assert.equal(w.victory, true);
});
