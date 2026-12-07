// Realmwalker: a 2.5D platformer through six original realms, from a sunny meadow to the
// Clockwork Gate. One continuous world: no teleports, no doors. The hero is the only thing
// carried over from Tidewake.
import * as THREE from 'three';
import { buildLevel, updateMovers, zoneAt, lookAt, FORMS, GEMS, LANTERNS, SPAWN, VOID_Y, GATE } from './level.js';
import { makeBody, step } from './physics.js';
import { readInput, consumeJump } from './input.js';
import { U } from './gfx/sea.js';
import { buildWorld } from './gfx/world.js';
import { buildHero, LOOKS } from './gfx/hero.js';
import { buildPost } from './gfx/post.js';

const $ = (id) => document.getElementById(id);
const touch = matchMedia('(pointer:coarse)').matches;

// ---- save ----------------------------------------------------------------------
const KEY = 'hello_world.realm';
const EMPTY = { lantern: 0, gems: [], time: 0, done: false, best: null, mc: 'classic' };
const save = { ...structuredClone(EMPTY) };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* private mode */ }
try { const old = JSON.parse(localStorage.getItem('hello_world.tide') || '{}'); if (old.mc && !localStorage.getItem(KEY)) save.mc = old.mc; } catch { /* keep default */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode */ } };
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') store(); });
addEventListener('pagehide', store);

// ---- renderer, scene, camera ---------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1;
renderer.domElement.tabIndex = -1;
renderer.domElement.style.outline = 'none';
$('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 2000);
const level = buildLevel();
const world = buildWorld(scene, renderer, level);
const hero = await buildHero(scene, save.mc || 'classic');
const post = buildPost(renderer, scene, camera);

const fitCamera = () => {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  post.resize(w, h);
  camera.aspect = w / h;
  camera.fov = w < h ? 62 : 48;
  camera.updateProjectionMatrix();
};
addEventListener('resize', fitCamera);
fitCamera();

// ---- state ---------------------------------------------------------------------
const spawnAt = (i) => (i > 0 ? { x: LANTERNS[i][0], y: LANTERNS[i][1] } : SPAWN);
const atParam = new URLSearchParams(location.search).get('at');
const startPos = atParam && /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(atParam)
  ? (() => { const [x, y] = atParam.split(',').map(Number); return { x, y }; })()
  : spawnAt(save.lantern);
let body = makeBody(startPos.x, startPos.y);
const taken = world.gems.taken;
for (const i of save.gems) taken.add(i);
world.lanterns.forEach((l, i) => { l.on = i <= save.lantern; l.open = l.on ? 1 : 0; });
let t = 0, acc = 0, last = performance.now(), zone = null, ending = 0, finished = false;
let flash = 0, morph = 0;
hero.setLook(lookAt(body.x));
const camPos = new THREE.Vector3(body.x, body.y + 2.8, 18), look = new THREE.Vector3(body.x, body.y, 0);
const camGoal = new THREE.Vector3(), lookGoal = new THREE.Vector3();
camera.position.copy(camPos);

// ---- HUD -----------------------------------------------------------------------
const fmtTime = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const updateFormBadge = (name) => {
  const L = LOOKS[name] || LOOKS.meadow;
  $('formName').textContent = L.name;
  const hex = `#${L.aura.toString(16).padStart(6, '0')}`;
  $('formOrb').style.background = hex;
  $('formOrb').style.boxShadow = `0 0 10px ${hex}`;
};
updateFormBadge(hero.look);

let hudTimer = 0, hintTimer = 0;
function banner(z) {
  $('zone').textContent = z.name; $('zonesub').textContent = z.sub;
  $('zone').classList.add('on'); $('zonesub').classList.add('on');
  clearTimeout(hudTimer);
  hudTimer = setTimeout(() => { $('zone').classList.remove('on'); $('zonesub').classList.remove('on'); }, 3800);
}
function hint(text, ms = 3200) {
  $('hint').textContent = text; $('hint').classList.add('on');
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => { $('hint').classList.remove('on'); }, ms);
}
function hud() {
  $('gems').textContent = `${taken.size} / ${GEMS.length}`;
  $('clock').textContent = fmtTime(save.time);
  $('best').textContent = save.best != null ? `· Best ${fmtTime(save.best)}` : '';
}

const HINTS = [
  [36, 'The ponds are deep. Jump them.'],
  [106, 'The round critter is soft. Land on it and it throws you up.'],
  [196, 'Wait for the airship, then ride it across.'],
  [300, 'Spikes send you back to the last lantern. The chandelier swings over them.'],
  [440, 'The glowing caps bounce. Use your air jump at the top.'],
  [566, touch ? 'Step into the rising wind.' : 'Step into the rising wind and let it carry you.'],
  [596, touch ? 'Hold ⤒ while falling to glide.' : 'Hold Jump while falling to glide.'],
  [714, 'The gears rise and sink. Time is light here: you jump higher.'],
];
const FORM_HINT = {
  meadow: 'Wayfarer: jump twice before you land.',
  crystal: 'Crystalbearer: you can jump three times before you land.',
  keep: 'Moonhunter: the night is sharp. Mind the spikes.',
  hollow: 'Lanternkin: the Deep is dark, but the caps glow.',
  silk: touch ? 'Silkwing: hold ⤒ while falling to glide.' : 'Silkwing: hold Jump while falling to glide.',
  time: 'Timeweaver: time is light here. Every jump goes higher.',
};
const hintsShown = new Set();
for (const [x] of HINTS) if (x < body.x) hintsShown.add(x);

function finish() {
  if (ending) return;
  ending = 0.001;
  save.done = true;
  save.best = save.best == null ? save.time : Math.min(save.best, save.time);
  store();
  $('endstats').textContent = `${taken.size} of ${GEMS.length} motes · ${fmtTime(save.time)} · Best ${fmtTime(save.best)}`;
}

const endDialog = $('end');
const resetDialog = $('confirmReset');
function showEnd(open) {
  if (open && !endDialog.open) endDialog.showModal();
  else if (!open && endDialog.open) endDialog.close();
}

function startOver() {
  Object.assign(save, structuredClone(EMPTY), { best: save.best, mc: save.mc || 'classic' });
  store();
  taken.clear();
  world.lanterns.forEach((l, i) => { l.on = i === 0; });
  body = makeBody(SPAWN.x, SPAWN.y);
  ending = 0; finished = false; flash = 0; morph = 0;
  hero.setLook('meadow');
  updateFormBadge('meadow');
  hintsShown.clear();
  clearTimeout(hintTimer);
  $('hint').classList.remove('on');
  world.snap();
  camPos.set(body.x, body.y + 2.8, 18); look.set(body.x, body.y, 0);
  showEnd(false);
  renderer.domElement.focus();
  zone = null;
}
endDialog.addEventListener('close', () => {
  const val = endDialog.returnValue;
  endDialog.returnValue = '';
  if (val === 'again') startOver();
});
resetDialog.addEventListener('close', () => {
  const val = resetDialog.returnValue;
  resetDialog.returnValue = '';
  if (val === 'confirm') startOver();
  else renderer.domElement.focus();
});
const updateMcButton = () => {
  $('mcToggle').textContent = hero.style === 'classic' ? 'MC: Classic' : 'MC: Nomad';
};
updateMcButton();
const toggleMc = () => {
  const next = hero.style === 'classic' ? 'nomad' : 'classic';
  hero.setStyle(next);
  save.mc = next;
  store();
  updateMcButton();
  world.burst(body.x, body.y + 1, LOOKS[hero.look].aura, 32);
  renderer.domElement.focus();
};
$('mcToggle').onclick = toggleMc;
addEventListener('keydown', (e) => {
  if (e.code === 'KeyC' && !e.repeat && !resetDialog.open && !endDialog.open) toggleMc();
});
$('reset').onclick = () => { if (!resetDialog.open) resetDialog.showModal(); };

function respawn() {
  const at = spawnAt(save.lantern);
  body = makeBody(at.x, at.y);
  flash = 0.45;
  world.burst(at.x, at.y + 1, LOOKS[hero.look].aura, 40);
  hint('The lantern catches you. Try again.', 2200);
}

// ---- loop ----------------------------------------------------------------------
const DT = 1 / 120;
let wasResetOpen = false;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  const inp = readInput();
  const paused = resetDialog.open || endDialog.open;
  if (paused || ending || morph > 0) { consumeJump(); for (const k of ['left', 'right', 'down', 'jump', 'jumpPressed']) inp[k] = false; }
  if (inp.menuPressed && !ending && !paused && !wasResetOpen) $('reset').click();
  wasResetOpen = resetDialog.open;
  if (resetDialog.open) {
    acc = 0;
    hud();
    post.composer.render();
    requestAnimationFrame(frame);
    return;
  }

  acc += dt;
  let hurt = false;
  while (acc >= DT) {
    acc -= DT;
    t += DT;
    updateMovers(level, t);
    step(body, inp, DT, level);
    if (inp.jumpPressed) { consumeJump(); inp.jumpPressed = false; }
    if (body.events.includes('hurt')) hurt = true;
    for (const e of body.events) {
      if (e === 'airjump') world.sparkle(body.x, body.y + 0.2, 8, LOOKS[hero.look].aura);
      if (e === 'bounce') world.burst(body.x, body.y, LOOKS[hero.look].aura, 16);
    }
    if (ending) { body.vy = Math.max(body.vy, 3); body.vx *= 0.95; }
  }
  if (!ending) save.time += dt;

  // Motes, lanterns, the Gate.
  const cx = body.x, cy = body.y + 0.75;
  GEMS.forEach(([x, y], i) => {
    if (taken.has(i) || Math.abs(x - cx) > 0.9 || Math.abs(y - cy) > 1.1) return;
    taken.add(i); world.gems.pop.set(i, 0);
    save.gems = [...taken]; store();
    world.sparkle(x, y, 18);
  });
  LANTERNS.forEach(([x, y], i) => {
    if (i <= save.lantern || Math.abs(x - cx) > 1.4 || Math.abs(y - body.y) > 1.6) return;
    save.lantern = i; store();
    world.lanterns[i].on = true;
    world.sparkle(x + 0.6, y + 1.8, 24, 0xffc060);
    hint('The lantern remembers you. You will wake here.', 2400);
  });
  if (!finished && Math.abs(cx - GATE.x) < 2.5 && Math.abs(body.y - GATE.y) < 4) { finished = true; finish(); }

  if (!ending && (hurt || body.y < VOID_Y)) respawn();

  // Crossing into another realm plays the transformation.
  const f = lookAt(body.x);
  if (f !== hero.look && morph <= 0) {
    morph = 1.1;
    hero.morph(f);
    updateFormBadge(f);
    world.burst(body.x, body.y + 1, LOOKS[f].aura, 70);
    hint(FORM_HINT[f], 5200);
  }
  if (morph > 0) { morph -= dt; body.vx *= Math.exp(-dt * 10); }
  if (ending) {
    ending += dt;
    if (ending > 2.6 && !endDialog.open) showEnd(true);
    if (Math.random() < dt * 20) world.sparkle(GATE.x + (Math.random() - 0.5) * 6, GATE.y + 2 + Math.random() * 4, 2, 0x8ef8ff);
  }

  const z = zoneAt(body.x);
  if (z !== zone) { zone = z; banner(z); }
  for (const [x, text] of HINTS) if (body.x > x && !hintsShown.has(x)) { hintsShown.add(x); hint(text, 5200); }

  // Camera: lead in the facing direction; in the Hushed Deep stay under the cavern roof.
  const lead = body.facing * 2.2 + body.vx * 0.18;
  // A little above the hero, looking down, so the walkable tops read clearly.
  let camY = body.y + 4.6;
  if (body.x > 414 && body.x < 566) camY = Math.min(camY, 40);
  const follow = 3.2 + Math.min(6, Math.abs(body.vy) * 0.25);
  camGoal.set(body.x + lead, camY, 18);
  lookGoal.set(body.x + lead * 0.8, body.y + 1.4, 0);
  camPos.lerp(camGoal, 1 - Math.exp(-dt * follow));
  look.lerp(lookGoal, 1 - Math.exp(-dt * (follow + 0.8)));
  camera.position.copy(camPos);
  camera.lookAt(look);

  U.uTime.value = t;
  hero.update(body, t, dt);
  world.update(t, dt, camera, body);

  post.wobble.uniforms.uTime.value = t;
  post.wobble.uniforms.uGrade.value.copy(world.grade);
  flash = Math.max(0, flash - dt * 0.9);
  const endFlash = ending ? Math.max(0, Math.sin(Math.min(ending, 2.6) / 2.6 * Math.PI)) * 0.8 : 0;
  post.wobble.uniforms.uFlash.value = Math.max(endFlash, Math.min(1, flash));
  post.bloom.strength = 0.34 + world.bloom;
  hud();
  post.composer.render();
  requestAnimationFrame(frame);
}

if (!save.lantern && !save.gems.length) hint(touch ? 'Walk right. Six realms lie ahead.' : '← → / A D move · Space jump · press Space again in the air · S + Space drop · C hero style · R restart', 7000);
else if (hero.look !== 'meadow') hint(FORM_HINT[hero.look], 6000);
const loader = $('loading');
loader.classList.add('out');
setTimeout(() => loader.remove(), 700);
requestAnimationFrame(frame);

// Debug handle for the console and automated checks.
window.__realm = { get body() { return body; }, level, save, camera, scene, hero, world, FORMS, teleport(x, y) { body = makeBody(x, y); camPos.set(x, y + 2.8, 18); look.set(x, y, 0); world.snap(); } };
