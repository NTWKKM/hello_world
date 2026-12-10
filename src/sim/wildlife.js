// Reactive Ambient Wildlife across all 9 Districts (Node-safe, pure logic).
// Populates every district with:
//  1. Stray Alley Cats  — sleep in afternoon sun, prowl at dusk/night, shelter under awnings in rain, approach gentle players or dart from sprinters
//  2. Harbor Seagulls   — perch on bollards/roofs or wheel overhead; startle & flap skyward on player proximity; roost in mist/night
//  3. Evening Fireflies — emerge smoothly at golden hour & night across districts, scatter/swirl around the player's motion, fade in glaring sun

import { DISTRICTS, PLATFORMS, SHELTERS, groundYAt } from '../data/world_data.js';

const CAT_COATS = [
  { name: 'Ginger Tabby', body: '#d98a4a', patch: '#b5632f', belly: '#f2dec4' },
  { name: 'Calico', body: '#f0e9df', patch: '#d4743b', belly: '#363236' },
  { name: 'Tuxedo', body: '#2c3038', patch: '#22252c', belly: '#ece8df' },
  { name: 'Siamese', body: '#e3d5be', patch: '#4d3b32', belly: '#efe5d6' },
  { name: 'Charcoal', body: '#454a54', patch: '#2d3138', belly: '#7c828c' },
];

function hash(n) {
  const s = Math.sin(n * 91.345 + 17.13) * 43758.5453;
  return s - Math.floor(s);
}

function sheltersInDistrict(districtId) {
  return SHELTERS.filter((s) => s.district === districtId);
}

function platformsInDistrict(districtId) {
  return PLATFORMS.filter((p) => p.district === districtId);
}

export function createWildlife() {
  const cats = [];
  const gulls = [];
  const fireflies = [];
  let seed = 1;

  for (const d of DISTRICTS) {
    const distShelters = sheltersInDistrict(d.id);
    const distPlatforms = platformsInDistrict(d.id);

    // 1. Stray Alley Cats (all 9 districts)
    for (let i = 0; i < d.catCount; i++) {
      seed++;
      const onAwning = i % 3 === 2 && distPlatforms.length > 0;
      let x = d.x0 + 160 + (i / Math.max(1, d.catCount)) * (d.x1 - d.x0 - 320) + (hash(seed) - 0.5) * 90;
      let baseY = groundYAt(x);
      let perchPlatform = null;
      if (onAwning) {
        perchPlatform = distPlatforms[i % distPlatforms.length];
        const sideLeft = hash(seed * 7) > 0.5;
        x = sideLeft
          ? Math.min(perchPlatform.x1 - 24, perchPlatform.x0 + 30)
          : Math.max(perchPlatform.x0 + 24, perchPlatform.x1 - 30);
        baseY = perchPlatform.y - 4;
      }
      const coat = CAT_COATS[(seed + d.index) % CAT_COATS.length];
      cats.push({
        id: `cat_${d.id}_${i}`,
        district: d.id,
        name: `${coat.name} (${d.name})`,
        coat,
        x,
        y: baseY,
        homeX: x,
        vx: 0,
        dir: hash(seed * 2) > 0.5 ? 1 : -1,
        perchPlatform,
        state: 'groom', // 'sleep' | 'groom' | 'prowl' | 'curious' | 'startled' | 'shelter'
        timer: 1.5 + hash(seed * 3) * 3,
        tailPhase: hash(seed * 5) * Math.PI * 2,
        purrTimer: 0,
        petCount: 0,
        minX: perchPlatform ? perchPlatform.x0 + 14 : d.x0 + 60,
        maxX: perchPlatform ? perchPlatform.x1 - 14 : d.x1 - 60,
        shelterX: distShelters[i % Math.max(1, distShelters.length)]?.cx ?? x,
      });
    }

    // 2. Harbor Seagulls (highest in coastal districts, coastal wanderers in adjacent districts)
    for (let i = 0; i < d.gullCount; i++) {
      seed++;
      const perchedStart = i % 2 === 0;
      let perchX = d.x0 + 140 + (i / Math.max(1, d.gullCount)) * (d.x1 - d.x0 - 280);
      let perchY = groundYAt(perchX);
      if (distPlatforms.length > 0 && i % 3 === 1) {
        const pl = distPlatforms[i % distPlatforms.length];
        perchX = pl.x0 + 24 + hash(seed * 7) * Math.max(20, pl.x1 - pl.x0 - 48);
        perchY = pl.y;
      }
      gulls.push({
        id: `gull_${d.id}_${i}`,
        district: d.id,
        x: perchX,
        y: perchedStart ? perchY : perchY - 125 - hash(seed * 11) * 95,
        perchX,
        perchY,
        vx: perchedStart ? 0 : (hash(seed * 13) > 0.5 ? 65 : -65),
        vy: 0,
        dir: hash(seed * 17) > 0.5 ? 1 : -1,
        state: perchedStart ? 'perched' : 'soaring', // 'perched' | 'alert' | 'takeoff' | 'soaring' | 'returning'
        wingPhase: hash(seed * 19) * Math.PI * 2,
        soarCenterX: perchX,
        soarAlt: perchY - 140 - hash(seed * 23) * 90,
        timer: 2 + hash(seed * 29) * 4,
        startledJustNow: false,
      });
    }

    // 3. Evening Fireflies (all 9 districts, weighted by district greenery/water/astral charm)
    for (let i = 0; i < d.fireflyCount; i++) {
      seed++;
      const homeX = d.x0 + 90 + hash(seed * 31) * (d.x1 - d.x0 - 180);
      const homeY = groundYAt(homeX) - 24 - hash(seed * 37) * 145;
      fireflies.push({
        id: `ff_${d.id}_${i}`,
        district: d.id,
        x: homeX,
        y: homeY,
        homeX,
        homeY,
        vx: 0,
        vy: 0,
        phase: hash(seed * 41) * Math.PI * 2,
        pulseSpeed: 1.9 + hash(seed * 43) * 1.6,
        alpha: 0,
        flare: 0,
        hue: d.id === 'astral_terminus' ? '#7ff2ff' : d.id === 'night_market' ? '#ffd97a' : '#d8ff72',
        sheltered: i % 4 === 0, // A few hover under trees/eaves even in rain
      });
    }
  }

  return { cats, gulls, fireflies };
}

export function stepWildlife(wildlife, player, weather, clock, dt) {
  const playerSpeed = Math.hypot(player.vx, player.vy);
  const heavyRain = weather.current === 'monsoon' || weather.rainIntensity > 0.55;
  const glaringSun = weather.current === 'sun' && !clock.isNight && weather.sunGlare > 0.5;
  const seaMist = weather.current === 'mist' && !heavyRain;
  const events = [];

  // ---- 1. Stray Alley Cats ----
  for (const cat of wildlife.cats) {
    const dx = player.x - cat.x;
    const dy = player.y - cat.y;
    const dist = Math.hypot(dx, dy);

    cat.tailPhase += dt * (cat.state === 'startled' ? 11 : cat.state === 'curious' ? 5.2 : 2.3);
    cat.purrTimer = Math.max(0, cat.purrTimer - dt);

    if (heavyRain && !cat.perchPlatform) {
      // Take shelter under nearest shop awning when monsoon rain pours!
      const sdx = cat.shelterX - cat.x;
      if (Math.abs(sdx) > 10) {
        cat.state = 'shelter';
        cat.dir = Math.sign(sdx);
        cat.vx = cat.dir * 125;
        cat.x += cat.vx * dt;
      } else {
        cat.state = 'shelter';
        cat.vx = 0;
      }
    } else if (dist < 145 && playerSpeed > 225) {
      // Player sprinting or biking right toward the cat -> startle & bolt away!
      cat.state = 'startled';
      cat.dir = dx >= 0 ? -1 : 1;
      cat.vx = cat.dir * 175;
      cat.x += cat.vx * dt;
      cat.timer = 1.6;
    } else if (cat.state === 'startled' && cat.timer > 0) {
      cat.timer -= dt;
      cat.x += cat.vx * dt;
      cat.vx *= Math.exp(-3.5 * dt);
    } else if (dist < 120 && playerSpeed <= 225) {
      // Gentle player proximity -> curious approach & affectionate tail-up!
      cat.state = 'curious';
      cat.dir = dx >= 0 ? 1 : -1;
      if (Math.abs(dx) > 36 && Math.abs(dy) < 60) {
        cat.vx = cat.dir * 46;
        cat.x += cat.vx * dt;
      } else {
        cat.vx = 0;
      }
    } else if (glaringSun) {
      // Curl up and nap in warm afternoon sun!
      cat.state = 'sleep';
      cat.vx = 0;
    } else if (clock.isNight || clock.goldenFactor > 0.35) {
      // Dusk & night: stray alley cats actively prowl their alleyways & awnings!
      cat.state = 'prowl';
      cat.timer -= dt;
      if (cat.timer <= 0) {
        cat.timer = 2.8 + Math.abs(Math.sin(cat.homeX)) * 3;
        cat.dir *= -1;
      }
      cat.vx = cat.dir * 42;
      cat.x += cat.vx * dt;
    } else {
      // Calm daytime grooming & short wandering
      cat.timer -= dt;
      if (cat.timer <= 0) {
        cat.state = cat.state === 'groom' ? 'prowl' : 'groom';
        cat.timer = 2.6 + (cat.homeX % 3);
        if (cat.state === 'prowl') cat.dir = cat.x > cat.homeX ? -1 : 1;
      }
      cat.vx = cat.state === 'prowl' ? cat.dir * 30 : 0;
      cat.x += cat.vx * dt;
    }

    if (cat.x < cat.minX) { cat.x = cat.minX; cat.dir = 1; cat.vx = 0; }
    if (cat.x > cat.maxX) { cat.x = cat.maxX; cat.dir = -1; cat.vx = 0; }
    cat.y = cat.perchPlatform ? cat.perchPlatform.y : groundYAt(cat.x);
  }

  // ---- 2. Harbor Seagulls ----
  for (const g of wildlife.gulls) {
    g.startledJustNow = false;
    const dx = player.x - g.x;
    const dy = (player.y - 24) - g.y;
    const dist = Math.hypot(dx, dy);
    const roostBias = clock.isNight || heavyRain || seaMist;

    if (g.state === 'perched' || g.state === 'alert') {
      g.vx = 0;
      g.vy = 0;
      g.wingPhase = 0;
      if (dist < 120) {
        // Startle and burst into skyward arcing flight!
        g.state = 'takeoff';
        g.dir = dx >= 0 ? -1 : 1;
        g.vx = g.dir * 138;
        g.vy = -132;
        g.timer = 0.75;
        g.startledJustNow = true;
        events.push({ type: 'gull_startle', x: g.x, y: g.y });
      } else if (dist < 190) {
        g.state = 'alert';
        g.dir = dx >= 0 ? 1 : -1;
      } else {
        g.state = 'perched';
        g.timer -= dt;
        // Take off naturally to wheel in daytime sunshine
        if (!roostBias && g.timer <= 0) {
          g.state = 'takeoff';
          g.vx = g.dir * 95;
          g.vy = -90;
          g.timer = 0.8;
        }
      }
    } else if (g.state === 'takeoff') {
      g.timer -= dt;
      g.wingPhase += dt * 18;
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      g.vy += 45 * dt;
      if (g.timer <= 0 || g.y <= g.soarAlt) {
        g.state = 'soaring';
        g.timer = roostBias ? 3.0 : 6.5;
      }
    } else if (g.state === 'soaring') {
      g.timer -= dt;
      g.wingPhase += dt * 7.5;
      const pull = (g.soarCenterX - g.x) * 0.45;
      g.vx += pull * dt;
      g.vx = Math.max(-130, Math.min(130, g.vx));
      if (Math.abs(g.vx) < 42) g.vx = (g.dir || 1) * 68;
      g.dir = g.vx >= 0 ? 1 : -1;
      const targetY = g.soarAlt + Math.sin(g.wingPhase * 0.45) * 18;
      g.vy = (targetY - g.y) * 1.8;
      g.x += g.vx * dt;
      g.y += g.vy * dt;

      if (g.timer <= 0 && dist > 230 && (roostBias || Math.abs(g.x - g.perchX) < 160)) {
        g.state = 'returning';
      }
    } else if (g.state === 'returning') {
      g.wingPhase += dt * 10;
      const rx = g.perchX - g.x;
      const ry = g.perchY - g.y;
      const rd = Math.hypot(rx, ry);
      if (dist < 125) {
        // Abort landing if player is too close!
        g.state = 'takeoff';
        g.vx = (dx >= 0 ? -1 : 1) * 125;
        g.vy = -110;
        g.timer = 0.6;
      } else if (rd < 8) {
        g.x = g.perchX;
        g.y = g.perchY;
        g.vx = 0;
        g.vy = 0;
        g.state = 'perched';
        g.timer = 4.5;
      } else {
        const spd = Math.min(115, Math.max(48, rd * 1.4));
        g.vx = (rx / rd) * spd;
        g.vy = (ry / rd) * spd;
        g.dir = g.vx >= 0 ? 1 : -1;
        g.x += g.vx * dt;
        g.y += g.vy * dt;
      }
    }
  }

  // ---- 3. Evening Fireflies ----
  // Emerge during Golden Hour & Night; hide in bright day & glaring sun; rain damps unsheltered swarms
  const baseFireflyActivity = clock.fireflyTimeFactor * (1 - weather.sunGlare * 0.92);

  for (const ff of wildlife.fireflies) {
    const rainPenalty = ff.sheltered ? 0.45 : 0.9;
    const targetAlpha = Math.max(0, baseFireflyActivity * (1 - weather.rainIntensity * rainPenalty));
    ff.alpha += (targetAlpha - ff.alpha) * (1 - Math.exp(-2.8 * dt));
    ff.phase += dt * ff.pulseSpeed;
    ff.flare = Math.max(0, ff.flare - dt * 1.8);

    if (ff.alpha < 0.02) continue;

    // Gentle organic figure-8 drift around home anchor
    const driftX = ff.homeX + Math.sin(ff.phase * 0.7) * 28;
    const driftY = ff.homeY + Math.cos(ff.phase * 1.1) * 18;
    ff.vx += (driftX - ff.x) * 1.4 * dt;
    ff.vy += (driftY - ff.y) * 1.4 * dt;

    // Reactive scatter & luminous swirl when player walks or jumps through the swarm!
    const px = ff.x - player.x;
    const py = ff.y - (player.y - 26);
    const dist = Math.hypot(px, py);
    if (dist < 130 && dist > 1) {
      const push = (1 - dist / 130) * (140 + Math.min(200, playerSpeed * 0.65));
      // Radial scatter + slight upward swirl + player wake carry
      ff.vx += ((px / dist) * push + player.vx * 0.25) * dt * 2.2;
      ff.vy += ((py / dist) * push - 55) * dt * 2.2;
      ff.flare = Math.min(1, ff.flare + dt * 3.2);
    }

    const damp = Math.exp(-2.6 * dt);
    ff.vx *= damp;
    ff.vy *= damp;
    ff.x += ff.vx * dt;
    ff.y += ff.vy * dt;
  }

  return events;
}

export function petAlleyCat(cat) {
  cat.purrTimer = 2.8;
  cat.petCount += 1;
  cat.state = 'curious';
  cat.vx = 0;
  return cat;
}
