// Pure Deterministic World Progression (FF6 Balance -> Cataclysm -> World of Ruin),
// Dynamic Time-of-Day Atmosphere, and World Map Cartography Model.
// Zero DOM / Canvas dependencies so node:test verifies all transitions in milliseconds.

import { SIDE_QUESTS, ZONES, ZONE_ORDER } from './story.js';

export const TIME_PHASE_ORDER = ['dawn', 'day', 'dusk', 'night'];

export const TIME_PHASES = {
  dawn: {
    id: 'dawn',
    label: 'Dawn',
    clockLabel: '06:15 · Golden Dawn',
    ambientOverlay: 'rgba(255, 168, 118, 0.14)',
    horizonTop: '#243461',
    horizonMid: '#c46c5e',
    horizonBot: '#f5b878',
    shadowDx: 10,
    shadowDy: 4,
    shadowAlpha: 0.34,
    lampIntensity: 0.42,
    starAlpha: 0.18,
    sunBeamAlpha: 0.24,
    waterTint: 'rgba(245, 174, 122, 0.16)',
    mapTint: 'rgba(255, 174, 112, 0.14)',
    vignetteAlpha: 0.26,
  },
  day: {
    id: 'day',
    label: 'Daylight',
    clockLabel: '12:30 · Sunlit Tide',
    ambientOverlay: 'rgba(130, 210, 255, 0.04)',
    horizonTop: '#164682',
    horizonMid: '#3a88c2',
    horizonBot: '#9cdaf0',
    shadowDx: 4,
    shadowDy: 7,
    shadowAlpha: 0.28,
    lampIntensity: 0.12,
    starAlpha: 0.0,
    sunBeamAlpha: 0.16,
    waterTint: 'rgba(92, 225, 255, 0.10)',
    mapTint: 'rgba(255, 255, 255, 0)',
    vignetteAlpha: 0.18,
  },
  dusk: {
    id: 'dusk',
    label: 'Twilight',
    clockLabel: '18:45 · Amber Dusk',
    ambientOverlay: 'rgba(178, 72, 64, 0.18)',
    horizonTop: '#171b42',
    horizonMid: '#7d3454',
    horizonBot: '#e38052',
    shadowDx: -11,
    shadowDy: 5,
    shadowAlpha: 0.4,
    lampIntensity: 0.78,
    starAlpha: 0.35,
    sunBeamAlpha: 0.2,
    waterTint: 'rgba(235, 118, 86, 0.20)',
    mapTint: 'rgba(196, 82, 64, 0.20)',
    vignetteAlpha: 0.36,
  },
  night: {
    id: 'night',
    label: 'Starlight',
    clockLabel: '23:10 · Starlit Tide',
    ambientOverlay: 'rgba(10, 22, 58, 0.36)',
    horizonTop: '#060a1c',
    horizonMid: '#12204a',
    horizonBot: '#1f3669',
    shadowDx: -6,
    shadowDy: 6,
    shadowAlpha: 0.46,
    lampIntensity: 1.0,
    starAlpha: 0.92,
    sunBeamAlpha: 0.0,
    waterTint: 'rgba(30, 74, 152, 0.28)',
    mapTint: 'rgba(10, 22, 58, 0.38)',
    vignetteAlpha: 0.46,
  },
};

export const WORLD_EPOCHS = {
  1: {
    stage: 1,
    id: 'balance_still',
    realmName: 'World of Balance',
    subtitle: 'Act I · The Still Twilight',
    description: 'The coastal archipelago stands intact beneath a paused Astrolabe, though clockwork patrols seal the viaducts.',
    isRuined: false,
    riftIntensity: 0,
    floatingSpireActive: false,
    ashDensity: 0,
    lightningChance: 0,
    accentColor: '#5ce1ff',
  },
  2: {
    stage: 2,
    id: 'balance_echoes',
    realmName: 'World of Balance',
    subtitle: 'Act II · Echoes of 400 A.T.',
    description: 'Temporal seams shimmer over the eastern blossom peninsula as 400 A.T. bleeds into the present harbor.',
    isRuined: false,
    riftIntensity: 0.22,
    floatingSpireActive: false,
    ashDensity: 0,
    lightningChance: 0.05,
    accentColor: '#ff9ebb',
  },
  3: {
    stage: 3,
    id: 'balance_spire',
    realmName: 'World of Balance',
    subtitle: 'Act III · Floating Continent Rising',
    description: 'The Cloudsea Spire ascends above the storm deck. Astral winds gather as the Pendulum Heart trembles.',
    isRuined: false,
    riftIntensity: 0.45,
    floatingSpireActive: true,
    ashDensity: 0.15,
    lightningChance: 0.18,
    accentColor: '#ffe69e',
  },
  4: {
    stage: 4,
    id: 'ruin_shattered',
    realmName: 'World of Shattered Hours',
    subtitle: 'Act IV · Cataclysm (World of Ruin)',
    description: 'The Great Unwinding fractured the continents and stained the seas crimson. Ancient 12,000 B.T. vaults and abyssal trenches now lie exposed.',
    isRuined: true,
    riftIntensity: 0.85,
    floatingSpireActive: true,
    ashDensity: 0.85,
    lightningChance: 0.35,
    accentColor: '#ff6961',
  },
  5: {
    stage: 5,
    id: 'ruin_zerohour',
    realmName: 'World of Shattered Hours',
    subtitle: 'Act V · Zero Hour Convergence',
    description: 'A shattered brass eclipse crowns the Crimson Summit as all centuries collide at the Celestial Mirror.',
    isRuined: true,
    riftIntensity: 1.0,
    floatingSpireActive: true,
    ashDensity: 1.0,
    lightningChance: 0.55,
    accentColor: '#ffe69e',
  },
};

// Exact cartographic positions calibrated to worldmap_balance & worldmap_ruin artwork
export const WORLD_MAP_NODES = {
  harbor: {
    id: 'harbor',
    bgKey: 'harbor',
    biome: 'coastal_town',
    balancePos: { x: 0.165, y: 0.72 },
    ruinPos: { x: 0.17, y: 0.72 },
    loreBalance: 'A warm maritime haven of brass shipwrights and sea-glass piers resting beneath the still Astrolabe.',
    loreRuin: 'Battered by crimson tides and falling ash, Tidebreak Harbor endures as the last lantern-lit refuge.',
  },
  viaduct: {
    id: 'viaduct',
    bgKey: 'viaduct',
    biome: 'clockwork_ruins',
    balancePos: { x: 0.355, y: 0.72 },
    ruinPos: { x: 0.275, y: 0.67 },
    loreBalance: 'Ancient stone viaducts spanning sapphire shoals, humming with submerged brass aqueduct gears.',
    loreRuin: 'Cracked arches jut over glowing rift chasms where the Great Unwinding split the southern coast.',
  },
  lantern: {
    id: 'lantern',
    bgKey: 'lantern',
    biome: 'rainy_canal',
    balancePos: { x: 0.525, y: 0.56 },
    ruinPos: { x: 0.435, y: 0.585 },
    loreBalance: 'A rain-veiled canal bazaar illuminated by amber glass lanterns and whispering temporal pools.',
    loreRuin: 'Half-sunken along the magenta fissure sea, its surviving lanterns flicker defiantly through ash-rain.',
  },
  blossom: {
    id: 'blossom',
    bgKey: 'blossom',
    biome: 'golden_blossom',
    balancePos: { x: 0.78, y: 0.66 },
    ruinPos: { x: 0.655, y: 0.415 },
    loreBalance: '400 A.T. Golden Era sanctuary of endless spring sakura where the First Memory Core was sealed.',
    loreRuin: 'Even 600 years in the past, crimson cracks ripple through the petals—awakening Zero-Hour Phantom.',
  },
  skybridge: {
    id: 'skybridge',
    bgKey: 'skybridge',
    biome: 'cloudsea',
    balancePos: { x: 0.585, y: 0.335 },
    ruinPos: { x: 0.535, y: 0.75 },
    loreBalance: 'Gilded brass causeways suspended above sunlit cumulus clouds ascending toward the Floating Continent.',
    loreRuin: 'Torn from the upper firmament during the Cataclysm, its broken spans hover above the crimson abyss.',
  },
  sanctum: {
    id: 'sanctum',
    bgKey: 'sanctum',
    biome: 'astral_spire',
    balancePos: { x: 0.645, y: 0.195 },
    ruinPos: { x: 0.72, y: 0.345 },
    loreBalance: 'The crowning observatory of the Great Astrolabe, guarded by Chronos-Seraph amid orbiting starlight.',
    loreRuin: 'The hollowed monument where Malakor tore free the Pendulum Heart and broke open the centuries.',
  },
  glacier: {
    id: 'glacier',
    bgKey: 'glacier',
    biome: 'aurora_glacier',
    balancePos: { x: 0.335, y: 0.155 },
    ruinPos: { x: 0.47, y: 0.365 },
    loreBalance: 'Locked beneath 12,000 B.T. northern permafrost, unreachable until the barrier of epochs breaks.',
    loreRuin: 'Cracked wide by the Unwinding, its emerald auroras blaze over Boreas-Lich’s ancient frozen vault.',
  },
  abyss: {
    id: 'abyss',
    bgKey: 'abyss',
    biome: 'biolum_abyss',
    balancePos: { x: 0.85, y: 0.44 },
    ruinPos: { x: 0.815, y: 0.695 },
    loreBalance: 'Uncharted deep-sea trench shrouded beneath the eastern swells of the World of Balance.',
    loreRuin: 'Drained and exposed by shifting plates, glowing bioluminescent coral lights the lair of Leviathan-Clockwork.',
  },
  summit: {
    id: 'summit',
    bgKey: 'summit',
    biome: 'crimson_summit',
    balancePos: { x: 0.475, y: 0.115 },
    ruinPos: { x: 0.625, y: 0.155 },
    loreBalance: 'A myth whispered by archivists—the Zero-Hour horizon where every timeline converges.',
    loreRuin: 'An obsidian spire thrust from the shattered sea beneath a blood-gold eclipse where Malakor awaits.',
  },
};

export const WORLD_MAP_ROUTES = [
  { from: 'harbor', to: 'viaduct', kind: 'road', minStage: 1 },
  { from: 'viaduct', to: 'lantern', kind: 'road', minStage: 1 },
  { from: 'lantern', to: 'blossom', kind: 'rift', minStage: 2 },
  { from: 'lantern', to: 'skybridge', kind: 'sky', minStage: 3 },
  { from: 'skybridge', to: 'sanctum', kind: 'sky', minStage: 3 },
  { from: 'sanctum', to: 'glacier', kind: 'rift', minStage: 4 },
  { from: 'glacier', to: 'abyss', kind: 'sea', minStage: 4 },
  { from: 'glacier', to: 'summit', kind: 'rift', minStage: 4 },
];

export function getWorldEpochStage(gameState) {
  const f = gameState?.flags || {};
  if (f.boreasDefeated || gameState?.zoneId === 'summit') return 5;
  if (f.worldRuined) return 4;
  if (f.vaelDefeated || gameState?.zoneId === 'skybridge' || gameState?.zoneId === 'sanctum') return 3;
  if (f.ironWardenDefeated || gameState?.zoneId === 'lantern' || gameState?.zoneId === 'blossom') return 2;
  return 1;
}

export function getWorldEpochInfo(gameState, overrideStage = null) {
  const stage = overrideStage && WORLD_EPOCHS[overrideStage] ? overrideStage : getWorldEpochStage(gameState);
  return WORLD_EPOCHS[stage];
}

// Smooth deterministic day/night phase from playtimeSec (full 4-phase cycle every 240s)
// unless player explicitly locks a phase via the Chrono-Dial.
export function getTimePhaseId(gameState, overridePhase = null) {
  if (overridePhase && TIME_PHASES[overridePhase]) return overridePhase;
  if (gameState?.worldTimeLock && TIME_PHASES[gameState.worldTimeLock]) {
    return gameState.worldTimeLock;
  }
  const offsetSec = Number.isFinite(gameState?.worldClockOffsetSec) ? gameState.worldClockOffsetSec : 0;
  // Start at Golden Daylight (offset +55s) so opening harbor feels luminous & epic right away
  const cycleSec = ((gameState?.playtimeSec || 0) + offsetSec + 65) % 240;
  const idx = Math.floor((cycleSec / 240) * TIME_PHASE_ORDER.length) % TIME_PHASE_ORDER.length;
  return TIME_PHASE_ORDER[idx];
}

export function cycleTimePhaseLock(currentLock) {
  if (!currentLock) return 'dawn';
  const idx = TIME_PHASE_ORDER.indexOf(currentLock);
  if (idx < 0 || idx === TIME_PHASE_ORDER.length - 1) return null; // return to dynamic auto-cycle
  return TIME_PHASE_ORDER[idx + 1];
}

export function resolveWorldAtmosphere(gameState, zoneId, opts = {}) {
  const epoch = getWorldEpochInfo(gameState, opts.overrideStage || null);
  const isRuined = typeof opts.overrideRuined === 'boolean' ? opts.overrideRuined : epoch.isRuined;
  const basePhaseId = getTimePhaseId(gameState, opts.overrideTimePhase || null);
  const basePhase = TIME_PHASES[basePhaseId] || TIME_PHASES.day;

  // Certain eras/biomes have signature lighting while still responding to time & cataclysm
  let weather = 'clear';
  let skyAsset = isRuined ? 'skyRuin' : 'skyBalance';
  let ambientOverlay = basePhase.ambientOverlay;
  let lampIntensity = basePhase.lampIntensity;
  let starAlpha = basePhase.starAlpha;
  let sunBeamAlpha = basePhase.sunBeamAlpha;
  let horizonTop = basePhase.horizonTop;
  let horizonMid = basePhase.horizonMid;
  let horizonBot = basePhase.horizonBot;
  let vignetteAlpha = basePhase.vignetteAlpha;
  let riftGlowAlpha = epoch.riftIntensity;
  let particleKind = 'motes';

  if (zoneId === 'lantern') {
    weather = isRuined ? 'ash_rain' : 'rain';
    lampIntensity = Math.max(lampIntensity, 0.85);
    particleKind = 'rain';
  } else if (zoneId === 'blossom') {
    weather = 'petals';
    particleKind = 'petals';
    if (!isRuined && !gameState?.worldTimeLock) {
      horizonTop = '#44589c';
      horizonMid = '#d68ba6';
      horizonBot = '#ffe0b5';
      ambientOverlay = 'rgba(255, 194, 210, 0.10)';
      sunBeamAlpha = 0.28;
    }
  } else if (zoneId === 'skybridge') {
    weather = isRuined ? 'ember_gale' : 'cloud_drift';
    particleKind = isRuined ? 'embers' : 'feathers';
  } else if (zoneId === 'sanctum') {
    weather = 'starfall';
    starAlpha = Math.max(starAlpha, 0.85);
    lampIntensity = Math.max(lampIntensity, 0.72);
    particleKind = 'starlight';
  } else if (zoneId === 'glacier') {
    weather = 'snow_aurora';
    starAlpha = Math.max(starAlpha, 0.78);
    horizonTop = '#081b2e';
    horizonMid = '#134d63';
    horizonBot = '#42c4b0';
    particleKind = 'snow';
  } else if (zoneId === 'abyss') {
    weather = 'spores';
    lampIntensity = 1.0;
    starAlpha = 0.25;
    horizonTop = '#03121c';
    horizonMid = '#082c3b';
    horizonBot = '#125959';
    ambientOverlay = 'rgba(12, 68, 76, 0.22)';
    particleKind = 'spores';
  } else if (zoneId === 'summit') {
    weather = 'cataclysm';
    skyAsset = 'skyRuin';
    lampIntensity = 1.0;
    starAlpha = 0.65;
    horizonTop = '#140614';
    horizonMid = '#6b142c';
    horizonBot = '#d95b38';
    ambientOverlay = 'rgba(148, 22, 46, 0.24)';
    riftGlowAlpha = 1.0;
    particleKind = 'embers';
  } else if (isRuined) {
    // Classic FF6 World of Ruin transformation of Present-day zones (Harbor, Viaduct)!
    weather = 'ash';
    skyAsset = 'skyRuin';
    lampIntensity = Math.max(lampIntensity, 0.88);
    starAlpha = Math.max(starAlpha, 0.45);
    horizonTop = '#180c24';
    horizonMid = '#5e1e36';
    horizonBot = '#b04e3c';
    ambientOverlay = 'rgba(116, 28, 46, 0.22)';
    vignetteAlpha = Math.max(vignetteAlpha, 0.42);
    particleKind = 'embers';
  }

  return {
    epoch,
    isRuined,
    timePhaseId: basePhase.id,
    timeLabel: isRuined && (zoneId === 'summit' || !gameState?.worldTimeLock)
      ? `${basePhase.label} · Shattered Sky`
      : basePhase.label,
    clockLabel: isRuined ? `${basePhase.clockLabel} · Ruin` : basePhase.clockLabel,
    isTimeLocked: Boolean(gameState?.worldTimeLock),
    skyAsset,
    weather,
    particleKind,
    horizonTop,
    horizonMid,
    horizonBot,
    ambientOverlay,
    waterTint: isRuined ? 'rgba(118, 26, 48, 0.34)' : basePhase.waterTint,
    mapTint: isRuined ? 'rgba(64, 12, 28, 0.16)' : basePhase.mapTint,
    shadowDx: basePhase.shadowDx,
    shadowDy: basePhase.shadowDy,
    shadowAlpha: isRuined ? Math.max(basePhase.shadowAlpha, 0.44) : basePhase.shadowAlpha,
    lampIntensity,
    starAlpha,
    sunBeamAlpha: isRuined ? 0.14 : sunBeamAlpha,
    vignetteAlpha,
    riftGlowAlpha,
    // Bake key ensures overworld tilemap re-bakes whenever World of Balance <-> World of Ruin changes!
    bakeVariant: isRuined ? 'ruin' : 'balance',
  };
}

export function getWorldMapState(gameState, opts = {}) {
  const epoch = getWorldEpochInfo(gameState, opts.overrideStage || null);
  const isRuined = typeof opts.overrideRuined === 'boolean' ? opts.overrideRuined : epoch.isRuined;
  const discovered = new Set(gameState?.discoveredZones || ['harbor']);
  const defeated = new Set(gameState?.defeatedPatrols || []);
  const quests = gameState?.quests || {};
  const atmosphere = resolveWorldAtmosphere(gameState, gameState?.zoneId || 'harbor', opts);

  const nodes = ZONE_ORDER.map((zid) => {
    const z = ZONES[zid];
    const meta = WORLD_MAP_NODES[zid];
    const pos = isRuined ? meta.ruinPos : meta.balancePos;
    const isCurrent = gameState?.zoneId === zid;
    const isDiscovered = discovered.has(zid) || Boolean(gameState?.flags?.worldRuined);
    const canWarp = isDiscovered && !isCurrent;

    // Live boss / superboss / quest beacons per zone
    const activeBosses = (z.patrols || []).filter((p) => {
      if (!p.isBoss) return false;
      if (defeated.has(p.id)) return false;
      if (p.requiresFlag && !gameState?.flags?.[p.requiresFlag]) return false;
      return true;
    });
    const hasSuperboss = activeBosses.some((b) => b.isSuperboss);
    const hasBoss = activeBosses.some((b) => !b.isSuperboss);

    const hasQuest = (z.npcs || []).some((n) => {
      if (!n.questId) return false;
      const st = quests[n.questId];
      return st === 'available' || st === 'active';
    }) || Object.values(SIDE_QUESTS).some((q) => {
      if (quests[q.id] !== 'active') return false;
      if (q.targetPatrol && (z.patrols || []).some((p) => p.id === q.targetPatrol)) return true;
      if (q.targetChest && (z.chests || []).some((c) => c.id === q.targetChest)) return true;
      return false;
    });

    const unopenedChests = (z.chests || []).filter(
      (c) => !(gameState?.openedChests || []).includes(c.id),
    ).length;

    return {
      id: zid,
      name: z.name,
      act: z.act,
      era: z.era,
      kicker: z.kicker,
      biome: meta.biome,
      bgKey: meta.bgKey,
      x: pos.x,
      y: pos.y,
      isCurrent,
      isDiscovered,
      canWarp,
      hasBoss,
      hasSuperboss,
      hasQuest,
      unopenedChests,
      lore: isRuined ? meta.loreRuin : meta.loreBalance,
      bossLabel: activeBosses[0]?.bossName || null,
    };
  });

  const nodeById = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const routes = WORLD_MAP_ROUTES.map((r) => ({
    ...r,
    fromNode: nodeById[r.from],
    toNode: nodeById[r.to],
    unlocked:
      (nodeById[r.from]?.isDiscovered && nodeById[r.to]?.isDiscovered) ||
      epoch.stage >= r.minStage,
    active: Boolean(nodeById[r.from]?.isDiscovered && nodeById[r.to]?.isDiscovered),
  }));

  return {
    epoch,
    isRuined,
    mapAssetKey: isRuined ? 'worldMapRuin' : 'worldMapBalance',
    atmosphere,
    nodes,
    routes,
    discoveredCount: nodes.filter((n) => n.isDiscovered).length,
    totalZones: nodes.length,
  };
}
