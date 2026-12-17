// Main Application Shell — Realmwalker: City of Tides (Classic JRPG Edition)
// Connects Title Screen, Top-Down Overworld, Portrait Dialogue, Side-View ATB/Overdrive/Persona Battle,
// Party Camp Menu (Relics / Items / Bestiary), Procedural Web Audio, and localStorage Save/Load.

import {
  ASSETS,
  ELEMENTS,
  ENEMY_TEMPLATES,
  ITEMS,
  OVERDRIVE_CATEGORIES,
  RELICS,
  SKILLS,
  ZONES,
} from './data.js';
import {
  applyBattleRewards,
  computeMemberStats,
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
import { createRpgAudio } from './audio.js';
import { createSpriteBank } from './sprites.js';
import { createOverworld } from './overworld.js';
import { createBattleStage } from './battle.js';

const SAVE_KEY = 'realmwalker_jrpg_save_v1';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const audio = createRpgAudio();
const sprites = createSpriteBank();
const overworld = createOverworld(sprites);
const battleStage = createBattleStage(sprites);

let gameState = createInitialGameState();
let battle = null;
let activePatrol = null;
let battleSubmenu = null; // null | 'skills' | 'combos' | 'items' | 'baton'
let pendingAction = null; // when choosing target enemy or ally
let selectedTargetId = null;
let enemyActLock = 0;
let bannerTimer = 0;
let toastTimer = 0;
let dialogueQueue = [];
let dialogueIndex = 0;
let menuTab = 'party';
let battleRewardsSnapshot = null;
let meterUiAccum = 0;
const lastMeterCache = new Map();

// Shell state machine mirrored to document.body.dataset.state & data-mode
// state: 'title' | 'playing' | 'paused' | 'gameover'
// mode: 'overworld' | 'dialogue' | 'battle' | 'menu'
let appState = 'title';
let playMode = 'overworld';

// Unified Input Hub
const keys = new Set();
const touchHeld = { up: false, down: false, left: false, right: false };
let interactJustPressed = false;

// Title screen ambient starlight motes
const titleStars = Array.from({ length: 42 }, (_, i) => ({
  x: (i * 197) % 1440,
  y: (i * 113) % 900,
  r: 1.2 + (i % 3) * 0.9,
  phase: i * 0.85,
  speed: 8 + (i % 4) * 5,
}));

// DOM References
const $ = (id) => document.getElementById(id);

const els = {
  startBtn: $('startBtn'),
  continueBtn: $('continueBtn'),
  hudZoneName: $('hudZoneName'),
  hudZoneKicker: $('hudZoneKicker'),
  hudObjective: $('hudObjective'),
  hudPartyStrip: $('hudPartyStrip'),
  interactPrompt: $('interactPrompt'),
  interactLabel: $('interactLabel'),
  toastBanner: $('toastBanner'),
  btnMenu: $('btnMenu'),
  btnMute: $('btnMute'),
  btnPause: $('btnPause'),
  muteLabel: $('muteLabel'),
  // Dialogue
  dialogueBox: $('dialogueBox'),
  dialoguePortraitWrap: $('dialoguePortraitWrap'),
  dialoguePortrait: $('dialoguePortrait'),
  dialogueSpeaker: $('dialogueSpeaker'),
  dialogueText: $('dialogueText'),
  dialogueNextBtn: $('dialogueNextBtn'),
  // Battle
  battleHud: $('battleHud'),
  odNeedle: $('odNeedle'),
  odZoneLabel: $('odZoneLabel'),
  odBonusLabel: $('odBonusLabel'),
  battleLogLine: $('battleLogLine'),
  battleBanner: $('battleBanner'),
  battleCommandDeck: $('battleCommandDeck'),
  battleActorHeader: $('battleActorHeader'),
  battlePrimaryBtns: $('battlePrimaryBtns'),
  battleSubpanel: $('battleSubpanel'),
  battleAllOutBar: $('battleAllOutBar'),
  battleAllOutBtn: $('battleAllOutBtn'),
  battleAllOutSkipBtn: $('battleAllOutSkipBtn'),
  battlePartyCards: $('battlePartyCards'),
  battleVictoryCard: $('battleVictoryCard'),
  battleVictoryBody: $('battleVictoryBody'),
  battleVictoryBtn: $('battleVictoryBtn'),
  btnBattleMute: $('btnBattleMute'),
  btnBattlePause: $('btnBattlePause'),
  // Menu Modal
  partyMenuModal: $('partyMenuModal'),
  menuTabs: $('menuTabs'),
  menuBody: $('menuBody'),
  menuGil: $('menuGil'),
  menuSaveBtn: $('menuSaveBtn'),
  menuCloseBtn: $('menuCloseBtn'),
  // Pause Modal
  pauseModal: $('pauseModal'),
  pauseResumeBtn: $('pauseResumeBtn'),
  pauseMenuBtn: $('pauseMenuBtn'),
  pauseSaveBtn: $('pauseSaveBtn'),
  pauseTitleBtn: $('pauseTitleBtn'),
  // Outcome Modal
  outcomeModal: $('outcomeModal'),
  outcomeTitle: $('outcomeTitle'),
  outcomeCopy: $('outcomeCopy'),
  outcomeStats: $('outcomeStats'),
  outcomePrimaryBtn: $('outcomePrimaryBtn'),
  outcomeSecondaryBtn: $('outcomeSecondaryBtn'),
};

function setShellState(nextState, nextMode = playMode) {
  appState = nextState;
  playMode = nextMode;
  document.body.dataset.state = appState;
  document.body.dataset.mode = playMode;

  els.dialogueBox.classList.toggle('hidden', !(appState === 'playing' && playMode === 'dialogue'));
  els.battleHud.classList.toggle('hidden', !(appState === 'playing' && playMode === 'battle'));
  els.partyMenuModal.classList.toggle('hidden', !(appState === 'playing' && playMode === 'menu'));
  els.pauseModal.classList.toggle('hidden', appState !== 'paused');
  els.outcomeModal.classList.toggle('hidden', appState !== 'gameover');

  if (appState === 'playing') {
    if (document.activeElement && document.activeElement !== document.body) {
      document.activeElement.blur();
    }
    keys.clear();
  }
}

function showToast(text, duration = 2.6) {
  els.toastBanner.textContent = text;
  els.toastBanner.classList.add('show');
  toastTimer = duration;
}

function showBattleBanner(text, style = 'onemore') {
  els.battleBanner.textContent = text;
  els.battleBanner.dataset.style = style;
  els.battleBanner.classList.add('show');
  bannerTimer = style === 'allout' || style === 'boss' ? 1.55 : 1.1;
}

function hasSavedGame() {
  try {
    return Boolean(deserializeSave(localStorage.getItem(SAVE_KEY)));
  } catch {
    return false;
  }
}

function saveToStorage() {
  try {
    localStorage.setItem(SAVE_KEY, serializeSave(gameState));
    els.continueBtn.classList.remove('hidden');
    audio.sfx.confirm();
    showToast('Progress saved to Astral Journal.');
  } catch {
    showToast('Unable to access local save storage.');
  }
}

function loadFromStorage() {
  try {
    const loaded = deserializeSave(localStorage.getItem(SAVE_KEY));
    if (!loaded) return false;
    gameState = loaded;
    return true;
  } catch {
    return false;
  }
}

function updateObjectiveUi() {
  const zone = ZONES[gameState.zoneId];
  els.hudZoneName.textContent = zone.name;
  els.hudZoneKicker.textContent = zone.kicker;

  if (gameState.flags.bossDefeated) {
    els.hudObjective.textContent = 'Objective: Astral Clock Restored · Explore freely';
  } else if (gameState.zoneId === 'harbor') {
    els.hudObjective.textContent = 'Objective: Cross East bridge to Sunken Clockwork Viaduct';
  } else if (gameState.zoneId === 'viaduct') {
    els.hudObjective.textContent = 'Objective: Push North to the Astral Pendulum Sanctum';
  } else {
    els.hudObjective.textContent = 'Objective: Confront Chronos-Seraph at the Sanctum Altar';
  }
}

function renderOverworldPartyStrip() {
  els.hudPartyStrip.innerHTML = gameState.party
    .map((m) => {
      const st = computeMemberStats(m);
      const hpPct = Math.round((m.hp / st.maxHp) * 100);
      const spPct = Math.round((m.sp / st.maxSp) * 100);
      return `
        <div class="ow-member">
          <img class="ow-portrait" src="${m.portrait}" alt="${m.name}" referrerpolicy="no-referrer" />
          <div class="ow-meta">
            <div class="ow-row">
              <strong>${m.name}</strong>
              <span class="mono">LV ${m.level}</span>
            </div>
            <div class="ow-bars">
              <div class="mini-bar"><i style="width:${hpPct}%;background:#5ce896"></i></div>
              <div class="mini-bar"><i style="width:${spPct}%;background:#5ce1ff"></i></div>
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

function startNewGame(fromGesture = true, silent = false) {
  if (fromGesture) audio.unlock();
  if (fromGesture) audio.sfx.confirm();
  gameState = createInitialGameState();
  battle = null;
  activePatrol = null;
  overworld.initZone(gameState);
  updateObjectiveUi();
  renderOverworldPartyStrip();
  setShellState('playing', 'overworld');
  audio.startTrack(ZONES[gameState.zoneId].music);
  if (!silent) {
    showToast('Welcome to Tidebreak Harbor! Talk to Archivist Maren or head East.');
  }
}

function continueSavedGame() {
  audio.unlock();
  if (!loadFromStorage()) {
    startNewGame();
    return;
  }
  audio.sfx.confirm();
  battle = null;
  activePatrol = null;
  overworld.initZone(gameState);
  updateObjectiveUi();
  renderOverworldPartyStrip();
  setShellState('playing', 'overworld');
  audio.startTrack(ZONES[gameState.zoneId].music);
  showToast(`Loaded save in ${ZONES[gameState.zoneId].name}.`);
}

// ===================== DIALOGUE SYSTEM =====================
function openDialogue(lines) {
  dialogueQueue = lines;
  dialogueIndex = 0;
  setShellState('playing', 'dialogue');
  renderDialogueStep();
}

function renderDialogueStep() {
  const line = dialogueQueue[dialogueIndex];
  if (!line) {
    setShellState('playing', 'overworld');
    return;
  }
  els.dialogueSpeaker.textContent = line.speaker;
  els.dialogueText.textContent = line.text;
  const portraitUrl = line.portrait ? ASSETS.portraits[line.portrait] : null;
  if (portraitUrl) {
    els.dialoguePortrait.src = portraitUrl;
    els.dialoguePortrait.alt = line.speaker;
    els.dialoguePortraitWrap.classList.remove('hidden');
  } else {
    els.dialoguePortraitWrap.classList.add('hidden');
  }
  els.dialogueNextBtn.textContent =
    dialogueIndex < dialogueQueue.length - 1 ? 'Next [Space]' : 'Close [Space]';
}

function advanceDialogue() {
  audio.sfx.cursor();
  dialogueIndex += 1;
  if (dialogueIndex >= dialogueQueue.length) {
    dialogueQueue = [];
    setShellState('playing', 'overworld');
  } else {
    renderDialogueStep();
  }
}

// ===================== BATTLE CONTROLLER =====================
function startBattle(patrol, preemptive = false, fromGesture = true) {
  if (fromGesture) audio.unlock();
  if (fromGesture) audio.sfx.encounter();
  // Clear any lingering overworld toast
  toastTimer = 0;
  els.toastBanner.classList.remove('show');
  lastMeterCache.clear();
  meterUiAccum = 0;

  activePatrol = patrol;
  battle = createBattleState(gameState, patrol.encounterId, { preemptive });
  battleSubmenu = null;
  pendingAction = null;
  battleRewardsSnapshot = null;
  enemyActLock = 0.5;
  selectedTargetId = battle.enemies[0]?.uid || null;

  els.battleVictoryCard.classList.add('hidden');
  setShellState('playing', 'battle');
  audio.startTrack(battle.isBoss ? 'boss' : 'battle');

  if (preemptive) {
    showBattleBanner('PREEMPTIVE AMBUSH!', 'onemore');
  } else if (battle.isBoss) {
    showBattleBanner('BOSS · CHRONOS-SERAPH', 'boss');
  }
  buildBattlePartyCards();
  refreshBattleUi();
}

function buildBattlePartyCards() {
  if (!battle) return;
  els.battlePartyCards.innerHTML = battle.allies
    .map(
      (a) => `
      <div class="bp-card" data-ally-card="${a.id}">
        <img class="bp-portrait" src="${a.portrait}" alt="${a.name}" referrerpolicy="no-referrer" />
        <div class="bp-info">
          <div class="bp-head">
            <span class="bp-name">${a.name}</span>
            <span class="bp-tag mono" data-ally-status="${a.id}">LV ${a.level}</span>
          </div>
          <div class="bp-meter-row">
            <span class="bp-lbl">HP</span>
            <div class="bp-track"><div class="bp-fill hp" data-hp-bar="${a.id}"></div></div>
            <span class="bp-num mono" data-hp-num="${a.id}">${a.hp}/${a.stats.maxHp}</span>
          </div>
          <div class="bp-meter-row">
            <span class="bp-lbl">SP</span>
            <div class="bp-track"><div class="bp-fill sp" data-sp-bar="${a.id}"></div></div>
            <span class="bp-num mono" data-sp-num="${a.id}">${a.sp}/${a.stats.maxSp}</span>
          </div>
          <div class="bp-meter-row">
            <span class="bp-lbl">ATB</span>
            <div class="bp-track atb-track"><div class="bp-fill atb" data-atb-bar="${a.id}"></div></div>
            <span class="bp-num mono" data-atb-num="${a.id}">${Math.round(a.atb)}%</span>
          </div>
        </div>
      </div>
    `,
    )
    .join('');
}

function setCached(key, val, apply) {
  if (lastMeterCache.get(key) === val) return;
  lastMeterCache.set(key, val);
  apply(val);
}

function updateBattleFastMeters() {
  if (!battle) return;

  // Chained Echoes Overdrive Gauge needle via dirty-checked update
  const pct = Math.round(Math.max(0, Math.min(100, battle.overdrive)));
  setCached('odPct', pct, (v) => {
    els.odNeedle.style.left = `${v}%`;
  });

  const zone = getOverdriveZone(battle.overdrive);
  const zoneText =
    zone === 'overdrive'
      ? 'OVERDRIVE · +25% DMG · ½ SP'
      : zone === 'overheat'
        ? 'OVERHEAT · +28% DMG TAKEN!'
        : 'WARMUP · BUILD TENSION';
  setCached('odZone', `${zone}|${zoneText}`, () => {
    els.odZoneLabel.textContent = zoneText;
    els.odZoneLabel.dataset.zone = zone;
  });

  const bonus = OVERDRIVE_CATEGORIES.find((c) => c.id === battle.bonusCategory);
  const bonusStr = `SYNC BONUS: ${bonus ? bonus.short : 'MAGIC'}`;
  setCached('odBonus', bonusStr, (v) => {
    els.odBonusLabel.textContent = v;
  });

  for (const a of battle.allies) {
    const card = els.battlePartyCards.querySelector(`[data-ally-card="${a.id}"]`);
    if (!card) continue;

    const activeFlag = battle.activeActorId === a.id;
    setCached(`${a.id}:cls`, `${activeFlag}|${a.alive}`, () => {
      card.classList.toggle('active-turn', activeFlag);
      card.classList.toggle('ko', !a.alive);
    });

    const hpFrac = Math.round(Math.max(0, (a.hp / a.stats.maxHp) * 100)) / 100;
    const spFrac = Math.round(Math.max(0, (a.sp / a.stats.maxSp) * 100)) / 100;
    const atbFrac = Math.round(Math.max(0, a.atb)) / 100;

    setCached(`${a.id}:hp`, `${a.hp}/${a.stats.maxHp}`, (txt) => {
      const hpBar = card.querySelector(`[data-hp-bar="${a.id}"]`);
      const hpNum = card.querySelector(`[data-hp-num="${a.id}"]`);
      if (hpBar) hpBar.style.transform = `scaleX(${hpFrac})`;
      if (hpNum) hpNum.textContent = txt;
    });
    setCached(`${a.id}:sp`, `${a.sp}/${a.stats.maxSp}`, (txt) => {
      const spBar = card.querySelector(`[data-sp-bar="${a.id}"]`);
      const spNum = card.querySelector(`[data-sp-num="${a.id}"]`);
      if (spBar) spBar.style.transform = `scaleX(${spFrac})`;
      if (spNum) spNum.textContent = txt;
    });
    const atbTxt = a.atb >= 100 ? 'READY' : `${Math.round(a.atb)}%`;
    setCached(`${a.id}:atb`, atbTxt, (txt) => {
      const atbBar = card.querySelector(`[data-atb-bar="${a.id}"]`);
      const atbNum = card.querySelector(`[data-atb-num="${a.id}"]`);
      if (atbBar) atbBar.style.transform = `scaleX(${atbFrac})`;
      if (atbNum) atbNum.textContent = txt;
    });

    const buffs = [];
    if (a.guarding) buffs.push('GUARD');
    if (a.buffs.atk > 0) buffs.push('ATK↑');
    if (a.buffs.def > 0) buffs.push('DEF↑');
    if (a.buffs.spd > 0) buffs.push('SPD↑');
    const tagTxt = !a.alive ? 'DOWN' : buffs.length ? buffs.join(' ') : `LV ${a.level}`;
    setCached(`${a.id}:tag`, tagTxt, (txt) => {
      const tag = card.querySelector(`[data-ally-status="${a.id}"]`);
      if (tag) tag.textContent = txt;
    });
  }
}

function ensureValidEnemyTarget() {
  if (!battle) return null;
  const cur = battle.enemies.find((e) => e.uid === selectedTargetId && e.alive);
  if (cur) return cur.uid;
  const first = battle.enemies.find((e) => e.alive);
  selectedTargetId = first ? first.uid : null;
  return selectedTargetId;
}

function refreshBattleUi() {
  if (!battle) return;
  updateBattleFastMeters();
  ensureValidEnemyTarget();

  const lastLog = battle.log[battle.log.length - 1] || '';
  els.battleLogLine.textContent = lastLog;

  if (battle.outcome === 'victory') {
    els.battleCommandDeck.classList.add('hidden');
    els.battleAllOutBar.classList.add('hidden');
    return;
  }

  // Persona ALL-OUT ATTACK! prompt takes priority
  if (battle.allOutReady) {
    els.battleAllOutBar.classList.remove('hidden');
    els.battleCommandDeck.classList.add('hidden');
    return;
  }
  els.battleAllOutBar.classList.add('hidden');
  els.battleCommandDeck.classList.remove('hidden');

  const actor = battle.allies.find((a) => a.id === battle.activeActorId);
  if (!actor) {
    els.battleActorHeader.innerHTML = `<span class="deck-waiting">ATB Gauges Charging…</span>`;
    els.battlePrimaryBtns.innerHTML = '';
    els.battleSubpanel.innerHTML = '';
    els.battleSubpanel.classList.add('hidden');
    return;
  }

  const momentumTag =
    battle.oneMoreChain > 0
      ? `<span class="deck-onemore">1 MORE!${battle.batonPassLevel > 0 ? ` · BATON +${battle.batonPassLevel * 25}%` : ''}</span>`
      : `<span class="deck-role">${actor.title}</span>`;

  els.battleActorHeader.innerHTML = `
    <div class="deck-actor-left">
      <img class="deck-portrait" src="${actor.portrait}" alt="${actor.name}" referrerpolicy="no-referrer" />
      <div>
        <div class="deck-actor-name">${actor.name}'s Turn</div>
        ${momentumTag}
      </div>
    </div>
    <div class="deck-target-hint">Target: <strong>${getTargetName(selectedTargetId)}</strong></div>
  `;

  const combos = getAvailableCombos(battle, actor.id);
  const anyComboReady = combos.some((c) => c.ready);
  const canBaton =
    battle.oneMoreChain > 0 &&
    battle.allies.some((a) => a.alive && a.id !== actor.id && !battle.batonPassUsedBy.includes(a.id));

  els.battlePrimaryBtns.innerHTML = `
    <button type="button" class="cmd-btn primary-cmd" data-cmd="attack">Attack</button>
    <button type="button" class="cmd-btn ${battleSubmenu === 'skills' ? 'active' : ''}" data-cmd="skills">Skills</button>
    <button type="button" class="cmd-btn ${battleSubmenu === 'combos' ? 'active' : ''} ${anyComboReady ? 'ready-glow' : ''}" data-cmd="combos">Dual Tech</button>
    <button type="button" class="cmd-btn ${battleSubmenu === 'items' ? 'active' : ''}" data-cmd="items">Items</button>
    <button type="button" class="cmd-btn" data-cmd="defend">Guard</button>
    <button type="button" class="cmd-btn" data-cmd="scan">Scan</button>
    ${canBaton ? `<button type="button" class="cmd-btn baton-cmd ${battleSubmenu === 'baton' ? 'active' : ''}" data-cmd="baton">Baton Pass</button>` : ''}
  `;

  renderBattleSubpanel(actor, combos);
}

function getTargetName(uid) {
  if (!battle) return '—';
  const e = battle.enemies.find((x) => x.uid === uid && x.alive);
  return e ? e.name : 'All Foes';
}

function renderBattleSubpanel(actor, combos) {
  if (!battleSubmenu && !pendingAction) {
    els.battleSubpanel.classList.add('hidden');
    els.battleSubpanel.innerHTML = '';
    return;
  }

  els.battleSubpanel.classList.remove('hidden');

  if (pendingAction && pendingAction.chooseAlly) {
    const candidates = battle.allies.filter((a) =>
      pendingAction.deadOnly ? !a.alive : a.alive,
    );
    els.battleSubpanel.innerHTML = `
      <div class="subpanel-head">
        <span>Select Ally Target for ${pendingAction.label}</span>
        <button type="button" class="sub-back" data-sub-close="1">Back</button>
      </div>
      <div class="subpanel-grid">
        ${candidates
          .map(
            (a) => `
          <button type="button" class="sub-item" data-pick-ally="${a.id}">
            <strong>${a.name}</strong>
            <span class="mono">HP ${a.hp}/${a.stats.maxHp} · SP ${a.sp}/${a.stats.maxSp}</span>
          </button>
        `,
          )
          .join('')}
      </div>
    `;
    return;
  }

  if (battleSubmenu === 'skills') {
    const list = actor.skills.map((id) => SKILLS[id]).filter(Boolean);
    els.battleSubpanel.innerHTML = `
      <div class="subpanel-head">
        <span>${actor.name}'s Skills</span>
        <button type="button" class="sub-back" data-sub-close="1">Back</button>
      </div>
      <div class="subpanel-grid">
        ${list
          .map((sk) => {
            const cost = getEffectiveSpCost(battle, sk.sp);
            const ok = actor.sp >= cost;
            const el = ELEMENTS[sk.element];
            const isBonus = sk.category === battle.bonusCategory;
            return `
              <button type="button" class="sub-item ${isBonus ? 'bonus-match' : ''}" data-use-skill="${sk.id}" ${ok ? '' : 'disabled'}>
                <div class="sub-top">
                  <strong>${sk.name}</strong>
                  <span class="mono" style="color:${el.color}">${el.short} · ${cost} SP</span>
                </div>
                <div class="sub-desc">${sk.desc}${isBonus ? ' · SYNC BONUS!' : ''}</div>
              </button>
            `;
          })
          .join('')}
      </div>
    `;
  } else if (battleSubmenu === 'combos') {
    els.battleSubpanel.innerHTML = `
      <div class="subpanel-head">
        <span>Chrono Dual &amp; Triple Techs (Partners need ≥60% ATB)</span>
        <button type="button" class="sub-back" data-sub-close="1">Back</button>
      </div>
      <div class="subpanel-grid">
        ${combos
          .map(
            (c) => `
          <button type="button" class="sub-item ${c.ready ? 'bonus-match' : ''}" data-use-combo="${c.id}" ${c.ready ? '' : 'disabled'}>
            <div class="sub-top">
              <strong>${c.name}</strong>
              <span class="mono">${c.type} · ${c.spCost} SP ea</span>
            </div>
            <div class="sub-desc">${c.desc}</div>
          </button>
        `,
          )
          .join('')}
      </div>
    `;
  } else if (battleSubmenu === 'items') {
    const owned = Object.values(ITEMS).filter((it) => (gameState.inventory[it.id] || 0) > 0);
    els.battleSubpanel.innerHTML = `
      <div class="subpanel-head">
        <span>Satchel Items</span>
        <button type="button" class="sub-back" data-sub-close="1">Back</button>
      </div>
      <div class="subpanel-grid">
        ${
          owned.length
            ? owned
                .map(
                  (it) => `
              <button type="button" class="sub-item" data-use-item="${it.id}">
                <div class="sub-top">
                  <strong>${it.name}</strong>
                  <span class="mono">x${gameState.inventory[it.id]}</span>
                </div>
                <div class="sub-desc">${it.desc}</div>
              </button>
            `,
                )
                .join('')
            : `<div class="sub-empty">No items remaining in satchel.</div>`
        }
      </div>
    `;
  } else if (battleSubmenu === 'baton') {
    const others = battle.allies.filter(
      (a) => a.alive && a.id !== actor.id && !battle.batonPassUsedBy.includes(a.id),
    );
    els.battleSubpanel.innerHTML = `
      <div class="subpanel-head">
        <span>Baton Pass — Hand Momentum (+25% DMG &amp; +6 SP)</span>
        <button type="button" class="sub-back" data-sub-close="1">Back</button>
      </div>
      <div class="subpanel-grid">
        ${others
          .map(
            (a) => `
          <button type="button" class="sub-item bonus-match" data-baton-to="${a.id}">
            <strong>Pass to ${a.name}</strong>
            <span class="sub-desc">${a.title} · HP ${a.hp}/${a.stats.maxHp} · SP ${a.sp}/${a.stats.maxSp}</span>
          </button>
        `,
          )
          .join('')}
      </div>
    `;
  }
}

function performPlayerBattleAction(action, element = 'phys') {
  if (!battle || battle.outcome) return;
  const actorId = battle.activeActorId;
  if (!actorId) return;

  battleSubmenu = null;
  pendingAction = null;

  const isCast = action.type === 'skill' || action.type === 'combo';
  battleStage.triggerLunge(actorId, -1, isCast ? 'cast' : 'attack');

  if (action.type === 'attack') audio.sfx.slash();
  else if (action.type === 'defend') audio.sfx.confirm();
  else if (action.type === 'skill' || action.type === 'combo') audio.sfx.magic(element);
  else if (action.type === 'item') audio.sfx.heal();
  else audio.sfx.confirm();

  const res = executeAllyAction(battle, gameState, { ...action, actorId });
  if (!res.ok) return;

  const rect = canvas.getBoundingClientRect();
  battleStage.triggerEvents(battle, res.events, rect.width, rect.height, element);

  for (const ev of res.events) {
    if (ev.kind === 'banner') {
      showBattleBanner(ev.text, ev.style);
      if (ev.style === 'onemore' || ev.style === 'allout') audio.sfx.weak();
    }
  }

  enemyActLock = 0.55;
  handleBattleOutcomeIfAny(res.outcome);
  refreshBattleUi();
}

function handleAllOutAttack() {
  if (!battle || !battle.allOutReady) return;
  audio.sfx.allOut();
  const rect = canvas.getBoundingClientRect();
  battleStage.triggerAllOutFx(rect.width, rect.height);
  const res = executeAllOutAttack(battle);
  if (!res.ok) return;
  battleStage.triggerEvents(battle, res.events, rect.width, rect.height, 'astral');
  showBattleBanner('ALL-OUT ATTACK!!', 'allout');
  enemyActLock = 0.7;
  handleBattleOutcomeIfAny(res.outcome);
  refreshBattleUi();
}

function handleBattleOutcomeIfAny(outcome) {
  if (outcome === 'victory') {
    audio.stopBgm();
    audio.sfx.victory();
    const rewards = applyBattleRewards(gameState, battle);
    battleRewardsSnapshot = rewards;
    if (activePatrol) {
      if (!gameState.defeatedPatrols.includes(activePatrol.id)) {
        gameState.defeatedPatrols.push(activePatrol.id);
      }
      overworld.removePatrol(activePatrol.id);
    }

    const lvlHtml = rewards.levelUps.length
      ? `<div class="vic-lvls">${rewards.levelUps.map((u) => `${u.name} reached LV ${u.level}!`).join(' · ')}</div>`
      : '';

    els.battleVictoryBody.innerHTML = `
      <div class="vic-row"><span>EXP Gained</span><strong class="mono">+${rewards.totalExp}</strong></div>
      <div class="vic-row"><span>Gil Earned</span><strong class="mono">+${rewards.totalGil} G</strong></div>
      <div class="vic-note">Party HP &amp; SP fully restored (Chained Echoes Recovery).</div>
      ${lvlHtml}
    `;
    els.battleVictoryCard.classList.remove('hidden');
  } else if (outcome === 'defeat') {
    audio.stopBgm();
    audio.sfx.defeat();
    setTimeout(() => {
      openOutcomeModal('defeat');
    }, 550);
  }
}

function finishVictoryCard() {
  audio.sfx.confirm();
  const wasBoss = battle?.isBoss;
  els.battleVictoryCard.classList.add('hidden');
  battle = null;
  activePatrol = null;
  updateObjectiveUi();
  renderOverworldPartyStrip();

  if (wasBoss) {
    openOutcomeModal('victory');
    return;
  }

  setShellState('playing', 'overworld');
  audio.startTrack(ZONES[gameState.zoneId].music);
}

// ===================== PARTY CAMP MENU =====================
function openPartyMenu() {
  if (appState !== 'playing' || playMode === 'battle') return;
  audio.sfx.confirm();
  setShellState('playing', 'menu');
  renderPartyMenu();
}

function closePartyMenu() {
  audio.sfx.cancel();
  renderOverworldPartyStrip();
  setShellState('playing', 'overworld');
}

function renderPartyMenu() {
  els.menuGil.textContent = `${gameState.gil} G`;
  els.menuTabs.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === menuTab);
  });

  if (menuTab === 'party') {
    els.menuBody.innerHTML = `
      <div class="menu-party-grid">
        ${gameState.party
          .map((m) => {
            const st = computeMemberStats(m);
            const rel = m.relic ? RELICS[m.relic] : null;
            return `
            <div class="menu-member-card">
              <div class="mm-top">
                <img src="${m.portrait}" alt="${m.name}" referrerpolicy="no-referrer" />
                <div>
                  <h3>${m.name}</h3>
                  <div class="mm-sub">${m.title} · ${m.arcana}</div>
                  <div class="mm-lvl mono">LV ${m.level} · EXP ${m.exp}/${m.nextExp}</div>
                </div>
              </div>
              <div class="mm-stats mono">
                <div><span>HP</span><strong>${m.hp}/${st.maxHp}</strong></div>
                <div><span>SP</span><strong>${m.sp}/${st.maxSp}</strong></div>
                <div><span>ATK</span><strong>${st.atk}</strong></div>
                <div><span>MAG</span><strong>${st.mag}</strong></div>
                <div><span>DEF</span><strong>${st.def}</strong></div>
                <div><span>SPD</span><strong>${st.spd}</strong></div>
              </div>
              <div class="mm-relic">Relic: <strong>${rel ? rel.name : 'None'}</strong></div>
              <div class="mm-skills">
                ${m.skills
                  .map((sid) => {
                    const sk = SKILLS[sid];
                    return `<div><strong>${sk.name}</strong> <span class="mono">(${sk.sp} SP · ${ELEMENTS[sk.element].short})</span></div>`;
                  })
                  .join('')}
              </div>
            </div>
          `;
          })
          .join('')}
      </div>
    `;
  } else if (menuTab === 'relics') {
    els.menuBody.innerHTML = `
      <div class="relic-assign-list">
        ${gameState.party
          .map((m) => {
            const opts = [
              `<option value="">— Unequipped —</option>`,
              ...gameState.unlockedRelics.map((rid) => {
                const r = RELICS[rid];
                return `<option value="${rid}" ${m.relic === rid ? 'selected' : ''}>${r.name} (${r.role})</option>`;
              }),
            ].join('');
            const cur = m.relic ? RELICS[m.relic] : null;
            return `
            <div class="relic-row">
              <div class="relic-hero">
                <img src="${m.portrait}" alt="${m.name}" referrerpolicy="no-referrer" />
                <div>
                  <strong>${m.name}</strong>
                  <div class="mm-sub">${cur ? cur.desc : 'Select an Astral Relic to attune.'}</div>
                </div>
              </div>
              <select class="relic-select" data-equip-for="${m.id}" aria-label="Equip relic for ${m.name}">
                ${opts}
              </select>
            </div>
          `;
          })
          .join('')}
      </div>
    `;
  } else if (menuTab === 'items') {
    const owned = Object.values(ITEMS).filter((it) => (gameState.inventory[it.id] || 0) > 0);
    els.menuBody.innerHTML = `
      <div class="item-list">
        ${
          owned.length
            ? owned
                .map(
                  (it) => `
              <div class="item-row">
                <div>
                  <strong>${it.name}</strong>
                  <div class="mm-sub">${it.desc}</div>
                </div>
                <span class="mono">x${gameState.inventory[it.id]}</span>
              </div>
            `,
                )
                .join('')
            : `<div class="mm-sub">Satchel is empty.</div>`
        }
      </div>
    `;
  } else if (menuTab === 'bestiary') {
    els.menuBody.innerHTML = `
      <div class="item-list">
        ${Object.values(ENEMY_TEMPLATES)
          .map((e) => {
            const known = gameState.knownWeaknesses[e.id] || [];
            const weaks = e.weak
              .map((w) => (known.includes(w) ? ELEMENTS[w].label : '?'))
              .join(' / ');
            return `
            <div class="item-row">
              <div>
                <strong>${e.name}${e.isBoss ? ' (BOSS)' : ''}</strong>
                <div class="mm-sub">HP ${e.maxHp} · Weaknesses: ${weaks}</div>
              </div>
              <span class="mono">${e.exp} EXP</span>
            </div>
          `;
          })
          .join('')}
      </div>
    `;
  }
}

// ===================== OUTCOME (VICTORY / GAME OVER) =====================
function openOutcomeModal(kind) {
  setShellState('gameover', 'overworld');
  const s = gameState.stats;

  if (kind === 'victory') {
    els.outcomeTitle.textContent = 'Astral Clock Restored';
    els.outcomeCopy.textContent =
      'Ren, Lyra, and Vance shattered Chronos-Seraph’s temporal stasis. Golden tides flow across Tidebreak Harbor once more.';
    els.outcomeStats.innerHTML = `
      <div class="stat-tile"><span>Battles Won</span><strong class="mono">${s.battlesWon}</strong></div>
      <div class="stat-tile"><span>Weaknesses Hit</span><strong class="mono">${s.weaknessesHit}</strong></div>
      <div class="stat-tile"><span>All-Out Attacks</span><strong class="mono">${s.allOutAttacks}</strong></div>
      <div class="stat-tile"><span>Dual / Triple Techs</span><strong class="mono">${s.dualTechsUsed}</strong></div>
    `;
    els.outcomePrimaryBtn.textContent = 'New Adventure';
    els.outcomePrimaryBtn.dataset.action = 'new';
    els.outcomeSecondaryBtn.textContent = 'Keep Exploring';
    els.outcomeSecondaryBtn.dataset.action = 'explore';
    els.outcomeSecondaryBtn.classList.remove('hidden');
  } else {
    els.outcomeTitle.textContent = 'Party Fallen';
    els.outcomeCopy.textContent =
      'The tides of time overwhelmed the party. Regroup and strike enemy weaknesses to turn the battle!';
    els.outcomeStats.innerHTML = `
      <div class="stat-tile"><span>Battles Won</span><strong class="mono">${s.battlesWon}</strong></div>
      <div class="stat-tile"><span>Weaknesses Hit</span><strong class="mono">${s.weaknessesHit}</strong></div>
      <div class="stat-tile"><span>Party Level</span><strong class="mono">LV ${gameState.party[0].level}</strong></div>
      <div class="stat-tile"><span>Relics Found</span><strong class="mono">${gameState.unlockedRelics.length} / 6</strong></div>
    `;
    els.outcomePrimaryBtn.textContent = 'Retry Battle';
    els.outcomePrimaryBtn.dataset.action = 'retry';
    els.outcomeSecondaryBtn.textContent = 'Return to Title';
    els.outcomeSecondaryBtn.dataset.action = 'title';
    els.outcomeSecondaryBtn.classList.remove('hidden');
  }
}

// ===================== CANVAS RESIZE & MAIN LOOP =====================
let viewW = window.innerWidth;
let viewH = window.innerHeight;

function resizeCanvas() {
  const dpr = window.innerWidth >= 1024 ? 1 : Math.min(1.5, window.devicePixelRatio || 1);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

let lastTs = performance.now();

function frame(ts) {
  const rawDt = (ts - lastTs) / 1000;
  lastTs = ts;
  const dt = Math.min(0.05, Math.max(0, rawDt));

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) els.toastBanner.classList.remove('show');
  }
  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) els.battleBanner.classList.remove('show');
  }

  if (appState === 'title') {
    renderTitleAmbient(dt, ts / 1000);
  } else if (appState === 'playing') {
    if (playMode === 'overworld') {
      const inp = {
        left: keys.has('ArrowLeft') || keys.has('KeyA') || touchHeld.left,
        right: keys.has('ArrowRight') || keys.has('KeyD') || touchHeld.right,
        up: keys.has('ArrowUp') || keys.has('KeyW') || touchHeld.up,
        down: keys.has('ArrowDown') || keys.has('KeyS') || touchHeld.down,
        sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
        interactPressed: interactJustPressed,
      };
      interactJustPressed = false;

      overworld.update(gameState, inp, dt, {
        onPrompt(near) {
          if (near) {
            els.interactLabel.textContent = near.label;
            els.interactPrompt.classList.add('show');
          } else {
            els.interactPrompt.classList.remove('show');
          }
        },
        onZoneChange(zone) {
          audio.sfx.confirm();
          updateObjectiveUi();
          audio.startTrack(zone.music);
          showToast(`Entered ${zone.name}`);
        },
        onDialogue(npc) {
          audio.sfx.confirm();
          if (npc.id === 'maren') gameState.flags.talkedMaren = true;
          openDialogue(npc.dialogue);
        },
        onCrystal() {
          for (const m of gameState.party) {
            const st = computeMemberStats(m);
            m.hp = st.maxHp;
            m.sp = st.maxSp;
          }
          renderOverworldPartyStrip();
          audio.sfx.heal();
          saveToStorage();
          showToast('Tide Crystal: Party fully restored & Game Saved!');
        },
        onChest(chest) {
          audio.sfx.chest();
          gameState.openedChests.push(chest.id);
          if (chest.rewardType === 'relic') {
            if (!gameState.unlockedRelics.includes(chest.rewardId)) {
              gameState.unlockedRelics.push(chest.rewardId);
            }
            showToast(`Found Astral Relic: ${chest.label}! Equip in Party Menu [M].`, 3.4);
          } else {
            gameState.inventory[chest.rewardId] =
              (gameState.inventory[chest.rewardId] || 0) + (chest.qty || 1);
            showToast(`Found ${chest.label}!`, 3.0);
          }
        },
        onEncounter(patrol, preemptive) {
          startBattle(patrol, preemptive);
        },
        onBossTrigger(patrol) {
          openDialogue([
            {
              speaker: 'Chronos-Seraph',
              portrait: null,
              text: 'Mortal Realmwalker… You carry ink and memory into frozen eternity. Let the Pendulum weigh your fate!',
            },
            {
              speaker: 'Ren',
              portrait: 'ren',
              text: 'Time is meant to flow, not freeze! Lyra, Vance — keep Overdrive steady and break its stance!',
            },
          ]);
          const origAdvance = advanceDialogue;
          // Hook end of boss intro directly into Boss Battle
          dialogueQueue._afterBoss = patrol;
          void origAdvance;
        },
      });

      const moving = inp.left || inp.right || inp.up || inp.down;
      overworld.render(ctx, viewW, viewH, gameState, moving);
    } else if (playMode === 'dialogue') {
      overworld.render(ctx, viewW, viewH, gameState, false);
    } else if (playMode === 'battle' && battle) {
      battleStage.update(dt);
      if (!battle.outcome) {
        if (enemyActLock > 0) {
          enemyActLock -= dt;
        } else {
          const prevActor = battle.activeActorId;
          const step = stepAtb(battle, dt);
          if (step.readyActor && step.readyActor !== prevActor) {
            audio.sfx.cursor();
            refreshBattleUi();
          } else if (step.enemyReady) {
            battleStage.triggerLunge(step.enemyReady, 1, 'attack');
            audio.sfx.hurt();
            const res = executeEnemyTurn(battle, step.enemyReady);
            const rect = canvas.getBoundingClientRect();
            battleStage.triggerEvents(battle, res.events, rect.width, rect.height, 'astral');
            for (const ev of res.events) {
              if (ev.kind === 'banner') showBattleBanner(ev.text, ev.style);
            }
            enemyActLock = 0.72;
            handleBattleOutcomeIfAny(res.outcome);
            refreshBattleUi();
          }
        }
        meterUiAccum += dt;
        if (meterUiAccum >= 0.08) {
          meterUiAccum = 0;
          updateBattleFastMeters();
        }
      }
      battleStage.render(ctx, viewW, viewH, battle, selectedTargetId);
    } else if (playMode === 'menu') {
      overworld.render(ctx, viewW, viewH, gameState, false);
    }
  } else {
    // Paused / gameover: freeze last world frame quietly
    if (battle) {
      battleStage.render(ctx, viewW, viewH, battle, selectedTargetId);
    } else if (appState !== 'title') {
      overworld.render(ctx, viewW, viewH, gameState, false);
    }
  }

  const renderMs = performance.now() - ts;
  if (renderMs > 8) {
    setTimeout(() => requestAnimationFrame(frame), 24);
  } else {
    requestAnimationFrame(frame);
  }
}

function renderTitleAmbient(dt, t) {
  ctx.clearRect(0, 0, viewW, viewH);
  for (const s of titleStars) {
    s.x = (s.x + s.speed * dt) % (viewW + 20);
    const y = (s.y + Math.sin(t * 1.1 + s.phase) * 14 + viewH) % viewH;
    const alpha = 0.25 + Math.sin(t * 2.2 + s.phase) * 0.22;
    ctx.fillStyle = `rgba(255, 232, 168, ${alpha})`;
    ctx.beginPath();
    ctx.arc(s.x, y, s.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ===================== DOM & KEYBOARD WIRING =====================
els.startBtn.addEventListener('click', startNewGame);
els.continueBtn.addEventListener('click', continueSavedGame);

els.dialogueNextBtn.addEventListener('click', () => {
  const pendingBoss = dialogueQueue._afterBoss;
  advanceDialogue();
  if (pendingBoss && playMode === 'overworld') {
    startBattle(pendingBoss, false);
  }
});

els.interactPrompt.addEventListener('click', () => {
  if (appState === 'playing' && playMode === 'overworld') {
    interactJustPressed = true;
  }
});

function handleToggleMute(btn) {
  audio.unlock();
  const m = audio.toggleMute();
  if (els.muteLabel) els.muteLabel.textContent = m ? 'Off' : 'On';
  if (btn) btn.blur();
  showToast(m ? 'Audio Muted' : 'Audio Enabled', 1.5);
}

els.btnMenu.addEventListener('click', (e) => {
  e.currentTarget.blur();
  openPartyMenu();
});
els.btnMute.addEventListener('click', (e) => handleToggleMute(e.currentTarget));
els.btnBattleMute.addEventListener('click', (e) => handleToggleMute(e.currentTarget));

function togglePause() {
  if (appState === 'playing') {
    audio.sfx.cancel();
    setShellState('paused', playMode);
  } else if (appState === 'paused') {
    audio.sfx.confirm();
    setShellState('playing', playMode);
  }
}

els.btnPause.addEventListener('click', (e) => {
  e.currentTarget.blur();
  togglePause();
});
els.btnBattlePause.addEventListener('click', (e) => {
  e.currentTarget.blur();
  togglePause();
});
els.pauseResumeBtn.addEventListener('click', () => setShellState('playing', playMode));
els.pauseMenuBtn.addEventListener('click', () => {
  if (battle) {
    showToast('Party Menu is available outside of battle.');
    return;
  }
  setShellState('playing', 'menu');
  renderPartyMenu();
});
els.pauseSaveBtn.addEventListener('click', saveToStorage);
els.pauseTitleBtn.addEventListener('click', () => {
  audio.startTrack('title');
  battle = null;
  setShellState('title', 'overworld');
});

// Battle Command Deck clicks
els.battlePrimaryBtns.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-cmd]');
  if (!btn || !battle || !battle.activeActorId) return;
  audio.unlock();
  const cmd = btn.dataset.cmd;
  const targetId = ensureValidEnemyTarget();

  if (cmd === 'attack') {
    performPlayerBattleAction({ type: 'attack', targetId }, 'phys');
  } else if (cmd === 'defend') {
    performPlayerBattleAction({ type: 'defend' }, 'astral');
  } else if (cmd === 'scan') {
    performPlayerBattleAction({ type: 'scan', targetId }, 'astral');
  } else {
    audio.sfx.cursor();
    pendingAction = null;
    battleSubmenu = battleSubmenu === cmd ? null : cmd;
    refreshBattleUi();
  }
});

els.battleSubpanel.addEventListener('click', (e) => {
  if (!battle || !battle.activeActorId) return;
  const closeBtn = e.target.closest('[data-sub-close]');
  if (closeBtn) {
    audio.sfx.cancel();
    battleSubmenu = null;
    pendingAction = null;
    refreshBattleUi();
    return;
  }

  const pickAllyBtn = e.target.closest('[data-pick-ally]');
  if (pickAllyBtn && pendingAction) {
    const allyId = pickAllyBtn.dataset.pickAlly;
    performPlayerBattleAction({ ...pendingAction.action, targetId: allyId }, pendingAction.element);
    return;
  }

  const skillBtn = e.target.closest('[data-use-skill]');
  if (skillBtn) {
    const sk = SKILLS[skillBtn.dataset.useSkill];
    if (!sk) return;
    if (sk.target === 'ally') {
      audio.sfx.cursor();
      pendingAction = {
        chooseAlly: true,
        label: sk.name,
        element: sk.element,
        action: { type: 'skill', skillId: sk.id },
      };
      refreshBattleUi();
      return;
    }
    performPlayerBattleAction(
      { type: 'skill', skillId: sk.id, targetId: ensureValidEnemyTarget() },
      sk.element,
    );
    return;
  }

  const comboBtn = e.target.closest('[data-use-combo]');
  if (comboBtn) {
    const comboId = comboBtn.dataset.useCombo;
    performPlayerBattleAction(
      { type: 'combo', comboId, targetId: ensureValidEnemyTarget() },
      'astral',
    );
    return;
  }

  const itemBtn = e.target.closest('[data-use-item]');
  if (itemBtn) {
    const it = ITEMS[itemBtn.dataset.useItem];
    if (!it) return;
    if (it.target === 'ally' || it.target === 'dead_ally') {
      audio.sfx.cursor();
      pendingAction = {
        chooseAlly: true,
        deadOnly: it.target === 'dead_ally',
        label: it.name,
        element: 'astral',
        action: { type: 'item', itemId: it.id },
      };
      refreshBattleUi();
      return;
    }
    performPlayerBattleAction({ type: 'item', itemId: it.id }, it.element || 'astral');
    return;
  }

  const batonBtn = e.target.closest('[data-baton-to]');
  if (batonBtn) {
    const toId = batonBtn.dataset.batonTo;
    const bp = executeBatonPass(battle, battle.activeActorId, toId);
    if (bp.ok) {
      audio.sfx.weak();
      const rect = canvas.getBoundingClientRect();
      battleStage.triggerEvents(battle, bp.events, rect.width, rect.height, 'astral');
      showBattleBanner(`BATON PASS → ${toId.toUpperCase()}!`, 'baton');
      battleSubmenu = null;
      refreshBattleUi();
    }
  }
});

els.battleAllOutBtn.addEventListener('click', handleAllOutAttack);
els.battleAllOutSkipBtn.addEventListener('click', () => {
  if (!battle) return;
  audio.sfx.cancel();
  battle.allOutReady = false;
  refreshBattleUi();
});
els.battleVictoryBtn.addEventListener('click', finishVictoryCard);

// Canvas click-to-target enemy in battle!
canvas.addEventListener('click', (e) => {
  if (appState !== 'playing' || playMode !== 'battle' || !battle) return;
  const hit = battleStage.hitTestEnemy(battle, e.clientX, e.clientY, canvas.getBoundingClientRect());
  if (hit) {
    audio.sfx.cursor();
    selectedTargetId = hit;
    refreshBattleUi();
  }
});

// Party Menu clicks
els.menuTabs.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-tab]');
  if (!btn) return;
  audio.sfx.cursor();
  menuTab = btn.dataset.tab;
  renderPartyMenu();
});
els.menuBody.addEventListener('change', (e) => {
  const sel = e.target.closest('select[data-equip-for]');
  if (!sel) return;
  equipRelic(gameState, sel.dataset.equipFor, sel.value || null);
  audio.sfx.confirm();
  renderPartyMenu();
  renderOverworldPartyStrip();
});
els.menuSaveBtn.addEventListener('click', saveToStorage);
els.menuCloseBtn.addEventListener('click', closePartyMenu);

// Outcome modal buttons
els.outcomePrimaryBtn.addEventListener('click', () => {
  const act = els.outcomePrimaryBtn.dataset.action;
  if (act === 'retry' && activePatrol) {
    for (const m of gameState.party) {
      const st = computeMemberStats(m);
      m.hp = st.maxHp;
      m.sp = st.maxSp;
    }
    startBattle(activePatrol, false);
  } else {
    startNewGame();
  }
});
els.outcomeSecondaryBtn.addEventListener('click', () => {
  const act = els.outcomeSecondaryBtn.dataset.action;
  if (act === 'explore') {
    setShellState('playing', 'overworld');
    audio.startTrack(ZONES[gameState.zoneId].music);
  } else {
    audio.startTrack('title');
    setShellState('title', 'overworld');
  }
});

// Touch Pad buttons
document.querySelectorAll('[data-touch]').forEach((btn) => {
  const dir = btn.dataset.touch;
  const down = (e) => {
    e.preventDefault();
    audio.unlock();
    if (dir === 'interact') {
      if (playMode === 'dialogue') els.dialogueNextBtn.click();
      else interactJustPressed = true;
    } else if (dir === 'menu') {
      openPartyMenu();
    } else {
      touchHeld[dir] = true;
      btn.classList.add('active');
    }
  };
  const up = () => {
    if (dir in touchHeld) touchHeld[dir] = false;
    btn.classList.remove('active');
  };
  btn.addEventListener('pointerdown', down);
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', up);
  btn.addEventListener('pointerleave', up);
});

// Keyboard Controls (Edge-triggered + Held)
window.addEventListener('keydown', (e) => {
  if (e.repeat && ['Space', 'Enter', 'KeyE', 'KeyM', 'Escape', 'KeyP'].includes(e.code)) return;

  if (appState === 'title') {
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      startNewGame();
    }
    return;
  }

  if (e.code === 'Escape' || e.code === 'KeyP') {
    e.preventDefault();
    if (appState === 'playing' && playMode === 'menu') {
      closePartyMenu();
    } else if (appState === 'playing' || appState === 'paused') {
      togglePause();
    }
    return;
  }

  if (e.code === 'KeyV') {
    handleToggleMute();
    return;
  }

  if (appState !== 'playing') return;

  if (playMode === 'dialogue') {
    if (e.code === 'Space' || e.code === 'Enter' || e.code === 'KeyE') {
      e.preventDefault();
      els.dialogueNextBtn.click();
    }
    return;
  }

  if (playMode === 'menu') {
    if (e.code === 'KeyM') {
      e.preventDefault();
      closePartyMenu();
    }
    return;
  }

  if (playMode === 'battle' && battle) {
    if (battle.outcome === 'victory' && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      finishVictoryCard();
      return;
    }
    if (battle.allOutReady && (e.code === 'Space' || e.code === 'Enter')) {
      e.preventDefault();
      handleAllOutAttack();
      return;
    }
    if (e.code === 'Tab' || e.code === 'ArrowUp' || e.code === 'ArrowDown') {
      const alive = battle.enemies.filter((x) => x.alive);
      if (alive.length > 1) {
        e.preventDefault();
        const idx = alive.findIndex((x) => x.uid === selectedTargetId);
        const dir = e.code === 'ArrowUp' ? -1 : 1;
        selectedTargetId = alive[(idx + dir + alive.length) % alive.length].uid;
        audio.sfx.cursor();
        refreshBattleUi();
      }
    }
    return;
  }

  // Overworld keys
  keys.add(e.code);
  if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') {
    e.preventDefault();
    interactJustPressed = true;
  } else if (e.code === 'KeyM') {
    e.preventDefault();
    openPartyMenu();
  }
});

window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => {
  keys.clear();
  for (const k of Object.keys(touchHeld)) touchHeld[k] = false;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    keys.clear();
    for (const k of Object.keys(touchHeld)) touchHeld[k] = false;
  }
});

// Boot Sequence
(async function boot() {
  await sprites.loadAll();
  if (hasSavedGame()) {
    els.continueBtn.classList.remove('hidden');
  }

  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
  window.addEventListener('keydown', () => audio.unlock(), { once: true });

  const params = new URLSearchParams(window.location.search);
  if (params.get('autostart') === '1') {
    startNewGame(false, false);
  } else if (params.get('autostart') === 'battle') {
    startNewGame(false, true);
    startBattle({ id: 'demo_patrol', encounterId: 'viaduct_patrol' }, true, false);
  } else if (params.get('autostart') === 'boss') {
    startNewGame(false, true);
    gameState.zoneId = 'sanctum';
    overworld.initZone(gameState);
    startBattle({ id: 'boss_chronos_altar', encounterId: 'boss_chronos', isBoss: true }, false, false);
  } else {
    setShellState('title', 'overworld');
  }

  requestAnimationFrame(frame);
})();
