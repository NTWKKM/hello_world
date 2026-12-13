// Realmwalker: City of Tides — 9-Chapter Grand Painted Campaign Shell & Loop Controller.
// Supports Diegetic Title Screen (?autostart=1 bypass), Continue Saved Journey (localStorage),
// Active HUD with 9 Shrine pips + Relic tracker, Ephemeral Chapter Banner, World Atlas Fast Travel,
// Pause (Esc / P), and Grand Victory modal.

import { WORLD_WIDTH, ZONES } from './game/level.js';
import {
  createWorld,
  stepWorld,
  getActiveZone,
  fastTravelToShrine,
  serializeSave,
  applySave,
} from './game/simulation.js';
import { createMinimalRenderer } from './game/renderer.js';
import { createSoundEngine } from './game/audio.js';
import { readInput, clearInputState, bindTouchPad } from './input.js';

const $ = (id) => document.getElementById(id);
const BEST_KEY = 'realmwalker_grand_best_v2';
const SAVE_KEY = 'realmwalker_grand_save_v2';

const isSoftwareRenderer = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
})();

const canvas = $('gameCanvas');
const renderer = createMinimalRenderer(canvas, isSoftwareRenderer);
const sound = createSoundEngine();
bindTouchPad();
window.addEventListener('resize', () => renderer.resize());

const autoStart = new URLSearchParams(window.location.search).get('autostart') === '1';

let world = createWorld();
let gameState = autoStart ? 'playing' : 'title'; // 'title' | 'playing' | 'paused' | 'gameover'
let atlasOpen = false;
let victoryDismissed = false;
let bestScore = (() => {
  try { return Number(localStorage.getItem(BEST_KEY) || 0) || 0; } catch { return 0; }
})();

let camX = 0;
let lastStepMark = 0;
let lastHudSync = 0;
let chapterBannerTimer = 0;

function formatClock(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function loadStoredSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && parsed.version === 2 ? parsed : null;
  } catch {
    return null;
  }
}

function persistSave() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(serializeSave(world)));
  } catch { /* ignore storage quota errors */ }
}

function clearStoredSave() {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
}

function refreshTitleContinueBtn() {
  const saved = loadStoredSave();
  const hasProgress = Boolean(saved && (
    (saved.litShrines && saved.litShrines.length > 0) ||
    (saved.collectedChimes && saved.collectedChimes.length > 0) ||
    (saved.checkpoint && saved.checkpoint.x > 200)
  ));
  $('btnContinue').hidden = !hasProgress;
}

// Build 9 Shrine Lantern Pips once inside #beaconTrack
function initBeaconTrack() {
  const track = $('beaconTrack');
  track.innerHTML = '';
  for (let i = 0; i < ZONES.length; i++) {
    const pip = document.createElement('span');
    pip.className = 'beacon-pip';
    pip.title = `${ZONES[i].roman}. ${ZONES[i].name}`;
    pip.innerHTML = '<svg viewBox="0 0 18 18"><path class="lantern-fill lantern-stroke" d="M9 2L15 9L9 16L3 9Z" stroke-width="2" stroke-linejoin="round"/><path class="lantern-core" d="M9 6L11.5 9L9 12L6.5 9Z"/></svg>';
    track.appendChild(pip);
  }
}
initBeaconTrack();

function showChapterBanner(zone) {
  $('cbRoman').textContent = `Chapter ${zone.roman}`;
  $('cbName').textContent = zone.name;
  $('cbSub').textContent = zone.subtitle;
  $('chapterBanner').classList.add('visible');
  chapterBannerTimer = 2.6;
}

function renderAtlasModal() {
  const grid = $('atlasGrid');
  grid.innerHTML = '';
  const activeIdx = getActiveZone(world).index;
  for (let i = 0; i < ZONES.length; i++) {
    const z = ZONES[i];
    const sh = world.shrines[i];
    const rl = world.relics[i];
    const card = document.createElement('div');
    card.className = `atlas-card${sh.lit ? ' lit' : ''}${i === activeIdx ? ' current' : ''}`;

    const kicker = document.createElement('div');
    kicker.className = 'atlas-kicker';
    const romanEl = document.createElement('span');
    romanEl.textContent = `Chapter ${z.roman}`;
    const statusEl = document.createElement('span');
    statusEl.textContent = sh.lit ? 'Awakened' : 'Locked';
    kicker.append(romanEl, statusEl);

    const nameEl = document.createElement('div');
    nameEl.className = 'atlas-name';
    nameEl.textContent = z.name;

    const metaEl = document.createElement('div');
    metaEl.className = 'atlas-meta';
    metaEl.textContent = `${sh.title} · Relic ${rl?.collected ? 'Found' : 'Hidden'}`;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'atlas-travel-btn';
    btn.disabled = !sh.lit;
    btn.textContent = sh.lit ? `Travel to ${sh.title}` : 'Awaken Shrine to Unlock';
    btn.onclick = (e) => {
      e.currentTarget.blur();
      if (fastTravelToShrine(world, i)) {
        sound.fastTravel();
        const { width } = renderer.getSize();
        camX = Math.max(0, Math.min(WORLD_WIDTH - width, world.player.x - width * 0.44));
        atlasOpen = false;
        setGameState('playing');
        showChapterBanner(ZONES[i]);
        syncHud(true);
      }
    };

    card.append(kicker, nameEl, metaEl, btn);
    grid.appendChild(card);
  }
}

function setGameState(next) {
  gameState = next;
  document.body.dataset.state = next;
  $('titleOverlay').hidden = next !== 'title';
  $('hud').hidden = next === 'title';
  $('pauseModal').hidden = !(next === 'paused' && !atlasOpen);
  $('atlasModal').hidden = !(next === 'paused' && atlasOpen);
  $('victoryModal').hidden = next !== 'gameover';

  if (next === 'title') {
    refreshTitleContinueBtn();
  }

  if (next === 'paused') {
    persistSave();
    if (atlasOpen) {
      renderAtlasModal();
    } else {
      $('pauseBeacons').textContent = `${world.beaconsLit}/${world.shrines.length}`;
      $('pauseChimes').textContent = `${world.chimesCollected}/${world.chimes.length}`;
      $('pauseRelics').textContent = `${world.relicsCollected}/${world.relics.length}`;
      $('pauseTime').textContent = formatClock(world.playTime);
      $('pauseRespawns').textContent = String(world.respawns);
      $('pauseScore').textContent = String(world.score);
    }
  }

  if (next === 'playing') {
    atlasOpen = false;
    clearInputState();
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    canvas.focus();
  }
}

function openAtlas() {
  if (gameState !== 'playing' && gameState !== 'paused') return;
  atlasOpen = true;
  setGameState('paused');
}

function closeAtlas() {
  atlasOpen = false;
  setGameState('playing');
}

function startNewGame() {
  world = createWorld();
  clearStoredSave();
  victoryDismissed = false;
  atlasOpen = false;
  camX = 0;
  lastStepMark = 0;
  setGameState('playing');
  showChapterBanner(ZONES[0]);
  syncHud(true);
}

function continueSavedGame() {
  const saved = loadStoredSave();
  world = createWorld();
  if (saved) applySave(world, saved);
  victoryDismissed = world.victory;
  atlasOpen = false;
  const { width } = renderer.getSize();
  camX = Math.max(0, Math.min(WORLD_WIDTH - width, world.player.x - width * 0.44));
  lastStepMark = world.player.stepDist;
  setGameState('playing');
  showChapterBanner(getActiveZone(world));
  syncHud(true);
}

function startGame() {
  if (gameState === 'gameover') {
    startNewGame();
    return;
  }
  setGameState('playing');
  showChapterBanner(getActiveZone(world));
  syncHud(true);
}

function returnToTitle() {
  persistSave();
  atlasOpen = false;
  clearInputState();
  setGameState('title');
  syncHud(true);
}

function toggleMuteUI() {
  const muted = sound.toggleMute();
  $('btnMute').classList.toggle('muted', muted);
  $('btnMute').setAttribute('aria-pressed', String(muted));
}

function syncHud(force = false) {
  const zone = getActiveZone(world);
  const hudEl = $('hud');
  hudEl.classList.toggle('dark-zone', Boolean(zone.dark));

  const zoneText = `${zone.roman} · ${zone.name}`;
  const zoneEl = $('hudZone');
  if (force || zoneEl.textContent !== zoneText) {
    zoneEl.textContent = zoneText;
  }

  const chimesText = `${world.chimesCollected}/${world.chimes.length}`;
  const chimesEl = $('hudChimes');
  if (force || chimesEl.textContent !== chimesText) {
    chimesEl.textContent = chimesText;
  }

  const relicsText = `${world.relicsCollected}/${world.relics.length}`;
  const relicsEl = $('hudRelics');
  if (force || relicsEl.textContent !== relicsText) {
    relicsEl.textContent = relicsText;
  }

  const scoreText = String(world.score);
  const scoreEl = $('hudScore');
  if (force || scoreEl.textContent !== scoreText) {
    scoreEl.textContent = scoreText;
  }

  const comboEl = $('hudCombo');
  if (world.combo > 1 && world.comboTimer > 0) {
    comboEl.hidden = false;
    comboEl.textContent = `×${world.combo}`;
  } else {
    comboEl.hidden = true;
  }

  const dots = document.querySelectorAll('#beaconTrack .beacon-pip');
  for (let i = 0; i < dots.length; i++) {
    dots[i].classList.toggle('lit', Boolean(world.shrines[i]?.lit));
  }

  const pct = Math.max(1, Math.min(100, (world.player.x / WORLD_WIDTH) * 100));
  $('hudProgressFill').style.width = `${pct.toFixed(1)}%`;

  if (world.victory && !victoryDismissed && gameState === 'playing') {
    if (world.score > bestScore) {
      bestScore = world.score;
      try { localStorage.setItem(BEST_KEY, String(bestScore)); } catch { /* ignore */ }
    }
    persistSave();
    $('vicTime').textContent = formatClock(world.victoryTime);
    $('vicScore').textContent = String(world.score);
    $('vicBest').textContent = String(bestScore);
    $('vicRelics').textContent = `${world.relicsCollected}/${world.relics.length}`;
    $('vicChimes').textContent = `${world.chimesCollected}/${world.chimes.length}`;
    $('vicRespawns').textContent = String(world.respawns);
    setGameState('gameover');
  }
}

// Wire controls
$('btnStart').onclick = (e) => {
  e.currentTarget.blur();
  startNewGame();
};

$('btnContinue').onclick = (e) => {
  e.currentTarget.blur();
  continueSavedGame();
};

$('btnAtlas').onclick = (e) => {
  e.currentTarget.blur();
  if (gameState === 'paused' && atlasOpen) closeAtlas();
  else openAtlas();
};

$('btnCloseAtlas').onclick = (e) => {
  e.currentTarget.blur();
  closeAtlas();
};

$('btnPauseAtlas').onclick = (e) => {
  e.currentTarget.blur();
  openAtlas();
};

$('btnMute').onclick = (e) => {
  e.currentTarget.blur();
  toggleMuteUI();
  canvas.focus();
};

$('btnPause').onclick = (e) => {
  e.currentTarget.blur();
  atlasOpen = false;
  if (gameState === 'playing') setGameState('paused');
  else if (gameState === 'paused') setGameState('playing');
};

$('btnRestart').onclick = (e) => {
  e.currentTarget.blur();
  startNewGame();
};

$('btnResume').onclick = (e) => {
  e.currentTarget.blur();
  setGameState('playing');
};

$('btnPauseRestart').onclick = (e) => {
  e.currentTarget.blur();
  startNewGame();
};

$('btnBackTitle').onclick = (e) => {
  e.currentTarget.blur();
  returnToTitle();
};

$('btnPlayAgain').onclick = (e) => {
  e.currentTarget.blur();
  startNewGame();
};

$('btnKeepExploring').onclick = (e) => {
  e.currentTarget.blur();
  victoryDismissed = true;
  setGameState('playing');
};

setGameState(gameState);
syncHud(true);

const IDLE_INPUT = {
  left: false,
  right: false,
  down: false,
  jumpHeld: false,
  jumpPressed: false,
  dashPressed: false,
  actPressed: false,
};

let lastNow = performance.now();

function tick(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
  lastNow = now;

  const inp = readInput();

  if (inp.mutePressed) {
    toggleMuteUI();
  }

  if (chapterBannerTimer > 0) {
    chapterBannerTimer = Math.max(0, chapterBannerTimer - dt);
    if (chapterBannerTimer === 0) {
      $('chapterBanner').classList.remove('visible');
    }
  }

  if (gameState === 'title') {
    if (inp.confirmPressed) {
      startGame();
    } else {
      stepWorld(world, IDLE_INPUT, dt);
      renderer.render(world, 0, dt);
    }
  } else if (gameState === 'paused') {
    if (inp.atlasPressed) {
      if (atlasOpen) closeAtlas();
      else openAtlas();
    } else if (inp.pausePressed) {
      atlasOpen = false;
      setGameState('playing');
    } else if (inp.restartPressed) {
      startNewGame();
    }
  } else if (gameState === 'gameover') {
    if (inp.confirmPressed || inp.restartPressed) {
      startNewGame();
    }
  } else {
    if (inp.atlasPressed) {
      openAtlas();
    } else if (inp.pausePressed) {
      atlasOpen = false;
      setGameState('paused');
    } else if (inp.restartPressed) {
      startNewGame();
    } else {
      stepWorld(world, inp, dt);

      let shouldSave = false;
      for (const ev of world.events) {
        if (ev.type === 'jump') sound.jump(ev.air);
        else if (ev.type === 'land') sound.land();
        else if (ev.type === 'dash') sound.dash();
        else if (ev.type === 'spring') sound.spring(ev.combo);
        else if (ev.type === 'chime') sound.chime(ev.combo);
        else if (ev.type === 'crate_push') sound.cratePush();
        else if (ev.type === 'switch_on') sound.switchOn();
        else if (ev.type === 'crumble_warn') sound.crumbleWarn();
        else if (ev.type === 'crumble_break') sound.crumbleBreak();
        else if (ev.type === 'checkpoint') { sound.checkpoint(); shouldSave = true; }
        else if (ev.type === 'relic') { sound.relic(); shouldSave = true; }
        else if (ev.type === 'respawn_start') sound.respawnStart();
        else if (ev.type === 'respawn_complete') sound.respawnComplete();
        else if (ev.type === 'beacon') { sound.beacon(ev.count); shouldSave = true; }
        else if (ev.type === 'cat_friend') { sound.catFriend(); shouldSave = true; }
        else if (ev.type === 'victory') { sound.victory(); shouldSave = true; }
        else if (ev.type === 'zone_enter') showChapterBanner(ev.zone);
      }
      if (shouldSave) persistSave();

      if (world.player.stepDist - lastStepMark > 56) {
        lastStepMark = world.player.stepDist;
        sound.step();
      }

      const { width } = renderer.getSize();
      const targetCamX = Math.max(
        0,
        Math.min(WORLD_WIDTH - width, world.player.x + world.player.facing * 92 + world.player.vx * 0.18 - width * 0.44),
      );
      camX += (targetCamX - camX) * (1 - Math.exp(-7 * dt));

      renderer.render(world, camX, dt);

      lastHudSync += dt;
      if (lastHudSync >= 0.08 || world.events.length > 0) {
        lastHudSync = 0;
        syncHud(false);
      }
    }
  }

  if (isSoftwareRenderer) {
    window.setTimeout(() => requestAnimationFrame(tick), 180);
  } else {
    requestAnimationFrame(tick);
  }
}

// Quiet inspection handle for automated checks (invisible to users)
window.__game = {
  get world() { return world; },
  get camX() { return camX; },
  get state() { return gameState; },
  start: startGame,
  reset: startNewGame,
  openAtlas,
  teleport(x, y = null) {
    if (gameState !== 'playing') setGameState('playing');
    world.player.x = x;
    world.player.y = y !== null ? y : 0;
    world.player.vx = 0;
    world.player.vy = 0;
    const { width } = renderer.getSize();
    camX = Math.max(0, Math.min(WORLD_WIDTH - width, x - width * 0.44));
    renderer.render(world, camX, 0.016);
    syncHud(true);
  },
};

requestAnimationFrame(tick);
