// Exploration State, Persistence, Interaction Lookup, & 35mm Camera Evaluation (Node-safe).

import {
  DISTRICTS, GUIDE_NPCS, BENCHES, KEEPSAKES, PHOTO_SUBJECTS, districtAtX,
} from '../data/world_data.js';

export const SAVE_KEY = 'realmwalker_sidescroller_v2';

export function createFreshSave() {
  return {
    x: 240,
    facing: 1,
    worldMinutes: 1035, // 17:15 Golden Hour start for signature Spiritfarer rose-marigold sunset & emerging fireflies
    weather: 'sun',
    autoWeather: true,
    bikeActive: false,
    playtimeSec: 0,
    districtsVisited: ['soi_phloen'],
    keepsakes: [],
    photos: [],
    npcsMet: [],
    catsPetted: [],
    weatherSeen: ['sun'],
    wildlifeSeen: [],
  };
}

export function deserializeSave(raw) {
  const fresh = createFreshSave();
  if (!raw || typeof raw !== 'object') return fresh;
  return {
    ...fresh,
    ...raw,
    districtsVisited: Array.isArray(raw.districtsVisited) ? raw.districtsVisited : fresh.districtsVisited,
    keepsakes: Array.isArray(raw.keepsakes) ? raw.keepsakes : [],
    photos: Array.isArray(raw.photos) ? raw.photos : [],
    npcsMet: Array.isArray(raw.npcsMet) ? raw.npcsMet : [],
    catsPetted: Array.isArray(raw.catsPetted) ? raw.catsPetted : [],
    weatherSeen: Array.isArray(raw.weatherSeen) ? raw.weatherSeen : fresh.weatherSeen,
    wildlifeSeen: Array.isArray(raw.wildlifeSeen) ? raw.wildlifeSeen : [],
  };
}

export function formatPlaytime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function findNearestInteractable(player, save, wildlife) {
  let best = null;
  let bestD = 76;

  // Keepsakes
  for (const ks of KEEPSAKES) {
    if (save.keepsakes.includes(ks.id)) continue;
    const d = Math.hypot(ks.x - player.x, (player.y - 24) - (player.y + ks.yOffset));
    const dx = Math.abs(ks.x - player.x);
    if (dx < 52 && d < 88 && dx < bestD) {
      bestD = dx;
      best = { type: 'keepsake', id: ks.id, label: `Collect ${ks.name}`, item: ks };
    }
  }

  // Guide NPCs
  for (const npc of GUIDE_NPCS) {
    const dx = Math.abs(npc.x - player.x);
    if (dx < 68 && Math.abs(player.y) < 110 && dx < bestD) {
      bestD = dx;
      best = { type: 'npc', id: npc.id, label: `Talk to ${npc.name}`, item: npc };
    }
  }

  // Rest Benches (Time & Weather controls)
  for (const b of BENCHES) {
    const dx = Math.abs(b.x - player.x);
    if (dx < 62 && Math.abs(player.y) < 90 && dx < bestD) {
      bestD = dx;
      best = { type: 'bench', id: b.id, label: `Rest at ${b.name} (Time & Weather)`, item: b };
    }
  }

  // Friendly Stray Alley Cats (pettable when nearby & not startled!)
  for (const cat of wildlife.cats) {
    if (cat.state === 'startled') continue;
    const d = Math.hypot(cat.x - player.x, cat.y - player.y);
    if (d < 64 && d < bestD) {
      bestD = d;
      best = { type: 'cat', id: cat.id, label: `Pet ${cat.coat.name} Cat`, item: cat };
    }
  }

  return best;
}

export function evaluatePhoto(player, save, wildlife, weather, clock) {
  // Check scenic landmark photo subjects first
  let bestSubject = null;
  let bestDist = 260;
  for (const s of PHOTO_SUBJECTS) {
    const d = Math.abs(s.x - player.x);
    if (d < bestDist) {
      bestDist = d;
      bestSubject = s;
    }
  }

  // Also detect wildlife in frame for flavor toast!
  const nearCat = wildlife.cats.find((c) => Math.abs(c.x - player.x) < 220);
  const nearGull = wildlife.gulls.find((g) => Math.abs(g.x - player.x) < 280);
  const nearFirefly = wildlife.fireflies.find((f) => f.alpha > 0.35 && Math.abs(f.x - player.x) < 240);

  if (nearCat && !save.wildlifeSeen.includes('alley_cat')) save.wildlifeSeen.push('alley_cat');
  if (nearGull && !save.wildlifeSeen.includes('harbor_gull')) save.wildlifeSeen.push('harbor_gull');
  if (nearFirefly && !save.wildlifeSeen.includes('evening_firefly')) save.wildlifeSeen.push('evening_firefly');

  if (!bestSubject) {
    const d = districtAtX(player.x);
    return {
      ok: false,
      district: d,
      wildlifeTag: nearFirefly ? 'Evening Fireflies' : nearGull ? 'Harbor Seagulls' : nearCat ? 'Stray Alley Cat' : null,
    };
  }

  const alreadyTaken = save.photos.includes(bestSubject.id);
  if (!alreadyTaken) save.photos.push(bestSubject.id);

  return {
    ok: true,
    alreadyTaken,
    subject: bestSubject,
    weather: weather.current,
    period: clock.period,
    wildlifeTag: nearFirefly ? 'Evening Fireflies' : nearGull ? 'Harbor Seagulls' : nearCat ? 'Stray Alley Cat' : null,
  };
}

export function computeMasteryPercent(save) {
  const total = DISTRICTS.length + KEEPSAKES.length + PHOTO_SUBJECTS.length + 3; // +3 weather states
  const done = save.districtsVisited.length + save.keepsakes.length + save.photos.length + save.weatherSeen.length;
  return Math.min(100, Math.round((done / total) * 100));
}
