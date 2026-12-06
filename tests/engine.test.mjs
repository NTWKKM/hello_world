import test from 'node:test';
import assert from 'node:assert/strict';
import { moveAndCollide, TILE_SIZE } from '../src/physics.js';
import { createPlayer, stepPlayer, PLAYER_CONFIG } from '../src/player.js';
import { parseLevel, updateEntities } from '../src/entities.js';
import { validateSaveData, createDefaultSave, recordLevelClear } from '../src/save.js';
import { LEVELS } from '../src/levels/index.js';

const DT = 1 / 60;

const emptyInput = () => ({
  left: false,
  right: false,
  down: false,
  jump: false,
  jumpPressed: false,
  jumpReleased: false,
  dash: false,
});

test('physics: solid floor and one-way platform collision', () => {
  const grid = [
    '..........',
    '..........',
    '....===...',
    '..........',
    '##########',
  ];
  const body = { x: 4 * TILE_SIZE, y: 1 * TILE_SIZE, w: 12, h: 16, vx: 0, vy: 120, dropThrough: false };
  const res = moveAndCollide(body, grid, 0.1);
  assert.equal(res.onGround, true);
  assert.equal(body.y, 2 * TILE_SIZE - body.h);
});

test('player: coyote time allows jumping shortly after leaving ledge', () => {
  const grid = [
    '..........',
    '..........',
    '###.......',
    '###.......',
  ];
  const p = createPlayer(3 * TILE_SIZE - 1, 2 * TILE_SIZE - PLAYER_CONFIG.height);
  p.vx = 100;
  p.onGround = true;
  p.coyoteTimer = PLAYER_CONFIG.coyoteFrames;

  // Walk off ledge for 3 frames
  for (let i = 0; i < 3; i++) {
    stepPlayer(p, { ...emptyInput(), right: true }, grid, DT);
  }
  assert.equal(p.onGround, false);
  assert.ok(p.coyoteTimer > 0);

  // Press jump within coyote window
  stepPlayer(p, { ...emptyInput(), jump: true, jumpPressed: true }, grid, DT);
  assert.ok(p.vy < 0, 'Expected upward jump velocity during coyote window');
  assert.equal(p.clip, 'jump_side');
});

test('player: variable jump height cuts upward velocity on release', () => {
  const grid = [
    '..........',
    '..........',
    '##########',
  ];
  const p = createPlayer(32, 2 * TILE_SIZE - PLAYER_CONFIG.height);
  p.onGround = true;

  stepPlayer(p, { ...emptyInput(), jump: true, jumpPressed: true }, grid, DT);
  const peakVy = p.vy;
  stepPlayer(p, { ...emptyInput(), jump: false, jumpReleased: true }, grid, DT);
  assert.ok(p.vy > peakVy * 0.7, 'Expected upward velocity to be cut on jump release');
});

test('player: dash switches clip to run_reach_side', () => {
  const grid = [
    '..........',
    '..........',
    '##########',
  ];
  const p = createPlayer(16, 2 * TILE_SIZE - PLAYER_CONFIG.height);
  for (let i = 0; i < 20; i++) {
    stepPlayer(p, { ...emptyInput(), right: true, dash: true }, grid, DT);
  }
  assert.equal(p.state, 'dash');
  assert.equal(p.clip, 'run_reach_side');
});

test('entities: stomping enemy defeats it and bounces player', () => {
  const world = parseLevel({
    id: 99,
    name: 'Test',
    theme: 'meadow',
    map: [
      '..........',
      '....P.....',
      '....E.....',
      '##########',
    ],
  });
  const p = createPlayer(world.enemies[0].x, world.enemies[0].y - PLAYER_CONFIG.height + 3);
  p.vy = 100;
  const events = updateEntities(world, p, DT);
  assert.ok(events.includes('stomp'));
  assert.equal(world.enemies[0].alive, false);
  assert.equal(p.vy, PLAYER_CONFIG.stompBounceVelocity);
});

test('save: schema validation rejects corrupt payloads and records clears', () => {
  assert.deepEqual(validateSaveData(null), createDefaultSave());
  assert.deepEqual(validateSaveData({ version: 99, unlockedLevel: 999 }), createDefaultSave());

  const store = new Map();
  const mockStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
  };

  const s1 = recordLevelClear(createDefaultSave(), 0, 5, 12340, mockStorage);
  assert.equal(s1.unlockedLevel, 1);
  assert.equal(s1.bestCoins['0'], 5);
  assert.equal(s1.bestTimesMs['0'], 12340);
});

test('levels: all 8 levels are defined', () => {
  assert.equal(LEVELS.length, 8);
});

test('player: impulse dash triggers burst speed and trail', () => {
  const grid = [
    '............',
    '............',
    '############',
  ];
  const p = createPlayer(16, 2 * TILE_SIZE - PLAYER_CONFIG.height);
  p.onGround = true;
  stepPlayer(p, { ...emptyInput(), right: true, dash: true, dashPressed: true }, grid, DT);
  assert.ok(p.events.includes('dash'));
  assert.ok(p.dashTimer > 0);
  assert.equal(p.vx, PLAYER_CONFIG.impulseDashSpeed);
  assert.ok(p.dashTrail.length > 0);
});

test('player & entities: needle slash damages enemy and down-slash pogos', () => {
  const world = parseLevel({
    id: 98,
    name: 'Slash Test',
    theme: 'meadow',
    map: [
      '..........',
      '....P.....',
      '....E.....',
      '##########',
    ],
  });
  const p = createPlayer(world.enemies[0].x, world.enemies[0].y - PLAYER_CONFIG.height - 2);
  p.onGround = false;
  stepPlayer(p, { ...emptyInput(), down: true, attack: true, attackPressed: true }, world.grid, DT);
  assert.ok(p.events.includes('slash'));
  assert.equal(p.slashDir, 'down');
  const events = updateEntities(world, p, DT);
  assert.ok(events.includes('slashHit') || events.includes('stomp'));
  assert.equal(p.vy, PLAYER_CONFIG.stompBounceVelocity);
  assert.ok(p.soul > 0);
});

test('physics & player: water tile enables swimming buoyancy', () => {
  const grid = [
    '......',
    '~~~~~~',
    '~~~~~~',
    '######',
  ];
  const p = createPlayer(16, TILE_SIZE);
  stepPlayer(p, { ...emptyInput(), jump: true, jumpPressed: true }, grid, DT);
  assert.equal(p.inWater, true);
  assert.equal(p.state, 'swim');
});
