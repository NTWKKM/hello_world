// Pure Deterministic JRPG Combat, Equipment/Shop, Story Choice, Side-Quest,
// Branching Ending, and Multi-Slot Save/Export/Import Engine.
// Zero DOM / Canvas dependencies so node:test verifies all rules in milliseconds.

import {
  ARMORS,
  COMBO_TECHS,
  ENCOUNTERS,
  ENEMY_TEMPLATES,
  INITIAL_PARTY,
  ITEMS,
  LEVEL_SKILL_UNLOCKS,
  OVERDRIVE_CATEGORIES,
  RELICS,
  SKILLS,
  WEAPONS,
} from './data.js';
import { CHAPTERS, ENDINGS, SIDE_QUESTS, ZONE_ORDER } from './story.js';

export const OVERDRIVE_MIN = 0;
export const OVERDRIVE_MAX = 100;
export const OVERDRIVE_GREEN_START = 50;
export const OVERDRIVE_OVERHEAT_START = 83;

export const SAVE_SLOT_IDS = ['autosave', 'slot1', 'slot2', 'slot3'];
export const SAVE_SLOT_PREFIX = 'realmwalker_ep20_';

export function getOverdriveZone(value) {
  if (value >= OVERDRIVE_OVERHEAT_START) return 'overheat';
  if (value >= OVERDRIVE_GREEN_START) return 'overdrive';
  return 'warmup';
}

export function formatPlaytime(totalSeconds) {
  const sec = Math.max(0, Math.floor(totalSeconds || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function computeMemberStats(member) {
  const lvlBonus = Math.max(0, (member.level || 1) - 3);
  const g = member.growth || {};
  const b = member.baseStats;
  const weapon = member.weapon ? WEAPONS[member.weapon] : null;
  const armor = member.armor ? ARMORS[member.armor] : null;
  const relic = member.relic ? RELICS[member.relic] : null;

  const ws = weapon?.stats || {};
  const as = armor?.stats || {};
  const rs = relic?.stats || {};

  const maxHp = b.maxHp + lvlBonus * (g.maxHp || 18) + (ws.maxHp || 0) + (as.maxHp || 0) + (rs.maxHp || 0);
  const maxSp = b.maxSp + lvlBonus * (g.maxSp || 6) + (ws.maxSp || 0) + (as.maxSp || 0) + (rs.maxSp || 0);
  const atk = b.atk + lvlBonus * (g.atk || 4) + (ws.atk || 0) + (as.atk || 0) + (rs.atk || 0);
  const mag = b.mag + lvlBonus * (g.mag || 3) + (ws.mag || 0) + (as.mag || 0) + (rs.mag || 0);
  const def = b.def + lvlBonus * (g.def || 2) + (ws.def || 0) + (as.def || 0) + (rs.def || 0);
  const mdef = b.mdef + lvlBonus * (g.mdef || 2) + (ws.mdef || 0) + (as.mdef || 0) + (rs.mdef || 0);
  const spd = b.spd + lvlBonus * (g.spd || 1) + (ws.spd || 0) + (as.spd || 0) + (rs.spd || 0);

  const traits = [];
  if (weapon?.trait) traits.push(weapon.trait);
  if (armor?.trait) traits.push(armor.trait);
  if (relic?.trait) traits.push(relic.trait);

  return {
    maxHp,
    maxSp,
    atk,
    mag,
    def,
    mdef,
    spd,
    trait: relic ? relic.trait : traits[0] || null,
    traits,
  };
}

export function hasTrait(stats, traitName) {
  if (!stats) return false;
  if (Array.isArray(stats.traits) && stats.traits.includes(traitName)) return true;
  return stats.trait === traitName;
}

export function createInitialGameState() {
  const party = INITIAL_PARTY.map((p) => {
    const cloned = structuredClone(p);
    const stats = computeMemberStats(cloned);
    cloned.hp = stats.maxHp;
    cloned.sp = stats.maxSp;
    return cloned;
  });

  return {
    zoneId: 'harbor',
    playerX: 6.5,
    playerY: 8.5,
    facing: 'right',
    party,
    inventory: {
      tide_potion: 4,
      ether_vial: 3,
      chrono_feather: 2,
      coolant_flask: 2,
      astral_prism: 1,
    },
    unlockedWeapons: ['traveler_saber', 'tide_spear', 'brass_riveter'],
    ownedArmors: { harbor_coat: 3 },
    unlockedRelics: ['crimson_knot', 'tideglass_lens'],
    gil: 260,
    playtimeSec: 0,
    worldTimeLock: null,
    worldClockOffsetSec: 0,
    discoveredZones: ['harbor'],
    openedChests: [],
    defeatedPatrols: [],
    knownWeaknesses: {},
    choices: {},
    alignment: {
      dawn: 0,
      defiance: 0,
      synthesis: 0,
    },
    quests: {
      sq_harbor_sextant: 'available',
      sq_vance_blueprint: 'available',
      sq_lyra_elegy: 'locked',
      sq_three_hours: 'locked',
    },
    flags: {
      talkedMaren: false,
      ironWardenDefeated: false,
      vaelDefeated: false,
      bossDefeated: false,
      worldRuined: false,
      boreasDefeated: false,
      malakorDefeated: false,
      endingUnlocked: null,
    },
    superbossesDefeated: [],
    stats: {
      battlesWon: 0,
      weaknessesHit: 0,
      allOutAttacks: 0,
      dualTechsUsed: 0,
      turnsTaken: 0,
    },
  };
}

export function migrateGameState(raw) {
  const base = createInitialGameState();
  if (!raw || !Array.isArray(raw.party)) return null;
  const merged = {
    ...base,
    ...raw,
    inventory: { ...base.inventory, ...(raw.inventory || {}) },
    ownedArmors: raw.ownedArmors ? { ...raw.ownedArmors } : { ...base.ownedArmors },
    unlockedWeapons: Array.isArray(raw.unlockedWeapons) ? [...raw.unlockedWeapons] : [...base.unlockedWeapons],
    unlockedRelics: Array.isArray(raw.unlockedRelics) ? [...raw.unlockedRelics] : [...base.unlockedRelics],
    discoveredZones: Array.isArray(raw.discoveredZones) ? [...raw.discoveredZones] : [raw.zoneId || 'harbor'],
    choices: { ...(raw.choices || {}) },
    alignment: { ...base.alignment, ...(raw.alignment || {}) },
    quests: { ...base.quests, ...(raw.quests || {}) },
    flags: { ...base.flags, ...(raw.flags || {}) },
    superbossesDefeated: Array.isArray(raw.superbossesDefeated) ? [...raw.superbossesDefeated] : [],
    stats: { ...base.stats, ...(raw.stats || {}) },
    playtimeSec: Number.isFinite(raw.playtimeSec) ? raw.playtimeSec : 0,
    worldTimeLock: raw.worldTimeLock || null,
    worldClockOffsetSec: Number.isFinite(raw.worldClockOffsetSec) ? raw.worldClockOffsetSec : 0,
  };
  merged.party = raw.party.map((m, i) => {
    const defM = base.party[i] || base.party[0];
    const next = {
      ...defM,
      ...m,
      weapon: m.weapon && WEAPONS[m.weapon] ? m.weapon : defM.weapon,
      armor: m.armor && ARMORS[m.armor] ? m.armor : defM.armor,
    };
    const st = computeMemberStats(next);
    next.hp = Math.max(1, Math.min(st.maxHp, next.hp || st.maxHp));
    next.sp = Math.max(0, Math.min(st.maxSp, next.sp ?? st.maxSp));
    return next;
  });
  return merged;
}

// =========================================================================
// CHAPTER, STORY CHOICE, QUEST & ENDING LOGIC
// =========================================================================
export function getCurrentChapter(gameState) {
  const f = gameState.flags || {};
  if (f.boreasDefeated || gameState.zoneId === 'summit') return CHAPTERS[7]; // Act V
  if (f.worldRuined) return CHAPTERS[6]; // Act IV World of Shattered Hours
  if (gameState.zoneId === 'sanctum') return CHAPTERS[5]; // Act III Climax
  if (f.vaelDefeated || gameState.zoneId === 'skybridge') return CHAPTERS[4]; // Act III Skybridge
  if (gameState.zoneId === 'blossom') return CHAPTERS[3]; // Act II Blossom
  if (f.ironWardenDefeated || gameState.zoneId === 'lantern') return CHAPTERS[2]; // Act II Lantern
  if (f.talkedMaren || gameState.zoneId === 'viaduct') return CHAPTERS[1]; // Act I Viaduct
  return CHAPTERS[0]; // Act I Harbor
}

export function applyStoryChoice(gameState, choiceId, choice) {
  if (!choice) return { ok: false };
  gameState.choices[choiceId] = {
    id: choice.id,
    label: choice.label,
    alignment: choice.alignment,
  };
  if (choice.alignment && gameState.alignment[choice.alignment] !== undefined) {
    gameState.alignment[choice.alignment] += 1;
  }
  if (choice.flag) {
    gameState.flags[choice.flag] = true;
  }
  if (choice.rewardGil) {
    gameState.gil += choice.rewardGil;
  }
  if (choice.rewardRelic && RELICS[choice.rewardRelic] && !gameState.unlockedRelics.includes(choice.rewardRelic)) {
    gameState.unlockedRelics.push(choice.rewardRelic);
  }
  if (choice.rewardItems) {
    for (const [itemId, qty] of Object.entries(choice.rewardItems)) {
      gameState.inventory[itemId] = (gameState.inventory[itemId] || 0) + qty;
    }
  }
  return { ok: true, resultText: choice.resultText || '' };
}

export function triggerCataclysm(gameState) {
  if (gameState.flags.worldRuined) return false;
  gameState.flags.worldRuined = true;
  // Open FF6 World of Ruin non-linear exploration across all 9 zones via Chrono-Compass!
  for (const zid of ZONE_ORDER) {
    if (!gameState.discoveredZones.includes(zid)) {
      gameState.discoveredZones.push(zid);
    }
  }
  if (gameState.quests.sq_lyra_elegy === 'locked') {
    gameState.quests.sq_lyra_elegy = 'active';
  }
  if (gameState.quests.sq_three_hours === 'locked') {
    gameState.quests.sq_three_hours = 'active';
  }
  return true;
}

export function acceptQuest(gameState, questId) {
  const q = SIDE_QUESTS[questId];
  if (!q) return false;
  const cur = gameState.quests[questId];
  if (cur === 'completed') return false;
  gameState.quests[questId] = 'active';
  return true;
}

export function grantEquipmentReward(gameState, { weapon, extraWeapon, armor, relic, gil, items }) {
  if (gil) gameState.gil += gil;
  if (weapon && WEAPONS[weapon] && !gameState.unlockedWeapons.includes(weapon)) {
    gameState.unlockedWeapons.push(weapon);
  }
  if (extraWeapon && WEAPONS[extraWeapon] && !gameState.unlockedWeapons.includes(extraWeapon)) {
    gameState.unlockedWeapons.push(extraWeapon);
  }
  if (armor && ARMORS[armor]) {
    gameState.ownedArmors[armor] = (gameState.ownedArmors[armor] || 0) + 1;
  }
  if (relic && RELICS[relic] && !gameState.unlockedRelics.includes(relic)) {
    gameState.unlockedRelics.push(relic);
  }
  if (items) {
    for (const [id, qty] of Object.entries(items)) {
      gameState.inventory[id] = (gameState.inventory[id] || 0) + qty;
    }
  }
}

export function evaluateQuests(gameState) {
  const newlyCompleted = [];
  for (const q of Object.values(SIDE_QUESTS)) {
    const status = gameState.quests[q.id];
    if (status === 'completed' || status === 'locked') continue;

    let done = false;
    if (q.targetPatrol && gameState.defeatedPatrols.includes(q.targetPatrol)) {
      done = true;
    } else if (q.targetChest && gameState.openedChests.includes(q.targetChest)) {
      done = true;
    } else if (q.targetPatrols && q.targetPatrols.every((pid) => gameState.defeatedPatrols.includes(pid))) {
      done = true;
    }

    if (done) {
      gameState.quests[q.id] = 'completed';
      grantEquipmentReward(gameState, q.rewards || {});
      newlyCompleted.push(q);
    }
  }
  return newlyCompleted;
}

export function canUnlockTrueEnding(gameState) {
  const completedQuests = Object.values(gameState.quests || {}).filter((s) => s === 'completed').length;
  const superCount = (gameState.superbossesDefeated || []).length;
  const synth = gameState.alignment?.synthesis || 0;
  return synth >= 2 || (completedQuests >= 2 && superCount >= 1) || superCount >= 2;
}

export function resolveEnding(gameState, chosenVerdictId = null) {
  const trueReady = canUnlockTrueEnding(gameState);
  if (chosenVerdictId === 'end_true' && trueReady) {
    gameState.flags.endingUnlocked = 'true_chronos';
    return ENDINGS.true_chronos;
  }
  if (chosenVerdictId === 'end_defiance') {
    gameState.flags.endingUnlocked = 'defiance';
    return ENDINGS.defiance;
  }
  if (chosenVerdictId === 'end_dawn') {
    gameState.flags.endingUnlocked = 'dawn';
    return ENDINGS.dawn;
  }
  // Fallback derived from alignment + True Resonance
  if (trueReady && (gameState.alignment.synthesis >= gameState.alignment.dawn && gameState.alignment.synthesis >= gameState.alignment.defiance)) {
    gameState.flags.endingUnlocked = 'true_chronos';
    return ENDINGS.true_chronos;
  }
  if (gameState.alignment.defiance > gameState.alignment.dawn) {
    gameState.flags.endingUnlocked = 'defiance';
    return ENDINGS.defiance;
  }
  gameState.flags.endingUnlocked = 'dawn';
  return ENDINGS.dawn;
}

// =========================================================================
// SHOP & EQUIPMENT PROGRESSION ENGINE
// =========================================================================
export function getEquippedArmorCount(gameState, armorId) {
  return gameState.party.filter((m) => m.armor === armorId).length;
}

export function buyShopItem(gameState, kind, id) {
  if (kind === 'weapon') {
    const w = WEAPONS[id];
    if (!w) return { ok: false, reason: 'Unknown weapon.' };
    if (gameState.unlockedWeapons.includes(id)) return { ok: false, reason: 'Already owned.' };
    if (gameState.gil < w.price) return { ok: false, reason: 'Not enough Gil.' };
    gameState.gil -= w.price;
    gameState.unlockedWeapons.push(id);
    return { ok: true, label: w.name, price: w.price };
  }
  if (kind === 'armor') {
    const a = ARMORS[id];
    if (!a) return { ok: false, reason: 'Unknown armor.' };
    if (gameState.gil < a.price) return { ok: false, reason: 'Not enough Gil.' };
    gameState.gil -= a.price;
    gameState.ownedArmors[id] = (gameState.ownedArmors[id] || 0) + 1;
    return { ok: true, label: a.name, price: a.price };
  }
  if (kind === 'item') {
    const it = ITEMS[id];
    if (!it) return { ok: false, reason: 'Unknown item.' };
    if (gameState.gil < it.price) return { ok: false, reason: 'Not enough Gil.' };
    gameState.gil -= it.price;
    gameState.inventory[id] = (gameState.inventory[id] || 0) + 1;
    return { ok: true, label: it.name, price: it.price };
  }
  return { ok: false, reason: 'Invalid category.' };
}

export function sellEquipment(gameState, kind, id) {
  if (kind === 'weapon') {
    const w = WEAPONS[id];
    if (!w || !gameState.unlockedWeapons.includes(id)) return { ok: false, reason: 'Not owned.' };
    if (gameState.party.some((m) => m.weapon === id)) return { ok: false, reason: 'Unequip before selling.' };
    const refund = Math.max(10, Math.floor(w.price * 0.5));
    gameState.unlockedWeapons = gameState.unlockedWeapons.filter((x) => x !== id);
    gameState.gil += refund;
    return { ok: true, refund, label: w.name };
  }
  if (kind === 'armor') {
    const a = ARMORS[id];
    const owned = gameState.ownedArmors[id] || 0;
    const worn = getEquippedArmorCount(gameState, id);
    if (!a || owned <= worn) return { ok: false, reason: 'All copies are equipped.' };
    const refund = Math.max(10, Math.floor(a.price * 0.5));
    gameState.ownedArmors[id] = owned - 1;
    if (gameState.ownedArmors[id] <= 0) delete gameState.ownedArmors[id];
    gameState.gil += refund;
    return { ok: true, refund, label: a.name };
  }
  return { ok: false, reason: 'Cannot sell.' };
}

export function equipWeapon(gameState, memberId, weaponId) {
  const target = gameState.party.find((m) => m.id === memberId);
  const w = WEAPONS[weaponId];
  if (!target || !w || w.owner !== memberId) return false;
  if (!gameState.unlockedWeapons.includes(weaponId)) return false;
  target.weapon = weaponId;
  const st = computeMemberStats(target);
  target.hp = Math.min(target.hp, st.maxHp);
  target.sp = Math.min(target.sp, st.maxSp);
  return true;
}

export function equipArmor(gameState, memberId, armorId) {
  const target = gameState.party.find((m) => m.id === memberId);
  if (!target) return false;
  if (!armorId) {
    target.armor = null;
    const st = computeMemberStats(target);
    target.hp = Math.min(target.hp, st.maxHp);
    target.sp = Math.min(target.sp, st.maxSp);
    return true;
  }
  const a = ARMORS[armorId];
  if (!a) return false;
  const owned = gameState.ownedArmors[armorId] || 0;
  if (owned <= 0) return false;
  // If already equipped by this member, no-op
  if (target.armor === armorId) return true;
  const wornByOthers = gameState.party.filter((m) => m.id !== memberId && m.armor === armorId).length;
  if (wornByOthers >= owned) {
    // Swap off one other wearer so player doesn't get stuck
    const donor = gameState.party.find((m) => m.id !== memberId && m.armor === armorId);
    if (donor) donor.armor = null;
  }
  target.armor = armorId;
  for (const m of gameState.party) {
    const st = computeMemberStats(m);
    m.hp = Math.min(m.hp, st.maxHp);
    m.sp = Math.min(m.sp, st.maxSp);
  }
  return true;
}

export function equipRelic(gameState, memberId, relicId) {
  if (relicId && !gameState.unlockedRelics.includes(relicId)) return false;
  const target = gameState.party.find((m) => m.id === memberId);
  if (!target) return false;
  if (relicId) {
    for (const m of gameState.party) {
      if (m.relic === relicId) m.relic = null;
    }
  }
  target.relic = relicId || null;
  for (const m of gameState.party) {
    const stats = computeMemberStats(m);
    m.hp = Math.min(m.hp, stats.maxHp);
    m.sp = Math.min(m.sp, stats.maxSp);
  }
  return true;
}

// =========================================================================
// BATTLE RULES (ATB, OVERDRIVE, PERSONA 1-MORE/ALL-OUT, DUAL/TRIPLE TECHS)
// =========================================================================
export function pickNextBonusCategory(currentId, rng = Math.random) {
  const pool = OVERDRIVE_CATEGORIES.filter((c) => c.id !== currentId);
  return pool[Math.floor(rng() * pool.length) % pool.length].id;
}

export function createBattleState(gameState, encounterId, opts = {}) {
  const enc = ENCOUNTERS[encounterId];
  if (!enc) throw new Error(`Unknown encounter: ${encounterId}`);

  const preemptive = Boolean(opts.preemptive);
  let startOverdrive = preemptive ? 54 : 32;

  const allies = gameState.party.map((m, idx) => {
    const stats = computeMemberStats(m);
    if (hasTrait(stats, 'opening_overdrive')) {
      startOverdrive = Math.min(72, startOverdrive + 16);
    }
    return {
      id: m.id,
      name: m.name,
      title: m.title,
      portrait: m.portrait,
      accent: m.accent,
      level: m.level,
      stats,
      hp: Math.max(1, Math.min(stats.maxHp, m.hp || stats.maxHp)),
      sp: Math.max(0, Math.min(stats.maxSp, m.sp ?? stats.maxSp)),
      atb: preemptive ? 82 + idx * 5 : 30 + idx * 14 + stats.spd * 0.8,
      guarding: false,
      buffs: { atk: 0, def: 0, spd: 0 },
      skills: [...m.skills],
      relic: m.relic,
      alive: true,
    };
  });

  const hasAutoScan = allies.some((a) => hasTrait(a.stats, 'auto_scan'));
  const knownWeaknesses = structuredClone(gameState.knownWeaknesses || {});

  const enemies = enc.enemies.map((tplId, idx) => {
    const tpl = ENEMY_TEMPLATES[tplId];
    if (!knownWeaknesses[tplId]) knownWeaknesses[tplId] = [];
    if (hasAutoScan && tpl.weak.length > 0 && !knownWeaknesses[tplId].includes(tpl.weak[0])) {
      knownWeaknesses[tplId].push(tpl.weak[0]);
    }
    return {
      uid: `${tplId}_${idx}`,
      templateId: tplId,
      name:
        enc.enemies.length > 1 && enc.enemies.filter((x) => x === tplId).length > 1
          ? `${tpl.name} ${String.fromCharCode(65 + idx)}`
          : tpl.name,
      subtitle: tpl.subtitle || '',
      kind: tpl.kind,
      isBoss: Boolean(tpl.isBoss),
      isFinalBoss: Boolean(tpl.isFinalBoss),
      isSuperboss: Boolean(tpl.isSuperboss),
      maxHp: tpl.maxHp,
      hp: tpl.maxHp,
      atk: tpl.atk,
      mag: tpl.mag,
      def: tpl.def,
      mdef: tpl.mdef,
      spd: tpl.spd,
      exp: tpl.exp,
      gil: tpl.gil,
      weak: [...tpl.weak],
      phase2Weak: tpl.phase2Weak ? [...tpl.phase2Weak] : null,
      resist: [...tpl.resist],
      nulls: [...tpl.nulls],
      palette: tpl.palette,
      ai: tpl.ai,
      skills: tpl.skills,
      ultimateSkill: tpl.ultimateSkill || null,
      atb: preemptive ? 5 + idx * 6 : 18 + idx * 10,
      down: false,
      phase: 1,
      charging: false,
      debuffs: { def: 0 },
      alive: true,
    };
  });

  return {
    encounterId,
    bg: enc.bg,
    title: enc.title,
    isBoss: Boolean(enc.isBoss),
    isFinalBoss: Boolean(enc.isFinalBoss),
    isSuperboss: Boolean(enc.isSuperboss),
    preemptive,
    allies,
    enemies,
    knownWeaknesses,
    overdrive: startOverdrive,
    bonusCategory: 'magic',
    activeActorId: null,
    oneMoreChain: 0,
    batonPassLevel: 0,
    batonPassUsedBy: [],
    allOutReady: false,
    turnCount: 0,
    waitMode: true,
    outcome: null,
    log: [
      preemptive
        ? `PREEMPTIVE AMBUSH! Party surges into Overdrive!`
        : `${enc.title} blocks the path!`,
    ],
    statsDelta: {
      weaknessesHit: 0,
      allOutAttacks: 0,
      dualTechsUsed: 0,
      turnsTaken: 0,
    },
  };
}

export function getEffectiveSpCost(battle, rawSp) {
  if (rawSp <= 0) return 0;
  return getOverdriveZone(battle.overdrive) === 'overdrive'
    ? Math.max(1, Math.ceil(rawSp * 0.5))
    : rawSp;
}

export function getEnemyAffinity(enemy, element) {
  if (!element) return 'normal';
  if (enemy.nulls && enemy.nulls.includes(element)) return 'null';
  if (enemy.weak && enemy.weak.includes(element)) return 'weak';
  if (enemy.resist && enemy.resist.includes(element)) return 'resist';
  return 'normal';
}

export function resolveBestAffinity(enemy, elements) {
  const list = Array.isArray(elements) ? elements : [elements];
  let best = 'normal';
  let bestElement = list[0];
  for (const el of list) {
    const aff = getEnemyAffinity(enemy, el);
    if (aff === 'weak') return { affinity: 'weak', element: el };
    if (aff === 'normal' && best !== 'normal') {
      best = 'normal';
      bestElement = el;
    } else if (best === 'normal' && list.length === 1) {
      best = aff;
      bestElement = el;
    }
  }
  return { affinity: getEnemyAffinity(enemy, bestElement), element: bestElement };
}

export function revealEnemyAffinity(battle, enemy, element) {
  if (!battle.knownWeaknesses[enemy.templateId]) {
    battle.knownWeaknesses[enemy.templateId] = [];
  }
  const list = battle.knownWeaknesses[enemy.templateId];
  if (!list.includes(element)) list.push(element);
}

export function applyOverdriveShift(battle, category, baseDelta, rng = Math.random) {
  const beforeZone = getOverdriveZone(battle.overdrive);
  let delta = baseDelta;
  let bonusMatched = false;

  if (category && category === battle.bonusCategory) {
    bonusMatched = true;
    if (battle.overdrive >= OVERDRIVE_GREEN_START) {
      delta = Math.min(-14, delta - 16);
    } else {
      delta = Math.max(12, delta);
    }
    battle.bonusCategory = pickNextBonusCategory(battle.bonusCategory, rng);
  }

  battle.overdrive = Math.max(
    OVERDRIVE_MIN,
    Math.min(OVERDRIVE_MAX, Math.round(battle.overdrive + delta)),
  );
  const afterZone = getOverdriveZone(battle.overdrive);
  return { delta, bonusMatched, beforeZone, afterZone };
}

export function calculateAttackDamage({
  attackerStat,
  defenderStat,
  power = 1.0,
  affinity = 'normal',
  overdriveZone = 'warmup',
  isAllyAttacker = true,
  batonPassLevel = 0,
  targetGuarding = false,
  attackerBuffed = false,
  targetDebuffed = false,
  weakAmp = false,
  finisherAmp = false,
  isCombo = false,
  rng = Math.random,
}) {
  if (affinity === 'null') return { damage: 0, isCrit: false };

  const base = Math.max(8, attackerStat * 2.35 * power - defenderStat * 0.72);
  let mult = 1.0;

  if (affinity === 'weak') mult *= weakAmp ? 1.68 : 1.5;
  else if (affinity === 'resist') mult *= 0.55;

  if (isAllyAttacker) {
    if (overdriveZone === 'overdrive') mult *= 1.25;
    if (batonPassLevel > 0) mult *= 1 + Math.min(3, batonPassLevel) * 0.25;
    if (isCombo && finisherAmp) mult *= 1.25;
  } else {
    if (overdriveZone === 'overdrive') mult *= 0.75;
    if (overdriveZone === 'overheat') mult *= 1.28;
  }

  if (attackerBuffed) mult *= 1.25;
  if (targetDebuffed) mult *= 1.28;
  if (targetGuarding) mult *= 0.5;

  const isCrit = affinity !== 'resist' && rng() < (isAllyAttacker ? 0.1 : 0.05);
  if (isCrit) mult *= 1.35;

  const variance = 0.94 + rng() * 0.12;
  return {
    damage: Math.max(1, Math.round(base * mult * variance)),
    isCrit,
  };
}

export function checkAllOutReady(battle) {
  const living = battle.enemies.filter((e) => e.alive);
  battle.allOutReady = living.length > 0 && living.every((e) => e.down);
  return battle.allOutReady;
}

export function checkBattleOutcome(battle) {
  if (battle.enemies.every((e) => !e.alive)) {
    battle.outcome = 'victory';
    battle.activeActorId = null;
    battle.allOutReady = false;
    return 'victory';
  }
  if (battle.allies.every((a) => !a.alive)) {
    battle.outcome = 'defeat';
    battle.activeActorId = null;
    battle.allOutReady = false;
    return 'defeat';
  }
  return null;
}

export function getAvailableCombos(battle, actorId, gameState = null) {
  const actor = battle.allies.find((a) => a.id === actorId);
  if (!actor || !actor.alive) return [];

  return COMBO_TECHS.filter((c) => {
    if (!c.members.includes(actorId)) return false;
    if (c.requiresFlag && gameState && !gameState.flags?.[c.requiresFlag]) return false;
    return true;
  }).map((combo) => {
    const spCost = getEffectiveSpCost(battle, combo.spEach);
    const participants = combo.members.map((id) => battle.allies.find((a) => a.id === id));
    const ready = participants.every(
      (p) => p && p.alive && p.sp >= spCost && (p.id === actorId || p.atb >= 60),
    );
    return { ...combo, spCost, ready };
  });
}

export function stepAtb(battle, dt) {
  if (battle.outcome) return { readyActor: null, enemyReady: null };
  if (battle.activeActorId || battle.allOutReady) {
    return { readyActor: battle.activeActorId, enemyReady: null };
  }

  let readyAlly = null;
  let readyEnemy = null;

  for (const ally of battle.allies) {
    if (!ally.alive) continue;
    let rate = 19 + ally.stats.spd * 0.85;
    if (hasTrait(ally.stats, 'haste_atb')) rate *= 1.2;
    if (ally.buffs.spd > 0) rate *= 1.25;
    ally.atb = Math.min(100, ally.atb + rate * dt);
    if (ally.atb >= 100 && !readyAlly) {
      readyAlly = ally;
    }
  }

  if (readyAlly) {
    battle.activeActorId = readyAlly.id;
    readyAlly.guarding = false;
    tickBuffs(readyAlly.buffs);
    return { readyActor: readyAlly.id, enemyReady: null };
  }

  for (const enemy of battle.enemies) {
    if (!enemy.alive) continue;
    const rate = (15 + enemy.spd * 0.72) * (enemy.down ? 0.55 : 1);
    enemy.atb = Math.min(100, enemy.atb + rate * dt);
    if (enemy.atb >= 100 && !readyEnemy) {
      readyEnemy = enemy;
    }
  }

  return { readyActor: null, enemyReady: readyEnemy ? readyEnemy.uid : null };
}

function tickBuffs(buffObj) {
  if (!buffObj) return;
  for (const k of Object.keys(buffObj)) {
    if (buffObj[k] > 0) buffObj[k] -= 1;
  }
}

export function executeAllyAction(battle, gameState, action, rng = Math.random) {
  const actor = battle.allies.find((a) => a.id === action.actorId);
  if (!actor || !actor.alive) return { ok: false, events: [] };

  const events = [];
  const odZone = getOverdriveZone(battle.overdrive);
  let triggeredOneMore = false;
  let categoryUsed = 'tech';
  let overdriveDelta = 8;

  battle.turnCount += 1;
  battle.statsDelta.turnsTaken += 1;

  if (action.type === 'defend') {
    actor.guarding = true;
    actor.sp = Math.min(actor.stats.maxSp, actor.sp + 8);
    categoryUsed = 'defend';
    overdriveDelta = -18;
    events.push({ kind: 'status', targetId: actor.id, text: 'GUARD · +8 SP', color: '#5ce1ff' });
    battle.log.push(`${actor.name} guards, recovering 8 SP and cooling Overdrive.`);
  } else if (action.type === 'scan') {
    const enemy = battle.enemies.find((e) => e.uid === action.targetId && e.alive);
    if (!enemy) return { ok: false, events: [] };
    for (const el of [...enemy.weak, ...enemy.resist, ...enemy.nulls]) {
      revealEnemyAffinity(battle, enemy, el);
    }
    categoryUsed = 'support';
    overdriveDelta = -8;
    const weakText = enemy.weak.map((w) => w.toUpperCase()).join(', ') || 'NONE';
    events.push({ kind: 'status', targetId: enemy.uid, text: `WEAK: ${weakText}`, color: '#ffe082' });
    battle.log.push(`${actor.name} sketches ${enemy.name}’s Astral pattern! Weak to: ${weakText}.`);
  } else if (action.type === 'attack') {
    const enemy = battle.enemies.find((e) => e.uid === action.targetId && e.alive);
    if (!enemy) return { ok: false, events: [] };
    categoryUsed = 'tech';
    overdriveDelta = 9;
    const { affinity, element } = resolveBestAffinity(enemy, ['phys']);
    revealEnemyAffinity(battle, enemy, element);
    const res = calculateAttackDamage({
      attackerStat: actor.stats.atk,
      defenderStat: enemy.def,
      power: 1.0,
      affinity,
      overdriveZone: odZone,
      isAllyAttacker: true,
      batonPassLevel: battle.batonPassLevel,
      attackerBuffed: actor.buffs.atk > 0,
      targetDebuffed: enemy.debuffs.def > 0,
      weakAmp: hasTrait(actor.stats, 'weak_amp'),
      rng,
    });
    applyDamageToEnemy(battle, enemy, res.damage, affinity, res.isCrit, events);
    if (affinity === 'weak' && !enemy.down && enemy.alive) {
      enemy.down = true;
      triggeredOneMore = true;
    } else if (affinity === 'weak' && !enemy.alive) {
      triggeredOneMore = true;
    }
    battle.log.push(`${actor.name} strikes ${enemy.name} for ${res.damage} damage!`);
  } else if (action.type === 'skill') {
    const skill = SKILLS[action.skillId];
    if (!skill) return { ok: false, events: [] };
    const spCost = getEffectiveSpCost(battle, skill.sp);
    if (actor.sp < spCost) return { ok: false, events: [] };
    actor.sp -= spCost;
    categoryUsed = skill.category;
    overdriveDelta = skill.overdriveDelta;

    if (skill.target === 'ally' || skill.target === 'all_allies') {
      const targets =
        skill.target === 'all_allies'
          ? battle.allies.filter((a) => a.alive)
          : battle.allies.filter((a) => a.id === action.targetId && a.alive);
      for (const ally of targets) {
        if (skill.healPower) {
          const heal = Math.round((actor.stats.mag * 2.15 + 28) * skill.healPower);
          ally.hp = Math.min(ally.stats.maxHp, ally.hp + heal);
          events.push({ kind: 'heal', targetId: ally.id, amount: heal, text: `+${heal}` });
        }
        if (skill.buff) {
          ally.buffs[skill.buff.stat] = Math.max(ally.buffs[skill.buff.stat] || 0, skill.buff.turns);
          events.push({
            kind: 'status',
            targetId: ally.id,
            text: `${skill.buff.stat.toUpperCase()} UP`,
            color: '#5ce896',
          });
        }
        if (skill.atbBoost) {
          ally.atb = Math.min(100, ally.atb + skill.atbBoost);
        }
      }
      battle.log.push(`${actor.name} casts ${skill.name}!`);
    } else {
      const targets =
        skill.target === 'all_enemies'
          ? battle.enemies.filter((e) => e.alive)
          : battle.enemies.filter((e) => e.uid === action.targetId && e.alive);
      if (targets.length === 0) return { ok: false, events: [] };

      for (const enemy of targets) {
        const { affinity, element } = resolveBestAffinity(enemy, [skill.element]);
        revealEnemyAffinity(battle, enemy, element);
        const atkStat = skill.stat === 'mag' ? actor.stats.mag : actor.stats.atk;
        const defStat = skill.stat === 'mag' ? enemy.mdef : enemy.def;
        const res = calculateAttackDamage({
          attackerStat: atkStat,
          defenderStat: defStat,
          power: skill.power,
          affinity,
          overdriveZone: odZone,
          isAllyAttacker: true,
          batonPassLevel: battle.batonPassLevel,
          attackerBuffed: actor.buffs.atk > 0,
          targetDebuffed: enemy.debuffs.def > 0,
          weakAmp: hasTrait(actor.stats, 'weak_amp'),
          rng,
        });
        const wasDown = enemy.down;
        applyDamageToEnemy(battle, enemy, res.damage, affinity, res.isCrit, events);
        if (skill.debuff && enemy.alive) {
          enemy.debuffs[skill.debuff.stat] = skill.debuff.turns;
          events.push({ kind: 'status', targetId: enemy.uid, text: 'DEF DOWN', color: '#ff8a65' });
        }
        if (affinity === 'weak') {
          battle.statsDelta.weaknessesHit += 1;
          if (!wasDown) {
            if (enemy.alive) enemy.down = true;
            triggeredOneMore = true;
          }
        }
      }
      battle.log.push(`${actor.name} unleashes ${skill.name}!`);
    }
  } else if (action.type === 'combo') {
    const combo = COMBO_TECHS.find((c) => c.id === action.comboId);
    if (!combo) return { ok: false, events: [] };
    const spCost = getEffectiveSpCost(battle, combo.spEach);
    const participants = combo.members.map((id) => battle.allies.find((a) => a.id === id));
    if (participants.some((p) => !p || !p.alive || p.sp < spCost || (p.id !== actor.id && p.atb < 60))) {
      return { ok: false, events: [] };
    }
    for (const p of participants) {
      p.sp -= spCost;
      if (p.id !== actor.id) p.atb = Math.max(0, p.atb - 60);
    }
    categoryUsed = combo.category;
    overdriveDelta = combo.overdriveDelta;
    battle.statsDelta.dualTechsUsed += 1;

    const avgAtk =
      participants.reduce((sum, p) => sum + Math.max(p.stats.atk, p.stats.mag), 0) /
      participants.length;
    const finisherAmp = participants.some((p) => hasTrait(p.stats, 'finisher_amp'));
    const targets =
      combo.target === 'all_enemies'
        ? battle.enemies.filter((e) => e.alive)
        : battle.enemies.filter((e) => e.uid === action.targetId && e.alive);

    for (const enemy of targets) {
      const { affinity, element } = resolveBestAffinity(enemy, combo.elements);
      revealEnemyAffinity(battle, enemy, element);
      const res = calculateAttackDamage({
        attackerStat: avgAtk,
        defenderStat: (enemy.def + enemy.mdef) * 0.5,
        power: combo.power,
        affinity,
        overdriveZone: odZone,
        isAllyAttacker: true,
        batonPassLevel: battle.batonPassLevel,
        attackerBuffed: actor.buffs.atk > 0,
        targetDebuffed: enemy.debuffs.def > 0,
        weakAmp: participants.some((p) => hasTrait(p.stats, 'weak_amp')),
        finisherAmp,
        isCombo: true,
        rng,
      });
      const wasDown = enemy.down;
      applyDamageToEnemy(battle, enemy, res.damage, affinity, res.isCrit, events);
      if (affinity === 'weak') {
        battle.statsDelta.weaknessesHit += 1;
        if (!wasDown) {
          if (enemy.alive) enemy.down = true;
          triggeredOneMore = true;
        }
      }
    }
    if (combo.healPartyPower) {
      for (const ally of battle.allies.filter((a) => a.alive)) {
        const heal = Math.round(ally.stats.maxHp * 0.35);
        ally.hp = Math.min(ally.stats.maxHp, ally.hp + heal);
        events.push({ kind: 'heal', targetId: ally.id, amount: heal, text: `+${heal}` });
      }
    }
    battle.log.push(`${combo.type}: ${combo.name}!`);
    events.push({ kind: 'banner', text: `${combo.type}: ${combo.name}`, style: 'combo' });
  } else if (action.type === 'item') {
    const item = ITEMS[action.itemId];
    if (!item || (gameState.inventory[item.id] || 0) <= 0) return { ok: false, events: [] };
    gameState.inventory[item.id] -= 1;
    categoryUsed = 'item';
    overdriveDelta = item.overdriveDelta;

    if (item.target === 'dead_ally') {
      const ally =
        battle.allies.find((a) => a.id === action.targetId && !a.alive) ||
        battle.allies.find((a) => !a.alive);
      if (ally) {
        ally.alive = true;
        ally.hp = Math.round(ally.stats.maxHp * item.reviveFraction);
        ally.atb = 35;
        events.push({ kind: 'heal', targetId: ally.id, amount: ally.hp, text: `REVIVE +${ally.hp}` });
        battle.log.push(`${actor.name} revives ${ally.name} with ${item.name}!`);
      }
    } else if (item.target === 'ally' || item.target === 'all_allies') {
      const targets =
        item.target === 'all_allies'
          ? battle.allies.filter((a) => a.alive)
          : battle.allies.filter((a) => a.id === action.targetId && a.alive);
      for (const ally of targets) {
        if (item.healHp) {
          const heal = Math.min(ally.stats.maxHp - ally.hp, item.healHp);
          ally.hp = Math.min(ally.stats.maxHp, ally.hp + item.healHp);
          events.push({ kind: 'heal', targetId: ally.id, amount: heal, text: `+${heal}` });
        }
        if (item.healSp) {
          ally.sp = Math.min(ally.stats.maxSp, ally.sp + item.healSp);
          events.push({ kind: 'status', targetId: ally.id, text: `+${Math.min(ally.stats.maxSp, item.healSp)} SP`, color: '#64f0ff' });
        }
        if (item.atbBoost) {
          ally.atb = Math.min(100, ally.atb + item.atbBoost);
        }
      }
      battle.log.push(`${actor.name} uses ${item.name}.`);
    } else if (item.target === 'all_enemies') {
      for (const enemy of battle.enemies.filter((e) => e.alive)) {
        const aff = getEnemyAffinity(enemy, item.element);
        revealEnemyAffinity(battle, enemy, item.element);
        const dmg = aff === 'weak' ? Math.round(item.fixedDamage * 1.5) : item.fixedDamage;
        const wasDown = enemy.down;
        applyDamageToEnemy(battle, enemy, dmg, aff, false, events);
        if (aff === 'weak') {
          battle.statsDelta.weaknessesHit += 1;
          if (!wasDown) {
            enemy.down = true;
            triggeredOneMore = true;
          }
        }
      }
      battle.log.push(`${actor.name} shatters an ${item.name}!`);
    }
  }

  const odResult = applyOverdriveShift(battle, categoryUsed, overdriveDelta, rng);
  if (odResult.bonusMatched) {
    events.push({ kind: 'overdrive_bonus', text: 'OVERDRIVE SYNC!' });
  }

  // Boss Phase 2 transition at <= 50% HP
  for (const enemy of battle.enemies) {
    if (enemy.isBoss && enemy.alive && enemy.phase === 1 && enemy.hp <= enemy.maxHp * 0.5) {
      enemy.phase = 2;
      if (enemy.phase2Weak) enemy.weak = [...enemy.phase2Weak];
      enemy.down = false;
      battle.knownWeaknesses[enemy.templateId] = [];
      events.push({
        kind: 'banner',
        text: 'PHASE II · ASTRAL REVERSAL',
        style: 'boss',
      });
      battle.log.push(`${enemy.name} shifts its epoch resonance! Its weaknesses have changed!`);
    }
  }

  const outcome = checkBattleOutcome(battle);
  if (outcome) {
    return { ok: true, events, outcome, oneMore: false, allOutReady: false, odResult };
  }

  const allOutReady = checkAllOutReady(battle);
  if (allOutReady) {
    events.push({ kind: 'banner', text: 'ALL FOES DOWN!', style: 'allout' });
    battle.log.push('All enemies are DOWN! Unleash an ALL-OUT ATTACK!');
    return { ok: true, events, outcome: null, oneMore: true, allOutReady: true, odResult };
  }

  if (triggeredOneMore && battle.oneMoreChain < 3) {
    battle.oneMoreChain += 1;
    events.push({ kind: 'banner', text: '1 MORE!', style: 'onemore' });
    battle.log.push(`WEAKNESS EXPLOITED! ${actor.name} earns 1 MORE! turn!`);
    return { ok: true, events, outcome: null, oneMore: true, allOutReady: false, odResult };
  }

  actor.atb = 0;
  battle.activeActorId = null;
  battle.oneMoreChain = 0;
  battle.batonPassLevel = 0;
  battle.batonPassUsedBy = [];
  return { ok: true, events, outcome: null, oneMore: false, allOutReady: false, odResult };
}

export function executeBatonPass(battle, fromActorId, toActorId) {
  const from = battle.allies.find((a) => a.id === fromActorId);
  const to = battle.allies.find((a) => a.id === toActorId && a.alive);
  if (!from || !to || from.id === to.id) return { ok: false };
  if (battle.oneMoreChain <= 0) return { ok: false };
  if (battle.batonPassUsedBy.includes(to.id)) return { ok: false };

  battle.batonPassUsedBy.push(from.id);
  battle.batonPassLevel = Math.min(3, battle.batonPassLevel + 1);
  from.atb = 0;
  to.atb = 100;
  to.sp = Math.min(to.stats.maxSp, to.sp + 6);
  battle.activeActorId = to.id;
  battle.log.push(`BATON PASS! ${from.name} hands momentum to ${to.name} (+${battle.batonPassLevel * 25}% DMG, +6 SP)!`);

  return {
    ok: true,
    events: [
      { kind: 'banner', text: `BATON PASS → ${to.name.toUpperCase()}!`, style: 'baton' },
      { kind: 'status', targetId: to.id, text: `+${battle.batonPassLevel * 25}% DMG`, color: '#ffe082' },
    ],
  };
}

export function executeAllOutAttack(battle, rng = Math.random) {
  if (!battle.allOutReady) return { ok: false, events: [] };

  const livingAllies = battle.allies.filter((a) => a.alive);
  const livingEnemies = battle.enemies.filter((e) => e.alive);
  const partyPower = livingAllies.reduce((sum, a) => sum + a.stats.atk + a.stats.mag * 0.45, 0);
  const hasAmp = livingAllies.some((a) => hasTrait(a.stats, 'finisher_amp'));
  const odBonus = getOverdriveZone(battle.overdrive) === 'overdrive' ? 1.25 : 1.0;

  const events = [{ kind: 'banner', text: 'ALL-OUT ATTACK!', style: 'allout' }];

  for (const enemy of livingEnemies) {
    const raw = (partyPower * 1.18 - enemy.def * 0.48) * (hasAmp ? 1.3 : 1.0) * odBonus;
    const dmg = Math.max(45, Math.round(raw * (0.95 + rng() * 0.1)));
    applyDamageToEnemy(battle, enemy, dmg, 'normal', true, events);
    enemy.down = false;
  }

  battle.statsDelta.allOutAttacks += 1;
  battle.allOutReady = false;
  battle.oneMoreChain = 0;
  battle.batonPassLevel = 0;
  battle.batonPassUsedBy = [];
  if (battle.activeActorId) {
    const act = battle.allies.find((a) => a.id === battle.activeActorId);
    if (act) act.atb = 0;
  }
  battle.activeActorId = null;
  battle.log.push('The whole party converges in a dazzling ALL-OUT ATTACK!');

  const outcome = checkBattleOutcome(battle);
  return { ok: true, events, outcome };
}

function applyDamageToEnemy(battle, enemy, damage, affinity, isCrit, events) {
  enemy.hp = Math.max(0, enemy.hp - damage);
  if (enemy.hp <= 0) {
    enemy.alive = false;
    enemy.down = false;
  }
  events.push({
    kind: 'damage',
    targetId: enemy.uid,
    amount: damage,
    affinity,
    isCrit,
    killed: !enemy.alive,
  });
}

export function executeEnemyTurn(battle, enemyUid, rng = Math.random) {
  const enemy = battle.enemies.find((e) => e.uid === enemyUid && e.alive);
  if (!enemy) return { ok: false, events: [] };

  const events = [];
  enemy.atb = 0;
  tickBuffs(enemy.debuffs);

  if (enemy.down) {
    enemy.down = false;
    events.push({ kind: 'status', targetId: enemy.uid, text: 'RECOVERED', color: '#f0cf7b' });
    battle.log.push(`${enemy.name} scrambles back to its feet!`);
    return { ok: true, events, outcome: null };
  }

  if (enemy.isBoss && enemy.charging && enemy.ultimateSkill) {
    enemy.charging = false;
    const ult = enemy.ultimateSkill;
    events.push({ kind: 'banner', text: ult.name, style: 'boss' });
    applyEnemySkillToAllies(battle, enemy, ult, events, rng);
    battle.log.push(`${enemy.name} unleashes ${ult.name}!`);
    return { ok: true, events, outcome: checkBattleOutcome(battle) };
  }

  if (enemy.isBoss && !enemy.charging && enemy.hp < enemy.maxHp * 0.72 && rng() < 0.38) {
    enemy.charging = true;
    events.push({ kind: 'status', targetId: enemy.uid, text: 'CHARGING ULTIMATE!', color: '#ff5c72' });
    battle.log.push(`WARNING! ${enemy.name} gathers immense power for ${enemy.ultimateSkill?.name || 'ULTIMATE'}! Guard or knock it DOWN!`);
    return { ok: true, events, outcome: null };
  }

  const skill = enemy.skills[Math.floor(rng() * enemy.skills.length) % enemy.skills.length];
  applyEnemySkillToAllies(battle, enemy, skill, events, rng);
  battle.log.push(`${enemy.name} uses ${skill.name}!`);

  return { ok: true, events, outcome: checkBattleOutcome(battle) };
}

function applyEnemySkillToAllies(battle, enemy, skill, events, rng) {
  const livingAllies = battle.allies.filter((a) => a.alive);
  if (livingAllies.length === 0) return;

  const targets =
    skill.target === 'all_allies'
      ? livingAllies
      : [livingAllies[Math.floor(rng() * livingAllies.length) % livingAllies.length]];

  const odZone = getOverdriveZone(battle.overdrive);

  for (const ally of targets) {
    const atkStat = skill.stat === 'mag' ? enemy.mag : enemy.atk;
    let defStat = skill.stat === 'mag' ? ally.stats.mdef : ally.stats.def;
    if (ally.buffs.def > 0) defStat = Math.round(defStat * 1.35);
    if (hasTrait(ally.stats, 'ward_boost') && skill.stat === 'mag') defStat = Math.round(defStat * 1.2);

    const res = calculateAttackDamage({
      attackerStat: atkStat,
      defenderStat: defStat,
      power: skill.power,
      affinity: 'normal',
      overdriveZone: odZone,
      isAllyAttacker: false,
      targetGuarding: ally.guarding,
      rng,
    });
    ally.hp = Math.max(0, ally.hp - res.damage);
    if (ally.hp <= 0) {
      ally.alive = false;
      ally.atb = 0;
    }
    events.push({
      kind: 'damage',
      targetId: ally.id,
      amount: res.damage,
      affinity: 'normal',
      isCrit: res.isCrit,
      killed: !ally.alive,
    });
  }
}

export function applyBattleRewards(gameState, battle) {
  const totalExp = battle.enemies.reduce((sum, e) => sum + e.exp, 0);
  const totalGil = battle.enemies.reduce((sum, e) => sum + e.gil, 0);
  const levelUps = [];
  const learnedSkills = [];

  gameState.gil += totalGil;
  gameState.knownWeaknesses = structuredClone(battle.knownWeaknesses);
  gameState.stats.battlesWon += 1;
  gameState.stats.weaknessesHit += battle.statsDelta.weaknessesHit;
  gameState.stats.allOutAttacks += battle.statsDelta.allOutAttacks;
  gameState.stats.dualTechsUsed += battle.statsDelta.dualTechsUsed;
  gameState.stats.turnsTaken += battle.statsDelta.turnsTaken;

  for (const member of gameState.party) {
    member.exp += totalExp;
    while (member.exp >= member.nextExp) {
      member.exp -= member.nextExp;
      member.level += 1;
      member.nextExp = Math.round(member.nextExp * 1.36);
      levelUps.push({ id: member.id, name: member.name, level: member.level });

      const unlocks = LEVEL_SKILL_UNLOCKS[member.id] || [];
      for (const u of unlocks) {
        if (member.level >= u.level && !member.skills.includes(u.skillId)) {
          member.skills.push(u.skillId);
          learnedSkills.push({ memberName: member.name, skillName: SKILLS[u.skillId]?.name || u.skillId });
        }
      }
    }
    const stats = computeMemberStats(member);
    member.hp = stats.maxHp;
    member.sp = stats.maxSp;
  }

  // Story Boss & Secret Superboss tracking
  const enc = battle.encounterId;
  if (enc === 'boss_iron_warden') gameState.flags.ironWardenDefeated = true;
  if (enc === 'boss_vael') gameState.flags.vaelDefeated = true;
  if (enc === 'boss_chronos') gameState.flags.bossDefeated = true;
  if (enc === 'boss_boreas') gameState.flags.boreasDefeated = true;
  if (enc === 'boss_malakor') gameState.flags.malakorDefeated = true;

  if (battle.isSuperboss && !gameState.superbossesDefeated.includes(enc)) {
    gameState.superbossesDefeated.push(enc);
    if (enc === 'superboss_leviathan') {
      grantEquipmentReward(gameState, { armor: 'abyssal_aegis' });
    } else if (enc === 'superboss_phantom') {
      grantEquipmentReward(gameState, { weapon: 'chrono_edge', extraWeapon: 'celestial_halberd' });
    } else if (enc === 'superboss_omega') {
      grantEquipmentReward(gameState, { relic: 'epoch_crown', armor: 'chrono_raiment' });
    }
  }

  return { totalExp, totalGil, levelUps, learnedSkills };
}

// =========================================================================
// MULTI-SLOT LOCALSTORAGE + JSON EXPORT/IMPORT SYSTEM
// =========================================================================
export function serializeSave(gameState, slotMeta = {}) {
  const ch = getCurrentChapter(gameState);
  return JSON.stringify(
    {
      version: 2,
      savedAt: Date.now(),
      meta: {
        act: ch.act,
        chapterTitle: ch.title,
        zoneId: gameState.zoneId,
        level: gameState.party[0]?.level || 1,
        gil: gameState.gil || 0,
        playtimeSec: Math.floor(gameState.playtimeSec || 0),
        worldRuined: Boolean(gameState.flags?.worldRuined),
        ...slotMeta,
      },
      state: gameState,
    },
    null,
    2,
  );
}

export function deserializeSave(raw) {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || (parsed.version !== 1 && parsed.version !== 2) || !parsed.state) {
      return null;
    }
    return migrateGameState(parsed.state);
  } catch {
    return null;
  }
}

export function parseSaveEnvelope(raw) {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!parsed || (parsed.version !== 1 && parsed.version !== 2) || !parsed.state) {
      return null;
    }
    const state = migrateGameState(parsed.state);
    if (!state) return null;
    const ch = getCurrentChapter(state);
    return {
      version: parsed.version,
      savedAt: parsed.savedAt || Date.now(),
      meta: {
        act: parsed.meta?.act || ch.act,
        chapterTitle: parsed.meta?.chapterTitle || ch.title,
        zoneId: parsed.meta?.zoneId || state.zoneId,
        level: parsed.meta?.level || state.party[0]?.level || 1,
        gil: parsed.meta?.gil ?? state.gil,
        playtimeSec: parsed.meta?.playtimeSec ?? Math.floor(state.playtimeSec || 0),
        worldRuined: Boolean(state.flags?.worldRuined),
      },
      state,
    };
  } catch {
    return null;
  }
}

export function saveToSlot(storage, slotId, gameState) {
  if (!SAVE_SLOT_IDS.includes(slotId)) return false;
  const payload = serializeSave(gameState);
  storage.setItem(`${SAVE_SLOT_PREFIX}${slotId}`, payload);
  return true;
}

export function loadFromSlot(storage, slotId) {
  if (!SAVE_SLOT_IDS.includes(slotId)) return null;
  const raw = storage.getItem(`${SAVE_SLOT_PREFIX}${slotId}`);
  if (!raw) return null;
  return deserializeSave(raw);
}

export function deleteSlot(storage, slotId) {
  if (!SAVE_SLOT_IDS.includes(slotId)) return false;
  storage.removeItem(`${SAVE_SLOT_PREFIX}${slotId}`);
  return true;
}

export function listSlotSummaries(storage) {
  return SAVE_SLOT_IDS.map((slotId) => {
    const raw = storage.getItem(`${SAVE_SLOT_PREFIX}${slotId}`);
    const env = raw ? parseSaveEnvelope(raw) : null;
    return {
      slotId,
      label: slotId === 'autosave' ? 'Autosave' : `Save Slot ${slotId.replace('slot', '')}`,
      empty: !env,
      savedAt: env?.savedAt || null,
      meta: env?.meta || null,
    };
  });
}

export function exportSaveJson(gameState) {
  return serializeSave(gameState, { exported: true });
}

export function importSaveJson(rawText) {
  const env = parseSaveEnvelope(rawText);
  if (!env) return { ok: false, error: 'Invalid save JSON format or unsupported version.' };
  return { ok: true, state: env.state, meta: env.meta };
}
