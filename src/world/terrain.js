// Pure Open-World Exploration Terrain, Alleyway Architecture, Secret Passages & POIs (Node-safe, zero DOM).
// Stylized Zelda (BotW/TotK) x Honkai: Star Rail peaceful exploration island featuring:
// - 5 scenic biomes connected by sunlit stone trails
// - 4 navigable Alleyway & Secret Passage districts (Lantern Market Alleys, Cliffside Secret Tunnel,
//   Jade Ruin Crevices, Blossom Cloister Steps) with solid sliding wall colliders & hidden entrances
// - 5 Space Anchors, 6 Hidden Secret Keepsakes tucked into nooks & alleys, 3 Aether Wind Chimes, 2 Fairy Springs
// Coordinate convention: Three.js right-handed meters (+Y up).

export const ISLAND_RADIUS = 108;
export const SEA_LEVEL = -1.6;
export const SPAWN_POS = { x: 0, z: 32, yaw: Math.PI }; // Faces -Z toward Astral Spire with Lantern Alley archway visible nearby

export const BIOMES = [
  {
    id: 'golden_forest',
    name: 'Emerald Plains',
    jp: 'ASTRAL HEARTLAND',
    subtitle: 'Sunlit Meadows & Ancient Spire',
    centerX: 0,
    centerZ: 4,
    radius: 48,
    groundColor: '#4fa856',
    grassColor: '#67c858',
    grassTip: '#c9f27a',
    leafColor: '#7be8d8',
    weather: 'starlight',
  },
  {
    id: 'crimson_ridge',
    name: 'Luofu Maple Ridge',
    jp: 'XIANZHOU OVERLOOK',
    subtitle: 'Amber Terraces & Cliffside Tunnel',
    centerX: -52,
    centerZ: -28,
    radius: 44,
    groundColor: '#5c8c4c',
    grassColor: '#d98a4a',
    grassTip: '#ffd285',
    leafColor: '#f26a4b',
    weather: 'amber',
  },
  {
    id: 'bamboo_hollow',
    name: 'Jade Ruin Labyrinth',
    jp: 'WHISPERING CREVICES',
    subtitle: 'Mossy Stone Alleys & Crystal Spires',
    centerX: 54,
    centerZ: -12,
    radius: 44,
    groundColor: '#3f9668',
    grassColor: '#4ec28c',
    grassTip: '#9ef5cb',
    leafColor: '#5ce6d6',
    weather: 'jade',
  },
  {
    id: 'sakura_onsen',
    name: 'Celestial Spring Cliffs',
    jp: 'BLOSSOM CLOISTER',
    subtitle: 'Stepped Terrace Alleys & Sky Overlook',
    centerX: 12,
    centerZ: -64,
    radius: 38,
    groundColor: '#559c6c',
    grassColor: '#78cf88',
    grassTip: '#f9d2e5',
    leafColor: '#f8b4d4',
    weather: 'blossom',
  },
  {
    id: 'coastal_village',
    name: 'Lantern Market Alleys',
    jp: 'OLD HARBOR QUARTER',
    subtitle: 'Winding Backstreets & Secret Courtyards',
    centerX: -24,
    centerZ: 46,
    radius: 42,
    groundColor: '#629c68',
    grassColor: '#7ec972',
    grassTip: '#e5f5a6',
    leafColor: '#ffd994',
    weather: 'breeze',
  },
];

export const ATMOSPHERES = [
  {
    id: 'hyrule_noon',
    name: 'Hyrule Noon',
    jp: 'RADIANT DAYBREAK',
    skyTop: '#1f6fd4',
    skyMid: '#58b8f5',
    skyBot: '#c9f0ff',
    fogColor: '#a8def5',
    sunColor: '#fff4cf',
    sunDir: [0.58, 0.48, -0.66],
    keyColor: '#fff5d8',
    keyIntensity: 2.35,
    hemiSky: '#8fd4ff',
    hemiGround: '#3b6b5c',
    hemiIntensity: 1.08,
    waterColor: '#1997b8',
    fogDensity: 0.0044,
    dark: false,
    monochrome: false,
    astralStrength: 0.34,
  },
  {
    id: 'astral_twilight',
    name: 'Astral Twilight',
    jp: 'STAR RAIL HORIZON',
    skyTop: '#131b3d',
    skyMid: '#3a3478',
    skyBot: '#b87cd9',
    fogColor: '#5b4d8a',
    sunColor: '#ffe09e',
    sunDir: [-0.62, 0.24, -0.75],
    keyColor: '#f2c8ff',
    keyIntensity: 1.95,
    hemiSky: '#7d88e8',
    hemiGround: '#24224a',
    hemiIntensity: 0.96,
    waterColor: '#253973',
    fogDensity: 0.0054,
    dark: true,
    monochrome: false,
    astralStrength: 1.0,
  },
  {
    id: 'golden_horizon',
    name: 'Golden Horizon',
    jp: 'LANTERN DUSK',
    skyTop: '#2b5ea8',
    skyMid: '#e88b5a',
    skyBot: '#ffd28a',
    fogColor: '#f0be88',
    sunColor: '#ffda88',
    sunDir: [0.74, 0.20, -0.64],
    keyColor: '#ffd18a',
    keyIntensity: 2.3,
    hemiSky: '#8abce8',
    hemiGround: '#544a3a',
    hemiIntensity: 0.98,
    waterColor: '#22728c',
    fogDensity: 0.0050,
    dark: false,
    monochrome: false,
    astralStrength: 0.58,
  },
  {
    id: 'starlight_night',
    name: 'Starlight Night',
    jp: 'MIDNIGHT LANTERNS',
    skyTop: '#070d24',
    skyMid: '#152552',
    skyBot: '#294c7a',
    fogColor: '#1b3158',
    sunColor: '#e4f2ff',
    sunDir: [0.34, 0.46, -0.82],
    keyColor: '#b8d8ff',
    keyIntensity: 1.65,
    hemiSky: '#4e78bd',
    hemiGround: '#162442',
    hemiIntensity: 0.92,
    waterColor: '#113863',
    fogDensity: 0.0058,
    dark: true,
    monochrome: false,
    astralStrength: 1.15,
  },
];

// Sunlit cobblestone & dirt trails connecting the spawn overlook, Lantern Market Alleys, Astral Spire, and all regions
export const TRAILS = [
  // Central Spine: South Spawn -> Astral Spire -> Celestial Spring Cliffs
  [
    { x: 0, z: 42 },
    { x: 1, z: 24 },
    { x: -1, z: 6 },
    { x: 0, z: -14 },
    { x: 6, z: -38 },
    { x: 12, z: -60 },
  ],
  // Lantern Market Main Alleyway (branches directly left from near Spawn into the Old Quarter!)
  [
    { x: -2, z: 32 },
    { x: -12, z: 36 },
    { x: -22, z: 42 },
    { x: -28, z: 50 },
    { x: -34, z: 58 },
  ],
  // Lantern Market Back-Alley Side Lane (ซอยลับด้านข้าง)
  [
    { x: -16, z: 38 },
    { x: -18, z: 52 },
    { x: -28, z: 50 },
  ],
  // West Fork + Cliffside Secret Passage Shortcut: Astral Spire -> Secret Tunnel -> Luofu Maple Ridge
  [
    { x: -2, z: 2 },
    { x: -18, z: -6 },
    { x: -36, z: -16 },
    { x: -54, z: -30 },
  ],
  // East Fork: Astral Spire -> Jade Ruin Labyrinth
  [
    { x: 4, z: 0 },
    { x: 24, z: -4 },
    { x: 44, z: -10 },
    { x: 60, z: -16 },
  ],
  // West Coastal Trail: Harbor Alleys -> Maple Foothills
  [
    { x: -34, z: 58 },
    { x: -54, z: 34 },
    { x: -62, z: 4 },
    { x: -52, z: -24 },
  ],
  // North-East Ridge Path: Jade Labyrinth -> Blossom Cloister
  [
    { x: 56, z: -16 },
    { x: 50, z: -42 },
    { x: 34, z: -58 },
    { x: 14, z: -62 },
  ],
];

function distToSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax;
  const dz = bz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-6) return Math.hypot(px - ax, pz - az);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
}

export function distanceToTrail(x, z) {
  let best = Infinity;
  for (let t = 0; t < TRAILS.length; t++) {
    const pts = TRAILS[t];
    for (let i = 0; i < pts.length - 1; i++) {
      const d = distToSegment(x, z, pts[i].x, pts[i].z, pts[i + 1].x, pts[i + 1].z);
      if (d < best) best = d;
    }
  }
  return best;
}

export function isOnTrail(x, z, width = 3.2) {
  return distanceToTrail(x, z) <= width;
}

function hill(x, z, cx, cz, radius, height) {
  const dx = x - cx;
  const dz = z - cz;
  const d2 = (dx * dx + dz * dz) / (radius * radius);
  if (d2 > 9) return 0;
  return height * Math.exp(-d2);
}

// Deterministic smooth 3D island heightfield in meters (+Y up)
export function terrainHeightAt(x, z) {
  const r = Math.hypot(x, z);

  // Base undulating meadow hills
  let h = 1.4
    + Math.sin(x * 0.045) * Math.cos(z * 0.042) * 1.1
    + Math.sin(x * 0.11 + z * 0.08) * 0.34
    + Math.cos(x * 0.025 - z * 0.03) * 0.70;

  // 1. Astral Spire Plaza plateau (0, -14)
  h += hill(x, z, 0, -14, 24, 3.2);
  // 2. Luofu Maple high western ridge (-56, -32) — great launch point for paragliding!
  h += hill(x, z, -56, -32, 34, 9.0);
  // 3. Celestial Spring northern promontory (12, -64)
  h += hill(x, z, 12, -64, 28, 7.6);
  // 4. Jade Ruin eastern valley & terrace (60, -18)
  h += hill(x, z, 64, -22, 26, 4.4);
  h -= hill(x, z, 42, 4, 18, 1.1);
  // 5. Flatten the Lantern Market Old Quarter plateau gently (-24, 46) so townhouses & alleys sit flush!
  const townDist = Math.hypot(x - (-24), z - 46);
  if (townDist < 24) {
    const f = Math.cos((townDist / 24) * Math.PI * 0.5);
    const flatWeight = f * f;
    h = h * (1 - flatWeight * 0.72) + 1.85 * (flatWeight * 0.72);
  }
  // 6. Gentle coastal dip toward southern harbor beach (-38, 70)
  h -= hill(x, z, -40, 72, 20, 2.2);
  // 7. Spawn Overlook rise (0, 34)
  h += hill(x, z, 0, 34, 15, 1.4);

  // Subtle carved basin for the Celestial Fairy Spring at (10, -62)
  const springDist = Math.hypot(x - 10, z - (-62));
  if (springDist < 6.5) {
    const t = Math.cos((springDist / 6.5) * Math.PI * 0.5);
    h -= t * t * 0.55;
  }

  // Smooth island coastline falloff into turquoise sea beyond ~88m
  const angle = Math.atan2(z, x);
  const coastPerturb = Math.sin(angle * 3.0 + 0.6) * 7.5 + Math.cos(angle * 5.0 - 0.4) * 4.5;
  const effectiveRadius = ISLAND_RADIUS + coastPerturb;
  if (r > effectiveRadius - 22) {
    const t = Math.max(0, Math.min(1, (r - (effectiveRadius - 22)) / 26));
    const smooth = t * t * (3 - 2 * t);
    h = h * (1 - smooth) + (SEA_LEVEL - 2.6) * smooth;
  }

  return h;
}

export function terrainNormalAt(x, z) {
  const e = 0.65;
  const hL = terrainHeightAt(x - e, z);
  const hR = terrainHeightAt(x + e, z);
  const hD = terrainHeightAt(x, z - e);
  const hU = terrainHeightAt(x, z + e);
  const nx = hL - hR;
  const ny = 2 * e;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return { x: nx / len, y: ny / len, z: nz / len };
}

export function isWaterAt(x, z) {
  return terrainHeightAt(x, z) < SEA_LEVEL + 0.15;
}

export function biomeAt(x, z) {
  let best = BIOMES[0];
  let bestScore = Infinity;
  for (let i = 0; i < BIOMES.length; i++) {
    const b = BIOMES[i];
    const d = Math.hypot(x - b.centerX, z - b.centerZ) / b.radius;
    if (d < bestScore) {
      bestScore = d;
      best = b;
    }
  }
  return best;
}

export function biomeWeightsAt(x, z) {
  const weights = new Array(BIOMES.length);
  let sum = 0;
  for (let i = 0; i < BIOMES.length; i++) {
    const b = BIOMES[i];
    const d = Math.hypot(x - b.centerX, z - b.centerZ) / b.radius;
    const w = Math.exp(-d * d * 2.2);
    weights[i] = w;
    sum += w;
  }
  if (sum < 1e-6) {
    weights[0] = 1;
    return weights;
  }
  for (let i = 0; i < weights.length; i++) weights[i] /= sum;
  return weights;
}

// Handcrafted Exploration Landmarks, Navigable Alleys, Secret Passages & Hidden Keepsakes
export function createOpenWorldBlueprint() {
  // 1. Five Space Anchors (Scenic Viewpoints & Fast Travel Pillars)
  const shrineDefs = [
    {
      id: 'shrine_golden',
      name: 'Emerald Spire Anchor',
      jp: 'SPACE ANCHOR I',
      biomeId: 'golden_forest',
      x: 0,
      z: -14,
      foxStartX: 5,
      foxStartZ: 14,
      discovered: true,
    },
    {
      id: 'shrine_bay',
      name: 'Lantern Alley Anchor',
      jp: 'SPACE ANCHOR II',
      biomeId: 'coastal_village',
      x: -34,
      z: 58,
      foxStartX: -14,
      foxStartZ: 36,
      discovered: true,
    },
    {
      id: 'shrine_maple',
      name: 'Luofu Ridge Anchor',
      jp: 'SPACE ANCHOR III',
      biomeId: 'crimson_ridge',
      x: -56,
      z: -32,
      foxStartX: -32,
      foxStartZ: -15,
      discovered: false,
    },
    {
      id: 'shrine_bamboo',
      name: 'Jade Labyrinth Anchor',
      jp: 'SPACE ANCHOR IV',
      biomeId: 'bamboo_hollow',
      x: 62,
      z: -18,
      foxStartX: 38,
      foxStartZ: -9,
      discovered: false,
    },
    {
      id: 'shrine_sakura',
      name: 'Blossom Cloister Anchor',
      jp: 'SPACE ANCHOR V',
      biomeId: 'sakura_onsen',
      x: 22,
      z: -68,
      foxStartX: 26,
      foxStartZ: -46,
      discovered: false,
    },
  ];

  const shrines = shrineDefs.map((s) => ({
    ...s,
    y: terrainHeightAt(s.x, s.z),
    honored: false,
    pulse: 0,
  }));

  // 2. Six Hidden Secret Keepsakes tucked inside Alleys, Tunnels, Crevices & Secret Courtyards!
  const secretDefs = [
    {
      id: 'secret_courtyard',
      name: 'Back-Alley Music Box',
      jp: 'HIDDEN COURTYARD',
      hint: 'Tucked inside the walled secret courtyard behind Lantern Market Alley.',
      biomeId: 'coastal_village',
      x: -24.5,
      z: 37.5,
    },
    {
      id: 'secret_teanook',
      name: 'Porcelain Star Teacup',
      jp: 'NARROW TEA NOOK',
      hint: 'Down the narrow cobble side-lane (ซอยแคบ) between two sapphire-roofed shops.',
      biomeId: 'coastal_village',
      x: -13.5,
      z: 52.5,
    },
    {
      id: 'secret_tunnel',
      name: 'Mossy Tunnel Lantern',
      jp: 'CLIFFSIDE SECRET PASSAGE',
      hint: 'Hidden midway inside the vaulted stone shortcut tunnel under Maple Ridge.',
      biomeId: 'crimson_ridge',
      x: -22.5,
      z: -10.5,
    },
    {
      id: 'secret_jade_crevice',
      name: 'Whispering Jade Compass',
      jp: 'RUIN LABYRINTH CREVICE',
      hint: 'Wedged deep in a narrow stone crevice inside the Jade Ruin Labyrinth.',
      biomeId: 'bamboo_hollow',
      x: 47.0,
      z: -21.5,
    },
    {
      id: 'secret_spire_alcove',
      name: 'Astral Pocket Orrery',
      jp: 'SANCTUARY BACK ALCOVE',
      hint: 'Behind the rear alabaster colonnade wall of the Astral Spire Sanctuary.',
      biomeId: 'golden_forest',
      x: 0.0,
      z: -31.5,
    },
    {
      id: 'secret_blossom_grotto',
      name: 'Starlight Petal Flute',
      jp: 'CLOISTER GROTTO NOOK',
      hint: 'Sheltered behind the twin marble arches north of the Celestial Fairy Spring.',
      biomeId: 'sakura_onsen',
      x: 5.5,
      z: -72.0,
    },
  ];

  const secrets = secretDefs.map((sec) => ({
    ...sec,
    y: terrainHeightAt(sec.x, sec.z),
    found: false,
    foundAnim: 0,
  }));

  // 3. Friendly Spirit Guides (lead you down alleys, secret passages, and toward anchors!)
  const foxes = [
    ...shrineDefs.map((s, idx) => ({
      id: `fox_${idx}`,
      shrineId: s.id,
      x: s.foxStartX,
      y: terrainHeightAt(s.foxStartX, s.foxStartZ),
      z: s.foxStartZ,
      targetX: s.x + 2.4,
      targetZ: s.z + 2.2,
      yaw: Math.atan2(s.x - s.foxStartX, s.z - s.foxStartZ),
      state: 'wait',
      bobPhase: idx * 1.3,
      barkTimer: 0,
    })),
    // Extra playful alley-guide fox near the Spawn -> Lantern Market entrance!
    {
      id: 'fox_alley',
      shrineId: 'secret_courtyard',
      x: -7.5,
      y: terrainHeightAt(-7.5, 34.5),
      z: 34.5,
      targetX: -20.5,
      targetZ: 40.5,
      yaw: Math.atan2(-13, 6),
      state: 'wait',
      bobPhase: 2.8,
      barkTimer: 0,
    },
  ];

  // 4. Three Harmonic Aether Wind Chimes (peaceful exploration interaction -> summons gliding updraft!)
  const bambooDefs = [
    { id: 'bs_1', name: 'Meadow Wind Chime', biomeId: 'golden_forest', x: 18, z: 14 },
    { id: 'bs_2', name: 'Jade Hollow Wind Chime', biomeId: 'bamboo_hollow', x: 48, z: 2 },
    { id: 'bs_3', name: 'Maple Cliff Wind Chime', biomeId: 'crimson_ridge', x: -42, z: 10 },
  ];
  const bambooStrikes = bambooDefs.map((b) => ({
    ...b,
    y: terrainHeightAt(b.x, b.z),
    sliced: false,
    sliceAnim: 0,
  }));

  // 5. Two Celestial Fairy Springs (peaceful rest spots)
  const springDefs = [
    { id: 'onsen_sakura', name: 'Celestial Fairy Spring', biomeId: 'sakura_onsen', x: 10, z: -62, radius: 4.8 },
    { id: 'onsen_maple', name: 'Amber Lotus Spring', biomeId: 'crimson_ridge', x: -64, z: -8, radius: 4.2 },
  ];
  const hotSprings = springDefs.map((sp) => ({
    ...sp,
    y: terrainHeightAt(sp.x, sp.z),
    visited: false,
    steamPhase: 0,
  }));

  // 6. Navigable Architectural Buildings, Alleys (ตรอก ซอก ซอย), Secret Tunnels & Ruin Walls
  // Every entry defines both visual geometry AND solid sliding box collision (hx, hz half-extents).
  // Gaps between buildings are intentionally 2.6m - 4.0m wide to feel cozy yet smoothly navigable!
  const alleyDistricts = {
    // A. Lantern Market Old Quarter (SW of Spawn — immediately visible & inviting!)
    // Creates a winding Main Lantern Alley, a narrow Tea Side-Alley (ซอยแคบ),
    // and an enclosed Hidden Courtyard reached via a secret arched doorway at (-20.5, 39.5)!
    townhouses: [
      // North row bordering the Hidden Courtyard (leaving secret 2.8m alley gap into (-24.5, 37.5))
      { id: 'th_1', x: -15.5, z: 32.5, w: 5.4, d: 4.6, h: 4.6, floors: 2, roofColor: '#254c8a', accent: '#f0cf7b', hasAwning: true },
      { id: 'th_2', x: -24.5, z: 31.2, w: 7.4, d: 4.0, h: 5.8, floors: 3, roofColor: '#1f3f74', accent: '#64f0ff', hasAwning: false },
      { id: 'th_3', x: -32.2, z: 37.2, w: 4.4, d: 7.2, h: 4.8, floors: 2, roofColor: '#2e5c9a', accent: '#ffb86c', hasAwning: true },
      // Inner alley divider creating the Secret Courtyard nook at (-24.5, 37.5) with doorway gap on the East (-20.5, 38)
      { id: 'th_4', x: -26.2, z: 43.2, w: 6.0, d: 3.6, h: 4.2, floors: 2, roofColor: '#244b85', accent: '#f0cf7b', hasAwning: true },
      // East row flanking the Main Alley & Narrow Side-Alley (ซอยแคบ leading to Tea Nook at (-13.5, 52.5))
      { id: 'th_5', x: -13.0, z: 44.2, w: 4.6, d: 6.2, h: 5.4, floors: 2, roofColor: '#203b6e', accent: '#ff9472', hasAwning: true },
      { id: 'th_6', x: -8.2,  z: 52.2, w: 4.0, d: 6.8, h: 4.4, floors: 2, roofColor: '#2a548e', accent: '#f0cf7b', hasAwning: false },
      { id: 'th_7', x: -14.2, z: 58.6, w: 5.8, d: 3.8, h: 4.6, floors: 2, roofColor: '#1f4478', accent: '#64f0ff', hasAwning: true },
      // South-West harbor lane framing the descent to Lantern Alley Anchor (-34, 58)
      { id: 'th_8', x: -23.0, z: 54.6, w: 5.2, d: 4.8, h: 5.6, floors: 3, roofColor: '#23467d', accent: '#f0cf7b', hasAwning: true },
      { id: 'th_9', x: -34.2, z: 47.4, w: 5.0, d: 5.6, h: 4.4, floors: 2, roofColor: '#295796', accent: '#ffb86c', hasAwning: true },
    ],

    // B. Secret Passage Arches & Covered Vaulted Tunnel (walkable THROUGH the arch!)
    secretTunnels: [
      // Vaulted stone Cliffside Secret Tunnel between Emerald Plains & Luofu Maple Ridge
      { id: 'tun_ridge', name: 'Maple Ridge Secret Tunnel', x: -22.5, z: -10.5, length: 14.0, width: 4.0, height: 4.2, rotY: 0.44 },
      // Secret Ivy Courtyard Archway inside Lantern Market Alleys
      { id: 'tun_courtyard', name: 'Secret Courtyard Gate', x: -19.8, z: 37.8, length: 3.4, width: 3.0, height: 3.4, rotY: 1.57 },
      // Blossom Cloister Hidden Grotto Archway
      { id: 'tun_grotto', name: 'Blossom Grotto Arch', x: 7.5, z: -68.5, length: 6.0, width: 3.4, height: 3.6, rotY: -0.45 },
    ],

    // C. Jade Ruin Labyrinth Narrow Stone Walls (ซอกศิลาหยก — creates real winding stone crevices around (47, -21.5)!)
    ruinWalls: [
      { id: 'rw_1', x: 42.0, z: -18.0, w: 1.4, d: 9.5, h: 4.2, rotY: 0.08 },
      { id: 'rw_2', x: 47.5, z: -26.2, w: 10.5, d: 1.4, h: 4.6, rotY: -0.05 },
      { id: 'rw_3', x: 52.8, z: -19.8, w: 1.4, d: 10.0, h: 4.0, rotY: 0.04 },
      { id: 'rw_4', x: 46.8, z: -15.8, w: 6.2, d: 1.4, h: 3.8, rotY: 0.0 },
      // Narrow alley baffle near Jade Anchor
      { id: 'rw_5', x: 56.5, z: -12.0, w: 1.4, d: 7.5, h: 3.6, rotY: 0.25 },
      // Secret Rear Sanctuary Alcove Wall behind Astral Spire (creating tucked-away nook at (0, -31.5))
      { id: 'rw_spire_l', x: -4.8, z: -31.5, w: 1.3, d: 6.6, h: 3.6, rotY: 0.18 },
      { id: 'rw_spire_r', x: 4.8,  z: -31.5, w: 1.3, d: 6.6, h: 3.6, rotY: -0.18 },
      { id: 'rw_spire_b', x: 0.0,  z: -35.0, w: 9.6, d: 1.3, h: 4.2, rotY: 0.0 },
      // Blossom Cloister Terrace side walls framing the hidden Grotto nook
      { id: 'rw_blos_1', x: 1.8, z: -72.0, w: 1.3, d: 7.2, h: 3.5, rotY: 0.12 },
      { id: 'rw_blos_2', x: 6.5, z: -76.0, w: 8.8, d: 1.3, h: 3.8, rotY: -0.08 },
    ],

    // Overhead Lantern Strings connecting alley buildings (purely decorative atmosphere!)
    lanternStrings: [
      { ax: -15.5, az: 35.0, bx: -13.0, bz: 41.0, yOff: 3.8 },
      { ax: -23.5, az: 43.2, bx: -15.2, bz: 44.2, yOff: 3.9 },
      { ax: -11.0, az: 46.5, bx: -8.5,  bz: 49.5, yOff: 3.6 },
      { ax: -26.2, az: 45.2, bx: -23.0, bz: 52.0, yOff: 4.0 },
      { ax: -31.8, az: 47.4, bx: -25.6, bz: 53.6, yOff: 3.9 },
      { ax: -18.5, az: 54.6, bx: -14.2, bz: 56.6, yOff: 3.7 },
    ],
  };

  // Build unified solid wall colliders (oriented boxes) for smooth sliding physics in alleys & crevices!
  const wallColliders = [];
  for (const th of alleyDistricts.townhouses) {
    wallColliders.push({
      id: th.id,
      x: th.x,
      z: th.z,
      hx: th.w * 0.5,
      hz: th.d * 0.5,
      rotY: 0,
    });
  }
  for (const rw of alleyDistricts.ruinWalls) {
    wallColliders.push({
      id: rw.id,
      x: rw.x,
      z: rw.z,
      hx: rw.w * 0.5,
      hz: rw.d * 0.5,
      rotY: rw.rotY || 0,
    });
  }
  // Tunnel side walls (left & right walls of each secret tunnel, leaving the center corridor open to walk through!)
  for (const tun of alleyDistricts.secretTunnels) {
    const halfSpan = tun.width * 0.5 + 0.55;
    const cos = Math.cos(tun.rotY);
    const sin = Math.sin(tun.rotY);
    for (const side of [-1, 1]) {
      wallColliders.push({
        id: `${tun.id}_wall_${side > 0 ? 'r' : 'l'}`,
        x: tun.x + cos * (side * halfSpan),
        z: tun.z - sin * (side * halfSpan),
        hx: 0.55,
        hz: tun.length * 0.5,
        rotY: tun.rotY,
      });
    }
  }

  // 7. Major Circular Landmarks (Spire & Skyview Towers)
  const structures = [
    { id: 'golden_pagoda', kind: 'pagoda', name: 'Astral Spire Sanctuary', x: 0, z: -23, radius: 5.4 },
    { id: 'watchtower_coast', kind: 'watchtower', name: 'Harbor Overlook Tower', x: -42, z: 62, radius: 2.5 },
    { id: 'watchtower_east', kind: 'watchtower', name: 'Eastern Skyview Tower', x: 52, z: -38, radius: 2.5 },
  ].map((st) => ({ ...st, y: terrainHeightAt(st.x, st.z) }));

  return {
    shrines,
    secrets,
    foxes,
    bambooStrikes,
    hotSprings,
    camps: [],
    enemies: [],
    structures,
    alleyDistricts,
    wallColliders,
  };
}
