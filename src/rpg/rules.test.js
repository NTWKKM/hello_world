import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyBattleRewards,
  applyOverdriveShift,
  createBattleState,
  createInitialGameState,
  deserializeSave,
  equipRelic,
  executeAllOutAttack,
  executeAllyAction,
  executeBatonPass,
  executeEnemyTurn,
  getAvailableCombos,
  getEffectiveSpCost,
  getOverdriveZone,
  serializeSave,
  stepAtb,
} from './rules.js';

const fixedRng = () => 0.5;

test('Chained Echoes Overdrive zones, SP discount, and bonus action cooling', () => {
  const gs = createInitialGameState();
  const battle = createBattleState(gs, 'viaduct_slimes');
  battle.overdrive = 60;
  assert.equal(getOverdriveZone(battle.overdrive), 'overdrive');
  assert.equal(getEffectiveSpCost(battle, 8), 4);

  battle.overdrive = 90;
  assert.equal(getOverdriveZone(battle.overdrive), 'overheat');
  assert.equal(getEffectiveSpCost(battle, 8), 8);

  battle.bonusCategory = 'magic';
  const shift = applyOverdriveShift(battle, 'magic', 12, fixedRng);
  assert.equal(shift.bonusMatched, true);
  assert.ok(battle.overdrive < 90, 'Matching bonus category in Overheat cools gauge');
  assert.notEqual(battle.bonusCategory, 'magic');
});

test('Persona Weakness -> DOWN -> 1 MORE! -> Baton Pass -> ALL-OUT ATTACK!', () => {
  const gs = createInitialGameState();
  const battle = createBattleState(gs, 'viaduct_slimes');
  battle.activeActorId = 'vance';
  const vance = battle.allies.find((a) => a.id === 'vance');
  vance.atb = 100;

  // Tide Jelly is weak to Volt -> Tesla Rivet knocks enemy 0 DOWN & triggers 1 MORE!
  const target0 = battle.enemies[0];
  const res1 = executeAllyAction(
    battle,
    gs,
    { type: 'skill', actorId: 'vance', skillId: 'vance_spark_bolt', targetId: target0.uid },
    fixedRng,
  );
  assert.equal(res1.ok, true);
  assert.equal(res1.oneMore, true);
  assert.equal(target0.down, true);
  assert.equal(battle.activeActorId, 'vance');

  // Baton Pass from Vance to Ren
  const bp = executeBatonPass(battle, 'vance', 'ren');
  assert.equal(bp.ok, true);
  assert.equal(battle.activeActorId, 'ren');
  assert.equal(battle.batonPassLevel, 1);

  // Use Vance or Astral/Fire? Let's knock enemy 1 DOWN with Vance's Forge Flare (Fire hits all, Tide Jelly weak to Fire)
  battle.activeActorId = 'vance';
  const res2 = executeAllyAction(
    battle,
    gs,
    { type: 'skill', actorId: 'vance', skillId: 'vance_flame_bellows', targetId: battle.enemies[1].uid },
    fixedRng,
  );
  assert.equal(res2.ok, true);
  assert.equal(battle.allOutReady, true, 'All enemies DOWN activates All-Out Attack');

  const aoa = executeAllOutAttack(battle, fixedRng);
  assert.equal(aoa.ok, true);
  assert.equal(battle.statsDelta.allOutAttacks, 1);
  assert.equal(battle.allOutReady, false);
});

test('Chrono Trigger Dual Tech requires both allies ready and hits multi-element weaknesses', () => {
  const gs = createInitialGameState();
  const battle = createBattleState(gs, 'viaduct_drake');
  for (const a of battle.allies) a.atb = 100;
  battle.activeActorId = 'ren';

  const combos = getAvailableCombos(battle, 'ren');
  const frostCyclone = combos.find((c) => c.id === 'dual_frost_cyclone');
  assert.ok(frostCyclone);
  assert.equal(frostCyclone.ready, true);

  const res = executeAllyAction(
    battle,
    gs,
    { type: 'combo', actorId: 'ren', comboId: 'dual_frost_cyclone', targetId: battle.enemies[0].uid },
    fixedRng,
  );
  assert.equal(res.ok, true);
  assert.equal(battle.statsDelta.dualTechsUsed, 1);
  // Viaduct Drake is weak to Ice & Wind -> knocked DOWN!
  assert.equal(battle.enemies[0].down, true);
});

test('ATB progression pauses during Wait mode and advances to ready ally', () => {
  const gs = createInitialGameState();
  const battle = createBattleState(gs, 'viaduct_patrol');
  battle.activeActorId = null;

  let ready = null;
  for (let i = 0; i < 60 && !ready; i++) {
    const step = stepAtb(battle, 0.1);
    ready = step.readyActor;
  }
  assert.ok(ready, 'An ally should reach 100 ATB');
  const snapshotAtb = battle.enemies[0].atb;
  stepAtb(battle, 1.0);
  assert.equal(battle.enemies[0].atb, snapshotAtb, 'Wait mode pauses enemy ATB during command');
});

test('Boss Chronos-Seraph transitions to Phase 2 and telegraphs Eclipse of Hours', () => {
  const gs = createInitialGameState();
  const battle = createBattleState(gs, 'boss_chronos');
  const boss = battle.enemies[0];
  boss.hp = Math.round(boss.maxHp * 0.51);
  battle.activeActorId = 'ren';

  const res = executeAllyAction(
    battle,
    gs,
    { type: 'skill', actorId: 'ren', skillId: 'ren_scarf_cyclone', targetId: boss.uid },
    fixedRng,
  );
  assert.equal(res.ok, true);
  assert.equal(boss.phase, 2, 'Boss enters Phase 2 at <= 50% HP');
  assert.deepEqual(boss.weak, ['ice', 'fire', 'astral']);

  // Boss charges ultimate when rng < 0.38
  boss.down = false;
  const enemyRes = executeEnemyTurn(battle, boss.uid, () => 0.1);
  assert.equal(enemyRes.ok, true);
  assert.equal(boss.charging, true);
});

test('Relic equipping, post-battle full recovery, and Save serialization work cleanly', () => {
  const gs = createInitialGameState();
  gs.unlockedRelics.push('chrono_pendulum');
  assert.equal(equipRelic(gs, 'vance', 'chrono_pendulum'), true);
  assert.equal(gs.party.find((m) => m.id === 'vance').relic, 'chrono_pendulum');

  const battle = createBattleState(gs, 'viaduct_slimes');
  battle.enemies.forEach((e) => {
    e.hp = 0;
    e.alive = false;
  });
  const rewards = applyBattleRewards(gs, battle);
  assert.ok(rewards.totalExp > 0);
  assert.ok(rewards.totalGil > 0);

  const raw = serializeSave(gs);
  const loaded = deserializeSave(raw);
  assert.ok(loaded);
  assert.equal(loaded.gil, gs.gil);
  assert.equal(loaded.party.length, 3);
});
