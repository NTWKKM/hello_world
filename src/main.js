// Main Entry Point — Realmwalker: City of Tides (Pure Open-World Exploration)
// Orchestrates peaceful exploration simulation, upgraded original HD-2D protagonist,
// winding lantern alleys, secret tunnels & crevices, Zelda Paraglider, Astral Sense,
// procedural soundscape, localStorage persistence, and interactive Star-Chart Alley Map.

import {
  ATMOSPHERES,
  BIOMES,
  ISLAND_RADIUS,
  TRAILS,
  terrainHeightAt,
} from './world/terrain.js';
import {
  applyOpenWorldSave,
  createOpenWorld,
  cycleAtmosphere,
  fastTravelToObjective,
  getActiveAtmosphere,
  getActiveBiome,
  getAllObjectives,
  getDiscoveryTotals,
  getGuidingWindTarget,
  serializeOpenWorldSave,
  setTrackedObjective,
  stepOpenWorld,
  summonGuidingWind,
  triggerAstralBurst,
} from './world/simulation.js';
import { createThreeRenderer, detectSoftwareWebGL } from './three/renderer3d.js';
import { bindCanvasPointer, bindTouchPad, clearInputState, initInput, readInput } from './input.js';
import { createSoundEngine } from './game/audio.js';

const SAVE_KEY = 'realmwalker_explore_save_v5';
const STAMINA_CIRCUMFERENCE = 2 * Math.PI * 16; // r=16 -> 100.53

const canvas = document.getElementById('gameCanvas');
const startBtn = document.getElementById('startBtn');
const continueBtn = document.getElementById('continueBtn');

const hudRegion = document.getElementById('hudRegion');
const hudRegionJp = document.getElementById('hudRegionJp');
const hudDiscoverTotal = document.getElementById('hudDiscoverTotal');
const hudDiscoverSub = document.getElementById('hudDiscoverSub');
const windCompass = document.getElementById('windCompass');
const windTargetName = document.getElementById('windTargetName');
const windTargetDist = document.getElementById('windTargetDist');
const hudLegendLine = document.getElementById('hudLegendLine');

const btnSense = document.getElementById('btnSense');
const staminaWheel = document.getElementById('staminaWheel');
const staminaArc = document.getElementById('staminaArc');

const regionBanner = document.getElementById('regionBanner');
const bannerJp = document.getElementById('bannerJp');
const bannerTitle = document.getElementById('bannerTitle');
const bannerSub = document.getElementById('bannerSub');

const interactPrompt = document.getElementById('interactPrompt');
const interactKey = document.getElementById('interactKey');
const interactLabel = document.getElementById('interactLabel');

const btnWind = document.getElementById('btnWind');
const btnMap = document.getElementById('btnMap');
const btnMute = document.getElementById('btnMute');
const btnPause = document.getElementById('btnPause');

const mapModal = document.getElementById('mapModal');
const closeMapBtn = document.getElementById('closeMapBtn');
const islandMapSvg = document.getElementById('islandMapSvg');
const mapDetailKind = document.getElementById('mapDetailKind');
const mapDetailName = document.getElementById('mapDetailName');
const mapDetailStatus = document.getElementById('mapDetailStatus');
const mapTrackBtn = document.getElementById('mapTrackBtn');
const mapTravelBtn = document.getElementById('mapTravelBtn');
const atmoBtnsWrap = document.getElementById('atmoBtns');

const pauseModal = document.getElementById('pauseModal');
const resumeBtn = document.getElementById('resumeBtn');
const pauseCamBtn = document.getElementById('pauseCamBtn');
const pauseMapBtn = document.getElementById('pauseMapBtn');
const pauseRestartBtn = document.getElementById('pauseRestartBtn');

const gameoverModal = document.getElementById('gameoverModal');
const statSecrets = document.getElementById('statSecrets');
const statShrines = document.getElementById('statShrines');
const statBamboo = document.getElementById('statBamboo');
const statSprings = document.getElementById('statSprings');
const continueExploreBtn = document.getElementById('continueExploreBtn');
const playAgainBtn = document.getElementById('playAgainBtn');

const sound = createSoundEngine();
const isSoftwareGl = detectSoftwareWebGL();
let world = createOpenWorld();
let renderer3d = createThreeRenderer(canvas, world, isSoftwareGl);

const urlParams = new URLSearchParams(window.location.search);
const autoStart = urlParams.get('autostart') === '1';

let gameState = autoStart ? 'playing' : 'title';
let mapOpen = false;
let selectedMapObjectiveId = world.trackedTargetId;
let victoryAcknowledged = false;
let bannerTimer = 0;
let lastHudPush = 0;
let lastStepIndex = 0;
let lastFrameMs = performance.now();

function loadSavedData() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveProgress() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(serializeOpenWorldSave(world)));
  } catch {
    // Ignore quota errors
  }
}

function hasProgressInSave(save) {
  if (!save) return false;
  return (save.shrines?.length || 0) > 0 ||
    (save.secrets?.length || 0) > 0 ||
    (save.bamboo?.length || 0) > 0 ||
    (save.springs?.length || 0) > 0;
}

function setState(next) {
  gameState = next;
  document.body.dataset.state = next;
  pauseModal.classList.toggle('hidden', next !== 'paused' || mapOpen);
  gameoverModal.classList.toggle('hidden', next !== 'gameover');
  if (next !== 'paused') {
    mapOpen = false;
    mapModal.classList.add('hidden');
  }
}

function showBanner(jp, title, sub = '') {
  bannerJp.textContent = jp;
  bannerTitle.textContent = title;
  bannerSub.textContent = sub;
  regionBanner.classList.add('show');
  bannerTimer = 3.4;
}

function resetWorld({ loadSave = false } = {}) {
  const prevRenderer = renderer3d;
  world = createOpenWorld();
  if (loadSave) {
    const saved = loadSavedData();
    if (saved) applyOpenWorldSave(world, saved);
  }
  victoryAcknowledged = world.victory;
  selectedMapObjectiveId = world.trackedTargetId;
  lastStepIndex = 0;

  if (prevRenderer) prevRenderer.dispose();
  renderer3d = createThreeRenderer(canvas, world, isSoftwareGl);
  renderer3d.resize();
  renderer3d.snapCamera(world);
}

function startNewOrContinue({ loadSave = false } = {}) {
  sound.unlock();
  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
  if (loadSave) {
    resetWorld({ loadSave: true });
  } else if (gameState === 'gameover') {
    resetWorld({ loadSave: false });
  } else {
    renderer3d.snapCamera(world);
  }
  setState('playing');
  clearInputState();
  summonGuidingWind(world);
  sound.windGust();
  const biome = getActiveBiome(world);
  showBanner(biome.jp, biome.name, biome.subtitle || '');
  updateHud(true);
}

function openMap() {
  if (gameState !== 'playing' && gameState !== 'paused') return;
  mapOpen = true;
  gameState = 'paused';
  document.body.dataset.state = 'paused';
  pauseModal.classList.add('hidden');
  mapModal.classList.remove('hidden');
  selectedMapObjectiveId = world.trackedTargetId || getAllObjectives(world)[0]?.id;
  renderIslandMap();
  renderAtmoButtons();
  clearInputState();
}

function closeMap() {
  mapOpen = false;
  mapModal.classList.add('hidden');
  setState('playing');
  clearInputState();
}

function renderAtmoButtons() {
  atmoBtnsWrap.innerHTML = '';
  ATMOSPHERES.forEach((a, idx) => {
    const btn = document.createElement('button');
    btn.className = 'atmo-btn' + (world.atmosphereIndex === idx ? ' active' : '');
    btn.textContent = a.name;
    btn.addEventListener('click', () => {
      world.atmosphereIndex = idx;
      saveProgress();
      renderAtmoButtons();
      showBanner(a.jp, a.name, '');
    });
    atmoBtnsWrap.appendChild(btn);
  });
}

function renderIslandMap() {
  const objs = getAllObjectives(world);
  const selected = objs.find((o) => o.id === selectedMapObjectiveId) || objs[0];
  if (selected) selectedMapObjectiveId = selected.id;

  const ns = 'http://www.w3.org/2000/svg';
  islandMapSvg.innerHTML = '';

  const mk = (tag, attrs = {}) => {
    const el = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    return el;
  };

  // Celestial Star-Chart Backdrop & Compass Rings
  islandMapSvg.appendChild(mk('rect', { x: -122, y: -122, width: 244, height: 244, fill: '#081226' }));
  islandMapSvg.appendChild(mk('circle', { cx: 0, cy: 0, r: 112, fill: '#0f2744', stroke: 'rgba(100, 240, 255, 0.22)', 'stroke-width': 0.9 }));
  islandMapSvg.appendChild(mk('circle', { cx: 0, cy: 0, r: 82, fill: 'none', stroke: 'rgba(240, 207, 123, 0.14)', 'stroke-width': 0.7, 'stroke-dasharray': '2 3' }));
  islandMapSvg.appendChild(mk('line', { x1: -116, y1: 0, x2: 116, y2: 0, stroke: 'rgba(240, 207, 123, 0.1)', 'stroke-width': 0.7 }));
  islandMapSvg.appendChild(mk('line', { x1: 0, y1: -116, x2: 0, y2: 116, stroke: 'rgba(240, 207, 123, 0.1)', 'stroke-width': 0.7 }));

  // Organic Island Shoreline Silhouette
  const pts = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const wobble = 1 + Math.sin(a * 3 + 0.4) * 0.06 + Math.cos(a * 5 - 0.8) * 0.04;
    const rad = ISLAND_RADIUS * 0.96 * wobble;
    pts.push(`${(Math.cos(a) * rad).toFixed(1)},${(Math.sin(a) * rad).toFixed(1)}`);
  }
  islandMapSvg.appendChild(mk('polygon', {
    points: pts.join(' '),
    fill: '#183834',
    stroke: '#f0cf7b',
    'stroke-width': 1.3,
  }));

  // Biome tints + labels
  for (const b of BIOMES) {
    islandMapSvg.appendChild(mk('circle', {
      cx: b.centerX,
      cy: b.centerZ,
      r: b.radius * 0.70,
      fill: b.leafColor,
      opacity: 0.13,
    }));
    const lbl = mk('text', {
      x: b.centerX,
      y: b.centerZ + 2,
      'text-anchor': 'middle',
      fill: 'rgba(246, 244, 236, 0.58)',
      'font-size': 5.3,
      'font-family': "'Cinzel', Georgia, serif",
      'letter-spacing': 0.5,
    });
    lbl.textContent = b.name;
    islandMapSvg.appendChild(lbl);
  }

  // Draw Architectural Alley Townhouses, Secret Tunnels & Ruin Labyrinth Walls directly on the map!
  if (world.alleyDistricts) {
    for (const th of world.alleyDistricts.townhouses) {
      islandMapSvg.appendChild(mk('rect', {
        x: (th.x - th.w * 0.5).toFixed(1),
        y: (th.z - th.d * 0.5).toFixed(1),
        width: th.w.toFixed(1),
        height: th.d.toFixed(1),
        fill: '#2b4d82',
        stroke: '#f0cf7b',
        'stroke-width': 0.45,
        opacity: 0.9,
      }));
    }
    for (const tun of world.alleyDistricts.secretTunnels) {
      const deg = (-(tun.rotY || 0) * 180) / Math.PI;
      islandMapSvg.appendChild(mk('rect', {
        x: (-tun.width * 0.5).toFixed(1),
        y: (-tun.length * 0.5).toFixed(1),
        width: tun.width.toFixed(1),
        height: tun.length.toFixed(1),
        transform: `translate(${tun.x.toFixed(1)}, ${tun.z.toFixed(1)}) rotate(${deg.toFixed(1)})`,
        fill: 'rgba(100, 240, 255, 0.22)',
        stroke: '#64f0ff',
        'stroke-width': 0.65,
        'stroke-dasharray': '1.6 1.2',
      }));
    }
    for (const rw of world.alleyDistricts.ruinWalls) {
      const deg = (-(rw.rotY || 0) * 180) / Math.PI;
      islandMapSvg.appendChild(mk('rect', {
        x: (-rw.w * 0.5).toFixed(1),
        y: (-rw.d * 0.5).toFixed(1),
        width: rw.w.toFixed(1),
        height: rw.d.toFixed(1),
        transform: `translate(${rw.x.toFixed(1)}, ${rw.z.toFixed(1)}) rotate(${deg.toFixed(1)})`,
        fill: '#a6b5bd',
        opacity: 0.72,
      }));
    }
  }

  // Sunlit Cobblestone & Alley Trails
  for (const tr of TRAILS) {
    const d = tr.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.z}`).join(' ');
    islandMapSvg.appendChild(mk('path', {
      d,
      fill: 'none',
      stroke: 'rgba(240, 207, 123, 0.36)',
      'stroke-width': 1.9,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'stroke-dasharray': '3 2.4',
    }));
  }

  // Guiding Wind line from player to tracked target
  const tracked = getGuidingWindTarget(world);
  if (tracked) {
    islandMapSvg.appendChild(mk('line', {
      x1: world.player.x,
      y1: world.player.z,
      x2: tracked.x,
      y2: tracked.z,
      stroke: '#64f0ff',
      'stroke-width': 1.2,
      'stroke-dasharray': '3 3',
      opacity: 0.85,
    }));
  }

  // Objective diamond pins
  const kindColors = {
    secret: '#ffe59e',
    shrine: '#64f0ff',
    bamboo: '#5ce884',
    onsen: '#f8b4d4',
  };

  for (const obj of objs) {
    const g = mk('g', { cursor: 'pointer' });
    const isSel = selected && selected.id === obj.id;
    const isTracked = world.trackedTargetId === obj.id;
    const col = kindColors[obj.kind] || '#f6f4ec';

    if (isSel || isTracked) {
      g.appendChild(mk('circle', {
        cx: obj.x,
        cy: obj.z,
        r: isSel ? 9.2 : 7.4,
        fill: 'none',
        stroke: isSel ? '#ffe59e' : '#64f0ff',
        'stroke-width': isSel ? 1.4 : 1.0,
        opacity: 0.92,
      }));
    }

    const r = obj.kind === 'secret' ? 4.8 : 5.3;
    g.appendChild(mk('polygon', {
      points: `${obj.x},${obj.z - r} ${obj.x + r},${obj.z} ${obj.x},${obj.z + r} ${obj.x - r},${obj.z}`,
      fill: obj.completed ? '#0d1a30' : col,
      stroke: obj.completed ? col : '#081226',
      'stroke-width': 1.3,
    }));

    if (obj.completed) {
      g.appendChild(mk('path', {
        d: `M${obj.x - 2.0},${obj.z} L${obj.x - 0.4},${obj.z + 1.7} L${obj.x + 2.3},${obj.z - 1.8}`,
        fill: 'none',
        stroke: col,
        'stroke-width': 1.3,
        'stroke-linecap': 'round',
      }));
    }

    g.addEventListener('click', () => {
      selectedMapObjectiveId = obj.id;
      renderIslandMap();
    });
    islandMapSvg.appendChild(g);
  }

  // Live Traveler Marker
  const px = world.player.x;
  const pz = world.player.z;
  const rotDeg = (Math.atan2(world.player.faceX, -world.player.faceZ) * 180) / Math.PI;
  const playerG = mk('g', { transform: `translate(${px.toFixed(1)}, ${pz.toFixed(1)}) rotate(${rotDeg.toFixed(1)})` });
  playerG.appendChild(mk('path', {
    d: 'M0,-8 L5.4,5.6 L0,2.4 L-5.4,5.6 Z',
    fill: '#ffffff',
    stroke: '#e04f46',
    'stroke-width': 1.4,
  }));
  islandMapSvg.appendChild(playerG);

  // Update sidebar detail
  if (selected) {
    const kindLabels = {
      secret: 'Secret Nook / Alley Relic',
      shrine: 'Space Anchor',
      bamboo: 'Aether Wind Chime',
      onsen: 'Fairy Spring',
    };
    const dist = Math.round(Math.hypot(selected.x - world.player.x, selected.z - world.player.z));
    mapDetailKind.textContent = kindLabels[selected.kind] || selected.kind;
    mapDetailName.textContent = selected.name;
    const hintSuffix = selected.hint ? ` — ${selected.hint}` : '';
    mapDetailStatus.textContent = `${selected.completed ? 'Discovered' : 'Undiscovered'} · ${dist}m${hintSuffix}`;
    mapTravelBtn.classList.toggle('hidden', !selected.fastTravelReady);
  }
}

function updateHud(force = false) {
  const now = performance.now();
  if (!force && now - lastHudPush < 55) return;
  lastHudPush = now;

  const p = world.player;
  const biome = getActiveBiome(world);
  hudRegion.textContent = biome.name;
  hudRegionJp.textContent = biome.jp;

  const totals = getDiscoveryTotals(world);
  hudDiscoverTotal.textContent = `${totals.found} / ${totals.total}`;
  hudDiscoverSub.textContent = `Secrets ${world.secretsFound}/${world.secrets.length} · Anchors ${world.shrinesHonored}/${world.shrines.length}`;

  btnSense.classList.toggle('pulsing', world.sensePulseTimer > 0);

  // Zelda BotW Circular Stamina Wheel
  const stamFrac = Math.max(0, Math.min(1, (p.stamina ?? 100) / (p.maxStamina || 100)));
  const showStamina = p.gliding || p.sprinting || p.staminaExhausted || stamFrac < 0.99;
  staminaWheel.classList.toggle('visible', showStamina);
  staminaArc.style.strokeDashoffset = (STAMINA_CIRCUMFERENCE * (1 - stamFrac)).toFixed(2);
  staminaArc.setAttribute('stroke', p.staminaExhausted ? '#ff6b6b' : (p.gliding ? '#64f0ff' : '#5ce884'));

  // Guiding Wind bearing arrow relative to current camera forward
  const target = getGuidingWindTarget(world);
  if (target) {
    const dist = Math.hypot(target.x - p.x, target.z - p.z);
    windTargetName.textContent = target.name;
    windTargetDist.textContent = `${Math.round(dist)}m`;
    const camYaw = renderer3d.getCameraYaw();
    const rel = camYaw - world.windAngle;
    windCompass.style.transform = `rotate(${(rel * 180) / Math.PI}deg)`;
  } else {
    windTargetName.textContent = 'All Secrets Found';
    windTargetDist.textContent = '100%';
  }

  hudLegendLine.textContent =
    `Secrets ${world.secretsFound}/${world.secrets.length} · ` +
    `Anchors ${world.shrinesHonored}/${world.shrines.length} · ` +
    `Chimes ${world.bambooSliced}/${world.bambooStrikes.length} · ` +
    `Springs ${world.springsVisited}/${world.hotSprings.length}`;

  if (world.nearbyPrompt) {
    interactKey.textContent = world.nearbyPrompt.action;
    interactLabel.textContent = world.nearbyPrompt.label;
    interactPrompt.classList.add('show');
  } else {
    interactPrompt.classList.remove('show');
  }
}

function showCompleteModal() {
  statSecrets.textContent = `${world.secretsFound} / ${world.secrets.length}`;
  statShrines.textContent = `${world.shrinesHonored} / ${world.shrines.length}`;
  statBamboo.textContent = `${world.bambooSliced} / ${world.bambooStrikes.length}`;
  statSprings.textContent = `${world.springsVisited} / ${world.hotSprings.length}`;
  setState('gameover');
}

function processWorldEvents() {
  for (const ev of world.events) {
    switch (ev.type) {
      case 'jump': sound.jump(); break;
      case 'glide_open': sound.glideOpen(); break;
      case 'land': sound.land(); break;
      case 'wind_gust': sound.windGust(); break;
      case 'astral_sense':
        sound.astralBurst();
        showBanner(
          'ASTRAL SENSE',
          ev.nearestSecret ? 'Hidden Nook Resonance' : 'All Nooks Found',
          ev.nearestSecret ? `${ev.nearestSecret.jp} · ${ev.distance}m away` : 'The island has no secrets left',
        );
        break;
      case 'secret_found':
        sound.shrineHonored();
        saveProgress();
        showBanner(
          ev.secret.jp,
          ev.secret.name,
          `${world.secretsFound}/${world.secrets.length} Hidden Nooks Discovered`,
        );
        break;
      case 'fox_bark':
        sound.foxBark();
        showBanner('ALLEY GUIDE', 'Spirit Fox', 'Follow it through the lanes');
        break;
      case 'biome_enter':
        showBanner(ev.biome.jp, ev.biome.name, ev.biome.subtitle || '');
        break;
      case 'shrine_honored':
        sound.shrineHonored();
        saveProgress();
        showBanner('SPACE ANCHOR ATTUNED', ev.shrine.name, `${world.shrinesHonored}/${world.shrines.length} Anchors`);
        break;
      case 'bamboo_sliced':
        sound.bambooSlice();
        saveProgress();
        showBanner('WIND CHIME HARMONIZED', ev.stand.name, 'Updraft Awakened — Hold Space to Glide!');
        break;
      case 'onsen_rest':
        sound.onsenRest();
        saveProgress();
        showBanner('FAIRY SPRING', ev.spring.name, 'Peaceful Rest & Stamina Restored');
        break;
      case 'fast_travel':
        sound.fastTravel();
        renderer3d.snapCamera(world);
        showBanner('ASTRAL WARP', ev.target.name, '');
        break;
      case 'atmosphere_change':
        saveProgress();
        showBanner(ev.atmosphere.jp, ev.atmosphere.name, '');
        break;
      case 'victory':
        sound.victory();
        saveProgress();
        if (!victoryAcknowledged) {
          victoryAcknowledged = true;
          showCompleteModal();
        }
        break;
      default:
        break;
    }
  }
}

// Wire Title & HUD Buttons (always blur to avoid hijacking Space/Enter)
startBtn.addEventListener('click', () => {
  startBtn.blur();
  startNewOrContinue({ loadSave: false });
});

continueBtn.addEventListener('click', () => {
  continueBtn.blur();
  startNewOrContinue({ loadSave: true });
});

btnWind.addEventListener('click', () => {
  btnWind.blur();
  summonGuidingWind(world);
  sound.windGust();
});

btnSense.addEventListener('click', () => {
  btnSense.blur();
  if (gameState !== 'playing') return;
  if (triggerAstralBurst(world)) {
    processWorldEvents();
    updateHud(true);
  }
});

btnMap.addEventListener('click', () => { btnMap.blur(); if (mapOpen) closeMap(); else openMap(); });
btnMute.addEventListener('click', () => {
  btnMute.blur();
  const m = sound.toggleMute();
  btnMute.style.opacity = m ? '0.5' : '1';
});
btnPause.addEventListener('click', () => { btnPause.blur(); setState(gameState === 'paused' ? 'playing' : 'paused'); });

closeMapBtn.addEventListener('click', () => { closeMapBtn.blur(); closeMap(); });
mapTrackBtn.addEventListener('click', () => {
  mapTrackBtn.blur();
  if (selectedMapObjectiveId) {
    setTrackedObjective(world, selectedMapObjectiveId);
    closeMap();
    summonGuidingWind(world);
    sound.windGust();
    updateHud(true);
  }
});
mapTravelBtn.addEventListener('click', () => {
  mapTravelBtn.blur();
  if (selectedMapObjectiveId && fastTravelToObjective(world, selectedMapObjectiveId)) {
    closeMap();
    processWorldEvents();
    updateHud(true);
  }
});

resumeBtn.addEventListener('click', () => { resumeBtn.blur(); setState('playing'); });
pauseCamBtn.addEventListener('click', () => { pauseCamBtn.blur(); renderer3d.toggleCameraMode(); });
pauseMapBtn.addEventListener('click', () => { pauseMapBtn.blur(); openMap(); });
pauseRestartBtn.addEventListener('click', () => {
  pauseRestartBtn.blur();
  resetWorld({ loadSave: false });
  setState('playing');
  summonGuidingWind(world);
});

continueExploreBtn.addEventListener('click', () => {
  continueExploreBtn.blur();
  setState('playing');
});
playAgainBtn.addEventListener('click', () => {
  playAgainBtn.blur();
  resetWorld({ loadSave: false });
  setState('playing');
  summonGuidingWind(world);
  sound.windGust();
});

const initialSave = loadSavedData();
if (hasProgressInSave(initialSave)) {
  continueBtn.classList.remove('hidden');
  if (autoStart) {
    applyOpenWorldSave(world, initialSave);
    victoryAcknowledged = world.victory;
    selectedMapObjectiveId = world.trackedTargetId;
  }
}

const unlockOnce = () => { sound.unlock(); };
window.addEventListener('pointerdown', unlockOnce, { once: true });
window.addEventListener('keydown', unlockOnce, { once: true });

initInput();
bindCanvasPointer(canvas, { isPlaying: () => gameState === 'playing' });
bindTouchPad(document.getElementById('pad'));

window.addEventListener('resize', () => {
  renderer3d.resize();
});

function tick(nowMs) {
  const dt = Math.min(0.05, Math.max(0.001, (nowMs - lastFrameMs) / 1000));
  lastFrameMs = nowMs;

  const inp = readInput();

  if (inp.mutePressed) {
    const m = sound.toggleMute();
    btnMute.style.opacity = m ? '0.5' : '1';
  }

  if (gameState === 'title') {
    if (inp.confirmPressed) {
      startNewOrContinue({ loadSave: false });
    }
  } else if (gameState === 'playing') {
    if (inp.mapPressed) {
      openMap();
    } else if (inp.pausePressed) {
      setState('paused');
    } else if (inp.restartPressed) {
      resetWorld({ loadSave: false });
      summonGuidingWind(world);
      sound.windGust();
    } else {
      if (inp.atmoPressed) {
        cycleAtmosphere(world);
      }
      if (inp.camTogglePressed) {
        renderer3d.toggleCameraMode();
      }
      if (inp.camResetPressed) {
        renderer3d.resetCameraBehind(world.player.yaw);
      }
      if (inp.camOrbitKey !== 0) {
        renderer3d.orbitYaw(inp.camOrbitKey * 2.1 * dt);
      }
      if (inp.pointerOrbitDeltaX !== 0) {
        renderer3d.orbitYaw(-inp.pointerOrbitDeltaX * 0.0055);
      }

      stepOpenWorld(world, {
        ...inp,
        cameraYaw: renderer3d.getCameraYaw(),
      }, dt);

      const stepIdx = Math.floor(world.player.stepDist / 2.2);
      if (stepIdx > lastStepIndex && world.player.grounded) {
        lastStepIndex = stepIdx;
        sound.step(world.player.sprinting);
      }

      processWorldEvents();
    }
  } else if (gameState === 'paused') {
    if (inp.mapPressed) {
      if (mapOpen) closeMap(); else openMap();
    } else if (inp.pausePressed) {
      if (mapOpen) closeMap(); else setState('playing');
    }
  } else if (gameState === 'gameover') {
    if (inp.confirmPressed || inp.restartPressed) {
      resetWorld({ loadSave: false });
      setState('playing');
      summonGuidingWind(world);
    }
  }

  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) {
      regionBanner.classList.remove('show');
    }
  }

  renderer3d.render(world, gameState, dt);
  if (gameState === 'playing') {
    updateHud(false);
  }

  renderer3d.scheduleNextFrame(tick);
}

window.__game = {
  get world() { return world; },
  get state() { return gameState; },
  get atmosphere() { return getActiveAtmosphere(world); },
  get heroAnim() { return renderer3d.getHeroAnimState(); },
  start: () => startNewOrContinue({ loadSave: false }),
  teleport: (x, z, yaw = null) => {
    world.player.x = x;
    world.player.z = z;
    world.player.y = terrainHeightAt(x, z);
    world.player.vx = 0;
    world.player.vz = 0;
    if (yaw !== null) {
      world.player.yaw = yaw;
      world.player.faceX = Math.sin(yaw);
      world.player.faceZ = Math.cos(yaw);
      renderer3d.resetCameraBehind(yaw);
    }
    renderer3d.snapCamera(world);
    updateHud(true);
  },
  setGlideDemo: () => {
    world.player.y = terrainHeightAt(world.player.x, world.player.z) + 5.8;
    world.player.vy = -1.6;
    world.player.grounded = false;
    world.player.gliding = true;
    world.player.stamina = 74;
    updateHud(true);
  },
  triggerSense: () => {
    world.senseCooldown = 0;
    const fired = triggerAstralBurst(world);
    if (fired) processWorldEvents();
    updateHud(true);
    return fired;
  },
  summonWind: () => { summonGuidingWind(world); updateHud(true); },
  cycleAtmo: () => { cycleAtmosphere(world); processWorldEvents(); updateHud(true); },
  setAtmo: (idx) => {
    world.atmosphereIndex = ((idx % ATMOSPHERES.length) + ATMOSPHERES.length) % ATMOSPHERES.length;
    updateHud(true);
  },
  openMap,
  closeMap,
};

setState(gameState);
renderer3d.resize();
renderer3d.snapCamera(world);
updateHud(true);
renderer3d.scheduleNextFrame(tick);
