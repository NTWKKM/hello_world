// Pedestrian NPC Pathing & Weather-Reactive Simulation (Node-safe, pure logic).
// Pedestrians dynamically alter their routes, speeds, umbrella state, and pausing behavior
// in response to Monsoon Downpour, Coastal Sea Mist, and Glaring Afternoon Sun.

import { DISTRICTS, SHELTERS, groundYAt } from '../data/world_data.js';

const COAT_COLORS = ['#c45b47', '#3f768c', '#d1984b', '#5d8563', '#7f5e8a', '#b87654', '#4d658a'];
const UMBRELLA_COLORS = ['#e05a47', '#f0b854', '#4ca8bd', '#d97ca0', '#63b582', '#ebe4d5'];

function seeded(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function createPedestrians() {
  const list = [];
  let idx = 0;
  for (const d of DISTRICTS) {
    const count = 4;
    for (let i = 0; i < count; i++) {
      idx++;
      const frac = 0.14 + (i / count) * 0.72 + (seeded(idx) - 0.5) * 0.08;
      const x = Math.round(d.x0 + frac * (d.x1 - d.x0));
      list.push({
        id: `ped_${d.id}_${i}`,
        district: d.id,
        x,
        y: groundYAt(x),
        vx: 0,
        dir: seeded(idx * 3) > 0.5 ? 1 : -1,
        baseSpeed: 48 + seeded(idx * 7) * 26,
        minX: d.x0 + 70,
        maxX: d.x1 - 70,
        coatColor: COAT_COLORS[idx % COAT_COLORS.length],
        umbrellaColor: UMBRELLA_COLORS[(idx * 2) % UMBRELLA_COLORS.length],
        height: 40 + (idx % 3) * 3,
        umbrella: false,
        inShelter: false,
        behavior: 'stroll', // 'sheltering' | 'hurry_to_shelter' | 'stroll_mist' | 'admiring_mist' | 'seeking_shade' | 'cooling_in_shade' | 'stroll'
        targetX: null,
        pauseTimer: seeded(idx * 11) * 2.5,
        walkPhase: seeded(idx * 13) * Math.PI * 2,
        fanning: false,
      });
    }
  }
  return list;
}

function findNearestShelter(x, districtId) {
  let best = null;
  let bestD = Infinity;
  for (const s of SHELTERS) {
    if (s.district !== districtId) continue;
    const d = Math.abs(s.cx - x);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

function isInsideShelter(x, districtId) {
  for (const s of SHELTERS) {
    if (s.district !== districtId) continue;
    if (x >= s.x0 + 8 && x <= s.x1 - 8) return s;
  }
  return null;
}

export function stepPedestrians(pedestrians, weather, clock, dt) {
  const mode = weather.current;
  const heavyRain = mode === 'monsoon' || weather.rainIntensity > 0.45;
  const seaMist = mode === 'mist' && !heavyRain;
  const glaringSun = mode === 'sun' && !clock.isNight;

  for (let i = 0; i < pedestrians.length; i++) {
    const p = pedestrians[i];
    const currentShelter = isInsideShelter(p.x, p.district);
    p.inShelter = Boolean(currentShelter);
    p.fanning = false;

    if (heavyRain) {
      // MONSOON DOWNPOUR: Pop open umbrellas and hurry toward the nearest covered awning/canopy!
      p.umbrella = !p.inShelter || weather.rainIntensity > 0.72;
      if (currentShelter) {
        // Under shelter: huddle calmly, occasionally pace slightly within the awning dry zone
        p.behavior = 'sheltering';
        p.pauseTimer -= dt;
        if (p.pauseTimer <= 0) {
          const span = Math.max(16, (currentShelter.x1 - currentShelter.x0) - 26);
          p.targetX = currentShelter.x0 + 13 + seeded(i * 19 + Math.floor(clock.minutes * 10)) * span;
          p.pauseTimer = 3.2 + (i % 4) * 0.9;
        }
        const dx = (p.targetX ?? currentShelter.cx) - p.x;
        if (Math.abs(dx) > 4) {
          const spd = p.baseSpeed * 0.42;
          p.dir = Math.sign(dx);
          p.vx = p.dir * spd;
          p.x += p.vx * dt;
        } else {
          p.vx = 0;
        }
      } else {
        // Outside in rain: sprint briskly with umbrella tilted into the wind toward the nearest shelter!
        p.behavior = 'hurry_to_shelter';
        const nearest = findNearestShelter(p.x, p.district);
        if (nearest) {
          p.targetX = nearest.cx;
          const dx = nearest.cx - p.x;
          p.dir = dx >= 0 ? 1 : -1;
          p.vx = p.dir * p.baseSpeed * 1.52;
          p.x += p.vx * dt;
        }
      }
    } else if (seaMist) {
      // COASTAL SEA MIST: Lower umbrellas, slow relaxed stroll, periodic scenic pauses looking into the mist
      p.umbrella = false;
      p.pauseTimer -= dt;
      if (p.behavior === 'admiring_mist') {
        p.vx = 0;
        if (p.pauseTimer <= 0) {
          p.behavior = 'stroll_mist';
          p.pauseTimer = 5.0 + (i % 5) * 1.4;
          if (seeded(i * 23 + Math.floor(p.x)) > 0.65) p.dir *= -1;
        }
      } else {
        p.behavior = 'stroll_mist';
        p.vx = p.dir * p.baseSpeed * 0.68;
        p.x += p.vx * dt;
        if (p.x <= p.minX) { p.x = p.minX; p.dir = 1; }
        if (p.x >= p.maxX) { p.x = p.maxX; p.dir = -1; }
        if (p.pauseTimer <= 0) {
          p.behavior = 'admiring_mist';
          p.pauseTimer = 2.6 + (i % 3) * 1.1;
        }
      }
    } else if (glaringSun) {
      // GLARING AFTERNOON SUN: Cross open sunlit streets briskly, slow & pause under shaded awnings fanning themselves
      p.umbrella = false;
      if (currentShelter) {
        p.behavior = 'cooling_in_shade';
        p.fanning = true;
        p.pauseTimer -= dt;
        if (p.pauseTimer > 0) {
          p.vx = p.dir * p.baseSpeed * 0.55;
          p.x += p.vx * dt;
        } else if (p.pauseTimer > -2.2) {
          p.vx = 0; // Pause briefly in cool awning shade
        } else {
          p.pauseTimer = 4.2 + (i % 4);
        }
      } else {
        p.behavior = 'seeking_shade';
        p.vx = p.dir * p.baseSpeed * 1.24; // Hurry across hot sunlit gaps
        p.x += p.vx * dt;
      }
      if (p.x <= p.minX) { p.x = p.minX; p.dir = 1; }
      if (p.x >= p.maxX) { p.x = p.maxX; p.dir = -1; }
    } else {
      // Mild evening/night patrol
      p.umbrella = false;
      p.behavior = 'stroll';
      p.vx = p.dir * p.baseSpeed * 0.85;
      p.x += p.vx * dt;
      if (p.x <= p.minX) { p.x = p.minX; p.dir = 1; }
      if (p.x >= p.maxX) { p.x = p.maxX; p.dir = -1; }
    }

    p.x = Math.max(p.minX, Math.min(p.maxX, p.x));
    p.y = groundYAt(p.x);
    p.walkPhase += Math.abs(p.vx) * dt * 0.14;
  }
}
