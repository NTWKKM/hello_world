// Pure Deterministic JRPG Combat, ATB, Overdrive, Persona Weakness/1-MORE/All-Out,
// Chrono Trigger Dual/Triple Techs, and Progression Rules.
// Zero DOM / Canvas dependencies so node:test verifies all combat math in milliseconds.

import {
  COMBO_TECHS,
  ENCOUNTERS,
  ENEMY_TEMPLATES,
  INITIAL_PARTY,
  ITEMS,
  OVERDRIVE_CATEGORIES,
  RELICS,
  SKILLS,
} from './data.js';

export const OVERDRIVE_MIN = 0;
export const OVERDRIVE_MAX = 100;
export const OVERDRIVE_GREEN_START = 50;
export const OVERDRIVE_OVERHEAT_START = 83;

export function getOverdriveZone(value) {
  if (value >= OVERDRIVE_OVERHEAT_START) return 'overheat';
  if (value >= OVERDRIVE_GREEN_START) return 'overdrive';
  return 'warmup';
}

export function computeMemberStats(member) {
  const lvlBonus = Math.max(0, (member.level || 1) - 3);
  const g = member.growth || {};
  const b = member.baseStats;
  const relic = member.relic ? RELICS[member.relic] : null;
  const rs = relic ? relic.stats || {} : {};

  const maxHp = b.maxHp + lvlBonus * (g.maxHp || 15) + (rs.maxHp || 0);
  const maxSp = b.maxSp + lvlBonus * (g.maxSp || 5) + (rs.maxSp || 0);
  const atk = b.atk + lvlBonus * (g.atk || 3) + (rs.atk || 0);
  const mag = b.mag + lvlBonus * (g.mag || 3) + (rs.mag || 0);
  const def = b.def + lvlBonus * (g.def || 2) + (rs.def || 0);
  const mdef = b.mdef + lvlBonus * (g.mdef || 2) + (rs.mdef || 0);
  const spd = b.spd + lvlBonus * (g.spd || 1) + (rs.spd || 0);

  return {
    maxHp,
    maxSp,
    atk,
    mag,
    def,
    mdef,
    spd,
    trait: relic ? relic.trait : null,
  };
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
    unlockedRelics: ['crimson_knot', 'tideglass_lens'],
    gil: 120,
    openedChests: [],
    defeatedPatrols: [],
    knownWeaknesses: {},
    flags: {
      talkedMaren: false,
      bossDefeated: false,
    },
    stats: {
      battlesWon: 0,
      weaknessesHit: 0,
      allOutAttacks: 0,
      dualTechsUsed: 0,
      turnsTaken: 0,
    },
  };
}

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
    if (stats.trait === 'opening_overdrive') {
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

  const hasAutoScan = allies.some((a) => a.stats.trait === 'auto_scan');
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
      name: enc.enemies.length > 1 && enc.enemies.filter((x) => x === tplId).length > 1
        ? `${tpl.name} ${String.fromCharCode(65 + idx)}`
        : tpl.name,
      subtitle: tpl.subtitle || '',
      kind: tpl.kind,
      isBoss: Boolean(tpl.isBoss),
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
    outcome: null, // 'victory' | 'defeat' | 'escaped'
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
    // Chained Echoes signature: matching the Bonus Action cools Overdrive back into Emerald!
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

export function getAvailableCombos(battle, actorId) {
  const actor = battle.allies.find((a) => a.id === actorId);
  if (!actor || !actor.alive) return [];

  return COMBO_TECHS.filter((c) => c.members.includes(actorId)).map((combo) => {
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
  // In Wait mode, pause ATB while an ally is choosing a command or All-Out prompt is up
  if (battle.activeActorId || battle.allOutReady) {
    return { readyActor: battle.activeActorId, enemyReady: null };
  }

  let readyAlly = null;
  let readyEnemy = null;

  for (const ally of battle.allies) {
    if (!ally.alive) continue;
    let rate = 19 + ally.stats.spd * 0.85;
    if (ally.stats.trait === 'haste_atb') rate *= 1.2;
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
    actor.sp = Math.min(actor.stats.maxSp, actor.sp + 6);
    categoryUsed = 'defend';
    overdriveDelta = -18;
    events.push({ kind: 'status', targetId: actor.id, text: 'GUARD · +6 SP', color: '#5ce1ff' });
    battle.log.push(`${actor.name} guards, recovering 6 SP and cooling Overdrive.`);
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
    battle.log.push(`${actor.name} sketches ${enemy.name}'s Astral pattern! Weak to: ${weakText}.`);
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
      weakAmp: actor.stats.trait === 'weak_amp',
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
          const heal = Math.round((actor.stats.mag * 2.1 + 25) * skill.healPower);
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
          weakAmp: actor.stats.trait === 'weak_amp',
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
    const finisherAmp = participants.some((p) => p.stats.trait === 'finisher_amp');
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
        weakAmp: participants.some((p) => p.stats.trait === 'weak_amp'),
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
    battle.log.push(`${combo.type}: ${combo.name}!`);
    events.push({ kind: 'banner', text: `${combo.type}: ${combo.name}`, style: 'combo' });
  } else if (action.type === 'item') {
    const item = ITEMS[action.itemId];
    if (!item || (gameState.inventory[item.id] || 0) <= 0) return { ok: false, events: [] };
    gameState.inventory[item.id] -= 1;
    categoryUsed = 'item';
    overdriveDelta = item.overdriveDelta;

    if (item.target === 'dead_ally') {
      const ally = battle.allies.find((a) => a.id === action.targetId && !a.alive)
        || battle.allies.find((a) => !a.alive);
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
          ally.hp = Math.min(ally.stats.maxHp, ally.hp + item.healHp);
          events.push({ kind: 'heal', targetId: ally.id, amount: item.healHp, text: `+${item.healHp}` });
        }
        if (item.healSp) {
          ally.sp = Math.min(ally.stats.maxSp, ally.sp + item.healSp);
          events.push({ kind: 'status', targetId: ally.id, text: `+${item.healSp} SP`, color: '#64f0ff' });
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

  // Overdrive gauge update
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
      battle.log.push(`${enemy.name} rewinds the Astrolabe! Its elemental weaknesses have shifted!`);
    }
  }

  const outcome = checkBattleOutcome(battle);
  if (outcome) {
    return { ok: true, events, outcome, oneMore: false, allOutReady: false, odResult };
  }

  // Check Persona ALL-OUT ATTACK! & 1 MORE!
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

  // Turn completes: reset actor ATB & Baton Pass chain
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
  const partyPower = livingAllies.reduce((sum, a) => sum + a.stats.atk + a.stats.mag * 0.4, 0);
  const hasAmp = livingAllies.some((a) => a.stats.trait === 'finisher_amp');
  const odBonus = getOverdriveZone(battle.overdrive) === 'overdrive' ? 1.25 : 1.0;

  const events = [
    { kind: 'banner', text: 'ALL-OUT ATTACK!', style: 'allout' },
  ];

  for (const enemy of livingEnemies) {
    const raw = (partyPower * 1.15 - enemy.def * 0.5) * (hasAmp ? 1.3 : 1.0) * odBonus;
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

  // If enemy was DOWN, it spends a beat recovering!
  if (enemy.down) {
    enemy.down = false;
    events.push({ kind: 'status', targetId: enemy.uid, text: 'RECOVERED', color: '#f0cf7b' });
    battle.log.push(`${enemy.name} scrambles back to its feet!`);
    return { ok: true, events, outcome: null };
  }

  // Boss telegraphed ultimate attack every few turns in Phase 2 (or below 70% HP)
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
    events.push({ kind: 'status', targetId: enemy.uid, text: 'CHARGING ECLIPSE!', color: '#ff5c72' });
    battle.log.push(`WARNING! ${enemy.name} gathers stellar light for ECLIPSE OF HOURS! Guard or knock it DOWN!`);
    return { ok: true, events, outcome: null };
  }

  // Choose skill based on archetype AI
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
    if (ally.stats.trait === 'ward_boost' && skill.stat === 'mag') defStat = Math.round(defStat * 1.2);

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
      member.nextExp = Math.round(member.nextExp * 1.45);
      levelUps.push({ id: member.id, name: member.name, level: member.level });
    }
    // Chained Echoes QoL: full HP & SP refresh after battle!
    const stats = computeMemberStats(member);
    member.hp = stats.maxHp;
    member.sp = stats.maxSp;
  }

  if (battle.isBoss) {
    gameState.flags.bossDefeated = true;
  }

  return { totalExp, totalGil, levelUps };
}

export function equipRelic(gameState, memberId, relicId) {
  if (relicId && !gameState.unlockedRelics.includes(relicId)) return false;
  const target = gameState.party.find((m) => m.id === memberId);
  if (!target) return false;

  // Unequip from whoever currently holds it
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

export function serializeSave(gameState) {
  return JSON.stringify({
    version: 1,
    savedAt: Date.now(),
    state: gameState,
  });
}

export function deserializeSave(raw) {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1 || !parsed.state || !Array.isArray(parsed.state.party)) {
      return null;
    }
    return parsed.state;
  } catch {
    return null;
  }
}
