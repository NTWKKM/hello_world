// Pure 2D Player Particle Trail Simulation (Node-safe, zero DOM).
// Emits crisp pixel-art water spray, lantern embers, and starlight sparkles behind the player
// when sprinting or riding the city bicycle through stormy weather or glowing districts.

export const SPRINT_TRAIL_SPEED = 245;
export const BIKE_TRAIL_SPEED = 165;

const STORM_PALETTE = ['#e6f6ff', '#bfe4ff', '#7cc4e0', '#77b1a5'];

export const GLOWING_DISTRICT_PROFILES = {
  night_market: {
    shape: 'ember',
    glowSprite: 'glowCrimson',
    altGlowSprite: 'glowAmber',
    palette: ['#fff2be', '#ffd966', '#f7a074', '#e85d56'],
    buoyancy: -42,
    intensity: 1.0,
  },
  salt_flats: {
    shape: 'star',
    glowSprite: 'glowCyan',
    altGlowSprite: 'glowAmber',
    palette: ['#fffef2', '#d2f7ff', '#7ff2ff', '#ffe2a8'],
    buoyancy: -26,
    intensity: 0.9,
  },
  hanging_rooftops: {
    shape: 'ember',
    glowSprite: 'glowAmber',
    altGlowSprite: 'glowFirefly',
    palette: ['#fff8d6', '#ffd966', '#f7a074', '#ffbe78'],
    buoyancy: -52,
    intensity: 1.0,
  },
  astral_terminus: {
    shape: 'star',
    glowSprite: 'glowCyan',
    altGlowSprite: 'glowFirefly',
    palette: ['#fffef4', '#b8f7ff', '#7ff2ff', '#9eaaff'],
    buoyancy: -38,
    intensity: 1.15,
  },
};

const EVENING_GLOW_FALLBACK = {
  shape: 'ember',
  glowSprite: 'glowFirefly',
  altGlowSprite: 'glowAmber',
  palette: ['#fff8cf', '#f7e58c', '#f7a074', '#a8f2c8'],
  buoyancy: -34,
  intensity: 0.72,
};

// Determine whether the current environment triggers stormy spray, district glow trails, or both.
export function resolveTrailStyle(district, weather, clock) {
  const rain = weather?.rainIntensity ?? 0;
  const stormy = rain >= 0.45;

  const districtProfile = district ? GLOWING_DISTRICT_PROFILES[district.id] || null : null;
  const isFireflyNight = Boolean(
    district &&
    district.id === 'civic_park' &&
    (clock?.fireflyTimeFactor ?? 0) >= 0.5 &&
    rain < 0.75,
  );
  const glowProfile = districtProfile || (isFireflyNight ? EVENING_GLOW_FALLBACK : null);
  const glowing = Boolean(glowProfile);

  if (!stormy && !glowing) {
    return {
      active: false,
      stormy: false,
      glowing: false,
      mode: 'none',
      stormIntensity: 0,
      glowProfile: null,
    };
  }

  return {
    active: true,
    stormy,
    glowing,
    mode: stormy && glowing ? 'storm_glow' : stormy ? 'storm' : 'glow',
    stormIntensity: stormy ? Math.min(1, 0.55 + (rain - 0.45) * 0.9) : 0,
    glowProfile,
  };
}

// Check if the player is actively sprinting or cycling fast enough to kick up a trail.
export function isTrailLocomotionActive(player) {
  if (!player) return { active: false, isBike: false, speedRatio: 0 };
  const speed = Math.abs(player.vx || 0);
  if (player.bikeActive) {
    const active = speed >= BIKE_TRAIL_SPEED;
    const speedRatio = active ? Math.min(1.25, (speed - BIKE_TRAIL_SPEED) / 220 + 0.45) : 0;
    return { active, isBike: true, speedRatio };
  }
  const active = speed >= SPRINT_TRAIL_SPEED;
  const speedRatio = active ? Math.min(1.0, (speed - SPRINT_TRAIL_SPEED) / 80 + 0.45) : 0;
  return { active, isBike: false, speedRatio };
}

export function createTrailSystem(maxParticles = 104) {
  return {
    particles: [],
    spawnCarry: 0,
    maxParticles,
    rngState: 0x1a2b3c4d,
  };
}

function nextRand(trails) {
  // Fast deterministic LCG (0..1) so simulation & unit tests are repeatable with zero allocations.
  trails.rngState = (Math.imul(trails.rngState, 1664525) + 1013904223) >>> 0;
  return trails.rngState / 4294967296;
}

function spawnParticle(trails, player, style, loco, kind) {
  const dir = player.vx !== 0 ? Math.sign(player.vx) : (player.facing || 1);
  const r1 = nextRand(trails);
  const r2 = nextRand(trails);
  const r3 = nextRand(trails);

  const behindOffset = loco.isBike ? 20 + r1 * 10 : 12 + r1 * 8;
  const originX = player.x - dir * behindOffset;

  if (kind === 'storm') {
    const bikeLift = loco.isBike ? 1.35 : 1.05;
    const shape = r2 > 0.68 ? 'streak' : r2 < 0.2 ? 'mist' : 'droplet';
    const paletteIdx = Math.floor(r3 * STORM_PALETTE.length) % STORM_PALETTE.length;
    return {
      kind: 'storm',
      shape,
      x: originX,
      y: player.y - (loco.isBike ? 4 + r2 * 14 : 2 + r2 * 8),
      vx: -dir * (58 + r1 * 86) * loco.speedRatio,
      vy: shape === 'mist' ? -(26 + r2 * 28) : -(82 + r2 * 96) * bikeLift,
      gravity: shape === 'mist' ? -10 : 410,
      drag: shape === 'mist' ? 2.4 : 1.6,
      age: 0,
      maxAge: 0.42 + r3 * 0.28,
      size: r1 > 0.42 ? 4 : 2,
      color: STORM_PALETTE[paletteIdx],
      glowSprite: null,
      phase: r2 * Math.PI * 2,
    };
  }

  const prof = style.glowProfile;
  const paletteIdx = Math.floor(r3 * prof.palette.length) % prof.palette.length;
  const verticalSpan = loco.isBike ? 40 : 44;
  return {
    kind: 'glow',
    shape: prof.shape,
    x: originX - dir * (r2 * 8),
    y: player.y - (6 + r1 * verticalSpan),
    vx: -dir * (30 + r1 * 56) * loco.speedRatio,
    vy: prof.buoyancy * (0.55 + r2 * 0.85),
    gravity: -20, // gentle upward drift
    drag: 2.0,
    age: 0,
    maxAge: 0.56 + r3 * 0.42,
    size: r1 > 0.38 ? 4 : 2,
    color: prof.palette[paletteIdx],
    glowSprite: r2 > 0.35 ? prof.glowSprite : prof.altGlowSprite,
    phase: r2 * Math.PI * 2,
  };
}

export function stepTrailSystem(trails, player, district, weather, clock, dt) {
  if (!trails || dt <= 0) return;

  const style = resolveTrailStyle(district, weather, clock);
  const loco = isTrailLocomotionActive(player);

  // Spawn behind player while sprinting or biking through stormy or glowing districts
  // (grounded for storm road spray; glowing trails also linger lightly during low hops/jumps)
  const canSpawnStorm = style.stormy && player.grounded;
  const canSpawnGlow = style.glowing && (player.grounded || Math.abs(player.vy) < 260);

  if (loco.active && (canSpawnStorm || canSpawnGlow)) {
    const baseRate = loco.isBike ? 34 : 26;
    const modeBoost = style.mode === 'storm_glow' ? 1.45 : 1.0;
    const glowBoost = style.glowProfile ? style.glowProfile.intensity : 1.0;
    const rate = baseRate * loco.speedRatio * modeBoost * Math.max(style.stormIntensity, glowBoost);

    trails.spawnCarry += rate * dt;
    let spawnCount = Math.min(8, Math.floor(trails.spawnCarry));
    trails.spawnCarry -= spawnCount;

    while (spawnCount > 0) {
      spawnCount -= 1;
      let kind = 'glow';
      if (canSpawnStorm && canSpawnGlow) {
        kind = nextRand(trails) < 0.52 ? 'storm' : 'glow';
      } else if (canSpawnStorm) {
        kind = 'storm';
      }

      if (trails.particles.length >= trails.maxParticles) {
        trails.particles.shift();
      }
      trails.particles.push(spawnParticle(trails, player, style, loco, kind));
    }
  } else {
    trails.spawnCarry = 0;
  }

  // Integrate active particles and prune expired ones
  let writeIdx = 0;
  for (let i = 0; i < trails.particles.length; i++) {
    const p = trails.particles[i];
    p.age += dt;
    if (p.age >= p.maxAge) continue;

    const damp = Math.exp(-p.drag * dt);
    p.vx *= damp;
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.phase += dt * 9;

    // Storm water droplets flatten and expire on street contact
    if (p.kind === 'storm' && p.y > player.y + 4 && p.vy > 0) {
      p.y = player.y + 4;
      p.vy *= -0.22;
      p.vx *= 0.55;
      p.age += dt * 1.4;
      if (p.age >= p.maxAge) continue;
    }

    trails.particles[writeIdx++] = p;
  }
  trails.particles.length = writeIdx;
}
