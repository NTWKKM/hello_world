import test from 'node:test';
import assert from 'node:assert/strict';
import {
  acceptQuest,
  applyBattleRewards,
  applyOverdriveShift,
  applyStoryChoice,
  buyShopItem,
  canUnlockTrueEnding,
  computeMemberStats,
  createBattleState,
  createInitialGameState,
  deleteSlot,
  deserializeSave,
  equipArmor,
  equipRelic,
  equipWeapon,
  evaluateQuests,
  executeAllOutAttack,
  executeAllyAction,
  executeBatonPass,
  executeEnemyTurn,
  exportSaveJson,
  formatPlaytime,
  getAvailableCombos,
  getCurrentChapter,
  getEffectiveSpCost,
  getOverdriveZone,
  importSaveJson,
  listSlotSummaries,
  loadFromSlot,
  resolveEnding,
  saveToSlot,
  sellEquipment,
  serializeSave,
  stepAtb,
  triggerCataclysm,
} from './rules.js';

const fixedRng = () => 0.5;

function createMockStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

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
  assert.ok(battle.overdrive < 90);
  assert.notEqual(battle.bonusCategory, 'magic');
});

test('Persona Weakness -> DOWN -> 1 MORE! -> Baton Pass -> ALL-OUT ATTACK!', () => {
  const gs = createInitialGameState();
  const battle = createBattleState(gs, 'viaduct_slimes');
  battle.activeActorId = 'vance';
  battle.allies.find((a) => a.id === 'vance').atb = 100;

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

  const bp = executeBatonPass(battle, 'vance', 'ren');
  assert.equal(bp.ok, true);
  assert.equal(battle.activeActorId, 'ren');

  battle.activeActorId = 'vance';
  const res2 = executeAllyAction(
    battle,
    gs,
    { type: 'skill', actorId: 'vance', skillId: 'vance_flame_bellows', targetId: battle.enemies[1].uid },
    fixedRng,
  );
  assert.equal(res2.ok, true);
  assert.equal(battle.allOutReady, true);

  const aoa = executeAllOutAttack(battle, fixedRng);
  assert.equal(aoa.ok, true);
  assert.equal(battle.statsDelta.allOutAttacks, 1);
});

test('Shop Buy/Sell, Weapon & Armor Progression stack stats accurately', () => {
  const gs = createInitialGameState();
  gs.gil = 1000;
  const ren = gs.party[0];
  const before = computeMemberStats(ren);

  const buyW = buyShopItem(gs, 'weapon', 'harbor_cutlass');
  assert.equal(buyW.ok, true);
  assert.equal(gs.gil, 1000 - 220);

  // Buying same unique weapon again fails
  assert.equal(buyShopItem(gs, 'weapon', 'harbor_cutlass').ok, false);

  // Equipping Ren's weapon on Lyra fails; on Ren succeeds
  assert.equal(equipWeapon(gs, 'lyra', 'harbor_cutlass'), false);
  assert.equal(equipWeapon(gs, 'ren', 'harbor_cutlass'), true);

  const buyA = buyShopItem(gs, 'armor', 'tideweave_coat');
  assert.equal(buyA.ok, true);
  assert.equal(equipArmor(gs, 'ren', 'tideweave_coat'), true);

  const after = computeMemberStats(ren);
  assert.ok(after.atk > before.atk, 'Equipping Harbor Cutlass boosts ATK');
  assert.ok(after.def > before.def, 'Equipping Tideweave Mantle boosts DEF');

  // Cannot sell equipped weapon; can sell unequipped starter saber
  assert.equal(sellEquipment(gs, 'weapon', 'harbor_cutlass').ok, false);
  const sold = sellEquipment(gs, 'weapon', 'traveler_saber');
  assert.equal(sold.ok, true);
  assert.ok(sold.refund > 0);
});

test('Chrono Trigger Dual/Triple Techs unlock Horizon Symphony after Act III Cataclysm', () => {
  const gs = createInitialGameState();
  const b1 = createBattleState(gs, 'viaduct_drake');
  for (const a of b1.allies) a.atb = 100;
  const beforeCombos = getAvailableCombos(b1, 'ren', gs);
  assert.ok(!beforeCombos.some((c) => c.id === 'triple_horizon_symphony'));

  triggerCataclysm(gs);
  assert.equal(gs.flags.worldRuined, true);
  assert.equal(gs.discoveredZones.length, 9);

  const b2 = createBattleState(gs, 'boss_malakor');
  for (const a of b2.allies) {
    a.atb = 100;
    a.sp = 80;
  }
  const afterCombos = getAvailableCombos(b2, 'ren', gs);
  assert.ok(afterCombos.some((c) => c.id === 'triple_horizon_symphony'));
});

test('Story Choices, Side-Quests, Secret Superbosses, and all 3 Branching Endings', () => {
  const gs = createInitialGameState();
  assert.equal(getCurrentChapter(gs).act, 1);

  applyStoryChoice(gs, 'oath_act1', {
    id: 'oath_synthesis',
    label: 'Oath of Echoes',
    alignment: 'synthesis',
    flag: 'oath_synthesis',
  });
  assert.equal(gs.alignment.synthesis, 1);
  assert.equal(canUnlockTrueEnding(gs), false);

  // Dawn and Defiance endings work immediately
  assert.equal(resolveEnding(gs, 'end_dawn').id, 'dawn');
  assert.equal(resolveEnding(gs, 'end_defiance').id, 'defiance');

  // Complete 2 Side-Quests + 1 Secret Superboss -> True Ending unlocks!
  acceptQuest(gs, 'sq_harbor_sextant');
  acceptQuest(gs, 'sq_vance_blueprint');
  gs.defeatedPatrols.push('patrol_v4');
  gs.openedChests.push('chest_lantern_blueprint');
  const completed = evaluateQuests(gs);
  assert.equal(completed.length, 2);
  assert.ok(gs.unlockedWeapons.includes('aether_cannon'), 'Vance ultimate weapon rewarded');

  // Defeat Secret Superboss Leviathan-Clockwork
  const sb = createBattleState(gs, 'superboss_leviathan');
  sb.enemies[0].hp = 0;
  sb.enemies[0].alive = false;
  applyBattleRewards(gs, sb);
  assert.ok(gs.superbossesDefeated.includes('superboss_leviathan'));
  assert.equal(canUnlockTrueEnding(gs), true);
  assert.equal(resolveEnding(gs, 'end_true').id, 'true_chronos');
});

test('Level-up unlocks higher-tier skills automatically', () => {
  const gs = createInitialGameState();
  const battle = createBattleState(gs, 'superboss_omega');
  battle.enemies[0].hp = 0;
  battle.enemies[0].alive = false;
  const rewards = applyBattleRewards(gs, battle);
  assert.ok(rewards.levelUps.length > 0);
  assert.ok(rewards.learnedSkills.length > 0, 'High EXP unlocks LV 6/10 skills');
  assert.ok(gs.party[0].skills.includes('ren_epoch_blade'));
});

test('Multi-Slot Save/Load/Delete + Export/Import JSON roundtrip & v1 migration', () => {
  const storage = createMockStorage();
  const gs = createInitialGameState();
  gs.gil = 1450;
  gs.playtimeSec = 3725;
  assert.equal(formatPlaytime(gs.playtimeSec), '01:02:05');

  assert.equal(saveToSlot(storage, 'slot1', gs), true);
  const summaries = listSlotSummaries(storage);
  const s1 = summaries.find((x) => x.slotId === 'slot1');
  assert.equal(s1.empty, false);
  assert.equal(s1.meta.gil, 1450);

  const loaded = loadFromSlot(storage, 'slot1');
  assert.equal(loaded.gil, 1450);
  assert.equal(loaded.playtimeSec, 3725);

  const json = exportSaveJson(gs);
  const imported = importSaveJson(json);
  assert.equal(imported.ok, true);
  assert.equal(imported.state.gil, 1450);
  assert.equal(importSaveJson('{bad json').ok, false);

  assert.equal(deleteSlot(storage, 'slot1'), true);
  assert.equal(loadFromSlot(storage, 'slot1'), null);

  // Backwards compatibility with v1 save format
  const v1Raw = JSON.stringify({ version: 1, savedAt: 1000, state: { zoneId: 'harbor', gil: 99, party: gs.party } });
  const migrated = deserializeSave(v1Raw);
  assert.ok(migrated);
  assert.equal(migrated.gil, 99);
  assert.ok(migrated.alignment);
});

test('Boss Phase 2 shifts weaknesses and telegraphs ultimate', () => {
  const gs = createInitialGameState();
  const battle = createBattleState(gs, 'boss_malakor');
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
  assert.equal(boss.phase, 2);
  assert.deepEqual(boss.weak, ['fire', 'volt', 'astral']);

  boss.down = false;
  const er = executeEnemyTurn(battle, boss.uid, () => 0.1);
  assert.equal(er.ok, true);
  assert.equal(boss.charging, true);
});
