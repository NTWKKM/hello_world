import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialGameState, triggerCataclysm } from './rules.js';
import {
  TIME_PHASE_ORDER,
  cycleTimePhaseLock,
  getTimePhaseId,
  getWorldEpochStage,
  getWorldMapState,
  resolveWorldAtmosphere,
} from './worldState.js';

test('FF6 World Epoch progresses smoothly from Balance Acts I-III to World of Ruin Acts IV-V', () => {
  const gs = createInitialGameState();
  assert.equal(getWorldEpochStage(gs), 1);

  gs.flags.ironWardenDefeated = true;
  assert.equal(getWorldEpochStage(gs), 2);

  gs.flags.vaelDefeated = true;
  assert.equal(getWorldEpochStage(gs), 3);

  triggerCataclysm(gs);
  assert.equal(getWorldEpochStage(gs), 4);

  gs.flags.boreasDefeated = true;
  assert.equal(getWorldEpochStage(gs), 5);
});

test('Time-of-day cycles deterministically with playtime and supports manual Chrono-Dial locking', () => {
  const gs = createInitialGameState();
  gs.playtimeSec = 0;
  const p0 = getTimePhaseId(gs);
  assert.ok(TIME_PHASE_ORDER.includes(p0));

  // Advance by 60s steps to hit all 4 phases
  const seen = new Set();
  for (let t = 0; t < 240; t += 60) {
    gs.playtimeSec = t;
    seen.add(getTimePhaseId(gs));
  }
  assert.equal(seen.size, 4, 'Full day/night cycle covers Dawn, Day, Dusk, and Night');

  // Lock sequence: null -> dawn -> day -> dusk -> night -> null
  let lock = null;
  lock = cycleTimePhaseLock(lock);
  assert.equal(lock, 'dawn');
  gs.worldTimeLock = lock;
  assert.equal(getTimePhaseId(gs), 'dawn');

  lock = cycleTimePhaseLock(lock);
  assert.equal(lock, 'day');
  lock = cycleTimePhaseLock(lock);
  assert.equal(lock, 'dusk');
  lock = cycleTimePhaseLock(lock);
  assert.equal(lock, 'night');
  lock = cycleTimePhaseLock(lock);
  assert.equal(lock, null);
});

test('World of Ruin physically transforms World Map coordinates, map asset, and zone atmosphere', () => {
  const gs = createInitialGameState();
  const balanceMap = getWorldMapState(gs);
  assert.equal(balanceMap.isRuined, false);
  assert.equal(balanceMap.mapAssetKey, 'worldMapBalance');
  assert.equal(balanceMap.discoveredCount, 1);

  const balanceHarborAtmo = resolveWorldAtmosphere(gs, 'harbor');
  assert.equal(balanceHarborAtmo.bakeVariant, 'balance');
  assert.equal(balanceHarborAtmo.skyAsset, 'skyBalance');

  const balanceBlossom = balanceMap.nodes.find((n) => n.id === 'blossom');

  // Trigger FF6 Cataclysm!
  triggerCataclysm(gs);
  const ruinMap = getWorldMapState(gs);
  assert.equal(ruinMap.isRuined, true);
  assert.equal(ruinMap.mapAssetKey, 'worldMapRuin');
  assert.equal(ruinMap.discoveredCount, 9, 'Cataclysm unlocks all 9 zones across eras');

  const ruinBlossom = ruinMap.nodes.find((n) => n.id === 'blossom');
  assert.notEqual(ruinBlossom.y, balanceBlossom.y, 'Continents fracture and shift after Cataclysm');
  assert.notEqual(ruinBlossom.lore, balanceBlossom.lore, 'Zone lore updates for World of Ruin');
  assert.equal(ruinBlossom.hasSuperboss, true, 'Zero-Hour Phantom superboss beacon activates in Ruin');

  const ruinHarborAtmo = resolveWorldAtmosphere(gs, 'harbor');
  assert.equal(ruinHarborAtmo.bakeVariant, 'ruin');
  assert.equal(ruinHarborAtmo.skyAsset, 'skyRuin');
  assert.equal(ruinHarborAtmo.weather, 'ash');
});
