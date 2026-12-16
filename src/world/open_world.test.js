import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SEA_LEVEL,
  SPAWN_POS,
  terrainHeightAt,
} from './terrain.js';
import {
  createOpenWorld,
  stepOpenWorld,
  getGuidingWindTarget,
  getDiscoveryTotals,
  triggerAstralBurst,
  serializeOpenWorldSave,
  applyOpenWorldSave,
  fastTravelToObjective,
} from './simulation.js';

const IDLE_INPUT = {
  moveForward: 0,
  moveRight: 0,
  sprintHeld: false,
  jumpHeld: false,
  jumpPressed: false,
  interactPressed: false,
  windPressed: false,
  ultimatePressed: false,
  sensePressed: false,
  cameraYaw: Math.PI,
};

test('spawn sits on dry elevated trail with zero hostile enemies (pure exploration)', () => {
  const world = createOpenWorld();
  const h = terrainHeightAt(SPAWN_POS.x, SPAWN_POS.z);
  assert.ok(h > SEA_LEVEL + 1.0, `Expected dry spawn height > ${SEA_LEVEL + 1}, got ${h}`);
  assert.equal(world.enemies.length, 0, 'Expected zero enemies in pure exploration mode');
  assert.equal(world.camps.length, 0, 'Expected zero enemy camps');
  assert.ok(world.secrets.length >= 6, 'Expected at least 6 hidden secret keepsakes');
  assert.ok(world.wallColliders.length >= 15, 'Expected solid alley and tunnel wall colliders');
});

test('world survives opening seconds idle and moves cleanly in 360 degrees', () => {
  const world = createOpenWorld();
  for (let i = 0; i < 120; i++) {
    stepOpenWorld(world, IDLE_INPUT, 1 / 60);
  }
  assert.equal(world.defeated, false);
  assert.equal(world.player.grounded, true);

  const startZ = world.player.z;
  for (let i = 0; i < 60; i++) {
    stepOpenWorld(world, { ...IDLE_INPUT, moveForward: 1, sprintHeld: true }, 1 / 60);
  }
  assert.ok(world.player.z < startZ - 5, `Expected forward progress toward -Z, got ${world.player.z} from ${startZ}`);
  assert.ok(world.player.stamina < world.player.maxStamina, 'Expected sprinting to drain Zelda stamina wheel');
});

test('alley townhouses block clipping while secret tunnel corridor remains navigable', () => {
  const world = createOpenWorld();
  // Place player directly inside townhouse th_1 center (-15.5, 32.5) and step -> must be pushed cleanly outside
  const th = world.alleyDistricts.townhouses[0];
  world.player.x = th.x;
  world.player.z = th.z;
  world.player.y = terrainHeightAt(th.x, th.z);
  stepOpenWorld(world, IDLE_INPUT, 1 / 60);
  const dx = Math.abs(world.player.x - th.x);
  const dz = Math.abs(world.player.z - th.z);
  assert.ok(dx >= th.w * 0.5 || dz >= th.d * 0.5, 'Expected solid townhouse collider to eject player');

  // Secret Courtyard interior (-24.5, 37.5) and Cliffside Secret Tunnel center (-22.5, -10.5) must stay unobstructed
  const tun = world.alleyDistricts.secretTunnels[0];
  world.player.x = tun.x;
  world.player.z = tun.z;
  world.player.y = terrainHeightAt(tun.x, tun.z);
  stepOpenWorld(world, IDLE_INPUT, 1 / 60);
  assert.ok(Math.hypot(world.player.x - tun.x, world.player.z - tun.z) < 0.25, 'Expected secret tunnel corridor to be walkable');
});

test('Zelda paraglider deploys when holding Jump while falling and slows descent', () => {
  const world = createOpenWorld();
  const baseH = terrainHeightAt(world.player.x, world.player.z);
  world.player.y = baseH + 10;
  world.player.vy = -3.0;
  world.player.grounded = false;

  let sawGlideOpen = false;
  for (let i = 0; i < 25; i++) {
    stepOpenWorld(world, { ...IDLE_INPUT, moveForward: 1, jumpHeld: true }, 1 / 60);
    if (world.events.some((e) => e.type === 'glide_open')) sawGlideOpen = true;
  }
  assert.equal(sawGlideOpen, true, 'Expected glide_open event');
  assert.equal(world.player.gliding, true, 'Expected player to be gliding');
  assert.ok(world.player.vy >= -2.5, `Expected slow glide descent, got vy=${world.player.vy}`);
});

test('Astral Resonance Sense pulses peacefully and reveals nearest hidden secret keepsake', () => {
  const world = createOpenWorld();
  // Stand in Lantern Market Alleys near Back-Alley Music Box
  world.player.x = -20;
  world.player.z = 40;
  world.player.y = terrainHeightAt(-20, 40);

  const triggered = triggerAstralBurst(world);
  assert.equal(triggered, true, 'Expected Astral Resonance Sense to trigger');
  assert.ok(world.sensePulseTimer > 5, 'Expected sense pulse timer active');
  const senseEv = world.events.find((e) => e.type === 'astral_sense');
  assert.ok(senseEv && senseEv.nearestSecret, 'Expected astral_sense event with nearest secret');
  assert.equal(world.trackedTargetId, senseEv.nearestSecret.id, 'Expected Guiding Wind to track nearby secret');
});

test('Hidden Secret Keepsake discovery and Aether Wind Chime updraft work cleanly', () => {
  const world = createOpenWorld();
  const sec = world.secrets[0];
  world.player.x = sec.x;
  world.player.z = sec.z;
  world.player.y = terrainHeightAt(sec.x, sec.z);
  stepOpenWorld(world, { ...IDLE_INPUT, interactPressed: true }, 1 / 60);
  assert.equal(sec.found, true, 'Expected secret keepsake to be discovered on interact');
  assert.equal(world.secretsFound, 1);

  const chime = world.bambooStrikes[0];
  world.player.x = chime.x + 1.5;
  world.player.z = chime.z;
  world.player.y = terrainHeightAt(world.player.x, world.player.z);
  world.player.grounded = true;
  stepOpenWorld(world, { ...IDLE_INPUT, interactPressed: true }, 1 / 60);
  assert.equal(chime.sliced, true, 'Expected Wind Chime to resonate');
  assert.ok(world.player.vy > 10, `Expected updraft launch vy > 10, got ${world.player.vy}`);
});

test('Save serialization and fast travel preserve all exploration discoveries', () => {
  const world = createOpenWorld();
  world.shrines[0].honored = true;
  world.shrinesHonored = 1;
  world.secrets[0].found = true;
  world.secretsFound = 1;
  world.bambooStrikes[0].sliced = true;
  world.bambooSliced = 1;
  world.hotSprings[0].visited = true;
  world.springsVisited = 1;
  world.atmosphereIndex = 2;

  const save = serializeOpenWorldSave(world);
  const restored = createOpenWorld();
  applyOpenWorldSave(restored, save);

  assert.equal(restored.shrinesHonored, 1);
  assert.equal(restored.secretsFound, 1);
  assert.equal(restored.bambooSliced, 1);
  assert.equal(restored.springsVisited, 1);
  assert.equal(restored.atmosphereIndex, 2);
  assert.equal(getDiscoveryTotals(restored).found, 4);

  const traveled = fastTravelToObjective(restored, restored.shrines[0].id);
  assert.equal(traveled, true);
  assert.ok(Math.hypot(restored.player.x - restored.shrines[0].x, restored.player.z - restored.shrines[0].z) < 6);
  assert.ok(getGuidingWindTarget(restored), 'Expected valid guiding wind target');
});
