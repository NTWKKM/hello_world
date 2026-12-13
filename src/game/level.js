// Grand 9-Chapter Handcrafted Precision Platformer World Data (pure data, zero DOM).
// Total span: 18,000px across 9 painterly chapters (2,000px each) with multi-tier routes,
// crumbling stone slabs, moving lantern ferries, pulsing wind updrafts, brine/crystal hazards,
// checkpoint lanterns, 9 chapter shrines, 72 musical chimes, 9 hidden sky relics, and 6 alley cats.

export const ZONE_WIDTH = 2000;
export const ZONE_COUNT = 9;
export const WORLD_WIDTH = ZONE_WIDTH * ZONE_COUNT; // 18,000px

export const PALETTE = {
  ink: '#101524',
  paper: '#f6f2e9',
  paperSoft: '#eae3d4',
  stone: '#d9d1c2',
  stoneShade: '#b4aa99',
  crimson: '#c84642',
  seafoam: '#6eb5a8',
  seafoamDeep: '#3d746b',
  apricot: '#f7a674',
  gold: '#f0c46c',
  cyanGlow: '#5ce6d6',
  auroraGreen: '#5ef2a8',
  auroraViolet: '#9e7bff',
  slate: '#2f3d47',
  sage: '#4e635b',
};

export const ZONES = [
  {
    id: 'blossom_promenade',
    index: 0,
    roman: 'I',
    name: 'Blossom Promenade',
    subtitle: 'Sunlit Cliffside Courtyard',
    x0: 0,
    x1: 2000,
    skyTop: '#d4ebf2',
    skyBot: '#fbf4e4',
    hillFar: '#c8dfd8',
    hillNear: '#a5c2b8',
    ground: '#595048',
    groundTop: '#f3ebda',
    groundMid: '#9c8f7d',
    accent: '#c84642',
    sunColor: '#ffd399',
    dark: false,
    weather: 'petal',
  },
  {
    id: 'sunken_aqueduct',
    index: 1,
    roman: 'II',
    name: 'Sunken Aqueduct',
    subtitle: 'Misty Jade Waterfalls',
    x0: 2000,
    x1: 4000,
    skyTop: '#bce0dc',
    skyBot: '#eef7f4',
    hillFar: '#8ebbb5',
    hillNear: '#62918b',
    ground: '#213538',
    groundTop: '#d7e6df',
    groundMid: '#5b7670',
    accent: '#6eb5a8',
    sunColor: '#f6d59d',
    dark: false,
    weather: 'mist',
  },
  {
    id: 'windmill_cliffs',
    index: 2,
    roman: 'III',
    name: 'Windmill Cliffs',
    subtitle: 'Emerald Breeze Highlands',
    x0: 4000,
    x1: 6000,
    skyTop: '#7cbce2',
    skyBot: '#edf6f8',
    hillFar: '#88b6a2',
    hillNear: '#54846d',
    ground: '#243a35',
    groundTop: '#dce9d5',
    groundMid: '#5a7060',
    accent: '#6eb5a8',
    sunColor: '#ffdfb0',
    dark: false,
    weather: 'breeze',
  },
  {
    id: 'rainy_lanterns',
    index: 3,
    roman: 'IV',
    name: 'Rainy Lantern Market',
    subtitle: 'Indigo Twilight Eaves',
    x0: 6000,
    x1: 8000,
    skyTop: '#162038',
    skyBot: '#2e3e5e',
    hillFar: '#1f2c47',
    hillNear: '#152035',
    ground: '#171f30',
    groundTop: '#566480',
    groundMid: '#2a354d',
    accent: '#f7a674',
    sunColor: '#ffb770',
    dark: true,
    weather: 'rain',
  },
  {
    id: 'cloudsea_bridge',
    index: 4,
    roman: 'V',
    name: 'Cloudsea Skybridge',
    subtitle: 'Golden Marble Viaducts',
    x0: 8000,
    x1: 10000,
    skyTop: '#9c86b8',
    skyBot: '#fce2be',
    hillFar: '#e0b8b0',
    hillNear: '#cf9e95',
    ground: '#3a3448',
    groundTop: '#f5ebdd',
    groundMid: '#9a8a8e',
    accent: '#f0c46c',
    sunColor: '#ffe09e',
    dark: false,
    weather: 'cloud',
  },
  {
    id: 'crystal_grotto',
    index: 5,
    roman: 'VI',
    name: 'Bioluminescent Grotto',
    subtitle: 'Subterranean Sea Cathedral',
    x0: 10000,
    x1: 12000,
    skyTop: '#0b1829',
    skyBot: '#153b52',
    hillFar: '#10293d',
    hillNear: '#0b1d2c',
    ground: '#0d1926',
    groundTop: '#4c99a3',
    groundMid: '#1e3e52',
    accent: '#5ce6d6',
    sunColor: '#7af5e8',
    dark: true,
    weather: 'spore',
  },
  {
    id: 'crimson_summit',
    index: 6,
    roman: 'VII',
    name: 'Crimson Torii Summit',
    subtitle: 'Blazing Autumn Ridge',
    x0: 12000,
    x1: 14000,
    skyTop: '#8f394c',
    skyBot: '#f8c393',
    hillFar: '#8c444d',
    hillNear: '#5e2c39',
    ground: '#2a1c28',
    groundTop: '#ebd5c3',
    groundMid: '#6e454b',
    accent: '#c84642',
    sunColor: '#ff8a5b',
    dark: false,
    weather: 'leaf',
  },
  {
    id: 'aurora_fjord',
    index: 7,
    roman: 'VIII',
    name: 'Aurora Fjord',
    subtitle: 'Northern Starlight Piers',
    x0: 14000,
    x1: 16000,
    skyTop: '#0a1426',
    skyBot: '#19354d',
    hillFar: '#12263b',
    hillNear: '#0c1b2c',
    ground: '#0e1726',
    groundTop: '#8cb3c7',
    groundMid: '#2d455e',
    accent: '#5ef2a8',
    sunColor: '#90ffd0',
    dark: true,
    weather: 'snow',
  },
  {
    id: 'celestial_mirror',
    index: 8,
    roman: 'IX',
    name: 'Celestial Horizon',
    subtitle: 'Endless Lantern Ocean',
    x0: 16000,
    x1: 18000,
    skyTop: '#0d1229',
    skyBot: '#292c54',
    hillFar: '#1b1f40',
    hillNear: '#131630',
    ground: '#101428',
    groundTop: '#8d96c4',
    groundMid: '#31375c',
    accent: '#f0c46c',
    sunColor: '#fff0c2',
    dark: true,
    weather: 'lanterns',
  },
];

// Open chasms across the 9 chapters (never in the opening 0..2200 safe intro!).
// Falling into a chasm dissolves hero smoothly and respawns at the active Checkpoint Lantern.
export const CHASMS = [
  // Ch II: Sunken Aqueduct (introduces first fair chasm over jade tide)
  { id: 'ch_2a', x0: 2940, x1: 3170, kind: 'tide' },
  // Ch III: Windmill Cliffs (breeze ravine crossed via updraft + moving ferry)
  { id: 'ch_3a', x0: 4620, x1: 4960, kind: 'breeze' },
  { id: 'ch_3b', x0: 5340, x1: 5580, kind: 'breeze' },
  // Ch IV: Rainy Lantern Market (lantern canal gaps)
  { id: 'ch_4a', x0: 6680, x1: 6960, kind: 'rain' },
  { id: 'ch_4b', x0: 7340, x1: 7600, kind: 'rain' },
  // Ch V: Cloudsea Skybridge (wide soaring sky chasms)
  { id: 'ch_5a', x0: 8420, x1: 8840, kind: 'cloud' },
  { id: 'ch_5b', x0: 9120, x1: 9580, kind: 'cloud' },
  // Ch VI: Bioluminescent Grotto (subterranean sapphire abyss)
  { id: 'ch_6a', x0: 10680, x1: 11040, kind: 'grotto' },
  { id: 'ch_6b', x0: 11380, x1: 11640, kind: 'grotto' },
  // Ch VII: Crimson Torii Summit (dramatic dash-reset crimson ravines)
  { id: 'ch_7a', x0: 12460, x1: 12920, kind: 'crimson' },
  { id: 'ch_7b', x0: 13200, x1: 13620, kind: 'crimson' },
  // Ch VIII: Aurora Fjord (icy northern waters)
  { id: 'ch_8a', x0: 14500, x1: 14920, kind: 'aurora' },
  { id: 'ch_8b', x0: 15180, x1: 15580, kind: 'aurora' },
  // Ch IX: Celestial Horizon (starlit sky-mirror gaps before the grand finale)
  { id: 'ch_9a', x0: 16480, x1: 16940, kind: 'celestial' },
  { id: 'ch_9b', x0: 17120, x1: 17420, kind: 'celestial' },
];

export function zoneAtX(x) {
  const clamped = Math.max(0, Math.min(WORLD_WIDTH - 1, x));
  const idx = Math.floor(clamped / ZONE_WIDTH);
  return ZONES[Math.max(0, Math.min(ZONES.length - 1, idx))];
}

export function isChasmAt(x) {
  for (let i = 0; i < CHASMS.length; i++) {
    const c = CHASMS[i];
    if (x > c.x0 && x < c.x1) return true;
  }
  return false;
}

// Gentle architectural elevation profile across chapters (Y=0 baseline; negative Y is UP).
export function groundYAt(x) {
  let y = 0;
  // Ch I gentle sunlit terrace
  if (x > 1100 && x < 1850) {
    y -= Math.sin(((x - 1100) / 750) * Math.PI) * 18;
  }
  // Ch III elevated windmill bluff
  if (x > 4100 && x < 5900) {
    y -= Math.sin(((x - 4100) / 1800) * Math.PI) * 26;
  }
  // Ch V cloudsea skybridge slight swell
  if (x > 8050 && x < 9950) {
    y -= Math.sin(((x - 8050) / 1900) * Math.PI) * 20;
  }
  // Ch VII crimson ridge ascent
  if (x > 12100 && x < 13900) {
    y -= Math.sin(((x - 12100) / 1800) * Math.PI) * 32;
  }
  // Ch IX gentle rise toward the Celestial Horizon sanctuary
  if (x > 17400 && x <= WORLD_WIDTH) {
    const t = Math.min(1, (x - 17400) / 480);
    y -= t * 24;
  }
  return Math.round(y * 10) / 10;
}

export function createLevelBlueprint() {
  // 1. Static Handcrafted Architectural Platforms (one-way decks & grand stone arches)
  const platforms = [
    // === Chapter I: Blossom Promenade (0..2000) ===
    { id: 'pl_1_1', x0: 420, x1: 620, y: -110, style: 'slab' },
    { id: 'pl_1_2', x0: 710, x1: 930, y: -185, style: 'arch' },
    { id: 'pl_1_3', x0: 1280, x1: 1430, y: -255, style: 'slab' }, // high secret blossom perch (Relic 1)
    { id: 'pl_1_4', x0: 1220, x1: 1410, y: -125, style: 'slab' },
    { id: 'pl_1_5', x0: 1580, x1: 1860, y: -175, style: 'arch' }, // Shrine 1

    // === Chapter II: Sunken Aqueduct (2000..4000) ===
    { id: 'pl_2_1', x0: 2140, x1: 2330, y: -108, style: 'slab' },
    { id: 'pl_2_2', x0: 2710, x1: 2910, y: -145, style: 'arch' },
    { id: 'pl_2_3', x0: 3200, x1: 3410, y: -128, style: 'slab' },
    { id: 'pl_2_4', x0: 3320, x1: 3500, y: -255, style: 'slab' }, // high aqueduct arch (Relic 2)
    { id: 'pl_2_5', x0: 3600, x1: 3870, y: -165, style: 'arch' }, // Shrine 2

    // === Chapter III: Windmill Cliffs (4000..6000) ===
    { id: 'pl_3_1', x0: 4200, x1: 4410, y: -195, style: 'slab' },
    { id: 'pl_3_2', x0: 4470, x1: 4620, y: -295, style: 'slab' }, // high windmill loft (Relic 3)
    { id: 'pl_3_3', x0: 4970, x1: 5220, y: -175, style: 'arch' },
    { id: 'pl_3_4', x0: 5600, x1: 5880, y: -205, style: 'arch' }, // Shrine 3

    // === Chapter IV: Rainy Lantern Market (6000..8000) ===
    { id: 'pl_4_1', x0: 6160, x1: 6350, y: -115, style: 'eave' },
    { id: 'pl_4_2', x0: 6430, x1: 6640, y: -185, style: 'eave' },
    { id: 'pl_4_3', x0: 6990, x1: 7210, y: -140, style: 'eave' },
    { id: 'pl_4_4', x0: 7110, x1: 7280, y: -275, style: 'eave' }, // high rain eave (Relic 4)
    { id: 'pl_4_5', x0: 7630, x1: 7900, y: -170, style: 'arch' }, // Shrine 4

    // === Chapter V: Cloudsea Skybridge (8000..10000) ===
    { id: 'pl_5_1', x0: 8160, x1: 8390, y: -120, style: 'marble' },
    { id: 'pl_5_2', x0: 8860, x1: 9100, y: -175, style: 'marble' },
    { id: 'pl_5_3', x0: 8940, x1: 9110, y: -305, style: 'marble' }, // cloud spire (Relic 5)
    { id: 'pl_5_4', x0: 9600, x1: 9880, y: -195, style: 'arch' }, // Shrine 5

    // === Chapter VI: Bioluminescent Grotto (10000..12000) ===
    { id: 'pl_6_1', x0: 10180, x1: 10390, y: -115, style: 'crystal' },
    { id: 'pl_6_2', x0: 10460, x1: 10660, y: -195, style: 'crystal' },
    { id: 'pl_6_3', x0: 11060, x1: 11320, y: -155, style: 'crystal' },
    { id: 'pl_6_4', x0: 11140, x1: 11310, y: -285, style: 'crystal' }, // glowing crystal shelf (Relic 6)
    { id: 'pl_6_5', x0: 11660, x1: 11920, y: -175, style: 'arch' }, // Shrine 6

    // === Chapter VII: Crimson Torii Summit (12000..14000) ===
    { id: 'pl_7_1', x0: 12160, x1: 12410, y: -135, style: 'eave' },
    { id: 'pl_7_2', x0: 12940, x1: 13170, y: -185, style: 'eave' },
    { id: 'pl_7_3', x0: 12980, x1: 13160, y: -315, style: 'eave' }, // crimson apex (Relic 7)
    { id: 'pl_7_4', x0: 13640, x1: 13910, y: -195, style: 'arch' }, // Shrine 7

    // === Chapter VIII: Aurora Fjord (14000..16000) ===
    { id: 'pl_8_1', x0: 14180, x1: 14440, y: -125, style: 'crystal' },
    { id: 'pl_8_2', x0: 14940, x1: 15150, y: -190, style: 'crystal' },
    { id: 'pl_8_3', x0: 14980, x1: 15160, y: -315, style: 'crystal' }, // aurora perch (Relic 8)
    { id: 'pl_8_4', x0: 15610, x1: 15890, y: -185, style: 'arch' }, // Shrine 8

    // === Chapter IX: Celestial Horizon (16000..18000) ===
    { id: 'pl_9_1', x0: 16170, x1: 16440, y: -135, style: 'marble' },
    { id: 'pl_9_2', x0: 16960, x1: 17110, y: -185, style: 'marble' },
    { id: 'pl_9_3', x0: 16980, x1: 17150, y: -315, style: 'marble' }, // starlight pinnacle (Relic 9)
    { id: 'pl_9_4', x0: 17460, x1: 17840, y: -190, style: 'arch' }, // Grand Shrine 9
  ];

  // 2. Moving Lantern Ferries / Gliding Stone Gondolas (Precision Platforming)
  const movingPlatforms = [
    // Ch III
    { id: 'mp_3_1', x0: 4680, y0: -145, x1: 4890, y1: -145, w: 112, speed: 0.95, phase: 0, x: 4680, y: -145, dx: 0, dy: 0 },
    { id: 'mp_3_2', x0: 5390, y0: -105, x1: 5530, y1: -195, w: 108, speed: 1.05, phase: 1.2, x: 5390, y: -105, dx: 0, dy: 0 },
    // Ch IV
    { id: 'mp_4_1', x0: 6730, y0: -145, x1: 6910, y1: -145, w: 106, speed: 1.15, phase: 0.4, x: 6730, y: -145, dx: 0, dy: 0 },
    // Ch V
    { id: 'mp_5_1', x0: 8480, y0: -140, x1: 8770, y1: -195, w: 110, speed: 1.0, phase: 0.2, x: 8480, y: -140, dx: 0, dy: 0 },
    { id: 'mp_5_2', x0: 9190, y0: -175, x1: 9490, y1: -145, w: 108, speed: 1.15, phase: 2.0, x: 9190, y: -175, dx: 0, dy: 0 },
    // Ch VI
    { id: 'mp_6_1', x0: 10740, y0: -175, x1: 10980, y1: -125, w: 104, speed: 1.1, phase: 0.8, x: 10740, y: -175, dx: 0, dy: 0 },
    // Ch VII
    { id: 'mp_7_1', x0: 12550, y0: -165, x1: 12830, y1: -165, w: 104, speed: 1.25, phase: 0.0, x: 12550, y: -165, dx: 0, dy: 0 },
    { id: 'mp_7_2', x0: 13270, y0: -195, x1: 13530, y1: -135, w: 102, speed: 1.25, phase: 1.8, x: 13270, y: -195, dx: 0, dy: 0 },
    // Ch VIII
    { id: 'mp_8_1', x0: 14560, y0: -135, x1: 14840, y1: -185, w: 104, speed: 1.15, phase: 0.5, x: 14560, y: -135, dx: 0, dy: 0 },
    { id: 'mp_8_2', x0: 15250, y0: -170, x1: 15510, y1: -170, w: 102, speed: 1.3, phase: 2.3, x: 15250, y: -170, dx: 0, dy: 0 },
    // Ch IX
    { id: 'mp_9_1', x0: 16560, y0: -155, x1: 16850, y1: -205, w: 106, speed: 1.2, phase: 0.4, x: 16560, y: -155, dx: 0, dy: 0 },
    { id: 'mp_9_2', x0: 17180, y0: -175, x1: 17360, y1: -175, w: 102, speed: 1.25, phase: 1.6, x: 17180, y: -175, dx: 0, dy: 0 },
  ];

  // 3. Crumbling Stone / Ice / Timber Slabs (Celeste-style shake -> break -> reform!)
  const crumblers = [
    // Ch II (gentle intro over aqueduct)
    { id: 'cm_2_1', x0: 2985, x1: 3115, y: -86, state: 'solid', timer: 0 },
    // Ch III
    { id: 'cm_3_1', x0: 4770, x1: 4880, y: -235, state: 'solid', timer: 0 },
    // Ch IV (rainy lantern eaves)
    { id: 'cm_4_1', x0: 6710, x1: 6810, y: -225, state: 'solid', timer: 0 },
    { id: 'cm_4_2', x0: 7370, x1: 7475, y: -130, state: 'solid', timer: 0 },
    { id: 'cm_4_3', x0: 7490, x1: 7590, y: -165, state: 'solid', timer: 0 },
    // Ch V (cloudsea leaps)
    { id: 'cm_5_1', x0: 8510, x1: 8620, y: -220, state: 'solid', timer: 0 },
    { id: 'cm_5_2', x0: 8690, x1: 8800, y: -210, state: 'solid', timer: 0 },
    { id: 'cm_5_3', x0: 9320, x1: 9440, y: -235, state: 'solid', timer: 0 },
    // Ch VI (bioluminescent crystal bridges)
    { id: 'cm_6_1', x0: 10720, x1: 10830, y: -105, state: 'solid', timer: 0 },
    { id: 'cm_6_2', x0: 10890, x1: 11000, y: -155, state: 'solid', timer: 0 },
    { id: 'cm_6_3', x0: 11420, x1: 11540, y: -135, state: 'solid', timer: 0 },
    // Ch VII (crimson ravine stepping stones)
    { id: 'cm_7_1', x0: 12520, x1: 12630, y: -235, state: 'solid', timer: 0 },
    { id: 'cm_7_2', x0: 12720, x1: 12830, y: -225, state: 'solid', timer: 0 },
    { id: 'cm_7_3', x0: 13350, x1: 13470, y: -235, state: 'solid', timer: 0 },
    // Ch VIII (aurora ice shelves)
    { id: 'cm_8_1', x0: 14630, x1: 14740, y: -235, state: 'solid', timer: 0 },
    { id: 'cm_8_2', x0: 15240, x1: 15350, y: -110, state: 'solid', timer: 0 },
    { id: 'cm_8_3', x0: 15410, x1: 15520, y: -165, state: 'solid', timer: 0 },
    // Ch IX (celestial glass bridges)
    { id: 'cm_9_1', x0: 16560, x1: 16670, y: -235, state: 'solid', timer: 0 },
    { id: 'cm_9_2', x0: 16760, x1: 16870, y: -245, state: 'solid', timer: 0 },
    { id: 'cm_9_3', x0: 17220, x1: 17340, y: -240, state: 'solid', timer: 0 },
  ];

  // 4. Mirror Water Pools (live inverted reflections of shrines, chimes, cats, and hero!)
  const pools = [
    { id: 'pool_1', x0: 540, x1: 1020 },
    { id: 'pool_2', x0: 2180, x1: 2740 },
    { id: 'pool_3', x0: 3440, x1: 3920 },
    { id: 'pool_4', x0: 6180, x1: 6620 },
    { id: 'pool_5', x0: 10160, x1: 10640 },
    { id: 'pool_6', x0: 13660, x1: 13960 },
    { id: 'pool_7', x0: 14120, x1: 14470, mirror: true },
    { id: 'pool_8', x0: 15620, x1: 16440, mirror: true },
    { id: 'pool_9', x0: 17440, x1: 17960, mirror: true },
  ];

  // 5. Elastic Spring Canopies (bounce high + refresh Air Dash & Double Jump!)
  const springs = [
    { id: 'sp_1', x: 350, y: 0, width: 64, power: -725, compress: 0 },
    { id: 'sp_2', x: 1500, y: 0, width: 64, power: -735, compress: 0 },
    { id: 'sp_3', x: 2635, y: 0, width: 64, power: -720, compress: 0 },
    { id: 'sp_4', x: 3530, y: 0, width: 64, power: -745, compress: 0 },
    { id: 'sp_5', x: 4545, y: 0, width: 64, power: -730, compress: 0 },
    { id: 'sp_6', x: 5285, y: 0, width: 64, power: -750, compress: 0 },
    { id: 'sp_7', x: 6095, y: 0, width: 64, power: -720, compress: 0 },
    { id: 'sp_8', x: 7265, y: 0, width: 64, power: -755, compress: 0 },
    { id: 'sp_9', x: 8340, y: 0, width: 64, power: -745, compress: 0 },
    { id: 'sp_10', x: 9045, y: 0, width: 64, power: -760, compress: 0 },
    { id: 'sp_11', x: 10110, y: 0, width: 64, power: -725, compress: 0 },
    { id: 'sp_12', x: 11320, y: 0, width: 64, power: -755, compress: 0 },
    { id: 'sp_13', x: 12395, y: 0, width: 64, power: -765, compress: 0 },
    { id: 'sp_14', x: 13140, y: 0, width: 64, power: -760, compress: 0 },
    { id: 'sp_15', x: 14430, y: 0, width: 64, power: -750, compress: 0 },
    { id: 'sp_16', x: 15115, y: 0, width: 64, power: -760, compress: 0 },
    { id: 'sp_17', x: 16410, y: 0, width: 68, power: -775, compress: 0 },
    { id: 'sp_18', x: 17050, y: 0, width: 68, power: -780, compress: 0 },
  ];

  // 6. Pushable Kinetic Rune Blocks + Tide Pressure Switches + Rising Hydraulic Bridges
  const crates = [
    { id: 'cr_1', x: 2300, y: groundYAt(2300), vx: 0, vy: 0, w: 46, h: 46, grounded: true },
    { id: 'cr_2', x: 6320, y: groundYAt(6320), vx: 0, vy: 0, w: 46, h: 46, grounded: true },
    { id: 'cr_3', x: 10340, y: groundYAt(10340), vx: 0, vy: 0, w: 46, h: 46, grounded: true },
    { id: 'cr_4', x: 12210, y: groundYAt(12210), vx: 0, vy: 0, w: 46, h: 46, grounded: true },
  ];

  const switches = [
    { id: 'sw_1', x: 2430, y: groundYAt(2430), width: 52, bridgeId: 'br_1', pressed: false, pressAnim: 0 },
    { id: 'sw_2', x: 6450, y: groundYAt(6450), width: 52, bridgeId: 'br_2', pressed: false, pressAnim: 0 },
    { id: 'sw_3', x: 10470, y: groundYAt(10470), width: 52, bridgeId: 'br_3', pressed: false, pressAnim: 0 },
    { id: 'sw_4', x: 12320, y: groundYAt(12320), width: 52, bridgeId: 'br_4', pressed: false, pressAnim: 0 },
  ];

  const bridges = [
    { id: 'br_1', switchId: 'sw_1', x0: 2495, x1: 2685, restY: 16, activeY: -108, y: 16, progress: 0 },
    { id: 'br_2', switchId: 'sw_2', x0: 6515, x1: 6670, restY: 16, activeY: -115, y: 16, progress: 0 },
    { id: 'br_3', switchId: 'sw_3', x0: 10525, x1: 10675, restY: 16, activeY: -120, y: 16, progress: 0 },
    { id: 'br_4', switchId: 'sw_4', x0: 12365, x1: 12465, restY: 16, activeY: -125, y: 16, progress: 0 },
  ];

  // 7. Vertical Wind Updraft Columns (steady & rhythmic pulsing geysers with telegraphed shimmer)
  const winds = [
    { id: 'wd_1', x0: 4070, x1: 4170, topY: -275, strength: 2600, kiteY: -125, kitePhase: 0.4, period: 0, duty: 1, active: true, telegraph: false },
    { id: 'wd_2', x0: 5110, x1: 5210, topY: -295, strength: 2680, kiteY: -155, kitePhase: 1.9, period: 0, duty: 1, active: true, telegraph: false },
    { id: 'wd_3', x0: 8880, x1: 8980, topY: -315, strength: 2700, kiteY: -160, kitePhase: 2.8, period: 0, duty: 1, active: true, telegraph: false },
    { id: 'wd_4', x0: 9470, x1: 9570, topY: -285, strength: 2680, kiteY: -140, kitePhase: 0.9, period: 4.4, duty: 0.65, active: true, telegraph: false },
    { id: 'wd_5', x0: 11100, x1: 11200, topY: -300, strength: 2720, kiteY: -150, kitePhase: 3.2, period: 4.2, duty: 0.65, active: true, telegraph: false },
    { id: 'wd_6', x0: 11520, x1: 11620, topY: -280, strength: 2680, kiteY: -135, kitePhase: 1.4, period: 4.2, duty: 0.65, active: true, telegraph: false },
    { id: 'wd_7', x0: 12960, x1: 13060, topY: -310, strength: 2720, kiteY: -155, kitePhase: 4.1, period: 0, duty: 1, active: true, telegraph: false },
    { id: 'wd_8', x0: 14955, x1: 15055, topY: -320, strength: 2740, kiteY: -165, kitePhase: 2.2, period: 4.0, duty: 0.68, active: true, telegraph: false },
    { id: 'wd_9', x0: 16965, x1: 17065, topY: -325, strength: 2760, kiteY: -170, kitePhase: 0.7, period: 0, duty: 1, active: true, telegraph: false },
  ];

  // 8. Brine Thorn & Crystal Spike Hazards (fair Celeste precision starting in Chapter IV)
  const hazards = [
    // Ch IV: Rainy Lantern Market (on street beneath rooftop eave path)
    { id: 'hz_4_1', x: 6250, y: 0, w: 68, h: 24, kind: 'brine' },
    { id: 'hz_4_2', x: 7090, y: 0, w: 72, h: 24, kind: 'brine' },
    // Ch V: Cloudsea Skybridge
    { id: 'hz_5_1', x: 8250, y: 0, w: 64, h: 24, kind: 'crystal' },
    { id: 'hz_5_2', x: 8960, y: 0, w: 66, h: 24, kind: 'crystal' },
    // Ch VI: Bioluminescent Grotto (glowing teal crystal thorns)
    { id: 'hz_6_1', x: 10265, y: 0, w: 72, h: 26, kind: 'crystal' },
    { id: 'hz_6_2', x: 10570, y: 0, w: 64, h: 26, kind: 'crystal' },
    { id: 'hz_6_3', x: 11220, y: 0, w: 76, h: 26, kind: 'crystal' },
    // Ch VII: Crimson Torii Summit (ember thorns)
    { id: 'hz_7_1', x: 12260, y: 0, w: 62, h: 24, kind: 'ember' },
    { id: 'hz_7_2', x: 13060, y: 0, w: 72, h: 24, kind: 'ember' },
    // Ch VIII: Aurora Fjord (frost crystal spikes)
    { id: 'hz_8_1', x: 14280, y: 0, w: 70, h: 26, kind: 'crystal' },
    { id: 'hz_8_2', x: 15040, y: 0, w: 64, h: 26, kind: 'crystal' },
    // Ch IX: Celestial Horizon
    { id: 'hz_9_1', x: 16270, y: 0, w: 68, h: 26, kind: 'ember' },
  ];

  // 9. Checkpoint Lantern Posts (generous spacing before every precision challenge!)
  const checkpointCoords = [
    [130, 'Start Promenade'],
    [1160, 'Blossom Terrace'],
    [2060, 'Aqueduct Gate'],
    [2890, 'Tidal Arch'],
    [4030, 'Windmill Foot'],
    [5040, 'Highland Bridge'],
    [6050, 'Rainy Overpass'],
    [7060, 'Lantern Canal'],
    [8080, 'Skybridge Pier'],
    [8920, 'Cloud Bastion'],
    [10050, 'Grotto Mouth'],
    [11120, 'Sapphire Vault'],
    [12060, 'Crimson Trail'],
    [13010, 'Torii Overlook'],
    [14070, 'Fjord Landing'],
    [15000, 'Aurora Causeway'],
    [16070, 'Mirror Shore'],
    [17010, 'Celestial Step'],
  ];
  const checkpoints = checkpointCoords.map(([x, label], i) => ({
    id: `cp_${i}`,
    x,
    y: groundYAt(x),
    label,
    lit: i === 0,
    pulse: 0,
  }));

  // 10. 9 Chapter Lantern Shrines (Fast Travel Nodes + Grand Campaign Goal)
  const shrines = [
    { id: 'sh_1', zoneIndex: 0, zone: 'blossom_promenade', title: 'Dawn Arch', x: 1720, y: -175, lit: false, pulse: 0, wave: 0 },
    { id: 'sh_2', zoneIndex: 1, zone: 'sunken_aqueduct', title: 'Aqueduct Bell', x: 3735, y: -165, lit: false, pulse: 0, wave: 0 },
    { id: 'sh_3', zoneIndex: 2, zone: 'windmill_cliffs', title: 'Gale Spire', x: 5740, y: -205, lit: false, pulse: 0, wave: 0 },
    { id: 'sh_4', zoneIndex: 3, zone: 'rainy_lanterns', title: 'Rain Lantern', x: 7765, y: -170, lit: false, pulse: 0, wave: 0 },
    { id: 'sh_5', zoneIndex: 4, zone: 'cloudsea_bridge', title: 'Cloudsea Gate', x: 9740, y: -195, lit: false, pulse: 0, wave: 0 },
    { id: 'sh_6', zoneIndex: 5, zone: 'crystal_grotto', title: 'Grotto Heart', x: 11790, y: -175, lit: false, pulse: 0, wave: 0 },
    { id: 'sh_7', zoneIndex: 6, zone: 'crimson_summit', title: 'Sunset Torii', x: 13775, y: -195, lit: false, pulse: 0, wave: 0 },
    { id: 'sh_8', zoneIndex: 7, zone: 'aurora_fjord', title: 'Aurora Spire', x: 15750, y: -185, lit: false, pulse: 0, wave: 0 },
    { id: 'sh_9', zoneIndex: 8, zone: 'celestial_mirror', title: 'Celestial Mirror', x: 17650, y: -190, lit: false, pulse: 0, wave: 0, grand: true },
  ];

  // 11. 9 Hidden Sky Relics (1 optional high-altitude mastery collectible per chapter!)
  const relicDefs = [
    { id: 'rl_1', zoneIndex: 0, name: 'Blossom Tear', x: 1355, y: -298 },
    { id: 'rl_2', zoneIndex: 1, name: 'Tide Pearl', x: 3410, y: -298 },
    { id: 'rl_3', zoneIndex: 2, name: 'Gale Feather', x: 4545, y: -338 },
    { id: 'rl_4', zoneIndex: 3, name: 'Amber Raindrop', x: 7195, y: -318 },
    { id: 'rl_5', zoneIndex: 4, name: 'Cloud Prism', x: 9025, y: -348 },
    { id: 'rl_6', zoneIndex: 5, name: 'Lumen Shard', x: 11225, y: -328 },
    { id: 'rl_7', zoneIndex: 6, name: 'Maple Seal', x: 13070, y: -358 },
    { id: 'rl_8', zoneIndex: 7, name: 'Aurora Crown', x: 15070, y: -358 },
    { id: 'rl_9', zoneIndex: 8, name: 'Starlight Compass', x: 17065, y: -358 },
  ];
  const relics = relicDefs.map((r) => ({ ...r, collected: false, bobPhase: r.zoneIndex * 0.9 }));

  // 12. 72 Musical Wind Chimes (8 per chapter along joyful spring/dash-reset/wind arcs!)
  const chimeCoords = [
    // Ch I (8)
    [255, -52], [355, -148], [465, -172], [655, -210], [820, -238], [1310, -182], [1510, -200], [1640, -232],
    // Ch II (8)
    [2230, -162], [2540, -162], [2630, -192], [2805, -205], [3045, -155], [3125, -172], [3305, -185], [3540, -225],
    // Ch III (8)
    [4120, -165], [4120, -245], [4305, -252], [4785, -205], [5160, -190], [5160, -270], [5455, -205], [5660, -255],
    // Ch IV (8)
    [6110, -175], [6255, -175], [6530, -240], [6775, -195], [6880, -210], [7095, -198], [7425, -195], [7545, -220],
    // Ch V (8)
    [8270, -178], [8555, -210], [8675, -248], [8790, -225], [8930, -235], [9285, -220], [9395, -265], [9520, -235],
    // Ch VI (8)
    [10130, -178], [10290, -178], [10555, -250], [10785, -215], [10935, -208], [11150, -235], [11475, -205], [11570, -235],
    // Ch VII (8)
    [12285, -195], [12455, -225], [12615, -255], [12790, -250], [13010, -245], [13280, -240], [13420, -268], [13555, -225],
    // Ch VIII (8)
    [14300, -185], [14545, -210], [14700, -265], [14845, -235], [15005, -245], [15295, -210], [15455, -235], [15650, -240],
    // Ch IX (8)
    [16300, -195], [16475, -230], [16635, -268], [16815, -275], [17015, -245], [17210, -245], [17335, -268], [17530, -245],
  ];
  const chimes = chimeCoords.map(([x, y], i) => ({
    id: `ch_${i}`,
    x,
    y,
    collected: false,
    swing: 0,
    swingVel: 0,
    ringAge: 0,
  }));

  // 13. 6 Alley Cat Companions (wake up & follow you across the world!)
  const cats = [
    { id: 'cat_1', name: 'Marmalade', x: 520, y: -110, vx: 0, vy: 0, facing: -1, coat: '#e69b5c', patch: '#c84642', state: 'sleep', heartTimer: 0, bobPhase: 0, grounded: true },
    { id: 'cat_2', name: 'Sesame', x: 4305, y: -195, vx: 0, vy: 0, facing: -1, coat: '#3c4752', patch: '#f6f2e9', state: 'sleep', heartTimer: 0, bobPhase: 1.4, grounded: true },
    { id: 'cat_3', name: 'Nimbus', x: 8275, y: -120, vx: 0, vy: 0, facing: -1, coat: '#ece9e1', patch: '#b4c6d4', state: 'sleep', heartTimer: 0, bobPhase: 2.3, grounded: true },
    { id: 'cat_4', name: 'Lumen', x: 10285, y: -115, vx: 0, vy: 0, facing: -1, coat: '#2b4d5c', patch: '#5ce6d6', state: 'sleep', heartTimer: 0, bobPhase: 3.1, grounded: true },
    { id: 'cat_5', name: 'Ember', x: 12285, y: -135, vx: 0, vy: 0, facing: -1, coat: '#b84b3e', patch: '#f7a674', state: 'sleep', heartTimer: 0, bobPhase: 4.2, grounded: true },
    { id: 'cat_6', name: 'Pearl', x: 16305, y: -135, vx: 0, vy: 0, facing: -1, coat: '#f6f2e9', patch: '#f0c46c', state: 'sleep', heartTimer: 0, bobPhase: 5.0, grounded: true },
  ];

  return {
    platforms,
    movingPlatforms,
    crumblers,
    pools,
    springs,
    crates,
    switches,
    bridges,
    winds,
    hazards,
    checkpoints,
    shrines,
    relics,
    chimes,
    cats,
  };
}
