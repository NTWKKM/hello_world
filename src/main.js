// Tidewake: a calm 2.5D platformer from a lighthouse bluff down to the Pearl Shrine, then up the
// Lightwell beside it into the realms above: Cloudreach, Ember Hollow, the Aurora Steppe.
// One continuous world: no teleports, no doors.
import * as THREE from 'three';
import { buildLevel, updateMovers, zoneAt, lookAt, FORMS, PEARLS, SHELLS, SPAWN, REALM_X, VOID_Y, CROWN, WELL } from './level.js';
import { makeBody, step, P } from './physics.js';
import { readInput, consumeJump } from './input.js';
import { U } from './gfx/sea.js';
import { buildEnv } from './gfx/env.js';
import { buildTerrain } from './gfx/terrain.js';
import { buildProps } from './gfx/props.js';
import { buildLife } from './gfx/life.js';
import { buildHero, LOOKS } from './gfx/hero.js';
import { buildRealms } from './gfx/realms.js';
import { buildPost } from './gfx/post.js';

const $ = (id) => document.getElementById(id);
const touch = matchMedia('(pointer:coarse)').matches;

// ---- save ----------------------------------------------------------------------
const KEY = 'hello_world.tide';
const EMPTY = { shell: 0, pearls: [], time: 0, done: false, best: null, mc: 'classic' };
const save = { ...structuredClone(EMPTY) };
try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* private mode */ }
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { /* private mode */ } };
// save.time ticks every frame but store() runs only on events: write it out when the page
// goes away too, so the clock survives closing or backgrounding the tab.
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') store(); });
addEventListener('pagehide', store);

// ---- renderer, scene, camera ---------------------------------------------------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.domElement.tabIndex = -1;                      // focusable from script only
renderer.domElement.style.outline = 'none';
$('game').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(48, innerWidth / innerHeight, 0.1, 2000);
const level = buildLevel();
const env = buildEnv(scene, renderer);
const { bedAt } = buildTerrain(scene, level);
const props = buildProps(scene, level, bedAt, env);
const life = buildLife(scene, level, env);
const realms = buildRealms(scene, level, props, env);
const hero = await buildHero(scene, save.mc || 'classic');
const post = buildPost(renderer, scene, camera);

const fitCamera = () => {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  post.resize(w, h);
  camera.aspect = w / h;
  camera.fov = w < h ? 62 : 48;                         // portrait phones see more height
  camera.updateProjectionMatrix();
};
addEventListener('resize', fitCamera);
fitCamera();

// ---- state ---------------------------------------------------------------------
const spawnAt = (i) => (i > 0 ? { x: SHELLS[i][0], y: SHELLS[i][1] } : SPAWN);
const atParam = new URLSearchParams(location.search).get('at');
const startPos = atParam && /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(atParam)
  ? (() => { const [x, y] = atParam.split(',').map(Number); return { x, y }; })()
  : spawnAt(save.shell);
let body = makeBody(startPos.x, startPos.y);
const taken = props.pearls.taken;
for (const i of save.pearls) taken.add(i);
props.shells.forEach((s, i) => { s.on = i <= save.shell; s.open = s.on ? 1 : 0; });
let t = 0, acc = 0, last = performance.now(), zone = null, ending = 0, finished = false;
// flash: a soft white-out that fades after a respawn;
// morph: seconds left of a transformation, during which the player holds still.
let flash = 0, morph = 0;
hero.setLook(lookAt(body.x));
const camPos = new THREE.Vector3(body.x, body.y + 2, 18), look = new THREE.Vector3(body.x, body.y, 0);
const camGoal = new THREE.Vector3(), lookGoal = new THREE.Vector3();
camera.position.copy(camPos);

// ---- HUD -----------------------------------------------------------------------
const fmtTime = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const updateFormBadge = (name) => {
  const L = LOOKS[name] || LOOKS.sea;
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
  $('pearls').textContent = `${taken.size} / ${PEARLS.length}`;
  $('clock').textContent = fmtTime(save.time);
  $('best').textContent = save.best != null ? `· Best ${fmtTime(save.best)}` : '';
  const dots = $('strokes').children;
  for (let i = 0; i < dots.length; i++) dots[i].classList.toggle('off', i >= body.strokes);
  $('strokes').style.opacity = body.water && !body.float ? 1 : 0;
}
for (let i = 0; i < P.strokes; i++) $('strokes').appendChild(document.createElement('i'));

const HINTS = [
  [44, touch ? 'Hop the buoys to the far pier.' : 'Hop the buoys to the far pier. Down + Jump drops through planks.'],
  [97, 'Dive in. Under water, Jump swims: three strokes, refilled when you touch ground.'],
  [140, 'Ride the bubble vent up and over the pillar.'],
  [164, touch ? 'Gullhorn Isle blocks the surface. Hold ▼ to dive into its sea cave.' : 'Gullhorn Isle blocks the surface. Hold S / Down to dive into its sea cave.'],
  [262, 'The turtle swims the wreck\'s stern. Hop on.'],
  [338, 'The jellyfish are gentle. Bounce from bell to bell.'],
  [404, 'Past the shrine, light rises out of the sea. Step into it and let it carry you up.'],
  [528, 'Step into the updraft and let the wind carry you up.'],
  [614, 'The lava will not hurt you, but it sends you back to your last shell.'],
  [644, 'Drop onto the geyser: it throws you high.'],
  [782, 'Run the whole ice sheet, then leap.'],
];
// Shown when the hero takes a new look (and with it, maybe, a new ability).
const FORM_HINT = {
  sea: 'Tidecaller again: under water, Jump swims.',
  sky: touch ? 'Featherwake: hold ⤒ while falling to glide.' : 'Featherwake: hold Jump while falling to glide.',
  ember: 'Emberheart: you can jump three times before you land.',
  frost: 'Frostbound: on ice you run faster. Build speed, then leap.',
  crown: 'Neon Wake: the last light takes a new shape. The Crown is near.',
};
const hintsShown = new Set();
// Waking at a later shell: hints for places already behind the player stay quiet.
for (const [x] of HINTS) if (x < body.x) hintsShown.add(x);

function finish() {
  if (ending) return;
  ending = 0.001;
  save.done = true;
  save.best = save.best == null ? save.time : Math.min(save.best, save.time);
  store();
  $('endstats').textContent = `${taken.size} of ${PEARLS.length} pearls · ${fmtTime(save.time)} · Best ${fmtTime(save.best)}`;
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
  props.shells.forEach((s, i) => { s.on = i === 0; });
  body = makeBody(SPAWN.x, SPAWN.y);
  ending = 0; finished = false; flash = 0; morph = 0;
  hero.setLook('sea');
  updateFormBadge('sea');
  hintsShown.clear();
  clearTimeout(hintTimer);
  $('hint').classList.remove('on');
  realms.snap();
  showEnd(false);
  renderer.domElement.focus();   // hand the keyboard back to the game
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
  realms.burst(body.x, body.y + 1, LOOKS[hero.look].aura, 32);
  renderer.domElement.focus();
};
$('mcToggle').onclick = toggleMc;
addEventListener('keydown', (e) => {
  if (e.code === 'KeyC' && !e.repeat && !resetDialog.open && !endDialog.open) toggleMc();
});

$('reset').onclick = () => { if (!resetDialog.open) resetDialog.showModal(); };

// ---- respawns --------------------------------------------------
function respawn() {
  const at = spawnAt(save.shell);
  body = makeBody(at.x, at.y);
  flash = 0.45;
  realms.burst(at.x, at.y + 1, LOOKS[hero.look].aura, 40);
  hint('The shell catches you. Try again.', 2200);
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
  // step() clears events every substep, so a lava touch is kept for the frame here.
  let burned = false;
  while (acc >= DT) {
    acc -= DT;
    t += DT;
    updateMovers(level, t);
    step(body, inp, DT, level, t);
    if (inp.jumpPressed) { consumeJump(); inp.jumpPressed = false; }   // one step per press
    if (body.events.includes('burn')) burned = true;
    for (const e of body.events) {
      if (e === 'splash') life.bubble(body.x, body.y + 0.6, 14, 0.9);
      if (e === 'stroke' || e === 'seajump') life.bubble(body.x - body.facing * 0.3, body.y + 0.8, 5, 0.4);
      if (e === 'bounce') life.bubble(body.x, body.y, 10, 1.2);
    }
    if (ending) { body.vy = Math.max(body.vy, 3); body.vx *= 0.95; }
  }
  if (!ending) save.time += dt;
  if (body.water && Math.random() < dt * 1.4) life.bubble(body.x + body.facing * 0.25, body.y + 1.75, 1, 0.1);

  // Pickups, checkpoints, the shrine.
  const cx = body.x, cy = body.y + P.h / 2;
  PEARLS.forEach(([x, y], i) => {
    if (taken.has(i) || Math.abs(x - cx) > 0.9 || Math.abs(y - cy) > 1.1) return;
    taken.add(i); props.pearls.pop.set(i, 0);
    save.pearls = [...taken]; store();
    life.sparkle(x, y);
  });
  SHELLS.forEach(([x, y], i) => {
    if (i <= save.shell || Math.abs(x - cx) > 1.2 || Math.abs(y - body.y) > 1.6) return;
    save.shell = i; store();
    props.shells[i].on = true;
    life.sparkle(x, y + 0.6, 24);
    hint('The shell remembers you. You will wake here.', 2400);
  });
  // The Aurora Crown ends the journey.
  if (!finished && Math.abs(cx - CROWN.x) < 2.5 && Math.abs(body.y - CROWN.y) < 4) { finished = true; finish(); }

  // Lava and the void below the realms send the player back to the last shell.
  if (!ending && (burned || (body.x > REALM_X && body.y < VOID_Y))) respawn();

  // Crossing into another look plays the 3D transformation.
  const f = lookAt(body.x);
  if (f !== hero.look && morph <= 0) {
    morph = 1.1;
    hero.morph(f);
    updateFormBadge(f);
    realms.burst(body.x, body.y + 1, LOOKS[f].aura, 70);
    hint(FORM_HINT[f], 5200);
  }
  if (morph > 0) { morph -= dt; body.vx *= Math.exp(-dt * 10); }
  if (ending) {
    ending += dt;
    if (ending > 2.6 && !endDialog.open) showEnd(true);
    if (Math.random() < dt * 20) life.sparkle(CROWN.x + (Math.random() - 0.5) * 6, CROWN.y + 3 + Math.random() * 3, 2);
  }

  // Zone banner and one-time hints.
  const z = zoneAt(body.x);
  if (z !== zone) { zone = z; banner(z); }
  for (const [x, text] of HINTS) if (body.x > x && !hintsShown.has(x)) { hintsShown.add(x); hint(text, 5200); }

  // Camera: lead in the facing direction, a little lower under water to show the seabed.
  // Keep the camera clearly above or below the surface: at grazing angles the water turns
  // into a white Fresnel mirror.
  // Riding the Lightwell, look out over the open side (the sea, then the clouds), not at the stack.
  const inWell = body.x > WELL.x0 - 1 && body.x < WELL.x1 + 0.5 && body.y > -12 && body.y < WELL.y1;
  const lead = inWell ? -4.5 : body.facing * 2.2 + body.vx * 0.18;
  // In Ember Hollow the camera stands back and looks lower, so the lava lake is in frame.
  const hollow = Math.max(0, Math.min(1, (body.x - 606) / 8, (752 - body.x) / 8));
  const dist = (body.water ? 19 : 17.5) + hollow * 4;
  let camY = body.y + 2.8 - hollow * 2.2;
  // Smooth continuous waterline framing (avoids abrupt 6m vertical jumps on dive/surface)
  if (body.x > 44 && body.y < 3.5) {
    const subK = Math.max(0, Math.min(1, (-body.y - 0.5) / 2.2));
    const aboveY = Math.max(camY, 3.8);
    const underY = Math.min(body.y + 2.3, -1.8);
    camY = aboveY * (1 - subK) + underY * subK;
  }
  // Follow tighter when moving fast (the Lightwell ride), so the player stays in frame.
  const follow = 3.2 + Math.min(6, Math.abs(body.vy) * 0.25);
  camGoal.set(body.x + lead, camY, dist);
  lookGoal.set(body.x + lead * 0.8, body.y + 0.4 - hollow * 3, 0);
  camPos.lerp(camGoal, 1 - Math.exp(-dt * follow));
  look.lerp(lookGoal, 1 - Math.exp(-dt * (follow + 0.8)));
  camera.position.copy(camPos);
  camera.lookAt(look);

  // World animation.
  U.uTime.value = t;
  hero.update(body, t, dt);
  env.update(t, dt, camera, { x: body.x, y: body.y });
  realms.update(t, dt, camera, { x: body.x, y: body.y }, env, renderer);
  for (const m of props.movers) {
    m.g.position.set(m.m.cx, m.m.top, m.m.kind === 'buoy' ? -0.3 : 0);
  }
  if (camera.position.y < 58) {
    props.boat.position.y = Math.sin(t * 1.2) * 0.25 + 0.1;
    props.boat.rotation.z = Math.sin(t * 0.9) * 0.05;
  }
  props.update(t, dt, camera);
  life.update(t, dt, camera, body);

  const under = camera.position.y < 0 ? 1 : 0;
  post.wobble.uniforms.uUnder.value += (under - post.wobble.uniforms.uUnder.value) * Math.min(1, dt * 3);
  post.wobble.uniforms.uTime.value = t;
  post.wobble.uniforms.uGrade.value.copy(realms.grade);
  flash = Math.max(0, flash - dt * 0.9);
  const endFlash = ending ? Math.max(0, Math.sin(Math.min(ending, 2.6) / 2.6 * Math.PI)) * 0.8 : 0;
  post.wobble.uniforms.uFlash.value = Math.max(endFlash, Math.min(1, flash));
  post.bloom.strength = 0.34 + Math.min(0.42, Math.max(0, -body.y) / 55) + realms.bloom;
  hud();
  post.composer.render();
  requestAnimationFrame(frame);
}

if (!save.shell && !save.pearls.length) hint(touch ? 'Walk right, toward the sea.' : '← → / A D move · Space jump (twice in the air) · S drop · R restart', 7000);
else if (hero.look !== 'sea') hint(FORM_HINT[hero.look], 6000);
const loader = $('loading');
loader.classList.add('out');
setTimeout(() => loader.remove(), 700);
requestAnimationFrame(frame);

// Debug handle for the console and automated checks.
window.__tide = { get body() { return body; }, level, save, camera, scene, hero, realms, FORMS, teleport(x, y) { body = makeBody(x, y); camPos.set(x, y + 2.4, 18); look.set(x, y, 0); } };
