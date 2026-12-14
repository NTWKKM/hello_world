// Pure Full-3D Precision Platformer Simulation Engine (Node-safe, zero DOM).
// Features full X/Y/Z camera-relative movement, Celeste-inspired coyote time, jump buffer,
// variable jump, double jump, 3D air-dash with reset, hitstop, moving 3D ferries, crumbling
// slabs, pulsing wind updrafts, pushable 3D rune crates, hazards, zero-friction respawns,
// fast travel, 3D companion cats, and localStorage-ready save serialization.

import {
  WORLD_WIDTH,
  groundYAt,
  isChasmAt,
  deckHalfWidthAt,
  isWalkableGroundAt,
  zoneAtX,
  createLevelBlueprint,
} from './level.js';

const GRAVITY = 1480;
const MAX_FALL = 880;
const RUN_SPEED = 295;
const RUN_ACCEL = 2350;
const AIR_ACCEL = 1660;
const GROUND_FRICTION = 2150;
const AIR_FRICTION = 260;

const JUMP_VEL = -568;
const DOUBLE_JUMP_VEL = -512;
const COYOTE_TIME = 0.12;
const JUMP_BUFFER = 0.12;

const DASH_SPEED = 660;
const DASH_DURATION = 0.145;
const DASH_COOLDOWN = 0.17;
const COMBO_WINDOW = 3.4;

const CRUMBLE_SHAKE_TIME = 0.62;
const CRUMBLE_REFORM_TIME = 2.4;
const RESPAWN_DURATION = 0.36;

const MAX_PARTICLES = 140;
const MAX_GHOSTS = 14;

function createParticlePool() {
  const pool = [];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    pool.push({
      active: false,
      x: 0,
      y: 0,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      maxAge: 0.4,
      size: 4,
      color: '#f6f2e9',
      kind: 'dot', // 'dot' | 'ring' | 'spark'
    });
  }
  return { items: pool, cursor: 0 };
}

function createGhostPool() {
  const pool = [];
  for (let i = 0; i < MAX_GHOSTS; i++) {
    pool.push({ active: false, x: 0, y: 0, z: 0, facing: 1, faceX: 1, faceZ: 0, age: 0, maxAge: 0.24 });
  }
  return { items: pool, cursor: 0 };
}

export function spawnParticle(world, x, y, vx, vy, color, size = 4, maxAge = 0.45, kind = 'dot', z = 0, vz = 0) {
  const p = world.particles.items[world.particles.cursor];
  world.particles.cursor = (world.particles.cursor + 1) % MAX_PARTICLES;
  p.active = true;
  p.x = x;
  p.y = y;
  p.z = z;
  p.vx = vx;
  p.vy = vy;
  p.vz = vz;
  p.age = 0;
  p.maxAge = maxAge;
  p.size = size;
  p.color = color;
  p.kind = kind;
}

function spawnBurst(world, x, y, color, count = 8, speed = 135, z = 0) {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (i % 2) * 0.22;
    const elev = ((i * 53) % 10) * 0.08 - 0.35;
    const spd = speed * (0.55 + ((i * 37) % 10) * 0.06);
    spawnParticle(
      world,
      x,
      y,
      Math.cos(a) * spd,
      Math.sin(elev) * spd - 45,
      color,
      4 + (i % 3),
      0.46,
      'dot',
      z,
      Math.sin(a) * spd,
    );
  }
}

function spawnGhost(world, x, y, z, facing, faceX, faceZ) {
  const g = world.ghosts.items[world.ghosts.cursor];
  world.ghosts.cursor = (world.ghosts.cursor + 1) % MAX_GHOSTS;
  g.active = true;
  g.x = x;
  g.y = y;
  g.z = z;
  g.facing = facing;
  g.faceX = faceX;
  g.faceZ = faceZ;
  g.age = 0;
  g.maxAge = 0.24;
}

export function createWorld() {
  const bp = createLevelBlueprint();
  return {
    time: 0,
    playTime: 0,
    startedMoving: false,
    hitstop: 0,
    shake: 0,
    score: 0,
    combo: 0,
    comboTimer: 0,
    bestCombo: 0,
    chimesCollected: 0,
    relicsCollected: 0,
    beaconsLit: 0,
    catsBefriended: 0,
    respawns: 0,
    activeZoneIndex: 0,
    checkpoint: { x: 130, y: groundYAt(130), z: 0, label: 'Start Promenade' },
    respawnTimer: 0,
    victory: false,
    victoryTime: 0,
    floatingTexts: [],
    events: [],
    player: {
      x: 130,
      y: groundYAt(130),
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      facing: 1,
      faceX: 1,
      faceZ: 0,
      grounded: true,
      onPlatformId: null,
      coyoteTimer: COYOTE_TIME,
      jumpBufferTimer: 0,
      airJumpsLeft: 1,
      dashAvailable: true,
      dashTimer: 0,
      dashCooldown: 0,
      dashGhostTimer: 0,
      dropTimer: 0,
      stepDist: 0,
      squashX: 1,
      squashY: 1,
      inWind: false,
      springLaunch: false,
      invulnTimer: 0,
      scarfTrail: [],
    },
    ...bp,
    particles: createParticlePool(),
    ghosts: createGhostPool(),
  };
}

function addFloatCue(world, x, y, text, color, z = 0) {
  world.floatingTexts.push({ x, y, z, text, color, age: 0, maxAge: 1.05 });
  if (world.floatingTexts.length > 12) world.floatingTexts.shift();
}

function pushEvent(world, type, payload = {}) {
  world.events.push({ type, ...payload });
}

function getAllSurfaces(world) {
  const list = [];
  for (const pl of world.platforms) {
    const hz = (pl.depth || 130) * 0.5;
    list.push({ id: pl.id, x0: pl.x0, x1: pl.x1, z0: (pl.z || 0) - hz, z1: (pl.z || 0) + hz, y: pl.y, kind: 'static' });
  }
  for (const mp of world.movingPlatforms) {
    const hz = (mp.depth || 116) * 0.5;
    list.push({
      id: mp.id,
      x0: mp.x - mp.w * 0.5,
      x1: mp.x + mp.w * 0.5,
      z0: (mp.z || 0) - hz,
      z1: (mp.z || 0) + hz,
      y: mp.y,
      kind: 'moving',
      ref: mp,
    });
  }
  for (const cm of world.crumblers) {
    if (cm.state !== 'broken') {
      const hz = (cm.depth || 116) * 0.5;
      list.push({ id: cm.id, x0: cm.x0, x1: cm.x1, z0: (cm.z || 0) - hz, z1: (cm.z || 0) + hz, y: cm.y, kind: 'crumble', ref: cm });
    }
  }
  for (const br of world.bridges) {
    if (br.progress > 0.15) {
      const hz = (br.depth || 128) * 0.5;
      list.push({ id: br.id, x0: br.x0, x1: br.x1, z0: (br.z || 0) - hz, z1: (br.z || 0) + hz, y: br.y, kind: 'bridge' });
    }
  }
  for (const cr of world.crates) {
    const cz = cr.z || 0;
    const hd = (cr.d || cr.w) * 0.52;
    list.push({
      id: cr.id,
      x0: cr.x - cr.w * 0.52,
      x1: cr.x + cr.w * 0.52,
      z0: cz - hd,
      z1: cz + hd,
      y: cr.y - cr.h,
      kind: 'crate',
    });
  }
  return list;
}

// Compute the highest walkable surface Y at or below (x, y, z) for live 3D landing contact shadow
export function getSupportYBelow(world, x, y, z) {
  let best = null;
  const surfaces = getAllSurfaces(world);
  for (let i = 0; i < surfaces.length; i++) {
    const sf = surfaces[i];
    if (x >= sf.x0 && x <= sf.x1 && z >= sf.z0 && z <= sf.z1 && sf.y >= y - 6) {
      if (best === null || sf.y < best) best = sf.y;
    }
  }
  if (isWalkableGroundAt(x, z)) {
    const gY = groundYAt(x);
    if (gY >= y - 6 && (best === null || gY < best)) {
      best = gY;
    }
  }
  return best;
}

export function triggerRespawn(world, reason = 'hazard') {
  if (world.respawnTimer > 0) return;
  const p = world.player;
  world.respawnTimer = RESPAWN_DURATION;
  world.respawns += 1;
  world.combo = 0;
  world.comboTimer = 0;
  world.hitstop = 0.045;
  world.shake = Math.max(world.shake, 0.42);
  spawnParticle(world, p.x, p.y - 26, 0, 0, '#c84642', 36, 0.48, 'ring', p.z);
  spawnBurst(world, p.x, p.y - 26, '#f7a674', 14, 180, p.z);
  spawnBurst(world, p.x, p.y - 26, '#f6f2e9', 8, 120, p.z);
  pushEvent(world, 'respawn_start', { reason, x: p.x, y: p.y, z: p.z });
}

function finishRespawn(world) {
  const p = world.player;
  p.x = world.checkpoint.x;
  p.y = world.checkpoint.y;
  p.z = world.checkpoint.z || 0;
  p.vx = 0;
  p.vy = 0;
  p.vz = 0;
  p.grounded = true;
  p.onPlatformId = null;
  p.dashAvailable = true;
  p.dashTimer = 0;
  p.dashCooldown = 0;
  p.airJumpsLeft = 1;
  p.springLaunch = false;
  p.inWind = false;
  p.invulnTimer = 0.65;
  p.squashX = 0.85;
  p.squashY = 1.18;
  p.scarfTrail = [];

  for (const cm of world.crumblers) {
    cm.state = 'solid';
    cm.timer = 0;
  }

  spawnParticle(world, p.x, p.y - 28, 0, 0, '#6eb5a8', 32, 0.45, 'ring', p.z);
  spawnBurst(world, p.x, p.y - 28, '#f0c46c', 10, 110, p.z);
  pushEvent(world, 'respawn_complete', { x: p.x, y: p.y, z: p.z });
}

export function fastTravelToShrine(world, shrineIndex) {
  const sh = world.shrines[shrineIndex];
  if (!sh || !sh.lit) return false;
  const p = world.player;
  p.x = sh.x;
  p.y = sh.y;
  p.z = sh.z || 0;
  p.vx = 0;
  p.vy = 0;
  p.vz = 0;
  p.grounded = true;
  p.onPlatformId = null;
  p.dashAvailable = true;
  p.airJumpsLeft = 1;
  p.dashTimer = 0;
  p.invulnTimer = 0.5;
  p.scarfTrail = [];
  world.checkpoint = { x: sh.x, y: sh.y, z: sh.z || 0, label: sh.title };
  world.activeZoneIndex = sh.zoneIndex;
  spawnParticle(world, p.x, p.y - 32, 0, 0, '#f0c46c', 42, 0.55, 'ring', p.z);
  spawnBurst(world, p.x, p.y - 32, '#f7a674', 14, 150, p.z);
  addFloatCue(world, p.x, p.y - 72, sh.title, '#f0c46c', p.z);
  pushEvent(world, 'fast_travel', { shrineIndex, title: sh.title });
  return true;
}

export function serializeSave(world) {
  return {
    version: 2,
    playTime: world.playTime,
    score: world.score,
    bestCombo: world.bestCombo,
    respawns: world.respawns,
    victory: world.victory,
    victoryTime: world.victoryTime,
    checkpoint: { ...world.checkpoint },
    litShrines: world.shrines.filter((s) => s.lit).map((s) => s.id),
    litCheckpoints: world.checkpoints.filter((c) => c.lit).map((c) => c.id),
    collectedChimes: world.chimes.filter((c) => c.collected).map((c) => c.id),
    collectedRelics: world.relics.filter((r) => r.collected).map((r) => r.id),
    befriendedCats: world.cats.filter((c) => c.state !== 'sleep').map((c) => c.id),
  };
}

export function applySave(world, save) {
  if (!save || save.version !== 2) return false;
  world.playTime = Number(save.playTime) || 0;
  world.score = Number(save.score) || 0;
  world.bestCombo = Number(save.bestCombo) || 0;
  world.respawns = Number(save.respawns) || 0;
  world.victory = Boolean(save.victory);
  world.victoryTime = Number(save.victoryTime) || 0;

  const shrineSet = new Set(save.litShrines || []);
  world.beaconsLit = 0;
  for (const sh of world.shrines) {
    sh.lit = shrineSet.has(sh.id);
    if (sh.lit) world.beaconsLit += 1;
  }

  const cpSet = new Set(save.litCheckpoints || []);
  for (const cp of world.checkpoints) {
    if (cpSet.has(cp.id)) cp.lit = true;
  }

  const chimeSet = new Set(save.collectedChimes || []);
  world.chimesCollected = 0;
  for (const ch of world.chimes) {
    ch.collected = chimeSet.has(ch.id);
    if (ch.collected) world.chimesCollected += 1;
  }

  const relicSet = new Set(save.collectedRelics || []);
  world.relicsCollected = 0;
  for (const rl of world.relics) {
    rl.collected = relicSet.has(rl.id);
    if (rl.collected) world.relicsCollected += 1;
  }

  const catSet = new Set(save.befriendedCats || []);
  world.catsBefriended = 0;
  for (const cat of world.cats) {
    if (catSet.has(cat.id)) {
      cat.state = 'follow';
      world.catsBefriended += 1;
    }
  }

  if (save.checkpoint && Number.isFinite(save.checkpoint.x) && Number.isFinite(save.checkpoint.y)) {
    world.checkpoint = {
      x: Math.max(40, Math.min(WORLD_WIDTH - 40, save.checkpoint.x)),
      y: save.checkpoint.y,
      z: Number.isFinite(save.checkpoint.z) ? save.checkpoint.z : 0,
      label: String(save.checkpoint.label || 'Checkpoint'),
    };
    world.player.x = world.checkpoint.x;
    world.player.y = world.checkpoint.y;
    world.player.z = world.checkpoint.z;
    world.player.grounded = true;
    world.activeZoneIndex = zoneAtX(world.player.x).index;
    let slot = 0;
    for (const cat of world.cats) {
      if (cat.state !== 'sleep') {
        slot += 1;
        cat.x = Math.max(24, world.player.x - 44 - slot * 28);
        cat.y = world.player.y;
        cat.z = world.player.z + (slot % 2 === 0 ? 18 : -18);
      }
    }
  }
  return true;
}

// Resolve 3D ground movement intent vector (dirX, dirZ) from either camera-relative 3D controls
// (moveForward, moveRight, cameraYaw) or direct axis controls (left/right/up/down).
function resolveMoveIntent(input) {
  let dirX = 0;
  let dirZ = 0;

  if (
    typeof input.moveForward === 'number' ||
    typeof input.moveRight === 'number'
  ) {
    const fwd = input.moveForward || 0;
    const str = input.moveRight || 0;
    const yaw = Number.isFinite(input.cameraYaw) ? input.cameraYaw : 0;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    // Forward = (cosY, sinY); Screen-Right = (-sinY, cosY) in right-handed Three.js (Y up)
    dirX = fwd * cosY - str * sinY;
    dirZ = fwd * sinY + str * cosY;
  } else {
    dirX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    dirZ = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  }

  const len = Math.hypot(dirX, dirZ);
  if (len > 1) {
    dirX /= len;
    dirZ /= len;
  }
  return { dirX, dirZ, active: len > 0.01 };
}

export function stepWorld(world, input, rawDt) {
  const dt = Math.min(0.05, Math.max(0.0001, rawDt));
  world.events = [];
  world.time += dt;

  // Decay camera shake, floating cues, particles & ghosts even during hitstop
  world.shake = Math.max(0, world.shake - dt * 2.8);
  for (let i = world.floatingTexts.length - 1; i >= 0; i--) {
    const ft = world.floatingTexts[i];
    ft.age += dt;
    ft.y -= dt * 26;
    if (ft.age >= ft.maxAge) world.floatingTexts.splice(i, 1);
  }

  for (const p of world.particles.items) {
    if (!p.active) continue;
    p.age += dt;
    if (p.age >= p.maxAge) {
      p.active = false;
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    if (p.kind === 'dot') p.vy += 310 * dt;
  }

  for (const g of world.ghosts.items) {
    if (!g.active) continue;
    g.age += dt;
    if (g.age >= g.maxAge) g.active = false;
  }

  if (world.hitstop > 0) {
    world.hitstop = Math.max(0, world.hitstop - dt);
    return;
  }

  if (world.respawnTimer > 0) {
    world.respawnTimer = Math.max(0, world.respawnTimer - dt);
    if (world.respawnTimer === 0) {
      finishRespawn(world);
    }
    return;
  }

  if (!world.victory) {
    world.playTime += dt;
  }

  if (world.comboTimer > 0) {
    world.comboTimer = Math.max(0, world.comboTimer - dt);
    if (world.comboTimer === 0) world.combo = 0;
  }

  const p = world.player;
  if (p.invulnTimer > 0) p.invulnTimer = Math.max(0, p.invulnTimer - dt);

  // 1. Update Moving 3D Platforms first so riding player inherits exact (dx, dy, dz) delta
  for (const mp of world.movingPlatforms) {
    const prevX = mp.x;
    const prevY = mp.y;
    const prevZ = mp.z || 0;
    const s = 0.5 - 0.5 * Math.cos(world.time * mp.speed + mp.phase);
    mp.x = mp.x0 + (mp.x1 - mp.x0) * s;
    mp.y = mp.y0 + (mp.y1 - mp.y0) * s;
    mp.z = (mp.z0 || 0) + ((mp.z1 || 0) - (mp.z0 || 0)) * s;
    mp.dx = mp.x - prevX;
    mp.dy = mp.y - prevY;
    mp.dz = mp.z - prevZ;

    if (p.grounded && p.onPlatformId === mp.id) {
      p.x = Math.max(28, Math.min(WORLD_WIDTH - 28, p.x + mp.dx));
      p.y += mp.dy;
      p.z += mp.dz;
    }
  }

  // 2. Update Crumbling Slabs
  for (const cm of world.crumblers) {
    if (cm.state === 'shaking') {
      cm.timer -= dt;
      if (Math.random() < dt * 16) {
        const rx = cm.x0 + Math.random() * (cm.x1 - cm.x0);
        const rz = (cm.z || 0) + (Math.random() - 0.5) * (cm.depth || 110);
        spawnParticle(world, rx, cm.y + 8, (Math.random() - 0.5) * 35, 55, '#d9d1c2', 3, 0.35, 'dot', rz, (Math.random() - 0.5) * 35);
      }
      if (cm.timer <= 0) {
        cm.state = 'broken';
        cm.timer = CRUMBLE_REFORM_TIME;
        spawnBurst(world, (cm.x0 + cm.x1) * 0.5, cm.y + 6, '#b4aa99', 8, 95, cm.z || 0);
        pushEvent(world, 'crumble_break', { id: cm.id, x: (cm.x0 + cm.x1) * 0.5 });
        if (p.grounded && p.onPlatformId === cm.id) {
          p.grounded = false;
          p.onPlatformId = null;
          p.coyoteTimer = COYOTE_TIME;
        }
      }
    } else if (cm.state === 'broken') {
      cm.timer -= dt;
      if (cm.timer <= 0) {
        cm.state = 'solid';
        cm.timer = 0;
        spawnParticle(world, (cm.x0 + cm.x1) * 0.5, cm.y, 0, 0, '#6eb5a8', 18, 0.32, 'ring', cm.z || 0);
      }
    }
  }

  // 3. Player Full-3D Horizontal & Dash Controls
  const move = resolveMoveIntent(input);
  if (move.active || input.jumpPressed || input.dashPressed) {
    world.startedMoving = true;
  }
  if (move.active && p.dashTimer <= 0) {
    const mLen = Math.hypot(move.dirX, move.dirZ);
    p.faceX = move.dirX / mLen;
    p.faceZ = move.dirZ / mLen;
    if (Math.abs(move.dirX) > 0.15) {
      p.facing = move.dirX >= 0 ? 1 : -1;
    }
  }

  p.dashCooldown = Math.max(0, p.dashCooldown - dt);
  p.dropTimer = Math.max(0, p.dropTimer - dt);

  if (input.dashPressed && p.dashAvailable && p.dashCooldown <= 0 && p.dashTimer <= 0) {
    const dx = move.active ? move.dirX : p.faceX;
    const dz = move.active ? move.dirZ : p.faceZ;
    const dLen = Math.hypot(dx, dz) || 1;
    p.faceX = dx / dLen;
    p.faceZ = dz / dLen;
    if (Math.abs(p.faceX) > 0.15) p.facing = p.faceX >= 0 ? 1 : -1;

    p.dashAvailable = false;
    p.dashTimer = DASH_DURATION;
    p.dashCooldown = DASH_COOLDOWN;
    p.dashGhostTimer = 0;
    p.vx = p.faceX * DASH_SPEED;
    p.vz = p.faceZ * DASH_SPEED;
    p.vy = -42;
    p.squashX = 1.28;
    p.squashY = 0.78;
    world.shake = Math.max(world.shake, 0.20);
    spawnBurst(world, p.x - p.faceX * 14, p.y - 28, '#f7a674', 6, 95, p.z - p.faceZ * 14);
    pushEvent(world, 'dash', { x: p.x, y: p.y, z: p.z, dir: p.facing });
  }

  if (p.dashTimer > 0) {
    p.dashTimer = Math.max(0, p.dashTimer - dt);
    p.dashGhostTimer -= dt;
    if (p.dashGhostTimer <= 0) {
      p.dashGhostTimer = 0.032;
      spawnGhost(world, p.x, p.y, p.z, p.facing, p.faceX, p.faceZ);
    }
    p.vy *= 0.86;
    if (p.dashTimer === 0) {
      const spd = Math.hypot(p.vx, p.vz);
      const cap = RUN_SPEED * 1.15;
      if (spd > cap) {
        p.vx = (p.vx / spd) * cap;
        p.vz = (p.vz / spd) * cap;
      }
    }
  } else {
    const accel = p.grounded ? RUN_ACCEL : AIR_ACCEL;
    const friction = p.grounded ? GROUND_FRICTION : AIR_FRICTION;
    if (move.active) {
      const dot = p.vx * move.dirX + p.vz * move.dirZ;
      if (p.grounded && Math.hypot(p.vx, p.vz) > 155 && dot < -40) {
        spawnParticle(world, p.x, p.y - 4, -move.dirX * 60, -40, '#eae3d4', 5, 0.28, 'dot', p.z, -move.dirZ * 60);
      }
      p.vx += move.dirX * accel * dt;
      p.vz += move.dirZ * accel * dt;
      const spd = Math.hypot(p.vx, p.vz);
      if (spd > RUN_SPEED) {
        const nextSpd = spd + (RUN_SPEED - spd) * Math.min(1, dt * 10);
        p.vx = (p.vx / spd) * nextSpd;
        p.vz = (p.vz / spd) * nextSpd;
      }
    } else {
      const spd = Math.hypot(p.vx, p.vz);
      const decel = friction * dt;
      if (spd <= decel) {
        p.vx = 0;
        p.vz = 0;
      } else {
        const scale = (spd - decel) / spd;
        p.vx *= scale;
        p.vz *= scale;
      }
    }
  }

  // Coyote time & jump buffer
  if (p.grounded) {
    p.coyoteTimer = COYOTE_TIME;
    p.airJumpsLeft = 1;
    p.dashAvailable = true;
  } else {
    p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
  }

  if (input.jumpPressed) {
    p.jumpBufferTimer = JUMP_BUFFER;
  } else {
    p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
  }

  // Jump & Double Jump
  if (p.jumpBufferTimer > 0) {
    if (p.coyoteTimer > 0) {
      p.vy = JUMP_VEL;
      p.grounded = false;
      p.onPlatformId = null;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.dashTimer = 0;
      p.squashX = 0.82;
      p.squashY = 1.22;
      spawnParticle(world, p.x - 8, p.y - 2, -45, -25, '#eae3d4', 4, 0.3, 'dot', p.z);
      spawnParticle(world, p.x + 8, p.y - 2, 45, -25, '#eae3d4', 4, 0.3, 'dot', p.z);
      pushEvent(world, 'jump', { air: false });
    } else if (p.airJumpsLeft > 0) {
      p.vy = DOUBLE_JUMP_VEL;
      p.airJumpsLeft -= 1;
      p.jumpBufferTimer = 0;
      p.dashTimer = 0;
      p.squashX = 0.84;
      p.squashY = 1.18;
      spawnParticle(world, p.x, p.y - 6, 0, 0, '#6eb5a8', 15, 0.3, 'ring', p.z);
      pushEvent(world, 'jump', { air: true });
    }
  }

  if (p.vy >= 0 || p.grounded) p.springLaunch = false;
  if (!input.jumpHeld && p.vy < -180 && p.dashTimer <= 0 && !p.inWind && !p.springLaunch) {
    p.vy *= 0.56;
  }

  // 4. Wind Updraft Columns in 3D
  p.inWind = false;
  for (const wd of world.winds) {
    if (wd.period > 0) {
      const cycle = ((world.time + wd.kitePhase) % wd.period) / wd.period;
      wd.active = cycle < wd.duty;
      wd.telegraph = !wd.active && cycle > 0.86;
    } else {
      wd.active = true;
      wd.telegraph = false;
    }

    wd.kitePhase += dt * (wd.active ? 2.3 : 0.7);
    const baseY = groundYAt((wd.x0 + wd.x1) * 0.5);
    wd.kiteY = baseY + wd.topY * (wd.active ? 0.54 : 0.24) + Math.sin(wd.kitePhase) * 22;
    const hz = (wd.depth || 126) * 0.5 + 12;

    if (
      wd.active &&
      p.x >= wd.x0 - 12 &&
      p.x <= wd.x1 + 12 &&
      Math.abs(p.z - (wd.z || 0)) <= hz &&
      p.y <= baseY + 12 &&
      p.y >= baseY + wd.topY - 26
    ) {
      p.inWind = true;
      if (p.vy > 0) p.vy *= 0.8;
      const lift = input.jumpHeld ? wd.strength * 1.15 : wd.strength * 0.86;
      p.vy = Math.max(-430, p.vy - lift * dt);
      p.airJumpsLeft = 1;
      p.dashAvailable = true;
      if (Math.random() < dt * 8) {
        spawnParticle(
          world,
          p.x + (Math.random() - 0.5) * 32,
          p.y - 10,
          0,
          -185,
          '#f6f2e9',
          3,
          0.4,
          'dot',
          p.z + (Math.random() - 0.5) * 32,
        );
      }
    }
  }

  // 5. Integrate Player 3D Position
  const prevY = p.y;
  if (p.dashTimer <= 0) {
    p.vy = Math.min(MAX_FALL, p.vy + GRAVITY * dt);
  }
  p.x = Math.max(28, Math.min(WORLD_WIDTH - 28, p.x + p.vx * dt));
  p.y += p.vy * dt;
  p.z += p.vz * dt;

  // Safe courtyard balustrades in Chapter I keep new players gently inside the sunlit promenade
  const curZone = zoneAtX(p.x);
  if (curZone.guardRails && !isChasmAt(p.x) && p.y >= groundYAt(p.x) - 42) {
    const maxSafeZ = deckHalfWidthAt(p.x) - 14;
    if (p.z < -maxSafeZ) { p.z = -maxSafeZ; if (p.vz < 0) p.vz = 0; }
    if (p.z > maxSafeZ) { p.z = maxSafeZ; if (p.vz > 0) p.vz = 0; }
  } else {
    // Hard outer abyss clamp
    p.z = Math.max(-280, Math.min(280, p.z));
  }

  // Record smooth 3D scarf ribbon trail anchor points
  p.scarfTrail.unshift({ x: p.x - p.faceX * 6, y: p.y - 44, z: p.z - p.faceZ * 6 });
  if (p.scarfTrail.length > 9) p.scarfTrail.pop();

  // 6. Pushable 3D Kinetic Rune Blocks
  for (const cr of world.crates) {
    const crTop = cr.y - cr.h;
    const dx = p.x - cr.x;
    const dz = p.z - (cr.z || 0);
    const halfX = cr.w * 0.5 + 16;
    const halfZ = (cr.d || cr.w) * 0.5 + 16;
    const verticalOverlap = p.y > crTop + 10 && p.y - 54 < cr.y;

    if (verticalOverlap && Math.abs(dx) < halfX && Math.abs(dz) < halfZ) {
      const penX = halfX - Math.abs(dx);
      const penZ = halfZ - Math.abs(dz);
      if (penX <= penZ) {
        const pushDir = dx < 0 ? 1 : -1;
        if ((pushDir > 0 && move.dirX > 0.2) || (pushDir < 0 && move.dirX < -0.2) || p.dashTimer > 0) {
          const pushSpeed = p.dashTimer > 0 ? 225 : 138;
          cr.vx = pushDir * pushSpeed;
          p.x = cr.x - pushDir * halfX;
          p.vx = pushDir * Math.min(Math.abs(p.vx), pushSpeed);
          if (Math.random() < dt * 10) {
            spawnParticle(world, cr.x + pushDir * cr.w * 0.5, cr.y - 3, -pushDir * 30, -20, '#d9d1c2', 4, 0.3, 'dot', cr.z || 0);
          }
          pushEvent(world, 'crate_push', { x: cr.x });
        } else {
          p.x = cr.x - pushDir * halfX;
          p.vx = 0;
        }
      } else {
        const pushDir = dz < 0 ? 1 : -1;
        if ((pushDir > 0 && move.dirZ > 0.2) || (pushDir < 0 && move.dirZ < -0.2) || p.dashTimer > 0) {
          const pushSpeed = p.dashTimer > 0 ? 225 : 138;
          cr.vz = pushDir * pushSpeed;
          p.z = (cr.z || 0) - pushDir * halfZ;
          p.vz = pushDir * Math.min(Math.abs(p.vz), pushSpeed);
          pushEvent(world, 'crate_push', { x: cr.x });
        } else {
          p.z = (cr.z || 0) - pushDir * halfZ;
          p.vz = 0;
        }
      }
    }

    const crDecel = 920 * dt;
    const crSpd = Math.hypot(cr.vx, cr.vz || 0);
    if (crSpd <= crDecel) {
      cr.vx = 0;
      cr.vz = 0;
    } else {
      const k = (crSpd - crDecel) / crSpd;
      cr.vx *= k;
      cr.vz = (cr.vz || 0) * k;
    }

    const nextCrX = Math.max(60, Math.min(WORLD_WIDTH - 60, cr.x + cr.vx * dt));
    const maxCrZ = deckHalfWidthAt(nextCrX) - 28;
    const nextCrZ = Math.max(-maxCrZ, Math.min(maxCrZ, (cr.z || 0) + (cr.vz || 0) * dt));
    if (!isChasmAt(nextCrX - 18) && !isChasmAt(nextCrX + 18)) {
      cr.x = nextCrX;
      cr.z = nextCrZ;
    } else {
      cr.vx = 0;
      cr.vz = 0;
    }

    if (Math.hypot(cr.vx, cr.vz || 0) < 24) {
      for (const sw of world.switches) {
        const diffX = sw.x - cr.x;
        const diffZ = (sw.z || 0) - (cr.z || 0);
        if (Math.hypot(diffX, diffZ) < 28) {
          cr.x += diffX * Math.min(1, dt * 8);
          cr.z = (cr.z || 0) + diffZ * Math.min(1, dt * 8);
        }
      }
    }
    cr.y = groundYAt(cr.x);
  }

  // 7. Tide Pressure Switches & Linked Bridges
  for (const sw of world.switches) {
    const swGround = groundYAt(sw.x);
    sw.y = swGround;
    const swZ = sw.z || 0;
    const heroOn = Math.hypot(p.x - sw.x, p.z - swZ) < sw.width * 0.62 && Math.abs(p.y - swGround) < 14;
    const crateOn = world.crates.some(
      (cr) => Math.hypot(cr.x - sw.x, (cr.z || 0) - swZ) < sw.width * 0.78 && Math.abs(cr.y - swGround) < 14,
    );
    const nextPressed = heroOn || crateOn;
    if (nextPressed && !sw.pressed) {
      world.shake = Math.max(world.shake, 0.18);
      spawnParticle(world, sw.x, swGround - 6, 0, 0, '#6eb5a8', 22, 0.45, 'ring', swZ);
      pushEvent(world, 'switch_on', { id: sw.id, x: sw.x });
    }
    sw.pressed = nextPressed;
    sw.pressAnim += ((sw.pressed ? 1 : 0) - sw.pressAnim) * Math.min(1, dt * 12);

    const br = world.bridges.find((b) => b.id === sw.bridgeId);
    if (br) {
      const prevProg = br.progress;
      br.progress += ((sw.pressed ? 1 : 0) - br.progress) * Math.min(1, dt * 4.8);
      br.y = br.restY + (br.activeY - br.restY) * br.progress;
      if (prevProg < 0.85 && br.progress >= 0.85) {
        addFloatCue(world, (br.x0 + br.x1) * 0.5, br.y - 20, 'Bridge Raised', '#6eb5a8', br.z || 0);
      }
    }
  }

  // 8. 3D Landing Collisions (static, moving, crumble, bridges, crates, and walkable promenade ground)
  const wasGrounded = p.grounded;
  p.grounded = false;
  p.onPlatformId = null;

  if (p.vy >= 0 && p.dropTimer <= 0) {
    const surfaces = getAllSurfaces(world);
    for (const sf of surfaces) {
      if (p.x >= sf.x0 && p.x <= sf.x1 && p.z >= sf.z0 && p.z <= sf.z1) {
        if (prevY <= sf.y + 14 && p.y >= sf.y) {
          p.y = sf.y;
          p.vy = 0;
          p.grounded = true;
          p.onPlatformId = sf.id;
          if (sf.kind === 'crumble' && sf.ref.state === 'solid') {
            sf.ref.state = 'shaking';
            sf.ref.timer = CRUMBLE_SHAKE_TIME;
            pushEvent(world, 'crumble_warn', { id: sf.ref.id, x: p.x });
          }
          break;
        }
      }
    }
  }

  if (!p.grounded && isWalkableGroundAt(p.x, p.z)) {
    const gY = groundYAt(p.x);
    if (prevY <= gY + 26 && p.y >= gY) {
      p.y = gY;
      p.vy = 0;
      p.grounded = true;
      p.onPlatformId = null;
    }
  }

  if (!wasGrounded && p.grounded) {
    p.squashX = 1.22;
    p.squashY = 0.78;
    p.dashAvailable = true;
    spawnParticle(world, p.x - 10, p.y - 2, -40, -18, '#eae3d4', 4, 0.26, 'dot', p.z);
    spawnParticle(world, p.x + 10, p.y - 2, 40, -18, '#eae3d4', 4, 0.26, 'dot', p.z);
    pushEvent(world, 'land', { x: p.x, z: p.z });
  }

  // 9. Chasm / Sea Edge Fall & 3D Hazard Checks
  if (p.y > 135) {
    triggerRespawn(world, 'chasm');
    return;
  }
  if (p.invulnTimer <= 0) {
    for (const hz of world.hazards) {
      const hy = groundYAt(hz.x) + hz.y;
      const hzZ = hz.z || 0;
      const halfD = (hz.d || 84) * 0.44 + 8;
      if (
        Math.abs(p.x - hz.x) < hz.w * 0.44 + 8 &&
        Math.abs(p.z - hzZ) < halfD &&
        p.y > hy - hz.h + 4 &&
        p.y - 46 < hy
      ) {
        triggerRespawn(world, 'hazard');
        return;
      }
    }
  }

  // 10. Elastic 3D Spring Canopies
  for (const sp of world.springs) {
    sp.compress = Math.max(0, sp.compress - dt * 4.5);
    const spY = groundYAt(sp.x) + sp.y - 22;
    const spZ = sp.z || 0;
    if (
      p.vy >= -30 &&
      Math.hypot(p.x - sp.x, p.z - spZ) < sp.width * 0.62 &&
      prevY <= spY + 18 &&
      p.y >= spY - 8 &&
      p.y <= spY + 26
    ) {
      p.y = spY - 2;
      p.vy = sp.power;
      p.springLaunch = true;
      p.grounded = false;
      p.onPlatformId = null;
      p.airJumpsLeft = 1;
      p.dashAvailable = true;
      p.dashTimer = 0;
      p.squashX = 0.76;
      p.squashY = 1.3;
      sp.compress = 1;
      world.hitstop = 0.030;
      world.shake = Math.max(world.shake, 0.24);
      world.combo = Math.max(1, world.combo + 1);
      world.comboTimer = COMBO_WINDOW;
      world.bestCombo = Math.max(world.bestCombo, world.combo);
      spawnParticle(world, sp.x, spY, 0, 0, '#c84642', 26, 0.36, 'ring', spZ);
      spawnBurst(world, sp.x, spY, '#f7a674', 8, 150, spZ);
      pushEvent(world, 'spring', { id: sp.id, combo: world.combo });
    }
  }

  // 11. Checkpoint Lantern Posts
  for (const cp of world.checkpoints) {
    if (cp.lit) cp.pulse += dt * 2.5;
    if (Math.hypot(p.x - cp.x, p.z - (cp.z || 0)) < 68 && Math.abs(p.y - cp.y) < 58) {
      const changed = !cp.lit || Math.abs(world.checkpoint.x - cp.x) > 4;
      if (!cp.lit) {
        cp.lit = true;
        spawnParticle(world, cp.x, cp.y - 44, 0, 0, '#f0c46c', 32, 0.55, 'ring', cp.z || 0);
        spawnBurst(world, cp.x, cp.y - 44, '#f7a674', 10, 120, cp.z || 0);
        addFloatCue(world, cp.x, cp.y - 72, 'Checkpoint Lit', '#f0c46c', cp.z || 0);
        pushEvent(world, 'checkpoint', { id: cp.id, label: cp.label });
      }
      if (changed) {
        world.checkpoint = { x: cp.x, y: cp.y, z: cp.z || 0, label: cp.label };
      }
    }
  }

  // 12. Musical Wind Chimes in 3D
  for (const ch of world.chimes) {
    ch.swingVel += (-ch.swing * 22 - ch.swingVel * 3.4) * dt;
    ch.swing += ch.swingVel * dt;
    if (ch.ringAge > 0) ch.ringAge = Math.max(0, ch.ringAge - dt);

    const dx = p.x - ch.x;
    const dy = (p.y - 34) - ch.y;
    const dz = p.z - (ch.z || 0);
    if (dx * dx + dy * dy + dz * dz < 46 * 46) {
      if (!ch.collected) {
        ch.collected = true;
        ch.swingVel = (p.vx >= 0 ? 1 : -1) * 8.5;
        ch.ringAge = 0.7;
        world.chimesCollected += 1;
        world.combo += 1;
        world.comboTimer = COMBO_WINDOW;
        world.bestCombo = Math.max(world.bestCombo, world.combo);
        const pts = 100 * world.combo;
        world.score += pts;
        p.dashAvailable = true;
        p.airJumpsLeft = 1;
        world.hitstop = 0.022;
        spawnParticle(world, ch.x, ch.y, 0, 0, '#f7a674', 24, 0.42, 'ring', ch.z || 0);
        spawnBurst(world, ch.x, ch.y, '#f7a674', 9, 135, ch.z || 0);
        addFloatCue(world, ch.x, ch.y - 16, world.combo > 1 ? `+${pts} ×${world.combo}` : `+${pts}`, '#f0c46c', ch.z || 0);
        pushEvent(world, 'chime', { id: ch.id, combo: world.combo, points: pts });
      } else if (Math.abs(ch.swingVel) < 2 && Math.hypot(p.vx, p.vz) > 40) {
        ch.swingVel = (p.vx >= 0 ? 1 : -1) * 4.5;
      }
    }
  }

  // 13. Hidden Sky Relics in 3D
  for (const rl of world.relics) {
    rl.bobPhase += dt * 2.6;
    if (rl.collected) continue;
    const dx = p.x - rl.x;
    const dy = (p.y - 36) - rl.y;
    const dz = p.z - (rl.z || 0);
    if (dx * dx + dy * dy + dz * dz < 46 * 46) {
      rl.collected = true;
      world.relicsCollected += 1;
      world.score += 750;
      p.dashAvailable = true;
      p.airJumpsLeft = 1;
      world.hitstop = 0.048;
      world.shake = Math.max(world.shake, 0.28);
      spawnParticle(world, rl.x, rl.y, 0, 0, '#5ce6d6', 42, 0.65, 'ring', rl.z || 0);
      spawnBurst(world, rl.x, rl.y, '#f0c46c', 16, 175, rl.z || 0);
      addFloatCue(world, rl.x, rl.y - 24, `Relic · ${rl.name}`, '#5ce6d6', rl.z || 0);
      pushEvent(world, 'relic', { id: rl.id, name: rl.name, count: world.relicsCollected });
    }
  }

  // 14. 9 Chapter Lantern Shrines in 3D
  for (const sh of world.shrines) {
    if (sh.wave > 0) sh.wave = Math.min(1, sh.wave + dt * 1.1);
    if (sh.lit) sh.pulse += dt * 2.4;

    if (!sh.lit) {
      const distXZ = Math.hypot(p.x - sh.x, p.z - (sh.z || 0));
      const distY = Math.abs(p.y - sh.y);
      if (distXZ < 64 && distY < 62) {
        sh.lit = true;
        sh.wave = 0.01;
        world.beaconsLit += 1;
        world.combo += 1;
        world.comboTimer = COMBO_WINDOW;
        world.bestCombo = Math.max(world.bestCombo, world.combo);
        world.score += 500;
        world.checkpoint = { x: sh.x, y: sh.y, z: sh.z || 0, label: sh.title };
        p.dashAvailable = true;
        world.hitstop = 0.055;
        world.shake = Math.max(world.shake, 0.36);
        spawnParticle(world, sh.x, sh.y - 44, 0, 0, '#f0c46c', 48, 0.72, 'ring', sh.z || 0);
        spawnBurst(world, sh.x, sh.y - 44, '#c84642', 16, 195, sh.z || 0);
        spawnBurst(world, sh.x, sh.y - 44, '#f0c46c', 12, 130, sh.z || 0);
        addFloatCue(world, sh.x, sh.y - 86, `${sh.title} Awakened`, '#f0c46c', sh.z || 0);
        pushEvent(world, 'beacon', { id: sh.id, count: world.beaconsLit, total: world.shrines.length, title: sh.title });

        for (const cat of world.cats) {
          if (cat.state !== 'sleep') cat.heartTimer = 2.2;
        }

        if (world.beaconsLit === world.shrines.length && !world.victory) {
          world.victory = true;
          world.victoryTime = world.playTime;
          pushEvent(world, 'victory', { score: world.score, time: world.victoryTime });
        }
      }
    }
  }

  // 15. Track Chapter Crossings
  const activeZone = zoneAtX(p.x);
  if (activeZone.index !== world.activeZoneIndex) {
    world.activeZoneIndex = activeZone.index;
    pushEvent(world, 'zone_enter', { zone: activeZone });
  }

  // 16. Alley Cat Companions in Full 3D
  let followSlot = 0;
  for (const cat of world.cats) {
    cat.bobPhase += dt * 4.2;
    if (cat.heartTimer > 0) cat.heartTimer = Math.max(0, cat.heartTimer - dt);

    const dx = p.x - cat.x;
    const dy = p.y - cat.y;
    const dz = p.z - (cat.z || 0);
    const dist = Math.hypot(dx, dy, dz);

    if (cat.state === 'sleep') {
      if (dist < 88 || (input.actPressed && dist < 130)) {
        cat.state = 'follow';
        cat.heartTimer = 2.4;
        world.catsBefriended += 1;
        world.score += 200;
        addFloatCue(world, cat.x, cat.y - 34, `${cat.name} follows!`, '#c84642', cat.z || 0);
        pushEvent(world, 'cat_friend', { id: cat.id, name: cat.name });
      }
    } else {
      followSlot += 1;
      const desiredX = p.x - p.faceX * (44 + followSlot * 28);
      const desiredZ = p.z - p.faceZ * (44 + followSlot * 28) + (followSlot % 2 === 0 ? 18 : -18);
      const diffX = desiredX - cat.x;
      const diffZ = desiredZ - (cat.z || 0);
      const diffXZ = Math.hypot(diffX, diffZ);

      if (diffXZ > 16) {
        cat.state = 'follow';
        const speed = Math.min(255, Math.max(98, diffXZ * 2.2));
        cat.vx = (diffX / diffXZ) * speed;
        cat.vz = (diffZ / diffXZ) * speed;
        if (Math.abs(diffX) > 4) cat.facing = Math.sign(diffX);
      } else {
        cat.vx *= 0.8;
        cat.vz = (cat.vz || 0) * 0.8;
        if (Math.hypot(cat.vx, cat.vz) < 8) {
          cat.vx = 0;
          cat.vz = 0;
          cat.state = 'sit';
          cat.facing = p.x >= cat.x ? 1 : -1;
        }
      }

      if (cat.grounded && p.y < cat.y - 58 && Math.hypot(dx, dz) < 185) {
        cat.vy = -500;
        cat.grounded = false;
      }

      cat.vy = Math.min(MAX_FALL, cat.vy + GRAVITY * dt);
      const prevCatY = cat.y;
      cat.x = Math.max(24, Math.min(WORLD_WIDTH - 24, cat.x + cat.vx * dt));
      cat.z = Math.max(-200, Math.min(200, (cat.z || 0) + (cat.vz || 0) * dt));
      cat.y += cat.vy * dt;

      if (Math.hypot(p.x - cat.x, p.z - cat.z) > 460 || cat.y > 120) {
        cat.x = Math.max(24, Math.min(WORLD_WIDTH - 24, p.x - p.faceX * (48 + followSlot * 24)));
        cat.z = p.z + (followSlot % 2 === 0 ? 16 : -16);
        cat.y = p.y - 12;
        cat.vy = 0;
      }

      cat.grounded = false;
      if (cat.vy >= 0) {
        for (const pl of world.platforms) {
          const hz = (pl.depth || 130) * 0.5;
          if (cat.x >= pl.x0 && cat.x <= pl.x1 && Math.abs(cat.z - (pl.z || 0)) <= hz && prevCatY <= pl.y + 10 && cat.y >= pl.y) {
            cat.y = pl.y;
            cat.vy = 0;
            cat.grounded = true;
            break;
          }
        }
      }
      if (!cat.grounded && isWalkableGroundAt(cat.x, cat.z)) {
        const cgY = groundYAt(cat.x);
        if (cat.y >= cgY) {
          cat.y = cgY;
          cat.vy = 0;
          cat.grounded = true;
        }
      }
    }
  }

  // Smooth squash-and-stretch recovery
  const sqK = 1 - Math.exp(-15 * dt);
  p.squashX += (1 - p.squashX) * sqK;
  p.squashY += (1 - p.squashY) * sqK;

  if (p.grounded) {
    p.stepDist += Math.hypot(p.vx, p.vz) * dt;
  }
}

export function getActiveZone(world) {
  return zoneAtX(world.player.x);
}
