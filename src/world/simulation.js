// Pure Open-World Exploration Simulation Engine (Node-safe, zero DOM).
// Zero combat / zero damage — crafted purely for atmospheric exploration:
// - 360-degree sloped terrain locomotion with smooth circle-vs-OBB wall sliding through narrow alleys, tunnels & crevices
// - Sprint + Zelda circular Stamina Wheel + Coyote/Buffer Jump + deployable Astral Paraglider
// - Harmonic Aether Wind Chimes (summon gliding updrafts!), Space Anchors, Fairy Springs, & 6 Hidden Secret Keepsakes
// - Astral Resonance Sense Pulse ([Q]/[U]) that scans outward and illuminates nearby hidden nooks & passages
// - Guiding Wind bearing solver & Friendly Spirit Fox alley guides

import {
  ISLAND_RADIUS,
  SEA_LEVEL,
  SPAWN_POS,
  ATMOSPHERES,
  terrainHeightAt,
  biomeAt,
  createOpenWorldBlueprint,
} from './terrain.js';

const GRAVITY = 26.5;
const GLIDE_GRAVITY = 3.2;
const GLIDE_MAX_FALL = -2.2;
const GLIDE_SPEED = 11.2;
const WALK_SPEED = 7.4;
const SPRINT_SPEED = 12.2;
const JUMP_VEL = 11.4;
const COYOTE_TIME = 0.13;
const JUMP_BUFFER = 0.12;

const MAX_STAMINA = 100;
const PLAYER_RADIUS = 0.58;
const MAX_PARTICLES = 180;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function normalizeAngle(rad) {
  let a = (rad + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
}

function dampAngle(cur, target, lambda, dt) {
  return normalizeAngle(cur + normalizeAngle(target - cur) * (1 - Math.exp(-lambda * dt)));
}

function createParticlePool() {
  const items = [];
  for (let i = 0; i < MAX_PARTICLES; i++) {
    items.push({
      active: false,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      age: 0, maxAge: 0.5,
      size: 0.2,
      color: '#7ef2ff',
      kind: 'spark',
    });
  }
  return { items, cursor: 0 };
}

export function spawnParticle(world, x, y, z, vx, vy, vz, color, size = 0.18, maxAge = 0.45, kind = 'spark') {
  const p = world.particles.items[world.particles.cursor];
  world.particles.cursor = (world.particles.cursor + 1) % MAX_PARTICLES;
  p.active = true;
  p.x = x; p.y = y; p.z = z;
  p.vx = vx; p.vy = vy; p.vz = vz;
  p.age = 0; p.maxAge = maxAge;
  p.size = size; p.color = color; p.kind = kind;
}

function spawnBurst(world, x, y, z, color, count = 14, speed = 5.0, kind = 'petal') {
  for (let i = 0; i < count; i++) {
    const a = (Math.PI * 2 * i) / count + (i % 3) * 0.21;
    const spd = speed * (0.55 + ((i * 37) % 10) * 0.06);
    const vy = 1.6 + ((i * 53) % 10) * 0.35;
    spawnParticle(world, x, y, z, Math.cos(a) * spd, vy, Math.sin(a) * spd, color, 0.16 + (i % 3) * 0.05, 0.65, kind);
  }
}

function pushEvent(world, type, payload = {}) {
  world.events.push({ type, ...payload });
}

// Smooth circle vs oriented-box (OBB) collision resolution in XZ plane for narrow alleys & tunnels
export function resolveWallCollisions(world, entity, radius = PLAYER_RADIUS) {
  const walls = world.wallColliders || [];
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < walls.length; i++) {
      const w = walls[i];
      const dx = entity.x - w.x;
      const dz = entity.z - w.z;
      const cos = Math.cos(w.rotY || 0);
      const sin = Math.sin(w.rotY || 0);
      // Transform to box-local space
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;

      const cx = clamp(lx, -w.hx, w.hx);
      const cz = clamp(lz, -w.hz, w.hz);
      const ox = lx - cx;
      const oz = lz - cz;
      const distSq = ox * ox + oz * oz;

      if (distSq < radius * radius) {
        let pushLx = 0;
        let pushLz = 0;
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          pushLx = (ox / dist) * overlap;
          pushLz = (oz / dist) * overlap;
        } else {
          // Center inside box: eject along shallowest axis
          const penX = w.hx - Math.abs(lx);
          const penZ = w.hz - Math.abs(lz);
          if (penX < penZ) {
            pushLx = (lx >= 0 ? 1 : -1) * (penX + radius);
          } else {
            pushLz = (lz >= 0 ? 1 : -1) * (penZ + radius);
          }
        }
        // Transform push back to world space
        entity.x += pushLx * cos + pushLz * sin;
        entity.z += -pushLx * sin + pushLz * cos;
      }
    }
  }
}

export function createOpenWorld() {
  const bp = createOpenWorldBlueprint();
  const spawnY = terrainHeightAt(SPAWN_POS.x, SPAWN_POS.z);

  const world = {
    time: 0,
    playTime: 0,
    hitstop: 0,
    shake: 0,
    atmosphereIndex: 0,
    legendPoints: 0,
    shrinesHonored: 0,
    secretsFound: 0,
    bambooSliced: 0, // Harmonic Wind Chimes resonated
    springsVisited: 0,
    campsCleared: 0,
    enemiesDefeated: 0,
    perfectParries: 0,
    activeBiomeId: biomeAt(SPAWN_POS.x, SPAWN_POS.z).id,
    trackedTargetId: 'shrine_golden',
    windGustTimer: 0,
    windAngle: Math.PI,
    sensePulseTimer: 0, // Active Astral Resonance Sense reveal duration (reveals hidden nooks & secrets!)
    senseCooldown: 0,
    victory: false,
    defeated: false,
    defeatTimer: 0,
    victoryTime: 0,
    nearbyPrompt: null,
    events: [],
    player: {
      x: SPAWN_POS.x,
      y: spawnY,
      z: SPAWN_POS.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw: SPAWN_POS.yaw,
      faceX: Math.sin(SPAWN_POS.yaw),
      faceZ: Math.cos(SPAWN_POS.yaw),
      grounded: true,
      gliding: false,
      coyoteTimer: COYOTE_TIME,
      jumpBufferTimer: 0,
      sprinting: false,
      stamina: MAX_STAMINA,
      maxStamina: MAX_STAMINA,
      staminaExhausted: false,
      hp: 100,
      maxHp: 100,
      ghostHp: 100,
      resolve: 3,
      maxResolve: 3,
      ultimateEnergy: 100,
      maxUltimate: 100,
      ultimateAnimTimer: 0,
      hitFlash: 0,
      invulnTimer: 0,
      dodgeTimer: 0,
      dodgeCooldown: 0,
      attackPhase: 'none',
      attackTimer: 0,
      attackCombo: 0,
      parryTimer: 0,
      bowTimer: 0,
      landTimer: 0,
      healGlowTimer: 0,
      stepDist: 0,
      stridePhase: 0,
      squashX: 1,
      squashY: 1,
      swordDrawnTimer: 0,
    },
    ...bp,
    particles: createParticlePool(),
    arrows: { items: [], cursor: 0 },
  };

  updateGuidingWindBearing(world);
  return world;
}

export function getDiscoveryTotals(world) {
  const total =
    world.shrines.length +
    world.secrets.length +
    world.bambooStrikes.length +
    world.hotSprings.length;
  const found =
    world.shrinesHonored +
    world.secretsFound +
    world.bambooSliced +
    world.springsVisited;
  return { found, total };
}

// List all trackable open-world exploration points of interest
export function getAllObjectives(world) {
  const list = [];
  for (const sh of world.shrines) {
    list.push({
      id: sh.id,
      kind: 'shrine',
      name: sh.name,
      jp: sh.jp,
      biomeId: sh.biomeId,
      x: sh.x,
      z: sh.z,
      completed: sh.honored,
      fastTravelReady: sh.honored || sh.discovered,
    });
  }
  for (const sec of world.secrets) {
    list.push({
      id: sec.id,
      kind: 'secret',
      name: sec.found ? sec.name : 'Hidden Nook (?)',
      realName: sec.name,
      hint: sec.hint,
      jp: sec.jp,
      biomeId: sec.biomeId,
      x: sec.x,
      z: sec.z,
      completed: sec.found,
      fastTravelReady: sec.found,
    });
  }
  for (const bs of world.bambooStrikes) {
    list.push({
      id: bs.id,
      kind: 'bamboo',
      name: bs.name,
      jp: 'WIND CHIME',
      biomeId: bs.biomeId,
      x: bs.x,
      z: bs.z,
      completed: bs.sliced,
      fastTravelReady: false,
    });
  }
  for (const sp of world.hotSprings) {
    list.push({
      id: sp.id,
      kind: 'onsen',
      name: sp.name,
      jp: 'FAIRY SPRING',
      biomeId: sp.biomeId,
      x: sp.x,
      z: sp.z,
      completed: sp.visited,
      fastTravelReady: sp.visited,
    });
  }
  return list;
}

export function getGuidingWindTarget(world) {
  const objectives = getAllObjectives(world);
  let target = objectives.find((o) => o.id === world.trackedTargetId && !o.completed);
  if (!target) {
    const px = world.player.x;
    const pz = world.player.z;
    let bestDist = Infinity;
    for (const o of objectives) {
      if (o.completed) continue;
      const d = Math.hypot(o.x - px, o.z - pz);
      if (d < bestDist) {
        bestDist = d;
        target = o;
      }
    }
    if (target) world.trackedTargetId = target.id;
  }
  if (!target) {
    target = objectives[0];
  }
  const dx = target.x - world.player.x;
  const dz = target.z - world.player.z;
  const distance = Math.hypot(dx, dz);
  return {
    ...target,
    dx,
    dz,
    distance,
    angle: Math.atan2(dx, dz),
  };
}

export function updateGuidingWindBearing(world) {
  const tgt = getGuidingWindTarget(world);
  if (tgt) {
    world.windAngle = tgt.angle;
  }
  return tgt;
}

export function summonGuidingWind(world) {
  const tgt = updateGuidingWindBearing(world);
  world.windGustTimer = 3.2;
  const p = world.player;
  const dirX = Math.sin(world.windAngle);
  const dirZ = Math.cos(world.windAngle);
  for (let i = 0; i < 14; i++) {
    const spread = (i - 7) * 0.55;
    const sx = p.x - dirX * 2.5 - dirZ * spread;
    const sz = p.z - dirZ * 2.5 + dirX * spread;
    spawnParticle(
      world,
      sx, p.y + 0.8 + (i % 4) * 0.45, sz,
      dirX * (9 + (i % 4) * 2), 0.35, dirZ * (9 + (i % 4) * 2),
      i % 2 === 0 ? '#7ef5ff' : '#ffe6a3',
      0.16,
      0.75,
      'petal',
    );
  }
  pushEvent(world, 'wind_gust', { target: tgt });
  return tgt;
}

export function setTrackedObjective(world, targetId) {
  const objectives = getAllObjectives(world);
  if (!objectives.some((o) => o.id === targetId)) return false;
  world.trackedTargetId = targetId;
  summonGuidingWind(world);
  return true;
}

export function fastTravelToObjective(world, targetId) {
  const objectives = getAllObjectives(world);
  const obj = objectives.find((o) => o.id === targetId);
  if (!obj || !obj.fastTravelReady) return false;
  const p = world.player;
  p.x = obj.x + 2.6;
  p.z = obj.z + 2.6;
  resolveWallCollisions(world, p, PLAYER_RADIUS);
  p.y = terrainHeightAt(p.x, p.z);
  p.vx = 0; p.vy = 0; p.vz = 0;
  p.grounded = true;
  p.gliding = false;
  p.stamina = p.maxStamina;
  world.activeBiomeId = biomeAt(p.x, p.z).id;
  spawnBurst(world, p.x, p.y + 1.1, p.z, '#7ef5ff', 20, 5.2, 'petal');
  pushEvent(world, 'fast_travel', { target: obj });
  updateGuidingWindBearing(world);
  return true;
}

export function cycleAtmosphere(world) {
  world.atmosphereIndex = (world.atmosphereIndex + 1) % ATMOSPHERES.length;
  const atmo = ATMOSPHERES[world.atmosphereIndex];
  pushEvent(world, 'atmosphere_change', { atmosphere: atmo });
  return atmo;
}

// Peaceful Exploration Ability: Astral Resonance Sense (reveals nearby hidden nooks, alleys & keepsakes!)
export function triggerAstralBurst(world) {
  const p = world.player;
  if (world.senseCooldown > 0) return false;
  world.sensePulseTimer = 7.5;
  world.senseCooldown = 2.5;
  p.ultimateAnimTimer = 0.85;
  p.stamina = p.maxStamina;
  world.windGustTimer = Math.max(world.windGustTimer, 2.4);

  spawnBurst(world, p.x, p.y + 1.2, p.z, '#ffe49e', 20, 7.5, 'petal');
  spawnBurst(world, p.x, p.y + 1.4, p.z, '#64f0ff', 18, 6.2, 'spark');

  // Find nearest undiscovered secret nook within 65m to whisper a hint!
  let nearestSecret = null;
  let bestDist = Infinity;
  for (const sec of world.secrets) {
    if (sec.found) continue;
    const d = Math.hypot(sec.x - p.x, sec.z - p.z);
    if (d < bestDist) {
      bestDist = d;
      nearestSecret = sec;
    }
  }
  if (nearestSecret && bestDist < 75) {
    world.trackedTargetId = nearestSecret.id;
    updateGuidingWindBearing(world);
  }

  pushEvent(world, 'astral_sense', {
    nearestSecret,
    distance: Number.isFinite(bestDist) ? Math.round(bestDist) : null,
  });
  return true;
}

export function serializeOpenWorldSave(world) {
  return {
    v: 5,
    atmosphereIndex: world.atmosphereIndex,
    shrines: world.shrines.filter((s) => s.honored).map((s) => s.id),
    secrets: world.secrets.filter((s) => s.found).map((s) => s.id),
    bamboo: world.bambooStrikes.filter((b) => b.sliced).map((b) => b.id),
    springs: world.hotSprings.filter((sp) => sp.visited).map((sp) => sp.id),
    legendPoints: world.legendPoints,
    playTime: Math.round(world.playTime),
  };
}

export function applyOpenWorldSave(world, save) {
  if (!save || typeof save !== 'object') return;
  if (Number.isInteger(save.atmosphereIndex)) {
    world.atmosphereIndex = clamp(save.atmosphereIndex, 0, ATMOSPHERES.length - 1);
  }
  const shrineSet = new Set(Array.isArray(save.shrines) ? save.shrines : []);
  const secretSet = new Set(Array.isArray(save.secrets) ? save.secrets : []);
  const bambooSet = new Set(Array.isArray(save.bamboo) ? save.bamboo : []);
  const springSet = new Set(Array.isArray(save.springs) ? save.springs : []);

  world.shrinesHonored = 0;
  for (const sh of world.shrines) {
    if (shrineSet.has(sh.id)) {
      sh.honored = true;
      sh.discovered = true;
      world.shrinesHonored += 1;
    }
  }
  world.secretsFound = 0;
  for (const sec of world.secrets) {
    if (secretSet.has(sec.id)) {
      sec.found = true;
      sec.foundAnim = 1;
      world.secretsFound += 1;
    }
  }
  world.bambooSliced = 0;
  for (const bs of world.bambooStrikes) {
    if (bambooSet.has(bs.id)) {
      bs.sliced = true;
      bs.sliceAnim = 1;
      world.bambooSliced += 1;
    }
  }
  world.springsVisited = 0;
  for (const sp of world.hotSprings) {
    if (springSet.has(sp.id)) {
      sp.visited = true;
      world.springsVisited += 1;
    }
  }

  world.legendPoints = Number(save.legendPoints) || 0;
  world.playTime = Number(save.playTime) || 0;
  const totals = getDiscoveryTotals(world);
  world.victory = totals.found >= totals.total;
  updateGuidingWindBearing(world);
}

function checkExplorationVictory(world) {
  if (world.victory) return;
  const totals = getDiscoveryTotals(world);
  if (totals.found >= totals.total) {
    world.victory = true;
    world.victoryTime = world.playTime;
    pushEvent(world, 'victory', { total: totals.total, legendPoints: world.legendPoints });
  }
}

function handleWorldInteraction(world) {
  const p = world.player;

  // 1. Discover Hidden Secret Keepsake
  for (const sec of world.secrets) {
    if (sec.found) continue;
    if (Math.hypot(sec.x - p.x, sec.z - p.z) < 3.6) {
      sec.found = true;
      sec.foundAnim = 0.01;
      world.secretsFound += 1;
      world.legendPoints += 450;
      p.bowTimer = 0.65;
      p.healGlowTimer = 1.1;
      p.stamina = p.maxStamina;
      spawnBurst(world, sec.x, sec.y + 1.2, sec.z, '#ffe59e', 24, 5.4, 'petal');
      spawnBurst(world, sec.x, sec.y + 1.4, sec.z, '#64f0ff', 16, 4.2, 'spark');
      pushEvent(world, 'secret_found', { secret: sec, count: world.secretsFound });
      updateGuidingWindBearing(world);
      checkExplorationVictory(world);
      return true;
    }
  }

  // 2. Attune Space Anchor
  for (const sh of world.shrines) {
    if (Math.hypot(sh.x - p.x, sh.z - p.z) < 4.4) {
      if (!sh.honored) {
        sh.honored = true;
        sh.discovered = true;
        sh.pulse = 1.0;
        world.shrinesHonored += 1;
        world.legendPoints += 500;
        p.bowTimer = 0.85;
        p.healGlowTimer = 1.2;
        p.stamina = p.maxStamina;
        spawnBurst(world, sh.x, sh.y + 2.0, sh.z, '#64f0ff', 24, 5.2, 'petal');
        spawnBurst(world, sh.x, sh.y + 2.4, sh.z, '#ffe59e', 16, 4.4, 'spark');
        pushEvent(world, 'shrine_honored', { shrine: sh, count: world.shrinesHonored });
        updateGuidingWindBearing(world);
        checkExplorationVictory(world);
      } else {
        p.bowTimer = 0.6;
        sh.pulse = 0.8;
        p.stamina = p.maxStamina;
        summonGuidingWind(world);
      }
      return true;
    }
  }

  // 3. Harmonize Aether Wind Chime (grants a gentle updraft boost for Paragliding!)
  for (const bs of world.bambooStrikes) {
    if (Math.hypot(bs.x - p.x, bs.z - p.z) < 4.2) {
      if (!bs.sliced) {
        bs.sliced = true;
        bs.sliceAnim = 0.01;
        world.bambooSliced += 1;
        world.legendPoints += 350;
        pushEvent(world, 'bamboo_sliced', { stand: bs, count: world.bambooSliced });
        updateGuidingWindBearing(world);
        checkExplorationVictory(world);
      }
      // Updraft launch so player can immediately glide over the treetops & alleys!
      p.vy = 14.5;
      p.grounded = false;
      p.stamina = p.maxStamina;
      p.healGlowTimer = 0.8;
      spawnBurst(world, bs.x, bs.y + 1.4, bs.z, '#66f2c8', 22, 6.0, 'petal');
      pushEvent(world, 'wind_gust', {});
      return true;
    }
  }

  // 4. Rest at Celestial Fairy Spring
  for (const sp of world.hotSprings) {
    if (Math.hypot(sp.x - p.x, sp.z - p.z) < sp.radius + 2.4) {
      if (!sp.visited) {
        sp.visited = true;
        world.springsVisited += 1;
        world.legendPoints += 400;
        checkExplorationVictory(world);
      }
      p.stamina = p.maxStamina;
      p.bowTimer = 0.9;
      p.healGlowTimer = 1.6;
      spawnBurst(world, sp.x, sp.y + 0.9, sp.z, '#f9c2df', 22, 4.4, 'petal');
      pushEvent(world, 'onsen_rest', { spring: sp, count: world.springsVisited });
      updateGuidingWindBearing(world);
      return true;
    }
  }

  return false;
}

function updateFoxes(world, dt) {
  const p = world.player;
  for (const fx of world.foxes) {
    const sh = world.shrines.find((s) => s.id === fx.shrineId);
    const sec = world.secrets.find((s) => s.id === fx.shrineId);
    const goalDone = (sh && sh.honored) || (sec && sec.found);

    const distToPlayer = Math.hypot(p.x - fx.x, p.z - fx.z);
    const dxGoal = fx.targetX - fx.x;
    const dzGoal = fx.targetZ - fx.z;
    const distToGoal = Math.hypot(dxGoal, dzGoal);

    fx.barkTimer = Math.max(0, fx.barkTimer - dt);

    if (goalDone) {
      fx.state = 'arrived';
    } else if (fx.state === 'wait' && distToPlayer < 13.5) {
      fx.state = 'guide';
      fx.barkTimer = 0.8;
      spawnBurst(world, fx.x, fx.y + 0.8, fx.z, '#8ef7ff', 10, 3.2, 'petal');
      pushEvent(world, 'fox_bark', { fox: fx });
    }

    if (fx.state === 'guide') {
      if (distToGoal < 2.2) {
        fx.state = 'arrived';
      } else if (distToPlayer < 17) {
        const spd = distToPlayer < 6.5 ? 7.6 : 4.2;
        fx.x += (dxGoal / distToGoal) * spd * dt;
        fx.z += (dzGoal / distToGoal) * spd * dt;
        resolveWallCollisions(world, fx, 0.45);
        fx.yaw = dampAngle(fx.yaw, Math.atan2(dxGoal, dzGoal), 8, dt);
        fx.bobPhase += dt * spd * 1.9;
      } else {
        fx.yaw = dampAngle(fx.yaw, Math.atan2(p.x - fx.x, p.z - fx.z), 5, dt);
      }
    } else {
      fx.yaw = dampAngle(fx.yaw, Math.atan2(p.x - fx.x, p.z - fx.z), 3, dt);
    }
    fx.y = terrainHeightAt(fx.x, fx.z);
  }
}

function updateNearbyPrompt(world) {
  const p = world.player;
  world.nearbyPrompt = null;

  for (const sec of world.secrets) {
    if (!sec.found && Math.hypot(sec.x - p.x, sec.z - p.z) < 3.6) {
      world.nearbyPrompt = { action: 'E', label: `Discover ${sec.name}`, targetId: sec.id, kind: 'secret' };
      return;
    }
  }
  for (const sh of world.shrines) {
    if (Math.hypot(sh.x - p.x, sh.z - p.z) < 4.4) {
      world.nearbyPrompt = {
        action: 'E',
        label: sh.honored ? `Call Wind at ${sh.name}` : `Attune ${sh.name}`,
        targetId: sh.id,
        kind: 'shrine',
      };
      return;
    }
  }
  for (const bs of world.bambooStrikes) {
    if (Math.hypot(bs.x - p.x, bs.z - p.z) < 4.2) {
      world.nearbyPrompt = {
        action: 'E',
        label: bs.sliced ? `Ride Updraft (${bs.name})` : `Ring ${bs.name}`,
        targetId: bs.id,
        kind: 'bamboo',
      };
      return;
    }
  }
  for (const sp of world.hotSprings) {
    if (Math.hypot(sp.x - p.x, sp.z - p.z) < sp.radius + 2.4) {
      world.nearbyPrompt = {
        action: 'E',
        label: `Rest at ${sp.name}`,
        targetId: sp.id,
        kind: 'onsen',
      };
      return;
    }
  }
}

function updateParticles(world, dt) {
  for (const pt of world.particles.items) {
    if (!pt.active) continue;
    pt.age += dt;
    if (pt.age >= pt.maxAge) {
      pt.active = false;
      continue;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.z += pt.vz * dt;
    if (pt.kind === 'petal') {
      pt.vx *= 1 - 1.2 * dt;
      pt.vz *= 1 - 1.2 * dt;
      pt.vy += (0.5 - pt.vy) * 1.6 * dt;
    } else {
      pt.vy -= 10.5 * dt;
    }
  }
}

export function stepOpenWorld(world, input, rawDt) {
  const dt = clamp(rawDt, 0.001, 0.05);
  world.events.length = 0;
  world.time += dt;
  world.playTime += dt;

  const p = world.player;

  world.shake = Math.max(0, world.shake - dt * 2.4);
  world.windGustTimer = Math.max(0, world.windGustTimer - dt);
  world.sensePulseTimer = Math.max(0, world.sensePulseTimer - dt);
  world.senseCooldown = Math.max(0, world.senseCooldown - dt);
  p.bowTimer = Math.max(0, p.bowTimer - dt);
  p.landTimer = Math.max(0, (p.landTimer || 0) - dt);
  p.healGlowTimer = Math.max(0, p.healGlowTimer - dt);
  p.ultimateAnimTimer = Math.max(0, p.ultimateAnimTimer - dt);
  p.squashX += (1 - p.squashX) * (1 - Math.exp(-15 * dt));
  p.squashY += (1 - p.squashY) * (1 - Math.exp(-15 * dt));

  if (input.windPressed) {
    summonGuidingWind(world);
  }
  if (input.ultimatePressed || input.sensePressed) {
    triggerAstralBurst(world);
  }
  if (input.interactPressed) {
    handleWorldInteraction(world);
  }

  // Camera-relative 360-degree movement vector
  const camYaw = Number.isFinite(input.cameraYaw) ? input.cameraYaw : Math.PI;
  const fwdX = Math.sin(camYaw);
  const fwdZ = Math.cos(camYaw);
  const rightX = -fwdZ;
  const rightZ = fwdX;

  const inFwd = clamp(input.moveForward || 0, -1, 1);
  const inRight = clamp(input.moveRight || 0, -1, 1);
  let moveX = fwdX * inFwd + rightX * inRight;
  let moveZ = fwdZ * inFwd + rightZ * inRight;
  const moveLen = Math.hypot(moveX, moveZ);
  if (moveLen > 1e-4) {
    moveX /= moveLen;
    moveZ /= moveLen;
  }

  // Zelda Circular Stamina Wheel & Sprinting / Paragliding
  const wantsSprint = Boolean(input.sprintHeld) && moveLen > 0.15 && p.grounded && !p.staminaExhausted;
  p.sprinting = wantsSprint;
  if (p.gliding) {
    p.stamina = Math.max(0, p.stamina - 13.5 * dt);
    if (p.stamina <= 0.1) {
      p.staminaExhausted = true;
      p.gliding = false;
    }
  } else if (wantsSprint) {
    p.stamina = Math.max(0, p.stamina - 16.0 * dt);
    if (p.stamina <= 0.1) {
      p.staminaExhausted = true;
      p.sprinting = false;
    }
  } else if (p.grounded) {
    p.stamina = Math.min(p.maxStamina, p.stamina + 34.0 * dt);
    if (p.staminaExhausted && p.stamina >= 32) {
      p.staminaExhausted = false;
    }
  }

  const targetSpeed = p.gliding ? GLIDE_SPEED : (p.sprinting ? SPRINT_SPEED : WALK_SPEED);
  const accel = p.gliding ? 7.5 : (p.grounded ? 15.0 : 8.5);
  const desiredVx = moveX * targetSpeed * Math.min(1, moveLen);
  const desiredVz = moveZ * targetSpeed * Math.min(1, moveLen);
  p.vx += (desiredVx - p.vx) * (1 - Math.exp(-accel * dt));
  p.vz += (desiredVz - p.vz) * (1 - Math.exp(-accel * dt));

  if (moveLen > 0.12) {
    const targetYaw = Math.atan2(moveX, moveZ);
    p.yaw = dampAngle(p.yaw, targetYaw, p.gliding ? 7 : 13, dt);
    p.faceX = Math.sin(p.yaw);
    p.faceZ = Math.cos(p.yaw);
  }

  // Coyote + buffered jump & Zelda Astral Paraglider deployment
  if (p.grounded) {
    p.coyoteTimer = COYOTE_TIME;
    p.gliding = false;
  } else {
    p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
  }
  if (input.jumpPressed) p.jumpBufferTimer = JUMP_BUFFER;
  else p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);

  if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
    p.vy = JUMP_VEL;
    p.grounded = false;
    p.coyoteTimer = 0;
    p.jumpBufferTimer = 0;
    p.landTimer = 0;
    p.squashX = 0.94;
    p.squashY = 1.07;
    pushEvent(world, 'jump');
  }

  const groundClearance = p.y - terrainHeightAt(p.x, p.z);
  const canGlide = !p.grounded && p.vy < 0.6 && groundClearance > 0.65 && !p.staminaExhausted && p.stamina > 2;
  if (input.jumpHeld && canGlide) {
    if (!p.gliding) {
      p.gliding = true;
      p.squashX = 1.04;
      p.squashY = 0.97;
      spawnBurst(world, p.x, p.y + 1.4, p.z, '#8ef7ff', 10, 3.8, 'petal');
      pushEvent(world, 'glide_open');
    }
  } else {
    p.gliding = false;
  }

  // Integrate position
  p.x += p.vx * dt;
  p.z += p.vz * dt;
  if (p.gliding) {
    p.vy = Math.max(GLIDE_MAX_FALL, p.vy - GLIDE_GRAVITY * dt);
  } else {
    p.vy -= GRAVITY * dt;
  }
  p.y += p.vy * dt;

  // Keep player on dry island shore (soft coastal guard)
  const r = Math.hypot(p.x, p.z);
  const maxPlayableR = ISLAND_RADIUS - 10;
  if (r > maxPlayableR) {
    p.x = (p.x / r) * maxPlayableR;
    p.z = (p.z / r) * maxPlayableR;
  }
  if (terrainHeightAt(p.x, p.z) < SEA_LEVEL + 0.1) {
    const pull = 0.97;
    p.x *= pull;
    p.z *= pull;
  }

  // Solid circular landmarks (Astral Spire & Skyview Towers)
  for (const st of world.structures) {
    const dx = p.x - st.x;
    const dz = p.z - st.z;
    const d = Math.hypot(dx, dz);
    const minDist = st.radius + PLAYER_RADIUS;
    if (d < minDist && d > 1e-4) {
      p.x = st.x + (dx / d) * minDist;
      p.z = st.z + (dz / d) * minDist;
    }
  }

  // Solid Townhouses, Secret Tunnel walls & Jade Ruin Labyrinth walls (smooth sliding!)
  resolveWallCollisions(world, p, PLAYER_RADIUS);

  // Terrain ground clamp
  const groundY = terrainHeightAt(p.x, p.z);
  if (p.y <= groundY) {
    if (!p.grounded && p.vy < -3.2) {
      const heavyLand = p.vy < -10.5;
      p.squashX = heavyLand ? 1.08 : 1.05;
      p.squashY = heavyLand ? 0.92 : 0.95;
      p.landTimer = heavyLand ? 0.24 : 0.16;
      if (p.vy < -5.5) {
        pushEvent(world, 'land');
      }
    }
    p.y = groundY;
    p.vy = 0;
    p.grounded = true;
    p.gliding = false;
  } else if (p.grounded && p.y - groundY < 0.45 && p.vy <= 0) {
    p.y = groundY;
    p.vy = 0;
  } else {
    p.grounded = false;
  }

  // Locomotion stride & gentle dust/starlight footprints
  const hSpeed = Math.hypot(p.vx, p.vz);
  if (p.grounded && hSpeed > 0.5) {
    p.stepDist += hSpeed * dt;
    p.stridePhase += hSpeed * dt * 1.45;
  }

  // Auto-discover nearby Space Anchors
  for (const sh of world.shrines) {
    sh.pulse = Math.max(0, sh.pulse - dt * 0.8);
    if (!sh.discovered && Math.hypot(sh.x - p.x, sh.z - p.z) < 22) {
      sh.discovered = true;
    }
  }
  for (const bs of world.bambooStrikes) {
    if (bs.sliced && bs.sliceAnim < 1) {
      bs.sliceAnim = Math.min(1, bs.sliceAnim + dt * 2.2);
    }
  }
  for (const sec of world.secrets) {
    if (sec.found && sec.foundAnim < 1) {
      sec.foundAnim = Math.min(1, sec.foundAnim + dt * 1.8);
    }
  }

  // Region transitions
  const curBiome = biomeAt(p.x, p.z);
  if (curBiome.id !== world.activeBiomeId) {
    world.activeBiomeId = curBiome.id;
    pushEvent(world, 'biome_enter', { biome: curBiome });
  }

  updateFoxes(world, dt);
  updateParticles(world, dt);
  updateNearbyPrompt(world);
  updateGuidingWindBearing(world);
}

export function getActiveBiome(world) {
  return biomeAt(world.player.x, world.player.z);
}

export function getActiveAtmosphere(world) {
  return ATMOSPHERES[world.atmosphereIndex] || ATMOSPHERES[0];
}
