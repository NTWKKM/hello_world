// Main Application Shell — Realmwalker: City of Tides (Shattered Epochs · 20-Hour FF6 x Chrono Trigger Campaign)
// Connects Title Screen, 9-Zone Overworld, Interactive Choice Cutscenes, Regional Shops,
// Party/Equipment/Chronicle/Quests/Epoch-Map Menu, Multi-Slot Save/Load + Export/Import JSON, and Battle Stage.

import {
  ARMORS,
  ASSETS,
  ELEMENTS,
  ITEMS,
  OVERDRIVE_CATEGORIES,
  SKILLS,
  WEAPONS,
} from './data.js';
import { ENDINGS, STORY_SCENES, ZONES } from './story.js';
import {
  acceptQuest,
  applyBattleRewards,
  applyStoryChoice,
  buyShopItem,
  canUnlockTrueEnding,
  computeMemberStats,
  createBattleState,
  createInitialGameState,
  deleteSlot,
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
  stepAtb,
  triggerCataclysm,
} from './rules.js';
import { createRpgAudio } from './audio.js';
import { createSpriteBank } from './sprites.js';
import { createOverworld } from './overworld.js';
import { createBattleStage } from './battle.js';
import {
  renderPartyMenuContent,
  renderSaveSlotsHtml,
  renderShopModalContent,
} from './ui.js';

const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

const audio = createRpgAudio();
const sprites = createSpriteBank();
const overworld = createOverworld(sprites);
const battleStage = createBattleStage(sprites);

let gameState = createInitialGameState();
let battle = null;
let activePatrol = null;
let battleSubmenu = null;
let pendingAction = null;
let selectedTargetId = null;
let enemyActLock = 0;
let bannerTimer = 0;
let toastTimer = 0;
let actBannerTimer = 0;
let playtimeHudAccum = 0;

let dialogueQueue = [];
let dialogueIndex = 0;
let dialogueCallback = null;
let activeShopId = 'harbor_forge';
let shopTab = 'weapons';
let menuTab = 'party';
let saveModalReturnState = 'overworld';
let meterUiAccum = 0;
const lastMeterCache = new Map();

// state: 'title' | 'playing' | 'paused' | 'gameover'
// mode: 'overworld' | 'dialogue' | 'battle' | 'menu' | 'shop' | 'saves'
let appState = 'title';
let playMode = 'overworld';

const keys = new Set();
const touchHeld = { up: false, down: false, left: false, right: false };
let interactJustPressed = false;

const titleStars = Array.from({ length: 42 }, (_, i) => ({
  x: (i * 197) % 1440,
  y: (i * 113) % 900,
  r: 1.2 + (i % 3) * 0.9,
  phase: i * 0.85,
  speed: 8 + (i % 4) * 5,
}));

const $ = (id) => document.getElementById(id);

const els = {
  startBtn: $('startBtn'),
  continueBtn: $('continueBtn'),
  titleSlotsBtn: $('titleSlotsBtn'),
  hudZoneName: $('hudZoneName'),
  hudZoneKicker: $('hudZoneKicker'),
  hudObjective: $('hudObjective'),
  hudPlaytime: $('hudPlaytime'),
  hudPartyStrip: $('hudPartyStrip'),
  interactPrompt: $('interactPrompt'),
  interactLabel: $('interactLabel'),
  toastBanner: $('toastBanner'),
  actBanner: $('actBanner'),
  actBannerKicker: $('actBannerKicker'),
  actBannerTitle: $('actBannerTitle'),
  btnMenu: $('btnMenu'),
  btnSaves: $('btnSaves'),
  btnMute: $('btnMute'),
  btnPause: $('btnPause'),
  muteLabel: $('muteLabel'),
  // Dialogue & Choices
  dialogueBox: $('dialogueBox'),
  dialoguePortraitWrap: $('dialoguePortraitWrap'),
  dialoguePortrait: $('dialoguePortrait'),
  dialogueSpeaker: $('dialogueSpeaker'),
  dialogueText: $('dialogueText'),
  dialogueChoices: $('dialogueChoices'),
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
  // Party Menu Modal
  partyMenuModal: $('partyMenuModal'),
  menuTabs: $('menuTabs'),
  menuBody: $('menuBody'),
  menuGil: $('menuGil'),
  menuSaveBtn: $('menuSaveBtn'),
  menuCloseBtn: $('menuCloseBtn'),
  // Shop Modal
  shopModal: $('shopModal'),
  shopTitle: $('shopTitle'),
  shopKeeper: $('shopKeeper'),
  shopPortrait: $('shopPortrait'),
  shopGreeting: $('shopGreeting'),
  shopGil: $('shopGil'),
  shopTabs: $('shopTabs'),
  shopBody: $('shopBody'),
  shopCloseBtn: $('shopCloseBtn'),
  // Multi-Slot Save/Load + Export/Import Modal
  saveSlotsModal: $('saveSlotsModal'),
  saveSlotsBody: $('saveSlotsBody'),
  saveSlotsCloseBtn: $('saveSlotsCloseBtn'),
  exportSaveBtn: $('exportSaveBtn'),
  importFileInput: $('importFileInput'),
  importJsonArea: $('importJsonArea'),
  importJsonBtn: $('importJsonBtn'),
  importStatusMsg: $('importStatusMsg'),
  // Pause Modal
  pauseModal: $('pauseModal'),
  pauseResumeBtn: $('pauseResumeBtn'),
  pauseMenuBtn: $('pauseMenuBtn'),
  pauseSaveBtn: $('pauseSaveBtn'),
  pauseTitleBtn: $('pauseTitleBtn'),
  // Outcome / Branching Ending Modal
  outcomeModal: $('outcomeModal'),
  outcomeBadge: $('outcomeBadge'),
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
  els.shopModal.classList.toggle('hidden', !(appState === 'playing' && playMode === 'shop'));
  els.saveSlotsModal.classList.toggle('hidden', playMode !== 'saves');
  els.pauseModal.classList.toggle('hidden', appState !== 'paused');
  els.outcomeModal.classList.toggle('hidden', appState !== 'gameover');

  if (appState === 'playing' && playMode === 'overworld') {
    if (document.activeElement && document.activeElement !== document.body) {
      document.activeElement.blur();
    }
    keys.clear();
  }
}

function showToast(text, duration = 3.0) {
  els.toastBanner.textContent = text;
  els.toastBanner.classList.add('show');
  toastTimer = duration;
}

function showActBanner(kicker, title, duration = 3.6) {
  els.actBannerKicker.textContent = kicker;
  els.actBannerTitle.textContent = title;
  els.actBanner.classList.add('show');
  actBannerTimer = duration;
}

function showBattleBanner(text, style = 'onemore') {
  els.battleBanner.textContent = text;
  els.battleBanner.dataset.style = style;
  els.battleBanner.classList.add('show');
  bannerTimer = style === 'allout' || style === 'boss' ? 1.55 : 1.1;
}

function getAnySavedSlot() {
  const slots = listSlotSummaries(localStorage).filter((s) => !s.empty);
  if (!slots.length) return null;
  slots.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  return slots[0];
}

function refreshTitleButtons() {
  const latest = getAnySavedSlot();
  els.continueBtn.classList.toggle('hidden', !latest);
}

function performAutosave() {
  try {
    saveToSlot(localStorage, 'autosave', gameState);
    refreshTitleButtons();
  } catch {
    // ignore storage quota failure quietly
  }
}

function updateObjectiveUi() {
  const zone = ZONES[gameState.zoneId] || ZONES.harbor;
  const ch = getCurrentChapter(gameState);
  els.hudZoneName.textContent = zone.name;
  els.hudZoneKicker.textContent = `${ch.actTitle} · ${zone.era}`;
  els.hudObjective.textContent = ch.objective;
  if (els.hudPlaytime) {
    els.hudPlaytime.textContent = `${formatPlaytime(gameState.playtimeSec)} · ${gameState.gil} G`;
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

function enterZone(zoneId, spawnX = null, spawnY = null, silent = false) {
  const zone = ZONES[zoneId];
  if (!zone) return;
  gameState.zoneId = zoneId;
  gameState.playerX = (spawnX ?? zone.spawn.x) + 0.5;
  gameState.playerY = (spawnY ?? zone.spawn.y) + 0.5;
  if (!gameState.discoveredZones.includes(zoneId)) {
    gameState.discoveredZones.push(zoneId);
  }
  overworld.initZone(gameState);
  updateObjectiveUi();
  renderOverworldPartyStrip();
  audio.startTrack(gameState.flags?.worldRuined && zone.music === 'town' ? 'ruin' : zone.music);
  if (!silent) {
    showToast(`Entered ${zone.name} (${zone.era})`);
  }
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
    showActBanner('ACT I · HARBOR OF STILL WATERS', 'Chapter 1: The Frozen Twilight', 3.4);
  }
}

function loadStateIntoGame(loadedState, label = 'Save') {
  gameState = loadedState;
  battle = null;
  activePatrol = null;
  overworld.initZone(gameState);
  updateObjectiveUi();
  renderOverworldPartyStrip();
  setShellState('playing', 'overworld');
  const zone = ZONES[gameState.zoneId] || ZONES.harbor;
  audio.startTrack(gameState.flags?.worldRuined && zone.music === 'town' ? 'ruin' : zone.music);
  showToast(`Loaded ${label} — ${zone.name}.`);
}

function continueLatestSave() {
  audio.unlock();
  const latest = getAnySavedSlot();
  if (!latest) {
    startNewGame();
    return;
  }
  const loaded = loadFromSlot(localStorage, latest.slotId);
  if (!loaded) {
    startNewGame();
    return;
  }
  audio.sfx.confirm();
  loadStateIntoGame(loaded, latest.label);
}

// ===================== DIALOGUE & INTERACTIVE CHOICE SYSTEM =====================
function openDialogue(lines, onFinish = null) {
  dialogueQueue = lines.map((l) => ({ ...l }));
  dialogueIndex = 0;
  dialogueCallback = onFinish;
  setShellState('playing', 'dialogue');
  renderDialogueStep();
}

function renderDialogueStep() {
  const line = dialogueQueue[dialogueIndex];
  if (!line) {
    const cb = dialogueCallback;
    dialogueQueue = [];
    dialogueCallback = null;
    setShellState('playing', 'overworld');
    if (cb) cb();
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

  if (line.choices && line.choices.length) {
    const trueReady = canUnlockTrueEnding(gameState);
    els.dialogueNextBtn.classList.add('hidden');
    els.dialogueChoices.classList.remove('hidden');
    els.dialogueChoices.innerHTML = line.choices
      .map((c, i) => {
        const locked = c.id === 'end_true' && !trueReady;
        return `
          <button
            type="button"
            class="choice-btn"
            data-choice-idx="${i}"
            ${locked ? 'disabled' : ''}
          >
            ${c.label}${locked ? ' (Locked — Need Synthesis ≥2 or 2 Quests + Superboss)' : ''}
          </button>
        `;
      })
      .join('');
  } else {
    els.dialogueChoices.classList.add('hidden');
    els.dialogueChoices.innerHTML = '';
    els.dialogueNextBtn.classList.remove('hidden');
    els.dialogueNextBtn.textContent =
      dialogueIndex < dialogueQueue.length - 1 ? 'Next [Space]' : 'Continue [Space]';
  }
}

function advanceDialogue() {
  const cur = dialogueQueue[dialogueIndex];
  if (cur && cur.choices && cur.choices.length) return;
  audio.sfx.cursor();
  dialogueIndex += 1;
  if (dialogueIndex >= dialogueQueue.length) {
    const cb = dialogueCallback;
    dialogueQueue = [];
    dialogueCallback = null;
    setShellState('playing', 'overworld');
    if (cb) cb();
  } else {
    renderDialogueStep();
  }
}

function handleDialogueChoice(idx) {
  const line = dialogueQueue[dialogueIndex];
  if (!line || !line.choices) return;
  const choice = line.choices[idx];
  if (!choice) return;

  audio.sfx.confirm();
  const res = applyStoryChoice(gameState, line.choiceId || 'decision', choice);

  // Special hook: Final Verdict triggers one of the 3 Branching Endings!
  if (line.choiceId === 'final_verdict') {
    const ending = resolveEnding(gameState, choice.id);
    performAutosave();
    dialogueQueue = [];
    dialogueCallback = null;
    openOutcomeModal('ending', ending);
    return;
  }

  // Insert reaction line so player sees immediate narrative consequence
  if (res.resultText) {
    dialogueQueue.splice(dialogueIndex + 1, 0, {
      speaker: 'Chronicle Recorded',
      portrait: 'ren',
      text: res.resultText,
    });
  }
  updateObjectiveUi();
  performAutosave();
  dialogueIndex += 1;
  renderDialogueStep();
}

// ===================== SHOP CONTROLLER =====================
function openShop(shopId) {
  activeShopId = shopId || 'harbor_forge';
  shopTab = 'weapons';
  audio.sfx.confirm();
  setShellState('playing', 'shop');
  renderShopUi();
}

function renderShopUi() {
  const vm = renderShopModalContent(gameState, activeShopId, shopTab);
  els.shopTitle.textContent = vm.title;
  els.shopKeeper.textContent = vm.keeper;
  els.shopPortrait.src = vm.portrait;
  els.shopPortrait.alt = vm.keeper;
  els.shopGreeting.textContent = vm.greeting;
  els.shopGil.textContent = `${gameState.gil} G`;
  els.shopTabs.querySelectorAll('button').forEach((b) => {
    b.classList.toggle('active', b.dataset.shopTab === shopTab);
  });
  els.shopBody.innerHTML = vm.bodyHtml;
}

function closeShop() {
  audio.sfx.cancel();
  updateObjectiveUi();
  setShellState('playing', 'overworld');
}

// ===================== MULTI-SLOT SAVE / LOAD MODAL =====================
function openSaveSlotsModal(returnTo = 'overworld') {
  saveModalReturnState = returnTo;
  audio.sfx.confirm();
  els.importStatusMsg.textContent = '';
  if (appState === 'title') {
    playMode = 'saves';
    document.body.dataset.mode = 'saves';
    els.saveSlotsModal.classList.remove('hidden');
  } else {
    setShellState('playing', 'saves');
  }
  renderSaveSlotsUi();
}

function renderSaveSlotsUi() {
  const allowSaving = saveModalReturnState !== 'title';
  els.saveSlotsBody.innerHTML = renderSaveSlotsHtml(localStorage, allowSaving);
  els.exportSaveBtn.classList.toggle('hidden', !allowSaving);
}

function closeSaveSlotsModal() {
  audio.sfx.cancel();
  if (saveModalReturnState === 'title') {
    els.saveSlotsModal.classList.add('hidden');
    setShellState('title', 'overworld');
  } else if (saveModalReturnState === 'menu') {
    setShellState('playing', 'menu');
    renderPartyMenu();
  } else {
    setShellState('playing', 'overworld');
  }
}

// ===================== BATTLE CONTROLLER =====================
function startBattle(patrol, preemptive = false, fromGesture = true) {
  if (fromGesture) audio.unlock();
  if (fromGesture) audio.sfx.encounter();
  toastTimer = 0;
  els.toastBanner.classList.remove('show');
  lastMeterCache.clear();
  meterUiAccum = 0;

  activePatrol = patrol;
  battle = createBattleState(gameState, patrol.encounterId, { preemptive });
  battleSubmenu = null;
  pendingAction = null;
  enemyActLock = 0.5;
  selectedTargetId = battle.enemies[0]?.uid || null;

  els.battleVictoryCard.classList.add('hidden');
  setShellState('playing', 'battle');
  audio.startTrack(battle.isSuperboss ? 'superboss' : battle.isBoss ? 'boss' : 'battle');

  if (preemptive) {
    showBattleBanner('PREEMPTIVE AMBUSH!', 'onemore');
  } else if (battle.isSuperboss) {
    showBattleBanner(battle.title.toUpperCase(), 'boss');
  } else if (battle.isBoss) {
    showBattleBanner(`BOSS · ${battle.title.toUpperCase()}`, 'boss');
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

function getTargetName(uid) {
  if (!battle) return '—';
  const e = battle.enemies.find((x) => x.uid === uid && x.alive);
  return e ? e.name : 'All Foes';
}

function refreshBattleUi() {
  if (!battle) return;
  updateBattleFastMeters();
  ensureValidEnemyTarget();

  els.battleLogLine.textContent = battle.log[battle.log.length - 1] || '';

  if (battle.outcome === 'victory') {
    els.battleCommandDeck.classList.add('hidden');
    els.battleAllOutBar.classList.add('hidden');
    return;
  }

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
        <div class="deck-actor-name">${actor.name}’s Turn</div>
        ${momentumTag}
      </div>
    </div>
    <div class="deck-target-hint">Target: <strong>${getTargetName(selectedTargetId)}</strong></div>
  `;

  const combos = getAvailableCombos(battle, actor.id, gameState);
  const anyComboReady = combos.some((c) => c.ready);
  const canBaton =
    battle.oneMoreChain > 0 &&
    battle.allies.some((a) => a.alive && a.id !== actor.id && !battle.batonPassUsedBy.includes(a.id));

  els.battlePrimaryBtns.innerHTML = `
    <button type="button" class="cmd-btn primary-cmd" data-cmd="attack">Attack</button>
    <button type="button" class="cmd-btn ${battleSubmenu === 'skills' ? 'active' : ''}" data-cmd="skills">Skills</button>
    <button type="button" class="cmd-btn ${battleSubmenu === 'combos' ? 'active' : ''} ${anyComboReady ? 'ready-glow' : ''}" data-cmd="combos">Combo Tech</button>
    <button type="button" class="cmd-btn ${battleSubmenu === 'items' ? 'active' : ''}" data-cmd="items">Items</button>
    <button type="button" class="cmd-btn" data-cmd="defend">Guard</button>
    <button type="button" class="cmd-btn" data-cmd="scan">Scan</button>
    ${canBaton ? `<button type="button" class="cmd-btn baton-cmd ${battleSubmenu === 'baton' ? 'active' : ''}" data-cmd="baton">Baton Pass</button>` : ''}
  `;

  renderBattleSubpanel(actor, combos);
}

function renderBattleSubpanel(actor, combos) {
  if (!battleSubmenu && !pendingAction) {
    els.battleSubpanel.classList.add('hidden');
    els.battleSubpanel.innerHTML = '';
    return;
  }
  els.battleSubpanel.classList.remove('hidden');

  if (pendingAction && pendingAction.chooseAlly) {
    const candidates = battle.allies.filter((a) => (pendingAction.deadOnly ? !a.alive : a.alive));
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
        <span>${actor.name}’s Skills</span>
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
    if (activePatrol) {
      if (!gameState.defeatedPatrols.includes(activePatrol.id)) {
        gameState.defeatedPatrols.push(activePatrol.id);
      }
      overworld.removePatrol(activePatrol.id);
    }

    const newlyCompletedQuests = evaluateQuests(gameState);
    performAutosave();

    const lvlHtml = rewards.levelUps.length
      ? `<div class="vic-lvls">${rewards.levelUps.map((u) => `${u.name} reached LV ${u.level}!`).join(' · ')}</div>`
      : '';
    const skillHtml = rewards.learnedSkills.length
      ? `<div class="vic-lvls">Mastery Unlocked: ${rewards.learnedSkills.map((s) => `${s.memberName} learned ${s.skillName}`).join(' · ')}</div>`
      : '';
    const questHtml = newlyCompletedQuests.length
      ? `<div class="vic-note">Side-Quest Complete: ${newlyCompletedQuests.map((q) => q.title).join(', ')}!</div>`
      : '';

    els.battleVictoryBody.innerHTML = `
      <div class="vic-row"><span>EXP Gained</span><strong class="mono">+${rewards.totalExp}</strong></div>
      <div class="vic-row"><span>Gil Earned</span><strong class="mono">+${rewards.totalGil} G</strong></div>
      <div class="vic-note">Party HP &amp; SP restored · Autosaved.</div>
      ${lvlHtml}
      ${skillHtml}
      ${questHtml}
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
  const patrolRef = activePatrol;
  const encId = battle?.encounterId;
  els.battleVictoryCard.classList.add('hidden');
  battle = null;
  activePatrol = null;
  updateObjectiveUi();
  renderOverworldPartyStrip();

  // Trigger Act III -> Act IV FF6 World of Ruin Cataclysm!
  if (encId === 'boss_chronos' && !gameState.flags.worldRuined) {
    openDialogue(STORY_SCENES.act3_cataclysm_unwinding, () => {
      triggerCataclysm(gameState);
      overworld.initZone(gameState);
      updateObjectiveUi();
      performAutosave();
      audio.startTrack('ruin');
      showActBanner('ACT IV · WORLD OF SHATTERED HOURS', 'All 9 Zones & Secret Rifts Opened!', 4.2);
    });
    return;
  }

  // Trigger Act II 400 A.T. Choice Cutscene after defeating Inquisitor Vael
  if (patrolRef?.afterScene && STORY_SCENES[patrolRef.afterScene]) {
    openDialogue(STORY_SCENES[patrolRef.afterScene], () => {
      updateObjectiveUi();
      performAutosave();
    });
    return;
  }

  setShellState('playing', 'overworld');
  const zone = ZONES[gameState.zoneId] || ZONES.harbor;
  audio.startTrack(gameState.flags?.worldRuined && zone.music === 'town' ? 'ruin' : zone.music);
}

// ===================== PARTY CAMP MENU =====================
function openPartyMenu(initialTab = null) {
  if (appState !== 'playing' || playMode === 'battle') return;
  if (initialTab) menuTab = initialTab;
  audio.sfx.confirm();
  setShellState('playing', 'menu');
  renderPartyMenu();
}

function closePartyMenu() {
  audio.sfx.cancel();
  renderOverworldPartyStrip();
  updateObjectiveUi();
  setShellState('playing', 'overworld');
}

function renderPartyMenu() {
  els.menuGil.textContent = `${gameState.gil} G · ${formatPlaytime(gameState.playtimeSec)}`;
  els.menuTabs.querySelectorAll('button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === menuTab);
  });
  els.menuBody.innerHTML = renderPartyMenuContent(gameState, menuTab);
}

// ===================== OUTCOME / BRANCHING ENDINGS MODAL =====================
function openOutcomeModal(kind, ending = null) {
  setShellState('gameover', 'overworld');
  const s = gameState.stats;

  if (kind === 'ending' && ending) {
    els.outcomeBadge.textContent = ending.badge;
    els.outcomeBadge.classList.remove('hidden');
    els.outcomeTitle.textContent = ending.title;
    els.outcomeCopy.textContent = ending.copy;
    const completedQuests = Object.values(gameState.quests || {}).filter((q) => q === 'completed').length;
    els.outcomeStats.innerHTML = `
      <div class="stat-tile"><span>Playtime</span><strong class="mono">${formatPlaytime(gameState.playtimeSec)}</strong></div>
      <div class="stat-tile"><span>Battles Won</span><strong class="mono">${s.battlesWon}</strong></div>
      <div class="stat-tile"><span>Side-Quests</span><strong class="mono">${completedQuests} / 4</strong></div>
      <div class="stat-tile"><span>Secret Superbosses</span><strong class="mono">${(gameState.superbossesDefeated || []).length} / 3</strong></div>
    `;
    els.outcomePrimaryBtn.textContent = 'New Adventure';
    els.outcomePrimaryBtn.dataset.action = 'new';
    els.outcomeSecondaryBtn.textContent = 'Post-Game Free Explore';
    els.outcomeSecondaryBtn.dataset.action = 'explore';
    els.outcomeSecondaryBtn.classList.remove('hidden');
  } else {
    els.outcomeBadge.classList.add('hidden');
    els.outcomeTitle.textContent = 'Party Fallen';
    els.outcomeCopy.textContent =
      'The tides of time overwhelmed the party. Upgrade weapons & armor at regional Forges and strike elemental weaknesses to turn the battle!';
    els.outcomeStats.innerHTML = `
      <div class="stat-tile"><span>Battles Won</span><strong class="mono">${s.battlesWon}</strong></div>
      <div class="stat-tile"><span>Weaknesses Hit</span><strong class="mono">${s.weaknessesHit}</strong></div>
      <div class="stat-tile"><span>Party Level</span><strong class="mono">LV ${gameState.party[0].level}</strong></div>
      <div class="stat-tile"><span>Playtime</span><strong class="mono">${formatPlaytime(gameState.playtimeSec)}</strong></div>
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
  if (actBannerTimer > 0) {
    actBannerTimer -= dt;
    if (actBannerTimer <= 0) els.actBanner.classList.remove('show');
  }
  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) els.battleBanner.classList.remove('show');
  }

  if (appState === 'playing') {
    gameState.playtimeSec = (gameState.playtimeSec || 0) + dt;
    playtimeHudAccum += dt;
    if (playtimeHudAccum >= 1 && playMode === 'overworld') {
      playtimeHudAccum = 0;
      if (els.hudPlaytime) {
        els.hudPlaytime.textContent = `${formatPlaytime(gameState.playtimeSec)} · ${gameState.gil} G`;
      }
    }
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
          performAutosave();
          audio.startTrack(gameState.flags?.worldRuined && zone.music === 'town' ? 'ruin' : zone.music);
          showActBanner(zone.kicker, zone.name, 2.5);
        },
        onShop(npc) {
          if (npc.questId && gameState.quests[npc.questId] === 'available') {
            acceptQuest(gameState, npc.questId);
            showToast('Side-Quest Accepted: The Machinist’s Forged Heart!', 3.2);
          }
          openShop(npc.shopId);
        },
        onDialogue(npc) {
          audio.sfx.confirm();
          if (npc.questId && gameState.quests[npc.questId] === 'available') {
            acceptQuest(gameState, npc.questId);
          }
          if (npc.sceneId && STORY_SCENES[npc.sceneId] && !gameState.flags[`seen_${npc.sceneId}`]) {
            gameState.flags[`seen_${npc.sceneId}`] = true;
            if (npc.id === 'maren') gameState.flags.talkedMaren = true;
            openDialogue(STORY_SCENES[npc.sceneId], () => {
              updateObjectiveUi();
              performAutosave();
            });
          } else if (npc.repeatDialogue) {
            openDialogue(npc.repeatDialogue);
          } else if (npc.dialogue) {
            openDialogue(npc.dialogue);
          }
        },
        onCrystal() {
          for (const m of gameState.party) {
            const st = computeMemberStats(m);
            m.hp = st.maxHp;
            m.sp = st.maxSp;
          }
          renderOverworldPartyStrip();
          audio.sfx.heal();
          performAutosave();
          openSaveSlotsModal('overworld');
          showToast('Party fully restored! Choose a Save Slot or Export JSON.');
        },
        onChest(chest) {
          audio.sfx.chest();
          gameState.openedChests.push(chest.id);
          if (chest.rewardType === 'relic') {
            if (!gameState.unlockedRelics.includes(chest.rewardId)) {
              gameState.unlockedRelics.push(chest.rewardId);
            }
            showToast(`Found Astral Relic: ${chest.label}! Equip in Party Menu [M].`, 3.4);
          } else if (chest.rewardType === 'weapon') {
            if (!gameState.unlockedWeapons.includes(chest.rewardId)) {
              gameState.unlockedWeapons.push(chest.rewardId);
            }
            showToast(`Found Weapon: ${chest.label}! Equip in Party Menu [M].`, 3.4);
          } else if (chest.rewardType === 'armor') {
            gameState.ownedArmors[chest.rewardId] = (gameState.ownedArmors[chest.rewardId] || 0) + 1;
            showToast(`Found Armor: ${chest.label}! Equip in Party Menu [M].`, 3.4);
          } else if (chest.rewardType === 'quest_item') {
            showToast(`Key Item Found: ${chest.label}!`, 3.6);
          } else {
            gameState.inventory[chest.rewardId] =
              (gameState.inventory[chest.rewardId] || 0) + (chest.qty || 1);
            showToast(`Found ${chest.label}!`, 3.0);
          }
          const doneQuests = evaluateQuests(gameState);
          if (doneQuests.length) {
            showToast(`Side-Quest Completed: ${doneQuests[0].title}! Ultimate Reward Granted!`, 4.0);
          }
          performAutosave();
        },
        onEncounter(patrol, preemptive) {
          startBattle(patrol, preemptive);
        },
        onBossTrigger(patrol) {
          if (patrol.introScene && STORY_SCENES[patrol.introScene]) {
            openDialogue(STORY_SCENES[patrol.introScene], () => {
              startBattle(patrol, false);
            });
          } else {
            openDialogue(
              [
                {
                  speaker: patrol.bossName || 'Guardian',
                  portrait: null,
                  text: patrol.isSuperboss
                    ? 'A fracture in eternity opens before you! Only masters of Overdrive and Weakness chains survive this trial!'
                    : 'Mortal Realmwalker… stand forth and prove your epoch worthy of tomorrow!',
                },
                {
                  speaker: 'Ren',
                  portrait: 'ren',
                  text: 'Everyone, ready your blades! Keep Overdrive steady and break its stance!',
                },
              ],
              () => startBattle(patrol, false),
            );
          }
        },
      });

      const moving = inp.left || inp.right || inp.up || inp.down;
      overworld.render(ctx, viewW, viewH, gameState, moving);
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
    } else {
      overworld.render(ctx, viewW, viewH, gameState, false);
    }
  } else {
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
els.startBtn.addEventListener('click', () => startNewGame(true));
els.continueBtn.addEventListener('click', continueLatestSave);
els.titleSlotsBtn.addEventListener('click', () => {
  audio.unlock();
  openSaveSlotsModal('title');
});

els.dialogueNextBtn.addEventListener('click', advanceDialogue);
els.dialogueChoices.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-choice-idx]');
  if (!btn || btn.disabled) return;
  handleDialogueChoice(Number(btn.dataset.choiceIdx));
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
els.btnSaves.addEventListener('click', (e) => {
  e.currentTarget.blur();
  if (appState === 'playing' && playMode === 'overworld') {
    openSaveSlotsModal('overworld');
  }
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
els.pauseSaveBtn.addEventListener('click', () => {
  if (battle) {
    showToast('Save Slots are available outside of battle.');
    return;
  }
  openSaveSlotsModal('overworld');
});
els.pauseTitleBtn.addEventListener('click', () => {
  audio.startTrack('title');
  battle = null;
  refreshTitleButtons();
  setShellState('title', 'overworld');
});

// Shop Modal events
els.shopTabs.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-shop-tab]');
  if (!btn) return;
  audio.sfx.cursor();
  shopTab = btn.dataset.shopTab;
  renderShopUi();
});
els.shopBody.addEventListener('click', (e) => {
  const buyBtn = e.target.closest('button[data-buy-id]');
  if (buyBtn && !buyBtn.disabled) {
    const res = buyShopItem(gameState, buyBtn.dataset.buyKind, buyBtn.dataset.buyId);
    if (res.ok) {
      audio.sfx.chest();
      showToast(`Purchased ${res.label}! Equip gear in Party Menu [M].`);
      performAutosave();
      renderShopUi();
      updateObjectiveUi();
    } else {
      showToast(res.reason || 'Purchase failed.');
    }
    return;
  }
  const sellBtn = e.target.closest('button[data-sell-id]');
  if (sellBtn) {
    const res = sellEquipment(gameState, sellBtn.dataset.sellKind, sellBtn.dataset.sellId);
    if (res.ok) {
      audio.sfx.confirm();
      showToast(`Sold ${res.label} for +${res.refund} G.`);
      performAutosave();
      renderShopUi();
      updateObjectiveUi();
    }
  }
});
els.shopCloseBtn.addEventListener('click', closeShop);

// Save Slots & Export/Import events
els.saveSlotsBody.addEventListener('click', (e) => {
  const saveBtn = e.target.closest('button[data-save-slot]');
  if (saveBtn) {
    saveToSlot(localStorage, saveBtn.dataset.saveSlot, gameState);
    audio.sfx.confirm();
    refreshTitleButtons();
    renderSaveSlotsUi();
    showToast(`Saved to ${saveBtn.dataset.saveSlot.toUpperCase()}!`);
    return;
  }
  const loadBtn = e.target.closest('button[data-load-slot]');
  if (loadBtn) {
    const loaded = loadFromSlot(localStorage, loadBtn.dataset.loadSlot);
    if (loaded) {
      audio.unlock();
      audio.sfx.confirm();
      els.saveSlotsModal.classList.add('hidden');
      loadStateIntoGame(loaded, loadBtn.dataset.loadSlot.toUpperCase());
    }
    return;
  }
  const delBtn = e.target.closest('button[data-delete-slot]');
  if (delBtn) {
    deleteSlot(localStorage, delBtn.dataset.deleteSlot);
    audio.sfx.cancel();
    refreshTitleButtons();
    renderSaveSlotsUi();
    showToast('Save slot cleared.');
  }
});

els.exportSaveBtn.addEventListener('click', () => {
  const json = exportSaveJson(gameState);
  els.importJsonArea.value = json;
  try {
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `realmwalker_save_act${getCurrentChapter(gameState).act}.json`;
    a.click();
    URL.revokeObjectURL(url);
  } catch {
    // JSON is still populated in textarea for easy copy
  }
  audio.sfx.confirm();
  els.importStatusMsg.textContent = 'Save JSON exported & placed below for backup.';
});

els.importFileInput.addEventListener('change', (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    els.importJsonArea.value = String(reader.result || '');
    els.importStatusMsg.textContent = 'File loaded. Click "Import Save JSON" to resume.';
  };
  reader.readAsText(file);
});

els.importJsonBtn.addEventListener('click', () => {
  const raw = els.importJsonArea.value.trim();
  if (!raw) {
    els.importStatusMsg.textContent = 'Paste a Save JSON string or select a .json file first.';
    return;
  }
  const res = importSaveJson(raw);
  if (!res.ok) {
    els.importStatusMsg.textContent = res.error;
    return;
  }
  audio.unlock();
  audio.sfx.confirm();
  saveToSlot(localStorage, 'autosave', res.state);
  refreshTitleButtons();
  els.saveSlotsModal.classList.add('hidden');
  loadStateIntoGame(res.state, 'Imported JSON Save');
});

els.saveSlotsCloseBtn.addEventListener('click', closeSaveSlotsModal);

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
    performPlayerBattleAction({ ...pendingAction.action, targetId: pickAllyBtn.dataset.pickAlly }, pendingAction.element);
    return;
  }
  const skillBtn = e.target.closest('[data-use-skill]');
  if (skillBtn) {
    const sk = SKILLS[skillBtn.dataset.useSkill];
    if (!sk) return;
    if (sk.target === 'ally') {
      audio.sfx.cursor();
      pendingAction = { chooseAlly: true, label: sk.name, element: sk.element, action: { type: 'skill', skillId: sk.id } };
      refreshBattleUi();
      return;
    }
    performPlayerBattleAction({ type: 'skill', skillId: sk.id, targetId: ensureValidEnemyTarget() }, sk.element);
    return;
  }
  const comboBtn = e.target.closest('[data-use-combo]');
  if (comboBtn) {
    performPlayerBattleAction({ type: 'combo', comboId: comboBtn.dataset.useCombo, targetId: ensureValidEnemyTarget() }, 'astral');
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

canvas.addEventListener('click', (e) => {
  if (appState !== 'playing' || playMode !== 'battle' || !battle) return;
  const hit = battleStage.hitTestEnemy(battle, e.clientX, e.clientY, canvas.getBoundingClientRect());
  if (hit) {
    audio.sfx.cursor();
    selectedTargetId = hit;
    refreshBattleUi();
  }
});

// Party Menu interactions (Equipment, Quests, Chrono-Compass Warp)
els.menuTabs.addEventListener('click', (e) => {
  const btn = e.target.closest('button[data-tab]');
  if (!btn) return;
  audio.sfx.cursor();
  menuTab = btn.dataset.tab;
  renderPartyMenu();
});

els.menuBody.addEventListener('change', (e) => {
  const wSel = e.target.closest('select[data-equip-weapon]');
  if (wSel) {
    equipWeapon(gameState, wSel.dataset.equipWeapon, wSel.value);
    audio.sfx.confirm();
    renderPartyMenu();
    renderOverworldPartyStrip();
    return;
  }
  const aSel = e.target.closest('select[data-equip-armor]');
  if (aSel) {
    equipArmor(gameState, aSel.dataset.equipArmor, aSel.value || null);
    audio.sfx.confirm();
    renderPartyMenu();
    renderOverworldPartyStrip();
    return;
  }
  const rSel = e.target.closest('select[data-equip-relic]');
  if (rSel) {
    equipRelic(gameState, rSel.dataset.equipRelic, rSel.value || null);
    audio.sfx.confirm();
    renderPartyMenu();
    renderOverworldPartyStrip();
  }
});

els.menuBody.addEventListener('click', (e) => {
  const qBtn = e.target.closest('button[data-accept-quest]');
  if (qBtn) {
    acceptQuest(gameState, qBtn.dataset.acceptQuest);
    audio.sfx.confirm();
    renderPartyMenu();
    showToast('Side-Quest tracked in your Chronicle!');
    return;
  }
  const warpBtn = e.target.closest('button[data-travel-zone]');
  if (warpBtn) {
    const zid = warpBtn.dataset.travelZone;
    audio.sfx.confirm();
    enterZone(zid);
    setShellState('playing', 'overworld');
    performAutosave();
  }
});

els.menuSaveBtn.addEventListener('click', () => openSaveSlotsModal('menu'));
els.menuCloseBtn.addEventListener('click', closePartyMenu);

// Outcome Modal buttons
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
    const zone = ZONES[gameState.zoneId] || ZONES.harbor;
    audio.startTrack(zone.music);
  } else {
    audio.startTrack('title');
    refreshTitleButtons();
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
      if (playMode === 'dialogue') advanceDialogue();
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

// Keyboard Controls
window.addEventListener('keydown', (e) => {
  if (['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement?.tagName)) return;
  if (e.repeat && ['Space', 'Enter', 'KeyE', 'KeyM', 'Escape', 'KeyP'].includes(e.code)) return;

  if (appState === 'title') {
    if (playMode === 'saves') {
      if (e.code === 'Escape') closeSaveSlotsModal();
      return;
    }
    if (e.code === 'Enter' || e.code === 'Space') {
      e.preventDefault();
      startNewGame();
    }
    return;
  }

  if (e.code === 'Escape' || e.code === 'KeyP') {
    e.preventDefault();
    if (playMode === 'menu') closePartyMenu();
    else if (playMode === 'shop') closeShop();
    else if (playMode === 'saves') closeSaveSlotsModal();
    else if (appState === 'playing' || appState === 'paused') togglePause();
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
      advanceDialogue();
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

  if (playMode === 'shop' || playMode === 'saves') return;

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
  refreshTitleButtons();

  window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
  window.addEventListener('keydown', () => audio.unlock(), { once: true });

  const params = new URLSearchParams(window.location.search);
  const mode = params.get('autostart');
  if (mode === '1') {
    startNewGame(false, true);
  } else if (mode === 'shop') {
    startNewGame(false, true);
    gameState.gil = 1200;
    openShop('harbor_forge');
  } else if (mode === 'choice') {
    startNewGame(false, true);
    openDialogue(STORY_SCENES.act1_maren_oath);
  } else if (mode === 'ruin') {
    startNewGame(false, true);
    triggerCataclysm(gameState);
    enterZone('summit', null, null, true);
  } else if (mode === 'battle') {
    startNewGame(false, true);
    startBattle({ id: 'demo_patrol', encounterId: 'viaduct_patrol' }, true, false);
  } else if (mode === 'superboss') {
    startNewGame(false, true);
    for (const m of gameState.party) {
      m.level = 16;
      m.weapon = m.id === 'ren' ? 'chrono_edge' : m.id === 'lyra' ? 'celestial_halberd' : 'aether_cannon';
      m.armor = 'abyssal_aegis';
      const st = computeMemberStats(m);
      m.hp = st.maxHp;
      m.sp = st.maxSp;
    }
    triggerCataclysm(gameState);
    startBattle({ id: 'superboss_omega_altar', encounterId: 'superboss_omega', isBoss: true, isSuperboss: true }, false, false);
  } else {
    setShellState('title', 'overworld');
  }

  requestAnimationFrame(frame);
})();
