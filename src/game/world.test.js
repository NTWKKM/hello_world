import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createWorld,
  stepWorld,
  getActiveZone,
  fastTravelToShrine,
  serializeSave,
  applySave,
} from './simulation.js';
import { WORLD_WIDTH, ZONES, isChasmAt } from './level.js';

const NO_INPUT = {
  left: false,
  right: false,
  down: false,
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

test('9-chapter world initializes safely and survives idle frames', () => {
  const w = createWorld();
  assert.equal(WORLD_WIDTH, 18000);
  assert.equal(ZONES.length, 9);
  assert.equal(w.shrines.length, 9);
  assert.equal(w.chimes.length, 72);
  assert.equal(w.relics.length, 9);
  assert.equal(w.cats.length, 6);
  assert.equal(w.player.grounded, true);
  assert.equal(getActiveZone(w).id, 'blossom_promenade');

  stepFrames(w, NO_INPUT, 120);
  assert.equal(w.player.grounded, true);
  assert.equal(w.respawns, 0);
  assert.equal(w.victory, false);
});

test('spring canopy launches hero upward and refreshes mid-air dash', () => {
  const w = createWorld();
  const sp = w.springs[0];
  w.player.x = sp.x;
  w.player.y = sp.y - 34;
  w.player.vy = 180;
  w.player.grounded = false;
  w.player.dashAvailable = false;

  const evs = stepFrames(w, NO_INPUT, 8);
  assert.ok(evs.some((e) => e.type === 'spring'), 'spring event should fire');
  assert.ok(w.player.vy < -500, 'player should launch high upward');
  assert.equal(w.player.dashAvailable, true, 'spring bounce must refresh dash');
});

test('crumbling slab shakes when stepped on, breaks, and reforms cleanly', () => {
  const w = createWorld();
  const cm = w.crumblers[0];
  assert.equal(cm.state, 'solid');

  // Drop player onto crumble slab
  w.player.x = (cm.x0 + cm.x1) * 0.5;
  w.player.y = cm.y - 4;
  w.player.vy = 120;
  w.player.grounded = false;

  const warnEvs = stepFrames(w, NO_INPUT, 4);
  assert.ok(warnEvs.some((e) => e.type === 'crumble_warn'));
  assert.equal(cm.state, 'shaking');

  // Advance until it breaks (~0.62s = 40 frames)
  const breakEvs = stepFrames(w, NO_INPUT, 45);
  assert.ok(breakEvs.some((e) => e.type === 'crumble_break'));
  assert.equal(cm.state, 'broken');

  // Advance until it reforms (~2.4s = 155 frames), keep player safe at start
  w.player.x = 130;
  w.player.y = 0;
  stepFrames(w, NO_INPUT, 155);
  assert.equal(cm.state, 'solid');
});

test('moving platform carries player smoothly along its motion delta', () => {
  const w = createWorld();
  const mp = w.movingPlatforms[0];
  w.player.x = mp.x;
  w.player.y = mp.y;
  w.player.vy = 0;
  w.player.grounded = true;
  w.player.onPlatformId = mp.id;

  const startX = w.player.x;
  stepFrames(w, NO_INPUT, 30);
  assert.ok(Math.abs(w.player.x - mp.x) < 2, 'player should ride moving platform cleanly');
  assert.ok(Math.abs(w.player.x - startX) > 10, 'moving platform should travel horizontally');
});

test('touching hazard spike dissolves and respawns hero at active checkpoint lantern', () => {
  const w = createWorld();
  // Activate checkpoint #6 near Chapter IV
  const cp = w.checkpoints[6];
  w.player.x = cp.x;
  w.player.y = cp.y;
  stepFrames(w, NO_INPUT, 4);
  assert.equal(cp.lit, true);
  assert.equal(w.checkpoint.x, cp.x);

  // Move onto Chapter IV hazard spike
  const hz = w.hazards[0];
  w.player.x = hz.x;
  w.player.y = hz.y;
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
  w.player.grounded = false;
  const evs = stepFrames(w, NO_INPUT, 40);
  assert.ok(evs.some((e) => e.type === 'respawn_start' && e.reason === 'chasm'));
  assert.ok(evs.some((e) => e.type === 'respawn_complete'));
  assert.equal(w.player.x, w.checkpoint.x);
});

test('hidden sky relic awards bonus points and tracks completion', () => {
  const w = createWorld();
  const rl = w.relics[0];
  w.player.x = rl.x;
  w.player.y = rl.y + 32;
  const evs = stepFrames(w, NO_INPUT, 2);
  assert.ok(evs.some((e) => e.type === 'relic'));
  assert.equal(w.relicsCollected, 1);
  assert.equal(w.score, 750);
});

test('awakening shrines unlocks fast travel and save/load restores full campaign progress', () => {
  const w = createWorld();
  assert.equal(fastTravelToShrine(w, 0), false, 'locked shrine refuses fast travel');

  // Awaken Shrine 1 and Shrine 2
  for (let i = 0; i < 2; i++) {
    w.hitstop = 0;
    w.player.x = w.shrines[i].x;
    w.player.y = w.shrines[i].y;
    stepFrames(w, NO_INPUT, 2);
  }
  assert.equal(w.beaconsLit, 2);
  assert.equal(fastTravelToShrine(w, 0), true, 'awakened shrine allows fast travel');
  assert.equal(w.player.x, w.shrines[0].x);

  // Serialize and restore into fresh world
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
    stepFrames(w, NO_INPUT, 2);
  }
  assert.equal(w.beaconsLit, 9);
  assert.equal(w.victory, true);
});
