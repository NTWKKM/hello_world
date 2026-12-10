// 6 Handcrafted Interconnected 2.5D Side-View Exploration Passages (Node-safe, zero Three.js/DOM).
// Each passage uses side.png platforming physics and links two real Overworld locations!
// 5 Keepsakes per passage x 6 passages = 30 passage keepsakes (+ 60 overworld = 90 total!).

export const PASSAGES = [
  {
    id: 'rooftops',
    name: 'Shophouse Rooftops Run',
    th: 'เส้นทางดาดฟ้าตึกแถว (2.5D)',
    theme: 'urban_roof',
    from: { district: 'soi_phloen', x: 22, z: -24, label: 'Shophouse Fire Escape' },
    to: { district: 'hanging_rooftops', x: -104, z: -106, label: 'Sky Terrace Landing' },
    requiresTool: null,
    gScale: 1.0,
    spawn: { x: 4, y: 10 },
    exit: { x: 152, y: 24 },
    voidY: -4,
    solids: [
      [-10, 0, 0, 42, 'wall'],
      [0, 20, 0, 10, 'roof'],
      [20, 28, 0, 12.5, 'roof'],
      [28, 38, 0, 3, 'alley_drop'],
      [38, 54, 0, 13, 'roof'],
      [54, 62, 0, 15.5, 'roof'],
      [62, 76, 0, 3, 'alley_drop'],
      [76, 94, 0, 16, 'roof'],
      [94, 108, 0, 19, 'roof'],
      [108, 122, 0, 3, 'alley_drop'],
      [122, 138, 0, 21, 'roof'],
      [138, 164, 0, 24, 'roof'],
      [164, 174, 0, 46, 'wall'],
    ],
    oneways: [
      [30, 36, 13.5, 'awning'],
      [44, 50, 17.5, 'clothesline'],
      [82, 88, 20.5, 'water_tank'],
      [126, 132, 25.5, 'billboard'],
    ],
    movers: [
      { kind: 'awning_bounce', x: 33, y: 11.5, w: 2.6, bounce: 15.5 },
      { kind: 'lift', x: 65, x2: 73, y: 15.5, w: 3.4, period: 5.2 },
      { kind: 'lift', x: 111, x2: 119, y: 19.8, w: 3.4, period: 4.8 },
    ],
    vents: [],
    keepsakes: [
      { id: 'ks_p_rf_1', district: 'soi_phloen', name: 'Rooftop Antenna Charm', x: 24, y: 14.5 },
      { id: 'ks_p_rf_2', district: 'soi_phloen', name: 'Wooden Clothespin', x: 47, y: 19.2 },
      { id: 'ks_p_rf_3', district: 'soi_phloen', name: 'Neon Letter "S"', x: 69, y: 18.2 },
      { id: 'ks_p_rf_4', district: 'hanging_rooftops', name: 'Tin Rain Gutter Cup', x: 85, y: 22.4 },
      { id: 'ks_p_rf_5', district: 'hanging_rooftops', name: 'Sky Terrace Roof Key', x: 129, y: 27.2 },
    ],
  },
  {
    id: 'subway',
    name: 'Klong Old Subway Line',
    th: 'อุโมงค์รถไฟใต้ดินสายเก่า (2.5D)',
    theme: 'subway',
    from: { district: 'klong_station', x: 106, z: -6, label: 'Old Subway Stairs' },
    to: { district: 'night_market', x: -102, z: -2, label: 'Night Market Hatch' },
    requiresTool: null,
    gScale: 1.0,
    spawn: { x: 4, y: 10 },
    exit: { x: 154, y: 14 },
    voidY: -4,
    solids: [
      [-10, 0, 0, 34, 'wall'],
      [0, 170, 27, 42, 'tunnel_roof'],
      [0, 22, 0, 10, 'tile'],
      [22, 36, 0, 4, 'third_rail'],
      [36, 56, 0, 11, 'tile'],
      [56, 86, 0, 4, 'third_rail'],
      [86, 106, 0, 12, 'tile'],
      [106, 132, 0, 4, 'third_rail'],
      [132, 166, 0, 14, 'tile'],
      [166, 176, 0, 34, 'wall'],
    ],
    oneways: [
      [25, 33, 12, 'catwalk'],
      [44, 50, 16, 'catwalk'],
      [92, 100, 17, 'catwalk'],
    ],
    movers: [
      { kind: 'train', x: 61, x2: 81, y: 11.5, w: 6.4, period: 7.5 },
      { kind: 'train', x: 111, x2: 127, y: 13.0, w: 6.0, period: 6.4 },
    ],
    vents: [],
    keepsakes: [
      { id: 'ks_p_sb_1', district: 'klong_station', name: 'Porcelain Subway Tile', x: 29, y: 13.8 },
      { id: 'ks_p_sb_2', district: 'klong_station', name: 'Mural Spray Cap', x: 47, y: 17.8 },
      { id: 'ks_p_sb_3', district: 'klong_station', name: 'Vintage Strap Handle', x: 71, y: 15.2 },
      { id: 'ks_p_sb_4', district: 'night_market', name: 'Subway Token #09', x: 96, y: 18.8 },
      { id: 'ks_p_sb_5', district: 'night_market', name: 'Flickering Bulb Fuse', x: 119, y: 16.5 },
    ],
  },
  {
    id: 'lighthouse',
    name: 'Lighthouse Cliff Ascent',
    th: 'ทางไต่หน้าผาประภาคาร (2.5D)',
    theme: 'coastal_cliff',
    from: { district: 'lighthouse_cape', x: 110, z: 124, label: 'Cliff Ladder' },
    to: { district: 'lighthouse_cape', x: 146, z: 126, label: 'Beacon Vista Terrace' },
    requiresTool: null,
    gScale: 0.96,
    spawn: { x: 4, y: 10 },
    exit: { x: 148, y: 36 },
    voidY: -4,
    solids: [
      [-10, 0, 0, 52, 'wall'],
      [0, 20, 0, 10, 'cliff_rock'],
      [20, 28, 0, 10, 'cliff_rock'],
      [28, 44, 0, 3, 'sea_surge'],
      [44, 62, 0, 20, 'cliff_rock'],
      [62, 78, 0, 3, 'sea_surge'],
      [78, 98, 0, 24, 'cliff_rock'],
      [98, 106, 0, 24, 'cliff_rock'],
      [106, 126, 0, 3, 'sea_surge'],
      [126, 158, 0, 36, 'cliff_rock'],
      [158, 168, 0, 58, 'wall'],
    ],
    oneways: [
      [48, 56, 25, 'scaffold'],
      [84, 92, 29, 'scaffold'],
      [130, 138, 41, 'scaffold'],
    ],
    movers: [
      { kind: 'buoy', x: 35, y: 11, w: 2.8, bounce: 17.5 },
      { kind: 'buoy', x: 70, y: 16, w: 2.8, bounce: 17.5 },
    ],
    vents: [
      [21, 27, 10, 26, 56, 9.5],
      [99, 105, 24, 42, 60, 10],
    ],
    keepsakes: [
      { id: 'ks_p_lh_1', district: 'lighthouse_cape', name: 'Sea-Spray Compass', x: 24, y: 21 },
      { id: 'ks_p_lh_2', district: 'lighthouse_cape', name: 'Painted Buoy Ring', x: 35, y: 18 },
      { id: 'ks_p_lh_3', district: 'lighthouse_cape', name: 'Cliff Swallow Feather', x: 52, y: 26.8 },
      { id: 'ks_p_lh_4', district: 'lighthouse_cape', name: 'Brass Lantern Wick', x: 88, y: 30.8 },
      { id: 'ks_p_lh_5', district: 'lighthouse_cape', name: 'Beacon Summit Medal', x: 134, y: 42.8 },
    ],
  },
  {
    id: 'seacave',
    name: 'Tidal Sea Cave',
    th: 'ถ้ำทะเลอ่าวลม-นาเกลือ (2.5D)',
    theme: 'sea_cave',
    from: { district: 'aow_lom', x: -34, z: 120, label: 'Harbor Sea Arch' },
    to: { district: 'salt_flats', x: -104, z: 120, label: 'Salt Flats Grotto' },
    requiresTool: null,
    gScale: 0.94,
    spawn: { x: 4, y: 12 },
    exit: { x: 150, y: 16 },
    voidY: -4,
    solids: [
      [-10, 0, 0, 34, 'wall'],
      [0, 166, 28, 44, 'cave_roof'],
      [0, 22, 0, 12, 'cave_stone'],
      [22, 46, 0, 4, 'deep_tide'],
      [46, 66, 0, 14, 'cave_stone'],
      [66, 92, 0, 4, 'deep_tide'],
      [92, 112, 0, 15, 'cave_stone'],
      [112, 134, 0, 4, 'deep_tide'],
      [134, 160, 0, 16, 'cave_stone'],
      [160, 170, 0, 34, 'wall'],
    ],
    oneways: [
      [52, 60, 19, 'seaglass'],
      [98, 106, 20, 'seaglass'],
    ],
    movers: [
      { kind: 'buoy', x: 30, y: 10.5, w: 2.8, bounce: 16.5 },
      { kind: 'buoy', x: 39, y: 12.0, w: 2.8, bounce: 16.5 },
      { kind: 'lift', x: 71, x2: 87, y: 14.5, w: 3.8, period: 6.2 },
      { kind: 'buoy', x: 123, y: 12.5, w: 3.0, bounce: 17.0 },
    ],
    vents: [],
    keepsakes: [
      { id: 'ks_p_sc_1', district: 'aow_lom', name: 'Turquoise Sea-Glass', x: 34, y: 17.5 },
      { id: 'ks_p_sc_2', district: 'aow_lom', name: 'Cave Pearl Shell', x: 56, y: 20.8 },
      { id: 'ks_p_sc_3', district: 'aow_lom', name: 'Glowing Tide Barnacle', x: 79, y: 17.8 },
      { id: 'ks_p_sc_4', district: 'salt_flats', name: 'Driftwood Flute', x: 102, y: 21.8 },
      { id: 'ks_p_sc_5', district: 'salt_flats', name: 'Salt Grotto Crystal', x: 123, y: 19.2 },
    ],
  },
  {
    id: 'canopy',
    name: 'Banyan Canopy Skywalk',
    th: 'สะพานยอดไทรบานบุรี (2.5D)',
    theme: 'park_canopy',
    from: { district: 'civic_park', x: -24, z: -116, label: 'Banyan Trunk Ladder' },
    to: { district: 'hanging_rooftops', x: -96, z: -120, label: 'Garden Terrace Bridge' },
    requiresTool: null,
    gScale: 0.96,
    spawn: { x: 4, y: 12 },
    exit: { x: 148, y: 26 },
    voidY: -4,
    solids: [
      [-10, 0, 0, 44, 'wall'],
      [0, 22, 0, 12, 'banyan'],
      [22, 52, 0, 3, 'bramble'],
      [52, 72, 0, 17, 'banyan'],
      [72, 102, 0, 3, 'bramble'],
      [102, 120, 0, 21, 'banyan'],
      [120, 134, 0, 3, 'bramble'],
      [134, 158, 0, 26, 'banyan'],
      [158, 168, 0, 48, 'wall'],
    ],
    oneways: [
      [26, 34, 14, 'branch'],
      [38, 46, 16.5, 'branch'],
      [58, 66, 22, 'branch'],
      [78, 86, 19.5, 'branch'],
      [90, 98, 22, 'branch'],
      [108, 116, 26, 'branch'],
    ],
    movers: [
      { kind: 'lift', x: 122, x2: 131, y: 23.5, w: 3.4, period: 5.0 },
    ],
    vents: [
      [47, 52, 12, 23, 52, 8.5],
    ],
    keepsakes: [
      { id: 'ks_p_cn_1', district: 'civic_park', name: 'Firefly Glass Jar', x: 30, y: 16 },
      { id: 'ks_p_cn_2', district: 'civic_park', name: 'Banyan Leaf Ribbon', x: 62, y: 23.8 },
      { id: 'ks_p_cn_3', district: 'civic_park', name: 'Wooden Birdhouse Key', x: 82, y: 21.5 },
      { id: 'ks_p_cn_4', district: 'hanging_rooftops', name: 'Paper Kite Spool', x: 112, y: 27.8 },
      { id: 'ks_p_cn_5', district: 'hanging_rooftops', name: 'Cloud Canopy Charm', x: 127, y: 26.8 },
    ],
  },
  {
    id: 'astral',
    name: 'The Astral Viaduct',
    th: 'สะพานรางดาวสู่ชานชาลาศูนย์ (2.5D)',
    theme: 'astral',
    from: { district: 'klong_station', x: 124, z: -34, label: 'Platform 9¾ Arch' },
    to: { district: 'astral_terminus', x: 124, z: -104, label: 'Platform Zero Arrival' },
    requiresTool: null,
    gScale: 0.72,
    spawn: { x: 4, y: 14 },
    exit: { x: 158, y: 26 },
    voidY: -4,
    solids: [
      [-10, 0, 0, 48, 'wall'],
      [0, 22, 0, 14, 'astral_deck'],
      [22, 54, 0, 3, 'star_void'],
      [54, 72, 0, 18, 'astral_deck'],
      [72, 108, 0, 3, 'star_void'],
      [108, 126, 0, 22, 'astral_deck'],
      [126, 144, 0, 3, 'star_void'],
      [144, 170, 0, 26, 'astral_deck'],
      [170, 180, 0, 50, 'wall'],
    ],
    oneways: [
      [28, 36, 16, 'star_beam'],
      [41, 49, 18.5, 'star_beam'],
      [60, 68, 24, 'star_beam'],
      [114, 122, 28, 'star_beam'],
    ],
    movers: [
      { kind: 'astral_train', x: 76, x2: 102, y: 20, w: 5.5, period: 7.0 },
      { kind: 'lift', x: 135, y: 21, y2: 26.5, w: 3.6, period: 4.5 },
    ],
    vents: [
      [102, 108, 14, 28, 48, 9],
    ],
    keepsakes: [
      { id: 'ks_p_as_1', district: 'astral_terminus', name: 'Midnight Ticket Punch', x: 32, y: 18 },
      { id: 'ks_p_as_2', district: 'astral_terminus', name: 'Floating Tea Cup', x: 64, y: 26 },
      { id: 'ks_p_as_3', district: 'astral_terminus', name: 'Aurora Rail Lantern', x: 89, y: 24 },
      { id: 'ks_p_as_4', district: 'astral_terminus', name: 'Mirror Compass Dial', x: 118, y: 30 },
      { id: 'ks_p_as_5', district: 'astral_terminus', name: 'Horizon Observatory Key', x: 135, y: 29 },
    ],
  },
];

export const PASSAGE_MAP = Object.fromEntries(PASSAGES.map((p) => [p.id, p]));

export const PASSAGE_HAZARDS = new Set(['alley_drop', 'third_rail', 'sea_surge', 'deep_tide', 'bramble', 'star_void']);

export function buildPassageLevel(passageId) {
  const def = PASSAGE_MAP[passageId];
  if (!def) throw new Error(`Unknown passage: ${passageId}`);
  const solids = def.solids.map(([x0, x1, y0, y1, kind]) => ({
    x0, x1, y0, y1, kind, hazard: PASSAGE_HAZARDS.has(kind),
  }));
  const oneways = def.oneways.map(([x0, x1, y, kind]) => ({ x0, x1, y, kind }));
  const movers = def.movers.map((m, i) => ({
    id: i, phase: 0, ...m, x0: 0, x1: 0, cx: m.x, top: m.y, px: m.x, py: m.y, dx: 0, dy: 0, squash: 0,
  }));
  const vents = def.vents.map(([x0, x1, y0, y1, lift, max]) => ({ x0, x1, y0, y1, lift, max }));
  const level = { def, solids, oneways, movers, vents };
  updatePassageMovers(level, 0);
  for (const m of movers) { m.dx = 0; m.dy = 0; }
  return level;
}

export function updatePassageMovers(level, t) {
  for (const m of level.movers) {
    let cx = m.x;
    let top = m.y;
    const s = m.period ? (1 - Math.cos((t / m.period + m.phase) * Math.PI * 2)) / 2 : 0;
    if (m.x2 !== undefined) cx = m.x + (m.x2 - m.x) * s;
    if (m.y2 !== undefined) top = m.y + (m.y2 - m.y) * s;
    if (m.bounce) top = m.y + 0.16 * Math.sin(t * 2.4 + m.id);
    else if (m.kind === 'train' || m.kind === 'astral_train') top = m.y + 0.08 * Math.sin(t * 3.0);
    m.dx = cx - m.px;
    m.dy = top - m.py;
    m.px = m.cx = cx;
    m.py = m.top = top;
    m.x0 = cx - m.w / 2;
    m.x1 = cx + m.w / 2;
  }
}

export const ALL_PASSAGE_KEEPSAKES = PASSAGES.flatMap((p) => p.keepsakes);
export const TOTAL_KEEPSAKES = 60 + ALL_PASSAGE_KEEPSAKES.length; // 90
