// Realmwalker: City of Tides — 2D Sidescrolling World Data (Node-safe, zero DOM).
// 9 interconnected continuous districts spanning x = 0..12600 px (1400 px per district).

export const DISTRICT_WIDTH = 1400;
export const WORLD_WIDTH = DISTRICT_WIDTH * 9;
export const BASE_GROUND_Y = 0; // World Y: 0 is baseline street level; negative Y goes UP into the sky.

export const DISTRICTS = [
  {
    id: 'soi_phloen',
    index: 0,
    name: 'Soi Phloen',
    th: 'ซอยเพลิน · ย่านตึกแถวเก่า',
    theme: 'urban',
    x0: 0,
    x1: 1400,
    color: '#e08b4f',
    groundColor: '#3a3940',
    curbColor: '#69625d',
    sub: 'Warm shophouses, morning iced coffee, and tangled powerlines',
    coastalFactor: 0.15,
    fireflyWeight: 0.7,
    catCount: 4,
    gullCount: 1,
    fireflyCount: 10,
    waterMirror: false,
  },
  {
    id: 'night_market',
    index: 1,
    name: 'Soi Sang Night Market',
    th: 'ตลาดแสงคืน · ตรอกโคมไฟ',
    theme: 'urban',
    x0: 1400,
    x1: 2800,
    color: '#e05348',
    groundColor: '#342e35',
    curbColor: '#6b4c49',
    sub: 'Crimson canopies, sizzling woks, and glowing arcade cabinets',
    coastalFactor: 0.1,
    fireflyWeight: 0.55,
    catCount: 4,
    gullCount: 0,
    fireflyCount: 8,
    waterMirror: false,
  },
  {
    id: 'civic_park',
    index: 2,
    name: 'Banburi Civic Park',
    th: 'สวนบานบุรี · สระบัวและลานสเก็ต',
    theme: 'urban',
    x0: 2800,
    x1: 4200,
    color: '#5ea86a',
    groundColor: '#3f5243',
    curbColor: '#76826e',
    sub: 'Banyan shade, lotus bridge, and sunlit concrete skate bowls',
    coastalFactor: 0.15,
    fireflyWeight: 1.0,
    catCount: 3,
    gullCount: 1,
    fireflyCount: 20,
    waterMirror: false,
  },
  {
    id: 'klong_station',
    index: 3,
    name: 'Klong Rail Station',
    th: 'สถานีรถไฟคลองเก่า',
    theme: 'urban',
    x0: 4200,
    x1: 5600,
    color: '#c99c4e',
    groundColor: '#433f3b',
    curbColor: '#7a7060',
    sub: 'Elevated iron viaducts, vintage ticket booths, and quiet sidings',
    coastalFactor: 0.25,
    fireflyWeight: 0.65,
    catCount: 3,
    gullCount: 2,
    fireflyCount: 10,
    waterMirror: false,
  },
  {
    id: 'aow_lom',
    index: 4,
    name: 'Aow Lom Harbor',
    th: 'ท่าเรืออ่าวลม · ชุมชนริมทะเล',
    theme: 'coastal',
    x0: 5600,
    x1: 7000,
    color: '#3c9cb8',
    groundColor: '#5c4d3e',
    curbColor: '#8d755c',
    sub: 'Cedar boardwalks, bobbing trawlers, and salt breeze',
    coastalFactor: 1.0,
    fireflyWeight: 0.45,
    catCount: 3,
    gullCount: 7,
    fireflyCount: 6,
    waterMirror: false,
  },
  {
    id: 'lighthouse_cape',
    index: 5,
    name: 'Pine Ridge & Cape',
    th: 'แหลมประภาคารป่าสน',
    theme: 'coastal',
    x0: 7000,
    x1: 8400,
    color: '#468c74',
    groundColor: '#4d5247',
    curbColor: '#7d8274',
    sub: 'Wind-bent pines climbing to the crimson-and-white beacon',
    coastalFactor: 0.95,
    fireflyWeight: 0.75,
    catCount: 2,
    gullCount: 6,
    fireflyCount: 12,
    waterMirror: false,
  },
  {
    id: 'salt_flats',
    index: 6,
    name: 'Mirror Salt Flats',
    th: 'นาเกลือสะท้อนฟ้าและสะพานร้าง',
    theme: 'coastal',
    x0: 8400,
    x1: 9800,
    color: '#7daec8',
    groundColor: '#557082',
    curbColor: '#9eb6c4',
    sub: 'Shallow tidal mirrors reflecting clouds, stilts, and low-tide relics',
    coastalFactor: 0.9,
    fireflyWeight: 0.9,
    catCount: 2,
    gullCount: 5,
    fireflyCount: 16,
    waterMirror: true,
  },
  {
    id: 'hanging_rooftops',
    index: 7,
    name: 'Sky Terrace',
    th: 'ดาดฟ้าลอยฟ้าและหอนาฬิกา',
    theme: 'surreal',
    x0: 9800,
    x1: 11200,
    color: '#d99862',
    groundColor: '#574642',
    curbColor: '#997b6d',
    sub: 'Stacked shophouse roofs rising into golden clouds and drifting lanterns',
    coastalFactor: 0.35,
    fireflyWeight: 0.85,
    catCount: 4,
    gullCount: 3,
    fireflyCount: 14,
    waterMirror: false,
  },
  {
    id: 'astral_terminus',
    index: 8,
    name: 'The Astral Terminus',
    th: 'ชานชาลาไร้เวลา · มิติเที่ยงคืน',
    theme: 'surreal',
    x0: 11200,
    x1: 12600,
    color: '#6e7ee8',
    groundColor: '#1f2842',
    curbColor: '#5c6cb0',
    sub: 'A hushed station over starlight water where stray memories arrive',
    coastalFactor: 0.5,
    fireflyWeight: 1.0,
    catCount: 2,
    gullCount: 2,
    fireflyCount: 22,
    waterMirror: true,
  },
];

export const DISTRICT_MAP = Object.fromEntries(DISTRICTS.map((d) => [d.id, d]));

export function districtAtX(x) {
  const clamped = Math.max(0, Math.min(WORLD_WIDTH - 1, x));
  const idx = Math.floor(clamped / DISTRICT_WIDTH);
  return DISTRICTS[Math.max(0, Math.min(DISTRICTS.length - 1, idx))];
}

// Smooth ground elevation profile along the 2D sidescrolling world (negative Y = higher elevation).
export function groundYAt(x) {
  let y = 0;
  // Gentle rise up Pine Ridge & Lighthouse Cape (x = 7000..8400)
  if (x > 6900 && x < 8500) {
    const t = Math.sin(Math.max(0, Math.min(1, (x - 6900) / 1600)) * Math.PI);
    y -= t * 44;
  }
  // Elevated Sky Terrace rooftop promenade (x = 9750..11250)
  if (x > 9750 && x < 11250) {
    const t = Math.sin(Math.max(0, Math.min(1, (x - 9750) / 1500)) * Math.PI);
    y -= t * 32;
  }
  // Gentle dip over Civic Park lotus bridge and Mirror Salt Flats
  if (x > 3150 && x < 3850) {
    const t = Math.sin(((x - 3150) / 700) * Math.PI);
    y -= t * 14; // arched lotus bridge
  }
  return Math.round(y * 10) / 10;
}

// Architectural structures along the street — each provides visual silhouettes, awning/shelter spans,
// glowing windows, and jumpable rooftop/canopy platforms!
function buildDistrictStructures() {
  const structures = [];
  const shelters = []; // Covered awnings/canopies where pedestrians & cats take refuge in rain or shade in glaring sun
  const platforms = []; // Jumpable one-way platforms (awnings, balconies, viaducts, stilts, rooftops)
  const puddles = []; // Street puddles with dynamic weather reflections

  const addStruct = (districtId, x, w, h, kind, opts = {}) => {
    const gY = groundYAt(x + w * 0.5);
    const s = {
      id: `${districtId}_${structures.length}`,
      district: districtId,
      x,
      w,
      h,
      baseY: gY,
      kind,
      color: opts.color || '#d98a5b',
      accent: opts.accent || '#f5d491',
      awningColor: opts.awningColor || '#b84b3e',
      hasAwning: opts.hasAwning ?? true,
      awningY: gY - (opts.awningHeight || 74),
      label: opts.label || '',
      windows: opts.windows ?? 3,
      stories: opts.stories ?? 2,
      lanterns: opts.lanterns ?? false,
    };
    structures.push(s);

    if (s.hasAwning) {
      const awX0 = x - 12;
      const awX1 = x + w + 12;
      shelters.push({
        id: `sh_${s.id}`,
        district: districtId,
        x0: awX0,
        x1: awX1,
        cx: (awX0 + awX1) * 0.5,
        awningY: s.awningY,
        kind: kind,
      });
      platforms.push({
        id: `pl_aw_${s.id}`,
        district: districtId,
        x0: x - 8,
        x1: x + w + 8,
        y: s.awningY,
        kind: 'awning',
      });
    }
    if (opts.rooftopPlatform) {
      platforms.push({
        id: `pl_rf_${s.id}`,
        district: districtId,
        x0: x + 4,
        x1: x + w - 4,
        y: gY - h,
        kind: 'rooftop',
      });
    }
    return s;
  };

  // 0. Soi Phloen (0..1400)
  addStruct('soi_phloen', 60, 175, 220, 'shophouse', { color: '#d97b58', awningColor: '#2d6a6b', label: 'Corner Bookshop', stories: 3, rooftopPlatform: true });
  addStruct('soi_phloen', 280, 195, 190, 'cafe', { color: '#e6caa8', awningColor: '#b84a39', label: 'Phloen Coffee Bar', stories: 2, lanterns: true, rooftopPlatform: true });
  addStruct('soi_phloen', 540, 165, 240, 'shophouse', { color: '#5b8c87', awningColor: '#d98a3b', stories: 3, rooftopPlatform: true });
  addStruct('soi_phloen', 760, 185, 205, 'shophouse', { color: '#d6a45c', awningColor: '#41637a', stories: 2, rooftopPlatform: true });
  addStruct('soi_phloen', 1010, 145, 160, 'shrine', { color: '#b5463c', awningColor: '#e8a855', label: 'Banyan Spirit Shrine', stories: 1, lanterns: true, awningHeight: 68 });
  addStruct('soi_phloen', 1200, 160, 215, 'shophouse', { color: '#d2866b', awningColor: '#3b6d5a', stories: 3 });

  // 1. Soi Sang Night Market (1400..2800)
  addStruct('night_market', 1460, 190, 165, 'market_stall', { color: '#8f3a36', awningColor: '#d9453b', label: 'Soi Sang Gate', stories: 2, lanterns: true });
  addStruct('night_market', 1710, 180, 130, 'market_stall', { color: '#a84f39', awningColor: '#e3643b', label: 'Wok & Noodle Court', stories: 1, lanterns: true, awningHeight: 70 });
  addStruct('night_market', 1950, 200, 195, 'arcade', { color: '#39466b', awningColor: '#e04f6d', label: 'Retro Pixel Arcade', stories: 2, lanterns: true, rooftopPlatform: true });
  addStruct('night_market', 2210, 185, 135, 'market_stall', { color: '#9c4338', awningColor: '#cf3c3c', stories: 1, lanterns: true, awningHeight: 70 });
  addStruct('night_market', 2460, 210, 210, 'shophouse', { color: '#5d4766', awningColor: '#d97a3b', label: 'Neon Alley', stories: 3, lanterns: true, rooftopPlatform: true });

  // 2. Banburi Civic Park (2800..4200)
  addStruct('civic_park', 2890, 170, 155, 'greenhouse', { color: '#5a8f7a', awningColor: '#3f6e5c', label: 'Glass Conservatory', stories: 1, awningHeight: 74 });
  addStruct('civic_park', 3160, 180, 175, 'banyan', { color: '#3d6b47', awningColor: '#305739', label: 'Ancient Banyan', hasAwning: true, awningHeight: 82 });
  addStruct('civic_park', 3450, 165, 145, 'pavilion', { color: '#a66b46', awningColor: '#8c3f32', label: 'Lotus Gazebo', stories: 1, lanterns: true, awningHeight: 74 });
  addStruct('civic_park', 3760, 190, 130, 'skate_bowl', { color: '#8f9694', awningColor: '#4e7ea1', label: 'Sunlit Skate Plaza', hasAwning: false });
  addStruct('civic_park', 3990, 160, 170, 'banyan', { color: '#45754e', awningColor: '#32593b', hasAwning: true, awningHeight: 82 });

  // 3. Klong Rail Station (4200..5600)
  addStruct('klong_station', 4280, 290, 210, 'station_hall', { color: '#b58d52', awningColor: '#3b5763', label: 'Klong Old Station', stories: 2, lanterns: true, rooftopPlatform: true });
  addStruct('klong_station', 4660, 240, 128, 'train_car', { color: '#375878', awningColor: '#c99c4e', label: 'Sleeper Car No. 7', stories: 1, awningHeight: 76, rooftopPlatform: true });
  addStruct('klong_station', 4980, 140, 235, 'signal_tower', { color: '#786e64', awningColor: '#3b6e56', label: 'Signal Box #4', stories: 3, rooftopPlatform: true });
  addStruct('klong_station', 5210, 250, 165, 'viaduct', { color: '#5e5a57', awningColor: '#4a4745', label: 'Canal Viaduct', stories: 1, awningHeight: 86, rooftopPlatform: true });

  // 4. Aow Lom Harbor (5600..7000)
  addStruct('aow_lom', 5670, 175, 175, 'cottage', { color: '#dfe6eb', awningColor: '#3c80a8', label: 'Harbor Bakery', stories: 2, rooftopPlatform: true });
  addStruct('aow_lom', 5920, 195, 180, 'cafe', { color: '#5c9cb8', awningColor: '#e8a855', label: 'Tidehouse Café', stories: 2, lanterns: true, rooftopPlatform: true });
  addStruct('aow_lom', 6210, 220, 130, 'trawler_dock', { color: '#7d5b42', awningColor: '#c95240', label: 'Morning Trawler Dock', hasAwning: true, awningHeight: 74 });
  addStruct('aow_lom', 6510, 165, 160, 'boathouse', { color: '#46748f', awningColor: '#d98a4a', label: 'Cedar Boathouse', stories: 2 });
  addStruct('aow_lom', 6740, 180, 145, 'cottage', { color: '#e3dfd5', awningColor: '#3b8299', label: 'Sea-Breeze Pier', stories: 1, lanterns: true });

  // 5. Pine Ridge & Cape (7000..8400)
  addStruct('lighthouse_cape', 7080, 140, 195, 'pine_grove', { color: '#2f5e4d', awningColor: '#254a3d', hasAwning: true, awningHeight: 84 });
  addStruct('lighthouse_cape', 7340, 175, 160, 'cottage', { color: '#d4ccc0', awningColor: '#a6473d', label: 'Keeper Cottage', stories: 2, lanterns: true, rooftopPlatform: true });
  addStruct('lighthouse_cape', 7620, 135, 340, 'lighthouse', { color: '#f2ece1', awningColor: '#c73e34', label: 'Cape Beacon Lighthouse', stories: 4, hasAwning: true, awningHeight: 78 });
  addStruct('lighthouse_cape', 7890, 150, 210, 'pine_grove', { color: '#2b5747', awningColor: '#224538', hasAwning: true, awningHeight: 84 });
  addStruct('lighthouse_cape', 8130, 165, 150, 'pavilion', { color: '#7a6856', awningColor: '#3f6b5c', label: 'Cliff Overlook', stories: 1, awningHeight: 74 });

  // 6. Mirror Salt Flats (8400..9800)
  addStruct('salt_flats', 8520, 180, 150, 'salt_barn', { color: '#8f7d6a', awningColor: '#695b4c', label: 'Old Salt Barn', stories: 1, awningHeight: 72 });
  addStruct('salt_flats', 8860, 230, 120, 'stilt_pier', { color: '#786758', awningColor: '#5c7c8f', label: 'Sunken Stilt Causeway', hasAwning: true, awningHeight: 76 });
  addStruct('salt_flats', 9220, 150, 165, 'shrine', { color: '#8a7662', awningColor: '#6da1b8', label: 'Driftwood Tide Shrine', stories: 1, lanterns: true, awningHeight: 72 });
  addStruct('salt_flats', 9510, 170, 145, 'salt_barn', { color: '#827160', awningColor: '#5e5044', stories: 1, awningHeight: 72 });

  // 7. Sky Terrace (9800..11200)
  addStruct('hanging_rooftops', 9880, 185, 225, 'shophouse', { color: '#d47c55', awningColor: '#407378', label: 'Stacked Eaves', stories: 3, lanterns: true, rooftopPlatform: true });
  addStruct('hanging_rooftops', 10140, 195, 185, 'skybridge', { color: '#c48d56', awningColor: '#c95349', label: 'Laundry Skybridge', stories: 2, lanterns: true, rooftopPlatform: true });
  addStruct('hanging_rooftops', 10420, 155, 315, 'clocktower', { color: '#d99e62', awningColor: '#4c5f7d', label: 'Cloud Clocktower', stories: 4, lanterns: true });
  addStruct('hanging_rooftops', 10660, 185, 200, 'shophouse', { color: '#5e8f8a', awningColor: '#d98a4a', label: 'Paper Lantern Deck', stories: 2, lanterns: true, rooftopPlatform: true });
  addStruct('hanging_rooftops', 10930, 180, 175, 'greenhouse', { color: '#6b946f', awningColor: '#46694a', label: 'Rooftop Herb Garden', stories: 1, rooftopPlatform: true });

  // 8. The Astral Terminus (11200..12600)
  addStruct('astral_terminus', 11320, 270, 195, 'astral_canopy', { color: '#394678', awningColor: '#6e7ee8', label: 'Platform Zero', stories: 2, lanterns: true, rooftopPlatform: true });
  addStruct('astral_terminus', 11680, 135, 155, 'vending_shrine', { color: '#4c5f9e', awningColor: '#68d6d8', label: 'Starlight Vending', stories: 1, lanterns: true, awningHeight: 72 });
  addStruct('astral_terminus', 11940, 125, 295, 'monolith', { color: '#4d5d99', awningColor: '#8f9bff', label: 'Horizon Mirror Spire', hasAwning: true, awningHeight: 80 });
  addStruct('astral_terminus', 12190, 240, 180, 'astral_canopy', { color: '#2f3b69', awningColor: '#7a8cff', label: 'Midnight Terminus', stories: 2, lanterns: true, rooftopPlatform: true });

  // Street puddles across all 9 districts (Salt Flats & Astral Terminus have expansive mirror pools!)
  for (const d of DISTRICTS) {
    if (d.waterMirror) {
      puddles.push({
        id: `pud_${d.id}_mirror`,
        district: d.id,
        x: d.x0 + 40,
        w: DISTRICT_WIDTH - 80,
        permanent: true,
        fullMirror: true,
      });
    } else {
      const count = 4;
      for (let i = 0; i < count; i++) {
        const px = d.x0 + 130 + i * 315 + ((d.index * 53 + i * 37) % 60);
        const pw = 115 + ((d.index * 29 + i * 41) % 75);
        puddles.push({
          id: `pud_${d.id}_${i}`,
          district: d.id,
          x: px,
          w: pw,
          permanent: d.id === 'civic_park' && i === 1, // Lotus pond puddle stays full size
          fullMirror: false,
        });
      }
    }
  }

  return { structures, shelters, platforms, puddles };
}

const built = buildDistrictStructures();
export const STRUCTURES = built.structures;
export const SHELTERS = built.shelters;
export const PLATFORMS = built.platforms;
export const PUDDLES = built.puddles;

// 9 Named Local Guide NPCs (1 per district) with weather-aware greetings
export const GUIDE_NPCS = [
  {
    id: 'npc_barista', name: 'Pim (Barista)', district: 'soi_phloen', x: 375, color: '#d97848',
    greeting: {
      sun: 'แดดบ่ายจัดแบบนี้ต้องกาแฟเย็นสักแก้ว! เดินหลบใต้กันสาดตึกแถวจะเย็นกว่านะ ลองกด [F] ถ่ายภาพซอยเพลินดูสิ',
      mist: 'หมอกทะเลลอยเข้ามาถึงซอยเพลินเลยเช้านี้ กลิ่นกาแฟคั่วกับลมเค็มเข้ากันดีอย่างประหลาด',
      monsoon: 'ฝนเทลงมาแล้ว! เข้ามาหลบใต้กันสาดร้านก่อนสิ เห็นแมวจรข้างร้านวิ่งเข้าหลบฝนหมดแล้ว',
    },
  },
  {
    id: 'npc_market_chef', name: 'Auntie Noi (Night Market)', district: 'night_market', x: 1800, color: '#d94c4c',
    greeting: {
      sun: 'ช่วงบ่ายร้านเพิ่งตั้งเตา แสงแดดส่องผ่านผ้าใบสีแดงสวยดีนะ แต่ถ้าอยู่ถึงหัวค่ำโคมไฟกับหิ่งห้อยจะออกมากันเต็มเลย',
      mist: 'หมอกบางๆ ลอยคลอใต้โคมแดงแบบนี้ ตลาดแสงคืนดูเหมือนฉากในความฝันเลยลูก',
      monsoon: 'ฝนตกหนักคนเดินถนนรีบกางร่มเข้าใต้ผ้าใบกันหมด ก๋วยเตี๋ยวร้อนๆ สักชามไหม?',
    },
  },
  {
    id: 'npc_skater', name: 'Ton (Skate Plaza)', district: 'civic_park', x: 3820, color: '#4c9ad9',
    greeting: {
      sun: 'แดดจ้าแบบนี้พื้นปูนร้อนหน่อย แต่ใต้ร่มต้นไทรเย็นสบาย พอมืดแล้วหิ่งห้อยรอบสระบัวจะสวยมาก!',
      mist: 'หมอกคลุมลานสเก็ตกับสระบัวจนเหมือนลอยอยู่บนเมฆ ลองกด [T] เปลี่ยนเวลาดูหิ่งห้อยตอนค่ำสิ',
      monsoon: 'ฝนตกเล่นสเก็ตไม่ได้เลย แต่เงาต้นไทรในแอ่งน้ำบนลานปูนสะท้อนสวยสุดๆ',
    },
  },
  {
    id: 'npc_stationmaster', name: 'Master Somchai (Rail)', district: 'klong_station', x: 4430, color: '#c99c4e',
    greeting: {
      sun: 'แดดสะท้อนรางเหล็กวิบวับเลยวันนี้ กด [M] เปิดแผนที่เดินทางข้ามทั้ง 9 เขตได้ทันทีนะ',
      mist: 'เวลาหมอกทะเลลง สัญญาณไฟสีเขียวของสถานีคลองเก่าจะเรืองแสงไกลไปถึงสะพานข้ามคลอง',
      monsoon: 'ผู้โดยสารหลบฝนใต้หลังคาชานชาลากันแน่นเลย เสียงฝนตกกระทบหลังคาเหล็กฟังเพลินดีนะ',
    },
  },
  {
    id: 'npc_fisherman', name: 'Lung Lek (Harbor)', district: 'aow_lom', x: 6040, color: '#388ca8',
    greeting: {
      sun: 'นกนางนวลอ่าวลมบินว่อนเต็มฟ้าเลยวันนี้ อย่าเดินเข้าไปใกล้เกินนะเดี๋ยวพวกมันตกใจบินหนีหมด!',
      mist: 'หมอกทะเลหนาแบบนี้เรือประมงต้องจอดเทียบท่า นกนางนวลก็พากันเกาะเสาไม้เงียบเชียบ',
      monsoon: 'ลมมรสุมเข้าอ่าวแล้วเจ้าหนุ่ม น้ำฝนเจิ่งสะพานไม้จนสะท้อนไฟท่าเรือเต็มไปหมด',
    },
  },
  {
    id: 'npc_keeper', name: 'Dao (Lighthouse Keeper)', district: 'lighthouse_cape', x: 7430, color: '#e08b4f',
    greeting: {
      sun: 'แดดบ่ายบนแหลมป่าสนแรงมาก แต่มองเห็นทั้งอ่าวลมและนาเกลือชัดแจ๋วเลย',
      mist: 'ฉันเปิดลำแสงประภาคารแรงขึ้นทุกครั้งที่หมอกทะเลลง แสงหมุนตัดม่านหมอกสวยมากใช่ไหมล่ะ',
      monsoon: 'พายุฝนซัดยอดสนเอนไปหมด แต่บนแหลมนี้คือจุดชมฝนที่สงบที่สุดในเมืองเลยนะ',
    },
  },
  {
    id: 'npc_salt_watcher', name: 'Kwan (Tide Watcher)', district: 'salt_flats', x: 9295, color: '#7ea8c4',
    greeting: {
      sun: 'ผืนนาเกลือตอนนี้สะท้อนแดดจ้าจนฟ้ากับดินเชื่อมเป็นผืนเดียวกันเลย',
      mist: 'หมอกทะเลกลืนเส้นขอบฟ้าที่นาเกลือไปหมด เหลือแค่เงาสะท้อนของเสาไม้กับนกนางนวล',
      monsoon: 'เม็ดฝนตกลงบนกระจกนาเกลือเป็นวงคลื่นซ้อนกันนับร้อยวง ดูเพลินจนลืมเวลาเลย',
    },
  },
  {
    id: 'npc_clockmaker', name: 'Grandpa Niran (Clocktower)', district: 'hanging_rooftops', x: 10500, color: '#d49a5a',
    greeting: {
      sun: 'แมวบนดาดฟ้าชอบนอนอาบแดดช่วงบ่ายจัดแบบนี้แหละ ลองเดินเข้าไปช้าๆ สิ เดี๋ยวมันก็เดินมาหา',
      mist: 'เมฆกับหมอกทะเลลอยผ่านหอนาฬิกาดาดฟ้าพอดี ราวผ้าปลิวไสวในม่านหมอก',
      monsoon: 'บนดาดฟ้าฝนตกหนักแต่เงาโคมกระดาษในแอ่งน้ำบนหลังคาก็ยังสว่างไสวไม่เคยดับ',
    },
  },
  {
    id: 'npc_conductor', name: 'The Astral Conductor', district: 'astral_terminus', x: 11460, color: '#7b8cff',
    greeting: {
      sun: 'แม้แดดบ่ายจะส่องถึงชานชาลาศูนย์ แต่ผืนน้ำแห่งความทรงจำก็ยังสะท้อนดวงดาวจางๆ เสมอ',
      mist: 'หมอกจากอ่าวลมลอยมาบรรจบกับละอองแสงหิ่งห้อยที่นี่ ยินดีต้อนรับนักสำรวจทั้ง 9 เขต',
      monsoon: 'หยดฝนทุกหยดบนชานชาลาไร้เวลากลายเป็นวงคลื่นแสงดาว ลองเก็บภาพไว้เป็นที่ระลึกสิ',
    },
  },
];

// 9 Rest Benches (1 per district — sit [E] to shift Time of Day or Weather)
export const BENCHES = [
  { id: 'bench_0', district: 'soi_phloen', name: 'Coffee Bar Bench', x: 495 },
  { id: 'bench_1', district: 'night_market', name: 'Lantern Plaza Bench', x: 1900 },
  { id: 'bench_2', district: 'civic_park', name: 'Lotus Pond Bench', x: 3540 },
  { id: 'bench_3', district: 'klong_station', name: 'Platform Waiting Bench', x: 4600 },
  { id: 'bench_4', district: 'aow_lom', name: 'Cedar Pier Bench', x: 6435 },
  { id: 'bench_5', district: 'lighthouse_cape', name: 'Cape Overlook Bench', x: 8200 },
  { id: 'bench_6', district: 'salt_flats', name: 'Tide Watch Bench', x: 8970 },
  { id: 'bench_7', district: 'hanging_rooftops', name: 'Clocktower Bench', x: 10345 },
  { id: 'bench_8', district: 'astral_terminus', name: 'Starlight Bench', x: 11850 },
];

// 18 Keepsakes (2 per district — 1 on street, 1 on a jumpable awning/rooftop platform!)
export const KEEPSAKES = [
  { id: 'ks_0a', district: 'soi_phloen', name: 'Brass Coffee Spoon', x: 630, yOffset: -22 },
  { id: 'ks_0b', district: 'soi_phloen', name: 'Rooftop Cat Charm', x: 375, yOffset: -210 },
  { id: 'ks_1a', district: 'night_market', name: 'Red Lantern Tassel', x: 2295, yOffset: -22 },
  { id: 'ks_1b', district: 'night_market', name: 'Arcade High-Score Token', x: 2050, yOffset: -215 },
  { id: 'ks_2a', district: 'civic_park', name: 'Lotus Origami Boat', x: 3340, yOffset: -22 },
  { id: 'ks_2b', district: 'civic_park', name: 'Pressed Banyan Leaf', x: 3250, yOffset: -102 },
  { id: 'ks_3a', district: 'klong_station', name: 'Conductor Brass Whistle', x: 4910, yOffset: -22 },
  { id: 'ks_3b', district: 'klong_station', name: '1994 Timetable Slip', x: 4780, yOffset: -152 },
  { id: 'ks_4a', district: 'aow_lom', name: 'Sea-Glass Bottle Stopper', x: 6620, yOffset: -22 },
  { id: 'ks_4b', district: 'aow_lom', name: 'Tidehouse Postcard', x: 6015, yOffset: -200 },
  { id: 'ks_5a', district: 'lighthouse_cape', name: 'Resin Pine Cone', x: 7150, yOffset: -22 },
  { id: 'ks_5b', district: 'lighthouse_cape', name: 'Fresnel Prism Shard', x: 7425, yOffset: -182 },
  { id: 'ks_6a', district: 'salt_flats', name: 'Cubic Salt Crystal', x: 9020, yOffset: -22 },
  { id: 'ks_6b', district: 'salt_flats', name: 'Tide-Carved Driftwood', x: 9295, yOffset: -96 },
  { id: 'ks_7a', district: 'hanging_rooftops', name: 'Floating Paper Crane', x: 10760, yOffset: -22 },
  { id: 'ks_7b', district: 'hanging_rooftops', name: 'Clocktower Brass Hand', x: 10240, yOffset: -205 },
  { id: 'ks_8a', district: 'astral_terminus', name: 'Starlight Soda Can', x: 11745, yOffset: -22 },
  { id: 'ks_8b', district: 'astral_terminus', name: 'Ticket to Nowhere', x: 11455, yOffset: -215 },
];

// 9 Scenic Photo Subjects (1 per district — plus bonus wildlife/weather shots!)
export const PHOTO_SUBJECTS = [
  { id: 'ph_0', district: 'soi_phloen', name: 'Soi Phloen Shophouse Reflections', x: 375, desc: 'Capture Phloen Coffee Bar and wet street reflections.' },
  { id: 'ph_1', district: 'night_market', name: 'Crimson Lantern Alley', x: 2050, desc: 'Frame the glowing lanterns and arcade in Soi Sang.' },
  { id: 'ph_2', district: 'civic_park', name: 'Banyan & Lotus Fireflies', x: 3450, desc: 'Photograph Banburi Park under banyan roots or evening fireflies.' },
  { id: 'ph_3', district: 'klong_station', name: 'Sleeper Car No. 7', x: 4780, desc: 'Frame the vintage blue sleeper car beside Klong Station.' },
  { id: 'ph_4', district: 'aow_lom', name: 'Harbor Gulls & Cedar Pier', x: 6320, desc: 'Snap the trawler dock and wheeling harbor seagulls.' },
  { id: 'ph_5', district: 'lighthouse_cape', name: 'Cape Beacon Through Mist', x: 7690, desc: 'Capture the red-and-white lighthouse rising over pines.' },
  { id: 'ph_6', district: 'salt_flats', name: 'Sky-Mirror Salt Pans', x: 9100, desc: 'Photograph the endless sky reflection across the salt flats.' },
  { id: 'ph_7', district: 'hanging_rooftops', name: 'Cloud Clocktower Silhouette', x: 10500, desc: 'Frame the lofty clocktower and fluttering laundry lines.' },
  { id: 'ph_8', district: 'astral_terminus', name: 'Platform Zero Over Starlight', x: 11950, desc: 'Capture the Horizon Mirror Spire above midnight water.' },
];
