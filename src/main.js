// Realmwalker: City of Tides — 2D Sidescrolling Main Entry Point.
// Connects pure simulation modules (weather, pedestrians, wildlife, player physics, exploration)
// with the layered 2D Canvas renderer, Web Audio soundscape, and Game Shell HUD.

import { DISTRICTS, WORLD_WIDTH, KEEPSAKES, PHOTO_SUBJECTS, districtAtX } from './data/world_data.js';
import {
  WEATHER_META, createWeatherState, setWeatherState, cycleWeatherState, stepWeather, getClockInfo,
} from './sim/weather.js';
import { createPedestrians, stepPedestrians } from './sim/pedestrians.js';
import { createWildlife, stepWildlife, petAlleyCat } from './sim/wildlife.js';
import { createPlayer, stepPlayer } from './sim/player.js';
import { createTrailSystem, stepTrailSystem } from './sim/trails.js';
import {
  SAVE_KEY, createFreshSave, deserializeSave, findNearestInteractable, evaluatePhoto, formatPlaytime,
} from './sim/exploration.js';
import { readInput, clearInputState, bindTouchPad } from './input.js';
import { createAudio } from './audio/sound.js';
import { createRenderer } from './gfx/renderer.js';
import { createHudController } from './ui/hud.js';

const $ = (id) => document.getElementById(id);

function loadSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { save: createFreshSave(), hasExisting: false };
    return { save: deserializeSave(JSON.parse(raw)), hasExisting: true };
  } catch {
    return { save: createFreshSave(), hasExisting: false };
  }
}

let { save, hasExisting } = loadSave();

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
const renderer = createRenderer(canvas, isSoftwareRenderer);
const audio = createAudio();
bindTouchPad();
window.addEventListener('resize', () => renderer.resize());

// Live simulation state
let mode = 'title'; // 'title' | 'playing'
let player = createPlayer(save.x, save.facing);
player.bikeActive = Boolean(save.bikeActive);
const weather = createWeatherState(save.weather || 'monsoon');
weather.autoCycle = save.autoWeather !== false;
const pedestrians = createPedestrians();
const wildlife = createWildlife();
const trails = createTrailSystem();

let activeDistrict = districtAtX(player.x);
let currentInteractable = null;
let camX = Math.max(0, player.x - renderer.getSize().width * 0.45);
let titlePanX = 40;
let lastStepMark = 0;

function persistSave() {
  try {
    save.x = Math.round(player.x);
    save.facing = player.facing;
    save.weather = weather.current;
    save.autoWeather = weather.autoCycle;
    save.bikeActive = player.bikeActive;
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch { /* ignore private mode */ }
}
window.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') persistSave(); });
window.addEventListener('pagehide', persistSave);

function startGame(resetFirst = false) {
  if (resetFirst) {
    save = createFreshSave();
    player = createPlayer(save.x, save.facing);
    trails.particles.length = 0;
    trails.spawnCarry = 0;
    setWeatherState(weather, save.weather, true);
    persistSave();
  }
  mode = 'playing';
  document.body.dataset.state = 'playing';
  $('titleScreen').hidden = true;
  $('gameHud').hidden = false;
  clearInputState();
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  canvas.focus();

  const { width } = renderer.getSize();
  camX = Math.max(0, Math.min(WORLD_WIDTH - width, player.x - width * 0.44));
  hud.showToast(
    `${activeDistrict.name} · ${activeDistrict.th}`,
    'A/D Move · Space Jump · Q/R Weather · T Time · B Bike · M 9-District Map',
    4400,
  );
}

function applyWeather(nextId, immediate = false) {
  setWeatherState(weather, nextId, immediate);
  if (!save.weatherSeen.includes(nextId)) save.weatherSeen.push(nextId);
  audio.weatherShift(nextId);
  const meta = WEATHER_META[nextId];
  hud.showToast(`${meta.name} · ${meta.th}`, meta.desc, 3600);
  persistSave();
}

function applyTime(minutes) {
  save.worldMinutes = ((minutes % 1440) + 1440) % 1440;
  const c = getClockInfo(save.worldMinutes);
  audio.keepsake();
  hud.showToast(`${c.formatted} · ${c.period} (${c.periodTh})`, c.fireflyTimeFactor > 0.3 ? 'Evening fireflies are emerging across the 9 districts.' : 'Daylight shifts across streets and coastal piers.', 3200);
  persistSave();
}

const TIME_PRESETS = [480, 840, 1040, 1320]; // 08:00 Morning, 14:00 Afternoon, 17:20 Golden Hour, 22:00 Night
function cycleTimePreset() {
  const cur = save.worldMinutes % 1440;
  const next = TIME_PRESETS.find((t) => t > cur + 45) ?? TIME_PRESETS[0];
  applyTime(next);
}

function travelToDistrict(d) {
  player.x = d.x0 + 360;
  player.vx = 0;
  player.vy = 0;
  trails.particles.length = 0;
  trails.spawnCarry = 0;
  activeDistrict = d;
  if (!save.districtsVisited.includes(d.id)) save.districtsVisited.push(d.id);
  const { width } = renderer.getSize();
  camX = Math.max(0, Math.min(WORLD_WIDTH - width, player.x - width * 0.44));
  audio.keepsake();
  hud.showToast(`${d.name} · ${d.th}`, d.sub, 3400);
  persistSave();
}

function handleInteract() {
  if (!currentInteractable) return;
  const it = currentInteractable;

  if (it.type === 'keepsake') {
    if (!save.keepsakes.includes(it.id)) save.keepsakes.push(it.id);
    audio.keepsake();
    hud.showToast(`Keepsake · ${it.item.name}`, `${save.keepsakes.length} / ${KEEPSAKES.length} collected`, 3000);
    persistSave();
  } else if (it.type === 'npc') {
    if (!save.npcsMet.includes(it.id)) save.npcsMet.push(it.id);
    const d = DISTRICTS.find((x) => x.id === it.item.district);
    const text = it.item.greeting[weather.current] || it.item.greeting.sun;
    hud.openDialogue(it.item.name, `${d?.name || ''} · ${WEATHER_META[weather.current].name}`, text);
    persistSave();
  } else if (it.type === 'bench') {
    hud.openBench(it.item.name);
  } else if (it.type === 'cat') {
    petAlleyCat(it.item);
    if (!save.catsPetted.includes(it.id)) save.catsPetted.push(it.id);
    if (!save.wildlifeSeen.includes('alley_cat')) save.wildlifeSeen.push('alley_cat');
    audio.catPurr();
    hud.showToast(`Petted ${it.item.coat.name} Cat`, 'The stray alley cat purrs softly and leans against your leg.', 2600);
    persistSave();
  }
}

function handleTakePhoto() {
  const clock = getClockInfo(save.worldMinutes);
  audio.shutter();
  hud.flashCamera();
  const res = evaluatePhoto(player, save, wildlife, weather, clock);
  const extra = res.wildlifeTag ? ` · Spotted: ${res.wildlifeTag}` : '';
  if (res.ok) {
    if (!res.alreadyTaken) audio.keepsake();
    hud.showToast(
      res.alreadyTaken ? `Shot Saved · ${res.subject.name}` : `New 35mm Photo · ${res.subject.name}`,
      `${save.photos.length}/${PHOTO_SUBJECTS.length} logged · ${WEATHER_META[weather.current].short}${extra}`,
      3600,
    );
    persistSave();
  } else {
    hud.showToast(
      `35mm Snapshot · ${res.district.name}`,
      res.wildlifeTag ? `Captured ${res.wildlifeTag} in ${WEATHER_META[weather.current].name}!` : 'Move closer to a landmark centerpiece to log an album entry.',
      2800,
    );
  }
}

const hud = createHudController({
  focusCanvas: () => canvas.focus(),
  toggleMap: () => {
    if (hud.activeOverlay === 'map') hud.setOverlay(null);
    else hud.openMap(player, save, weather, getClockInfo(save.worldMinutes));
  },
  toggleJournal: () => {
    if (hud.activeOverlay === 'journal') hud.setOverlay(null);
    else hud.openJournal(save, weather, getClockInfo(save.worldMinutes));
  },
  refreshJournal: () => hud.refreshJournal(save, weather, getClockInfo(save.worldMinutes)),
  toggleCamera: () => {
    if (hud.activeOverlay === 'camera') hud.setOverlay(null);
    else hud.openCamera();
  },
  toggleBike: () => {
    player.bikeActive = !player.bikeActive;
    if (player.bikeActive) {
      player.squashX = 1.08;
      player.squashY = 0.92;
      audio.bikeBell();
    }
    hud.showToast(player.bikeActive ? 'City Bike Ready' : 'Parked City Bike', player.bikeActive ? 'Cruising smoothly across streets & boardwalks.' : 'Exploring on foot.', 2000);
    persistSave();
  },
  cycleWeather: () => {
    const next = cycleWeatherState(weather);
    applyWeather(next, false);
  },
  setWeather: (id) => applyWeather(id, false),
  cycleTime: cycleTimePreset,
  setTime: applyTime,
  openBench: (title) => hud.openBench(title),
  toggleMute: () => {
    const m = audio.toggleMute();
    hud.showToast(m ? 'Audio Muted' : 'Audio On', '', 1400);
  },
  togglePause: () => {
    if (mode === 'title') return;
    if (hud.activeOverlay) hud.setOverlay(null);
    else hud.setOverlay('pause');
  },
  interact: handleInteract,
  takePhoto: handleTakePhoto,
  travelToDistrict,
  saveNow: persistSave,
  returnToTitle: () => {
    persistSave();
    mode = 'title';
    document.body.dataset.state = 'title';
    $('titleScreen').hidden = false;
    $('gameHud').hidden = true;
    updateTitleButtons();
  },
  resetSave: () => {
    try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
    startGame(true);
  },
});

function updateTitleButtons() {
  const saved = loadSave();
  hasExisting = saved.hasExisting && saved.save.playtimeSec > 3;
  $('startPrimaryBtn').textContent = hasExisting ? `Continue Journey (${formatPlaytime(saved.save.playtimeSec)})` : 'Start Exploring';
  $('newJourneyBtn').hidden = !hasExisting;
}
updateTitleButtons();
$('startPrimaryBtn').onclick = () => startGame(false);
$('newJourneyBtn').onclick = () => startGame(true);

function getCameraHint() {
  const near = PHOTO_SUBJECTS.find((s) => Math.abs(s.x - player.x) < 260);
  if (!near) return 'Frame a district landmark, reflection puddle, or wildlife · Space to Shoot';
  const done = save.photos.includes(near.id) ? ' [Logged]' : '';
  return `In Frame: ${near.name}${done} · Press Space or Click Shutter`;
}

// Main 60fps simulation & render loop (clamped dt <= 0.05s)
let simTime = 0;
let lastNow = performance.now();
let hudAcc = 0;
let saveAcc = 0;

function scheduleNext(drawMs = 0) {
  if (isSoftwareRenderer || drawMs > 18) {
    const delay = isSoftwareRenderer ? Math.max(260, Math.min(520, Math.round(drawMs * 3))) : 32;
    window.setTimeout(() => requestAnimationFrame(tick), delay);
  } else {
    requestAnimationFrame(tick);
  }
}

function tick(now) {
  const frameStart = performance.now();
  const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
  lastNow = now;
  simTime += dt;

  const inp = readInput();
  const { width } = renderer.getSize();

  if (mode === 'title') {
    if (inp.confirmPressed) {
      startGame(false);
    } else {
      // Gentle scenic parallax pan along Soi Phloen & Harbor on title screen
      titlePanX = (titlePanX + dt * 28) % 1800;
      const clock = getClockInfo(save.worldMinutes);
      stepWeather(weather, dt, DISTRICTS[0], clock);
      stepPedestrians(pedestrians, weather, clock, dt);
      stepWildlife(wildlife, { x: -999, y: 0, vx: 0, vy: 0 }, weather, clock, dt);
      renderer.render({
        camX: titlePanX,
        player: { ...player, x: -500 },
        pedestrians,
        wildlife,
        trails: null,
        weather,
        clock,
        save,
        time: simTime,
        dt,
      });
    }
    scheduleNext(performance.now() - frameStart);
    return;
  }

  // Global hotkeys while playing
  if (inp.mutePressed) {
    const m = audio.toggleMute();
    hud.showToast(m ? 'Audio Muted' : 'Audio On', '', 1400);
  }
  if (inp.hideHudPressed && !hud.activeOverlay) hud.toggleDock();

  if (inp.pausePressed) {
    if (hud.activeOverlay) hud.setOverlay(null);
    else hud.setOverlay('pause');
  } else if (inp.mapPressed) {
    if (hud.activeOverlay === 'map') hud.setOverlay(null);
    else hud.openMap(player, save, weather, getClockInfo(save.worldMinutes));
  } else if (inp.journalPressed) {
    if (hud.activeOverlay === 'journal') hud.setOverlay(null);
    else hud.openJournal(save, weather, getClockInfo(save.worldMinutes));
  } else if (hud.activeOverlay === 'camera') {
    if (inp.cameraPressed) hud.setOverlay(null);
    else if (inp.jumpPressed || inp.actPressed) handleTakePhoto();
  } else if (!hud.activeOverlay) {
    if (inp.cameraPressed) hud.openCamera();
    else if (inp.bikePressed) {
      player.bikeActive = !player.bikeActive;
      if (player.bikeActive) {
        player.squashX = 1.08;
        player.squashY = 0.92;
        audio.bikeBell();
      }
      hud.showToast(player.bikeActive ? 'City Bike Ready' : 'Parked City Bike', '', 1600);
      persistSave();
    } else if (inp.weatherPressed) {
      const next = cycleWeatherState(weather);
      applyWeather(next, false);
    } else if (inp.timePressed) {
      cycleTimePreset();
    } else if (inp.actPressed) {
      handleInteract();
    }
  }

  const frozen = hud.activeOverlay === 'pause' || hud.activeOverlay === 'map' ||
    hud.activeOverlay === 'journal' || hud.activeOverlay === 'dialogue' || hud.activeOverlay === 'bench';

  if (!frozen) {
    save.playtimeSec += dt;
    save.worldMinutes = (save.worldMinutes + dt * 0.6) % 1440; // Gentle living day/night progression
    saveAcc += dt;
    if (saveAcc >= 10) { saveAcc = 0; persistSave(); }
  }

  const clock = getClockInfo(save.worldMinutes);

  if (!frozen && hud.activeOverlay !== 'camera') {
    stepPlayer(player, inp, dt);

    for (const ev of player.events) {
      if (ev === 'jump') audio.jump(false);
      else if (ev === 'airjump') audio.jump(true);
      else if (ev === 'land') audio.land();
    }

    if (player.stepDist - lastStepMark > (player.bikeActive ? 88 : 54)) {
      lastStepMark = player.stepDist;
      audio.step(player.bikeActive, weather.wetness > 0.55);
    }

    const nextDist = districtAtX(player.x);
    if (nextDist.id !== activeDistrict.id) {
      activeDistrict = nextDist;
      if (!save.districtsVisited.includes(nextDist.id)) save.districtsVisited.push(nextDist.id);
      hud.showToast(`${nextDist.name} · ${nextDist.th}`, nextDist.sub, 3600);
      persistSave();
    }

    // Auto-collect street-level keepsakes on walk-over
    for (const ks of KEEPSAKES) {
      if (save.keepsakes.includes(ks.id)) continue;
      const ksY = player.y; // check proximity carefully
      if (Math.abs(ks.x - player.x) < 28 && Math.abs((ks.yOffset) - (player.y - 24)) < 46) {
        save.keepsakes.push(ks.id);
        audio.keepsake();
        hud.showToast(`Keepsake · ${ks.name}`, `${save.keepsakes.length} / ${KEEPSAKES.length} collected`, 2800);
        persistSave();
      }
    }

    stepWeather(weather, dt, activeDistrict, clock);
    stepPedestrians(pedestrians, weather, clock, dt);
    stepTrailSystem(trails, player, activeDistrict, weather, clock, dt);
    const wEvents = stepWildlife(wildlife, player, weather, clock, dt);
    for (const we of wEvents) {
      if (we.type === 'gull_startle' && Math.abs(we.x - player.x) < 240) {
        audio.gullCry();
        if (!save.wildlifeSeen.includes('harbor_gull')) save.wildlifeSeen.push('harbor_gull');
      }
    }

    currentInteractable = findNearestInteractable(player, save, wildlife);
  }

  // Smooth sidescrolling camera follow with horizontal velocity look-ahead
  const targetCamX = Math.max(
    0,
    Math.min(WORLD_WIDTH - width, player.x + player.facing * 95 + player.vx * 0.22 - width * 0.5),
  );
  camX += (targetCamX - camX) * (1 - Math.exp(-6.5 * dt));

  renderer.render({
    camX,
    player,
    pedestrians,
    wildlife,
    trails,
    weather,
    clock,
    save,
    time: simTime,
    dt,
  });

  // Throttle DOM HUD updates to ~10 Hz
  hudAcc += dt;
  if (hudAcc >= 0.1) {
    hudAcc = 0;
    hud.updateHud({
      player,
      save,
      weather,
      clock,
      district: activeDistrict,
      interactable: currentInteractable,
      muted: audio.muted,
      cameraHint: hud.activeOverlay === 'camera' ? getCameraHint() : '',
    });
  }

  scheduleNext(performance.now() - frameStart);
}

// Support ?autostart=1 for automated checks
const params = new URLSearchParams(window.location.search);
if (params.get('autostart') === '1') {
  startGame(false);
} else {
  document.body.dataset.state = 'title';
}

// Verification & inspection handle (invisible to users)
window.__realm = {
  get mode() { return mode; },
  get player() { return player; },
  get weather() { return weather; },
  get clock() { return getClockInfo(save.worldMinutes); },
  get district() { return activeDistrict; },
  get pedestrians() { return pedestrians; },
  get wildlife() { return wildlife; },
  get trails() { return trails; },
  setWeather(id, immediate = true) { applyWeather(id, immediate); },
  setTime(minutes) { applyTime(minutes); },
  travelTo(districtId) {
    const d = DISTRICTS.find((x) => x.id === districtId);
    if (d) travelToDistrict(d);
  },
};

requestAnimationFrame(tick);
