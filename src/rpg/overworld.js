// Epic HD-2D Top-Down JRPG Overworld Renderer (FF6 World of Balance/Ruin x Octopath Atmosphere)
// Features:
// - Parallax illustrated horizon sky & ocean backdrop reacting to Time-of-Day & World Progression
// - Biome-specific high-detail baked tilemaps that physically transform in World of Shattered Hours
// - Live animated water caustics, moored ships, spinning clockwork gears, drifting cloud shadows
// - Dynamic radial lantern/window lighting pools at Dusk/Night/Ruin + biome weather (rain, petals, aurora, ash/embers)

import { isWalkableTile } from './data.js';
import { ZONES } from './story.js';
import { resolveWorldAtmosphere } from './worldState.js';

const TILE = 48;

export function createOverworld(spriteBank) {
  const trail = [];
  const runtimePatrols = new Map();
  let zoneTime = 0;

  let bakedKey = null;
  let bakedCanvas = null;
  let horizonCacheKey = null;
  let horizonCacheCanvas = null;
  let lampSources = [];
  let waterAnimatedSpots = [];
  let gearSpots = [];

  // Fixed-capacity atmospheric particles (zero-GC during render)
  const particles = Array.from({ length: 56 }, (_, i) => ({
    x: (i * 173) % 1500,
    y: (i * 101) % 920,
    r: 1.4 + (i % 4) * 0.75,
    speed: 14 + (i % 6) * 8,
    phase: i * 0.67,
    drift: ((i % 5) - 2) * 9,
  }));

  const cloudBands = Array.from({ length: 7 }, (_, i) => ({
    x: (i * 310) % 1800,
    y: 90 + (i * 127) % 680,
    rx: 130 + (i % 3) * 70,
    ry: 52 + (i % 2) * 32,
    speed: 10 + (i % 4) * 5,
  }));

  function shiftHex(hex, factor, ruinMix = 0) {
    const clean = hex.replace('#', '');
    let r = parseInt(clean.slice(0, 2), 16);
    let g = parseInt(clean.slice(2, 4), 16);
    let b = parseInt(clean.slice(4, 6), 16);
    if (ruinMix > 0) {
      // Shift toward FF6 World of Ruin weathered slate/ash/crimson-umber
      r = r * (1 - ruinMix) + 74 * ruinMix;
      g = g * (1 - ruinMix) + 46 * ruinMix;
      b = b * (1 - ruinMix) + 56 * ruinMix;
    }
    r = Math.max(0, Math.min(255, Math.round(r * factor)));
    g = Math.max(0, Math.min(255, Math.round(g * factor)));
    b = Math.max(0, Math.min(255, Math.round(b * factor)));
    return `rgb(${r},${g},${b})`;
  }

  function bakeZoneMap(zone, isRuined) {
    const c = document.createElement('canvas');
    c.width = zone.width * TILE;
    c.height = zone.height * TILE;
    const g = c.getContext('2d');
    const pal = zone.palette;
    const ruinPresent = isRuined && !['blossom', 'glacier', 'abyss', 'summit'].includes(zone.id);
    const ruinFactor = ruinPresent ? 0.45 : isRuined && zone.id === 'blossom' ? 0.16 : 0;

    lampSources = [];
    waterAnimatedSpots = [];
    gearSpots = [];

    const at = (tx, ty) => {
      if (ty < 0 || ty >= zone.height || tx < 0 || tx >= zone.width) return '~';
      return zone.map[ty][tx] || '~';
    };
    const isWater = (ch) => ch === '~';
    const isSolidElevated = (ch) => ch === '#' || ch === 'B';

    const waterBase = ruinPresent ? '#161b2e' : pal.water;
    const waterDeep = shiftHex(ruinPresent ? '#161b2e' : pal.water, 0.74, 0);
    const waterShoal = ruinPresent ? '#4f283d' : pal.waterHi;
    const stoneA = shiftHex(pal.stone, 1, ruinFactor);
    const stoneB = shiftHex(pal.stoneAlt, 1, ruinFactor);
    const grassA = shiftHex(pal.grass, 1, ruinPresent ? 0.62 : 0);
    const grassB = shiftHex(pal.grassAlt, 1, ruinPresent ? 0.62 : 0);
    const wallBase = shiftHex(pal.wall, 1, ruinFactor * 0.7);
    const wallTop = shiftHex(pal.wallTop, 1, ruinFactor * 0.6);
    const roofBase = shiftHex(pal.roof, 1, ruinFactor * 0.55);

    // PASS 1: Base Terrain (Water, Grass, Stone, Bridges)
    for (let y = 0; y < zone.height; y++) {
      for (let x = 0; x < zone.width; x++) {
        const ch = zone.map[y][x];
        const px = x * TILE;
        const py = y * TILE;
        const hash = ((x * 73856093) ^ (y * 19349663)) & 255;

        if (ch === '~') {
          const touchesLand =
            !isWater(at(x, y - 1)) ||
            !isWater(at(x, y + 1)) ||
            !isWater(at(x - 1, y)) ||
            !isWater(at(x + 1, y));

          if (zone.id === 'skybridge') {
            // Cloudsea void beneath elevated brass skyways
            const cg = g.createLinearGradient(px, py, px, py + TILE);
            cg.addColorStop(0, isRuined ? '#2c172e' : '#3d6ea6');
            cg.addColorStop(1, isRuined ? '#4a2138' : '#70a8d8');
            g.fillStyle = cg;
            g.fillRect(px, py, TILE, TILE);
            g.fillStyle = isRuined ? 'rgba(218, 128, 134, 0.18)' : 'rgba(245, 250, 255, 0.28)';
            g.beginPath();
            g.arc(px + 12 + (hash % 24), py + 24, 18 + (hash % 10), 0, Math.PI * 2);
            g.fill();
          } else {
            // Multi-depth ocean / abyss / astral void gradient
            const wg = g.createLinearGradient(px, py, px, py + TILE);
            wg.addColorStop(0, touchesLand ? waterShoal : waterBase);
            wg.addColorStop(1, touchesLand ? waterBase : waterDeep);
            g.fillStyle = wg;
            g.fillRect(px, py, TILE, TILE);

            // Subtle submerged depth contours & caustics
            g.fillStyle = waterShoal;
            g.globalAlpha = touchesLand ? 0.28 : 0.14;
            g.beginPath();
            g.ellipse(px + 14 + (hash % 18), py + 16 + (hash % 16), 14, 5, 0.15, 0, Math.PI * 2);
            g.fill();
            g.globalAlpha = 1;

            // Bioluminescent underwater coral in Abyss
            if (zone.id === 'abyss' && hash % 7 === 0) {
              g.fillStyle = 'rgba(92, 232, 150, 0.28)';
              g.beginPath();
              g.arc(px + 24, py + 24, 14, 0, Math.PI * 2);
              g.fill();
              lampSources.push({ x: px + 24, y: py + 24, r: 68, color: '60, 238, 178', alwaysOn: true });
            }

            // Crimson volcanic fissure veins in Summit or World of Ruin water
            if ((zone.id === 'summit' || ruinPresent) && hash % 6 === 0) {
              g.strokeStyle = 'rgba(255, 86, 108, 0.34)';
              g.lineWidth = 2;
              g.beginPath();
              g.moveTo(px + 6, py + (hash % 20) + 10);
              g.lineTo(px + 24, py + 24);
              g.lineTo(px + 42, py + 34 - (hash % 14));
              g.stroke();
            }

            // Coastal cliff drop wall shadow & seafoam along shorelines
            if (!isWater(at(x, y - 1))) {
              g.fillStyle = 'rgba(6, 10, 24, 0.44)';
              g.fillRect(px, py, TILE, 10);
              g.fillStyle = ruinPresent ? 'rgba(255, 160, 168, 0.30)' : 'rgba(226, 248, 255, 0.46)';
              g.fillRect(px, py + 9, TILE, 3);
            }
            if (!isWater(at(x, y + 1))) {
              g.fillStyle = ruinPresent ? 'rgba(255, 150, 160, 0.24)' : 'rgba(218, 246, 255, 0.36)';
              g.fillRect(px, py + TILE - 4, TILE, 4);
            }
            if (!isWater(at(x - 1, y))) {
              g.fillStyle = 'rgba(6, 10, 24, 0.25)';
              g.fillRect(px, py, 5, TILE);
              g.fillStyle = 'rgba(218, 246, 255, 0.32)';
              g.fillRect(px + 4, py, 2.5, TILE);
            }
            if (!isWater(at(x + 1, y))) {
              g.fillStyle = 'rgba(218, 246, 255, 0.30)';
              g.fillRect(px + TILE - 3, py, 3, TILE);
            }
          }

          // Track select water tiles for live animated caustics/gears/boats
          if (hash % 11 === 0) {
            waterAnimatedSpots.push({ x: px + 24, y: py + 24, phase: hash * 0.1 });
          }
          if ((zone.id === 'viaduct' || zone.id === 'sanctum') && hash % 29 === 0 && !touchesLand) {
            gearSpots.push({ x: px + 24, y: py + 24, r: 26 + (hash % 14), dir: hash % 2 === 0 ? 1 : -1 });
          }
        } else if (ch === ',' || ch === 'T') {
          // Painterly organic terrain (meadow / sakura turf / frost tundra / scorched ruin grass)
          const gg = g.createLinearGradient(px, py, px + TILE, py + TILE);
          gg.addColorStop(0, (x + y) % 2 === 0 ? grassA : grassB);
          gg.addColorStop(1, (x + y) % 2 === 0 ? grassB : grassA);
          g.fillStyle = gg;
          g.fillRect(px, py, TILE, TILE);

          // Soft dappled organic patches
          g.fillStyle = ruinPresent ? 'rgba(42, 24, 30, 0.24)' : 'rgba(255, 250, 220, 0.09)';
          g.beginPath();
          g.ellipse(px + 14 + (hash % 18), py + 18 + (hash % 14), 12, 7, 0.3, 0, Math.PI * 2);
          g.fill();

          // Grass blades & biome wildflowers / fallen petals / frost crystals
          g.fillStyle = ruinPresent ? 'rgba(138, 92, 74, 0.45)' : 'rgba(232, 255, 210, 0.24)';
          for (let b = 0; b < 3; b++) {
            const bx = px + 8 + ((hash + b * 17) % 30);
            const by = py + 10 + ((hash + b * 23) % 28);
            g.fillRect(bx, by, 2, 6);
            g.fillRect(bx + 3, by + 2, 2, 4);
          }

          if (ch === ',' && hash % 3 === 0) {
            if (zone.id === 'blossom') {
              g.fillStyle = 'rgba(255, 186, 212, 0.78)';
              g.fillRect(px + 12 + (hash % 22), py + 16 + (hash % 18), 4, 3);
              g.fillRect(px + 20 + (hash % 16), py + 26 + (hash % 14), 3, 2.5);
            } else if (zone.id === 'glacier') {
              g.fillStyle = 'rgba(210, 248, 255, 0.72)';
              g.fillRect(px + 16 + (hash % 18), py + 20, 4, 4);
            } else if (ruinPresent) {
              // Ash scatter & crack in World of Ruin
              g.strokeStyle = 'rgba(28, 12, 18, 0.55)';
              g.lineWidth = 1.2;
              g.beginPath();
              g.moveTo(px + 10, py + 12);
              g.lineTo(px + 24, py + 26);
              g.lineTo(px + 36, py + 20);
              g.stroke();
            } else {
              g.fillStyle = hash % 2 === 0 ? '#ffe58f' : '#fff7d6';
              g.fillRect(px + 14 + (hash % 18), py + 18 + (hash % 14), 3.5, 3.5);
            }
          }

          // Soft grassy border blend wherever grass meets stone
          if (at(x, y - 1) === '.') {
            g.fillStyle = 'rgba(18, 28, 18, 0.18)';
            g.fillRect(px, py, TILE, 3);
          }
        } else if (ch === '.' || ch === 'G') {
          // Layered beveled flagstones with masonry depth & subtle moss/wet/ruin cracks
          const sg = g.createLinearGradient(px, py, px, py + TILE);
          sg.addColorStop(0, (x + y) % 2 === 0 ? stoneA : stoneB);
          sg.addColorStop(1, shiftHex((x + y) % 2 === 0 ? pal.stone : pal.stoneAlt, 0.92, ruinFactor));
          g.fillStyle = sg;
          g.fillRect(px, py, TILE, TILE);

          // Flagstone brick joints + upper highlight bevel
          const splitA = y % 2 === 0 ? 18 : 30;
          const splitB = y % 2 === 0 ? 34 : 14;
          g.strokeStyle = 'rgba(12, 16, 30, 0.24)';
          g.lineWidth = 1;
          g.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
          g.beginPath();
          g.moveTo(px, py + 24);
          g.lineTo(px + TILE, py + 24);
          g.moveTo(px + splitA, py);
          g.lineTo(px + splitA, py + 24);
          g.moveTo(px + splitB, py + 24);
          g.lineTo(px + splitB, py + TILE);
          g.stroke();

          g.fillStyle = 'rgba(255, 250, 235, 0.11)';
          g.fillRect(px + 2, py + 2, TILE - 4, 2.5);
          g.fillRect(px + 2, py + 26, TILE - 4, 2);

          // Rain puddles in Lantern Quarter
          if (zone.id === 'lantern' && hash % 4 === 0) {
            g.fillStyle = 'rgba(120, 198, 255, 0.16)';
            g.beginPath();
            g.ellipse(px + 24, py + 26, 15, 8, 0.2, 0, Math.PI * 2);
            g.fill();
            g.strokeStyle = 'rgba(255, 214, 128, 0.22)';
            g.lineWidth = 1;
            g.stroke();
          }

          // Moss tufts on viaduct & harbor stone
          if ((zone.id === 'viaduct' || zone.id === 'harbor') && !ruinPresent && hash % 7 === 0) {
            g.fillStyle = 'rgba(72, 138, 86, 0.44)';
            g.beginPath();
            g.arc(px + (hash % 28) + 8, py + 24, 5, 0, Math.PI * 2);
            g.fill();
          }

          // World of Ruin / Summit tectonic cracks with crimson rift underglow!
          if ((ruinPresent || zone.id === 'summit') && hash % 4 === 0) {
            g.strokeStyle = 'rgba(255, 92, 114, 0.42)';
            g.lineWidth = 2.2;
            g.beginPath();
            g.moveTo(px + 6 + (hash % 10), py + 8);
            g.lineTo(px + 22, py + 25);
            g.lineTo(px + 38, py + 40 - (hash % 10));
            g.stroke();
            g.strokeStyle = 'rgba(18, 8, 16, 0.85)';
            g.lineWidth = 1;
            g.stroke();
          }

          if (ch === 'G') {
            // Subtle inlaid brass & travertine astrolabe plaza mosaic
            const cx = px + TILE * 0.5;
            const cy = py + TILE * 0.5;
            g.fillStyle = ruinPresent ? 'rgba(68, 28, 38, 0.34)' : 'rgba(28, 46, 82, 0.16)';
            g.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
            g.strokeStyle = ruinPresent ? 'rgba(218, 128, 96, 0.52)' : 'rgba(186, 154, 92, 0.55)';
            g.lineWidth = 1.2;
            g.strokeRect(px + 4, py + 4, TILE - 8, TILE - 8);
            g.strokeStyle = ruinPresent ? 'rgba(255, 118, 126, 0.44)' : 'rgba(92, 198, 232, 0.42)';
            g.lineWidth = 1.1;
            g.beginPath();
            g.arc(cx, cy, 12, 0, Math.PI * 2);
            g.stroke();
            g.fillStyle = ruinPresent ? 'rgba(255, 194, 148, 0.45)' : 'rgba(240, 207, 123, 0.48)';
            g.beginPath();
            g.moveTo(cx, cy - 6);
            g.lineTo(cx + 2.5, cy);
            g.lineTo(cx, cy + 6);
            g.lineTo(cx - 2.5, cy);
            g.closePath();
            g.fill();
            if (hash % 3 === 0) {
              lampSources.push({
                x: cx,
                y: cy,
                r: 60,
                color: ruinPresent ? '255, 105, 97' : '110, 225, 255',
                alwaysOn: zone.id === 'sanctum' || zone.id === 'summit' || zone.id === 'abyss',
              });
            }
          }
        } else if (ch === '=') {
          // Detailed Timber / Brass Viaduct Bridge with drop shadow over water
          const bg = g.createLinearGradient(px, py, px, py + TILE);
          bg.addColorStop(0, shiftHex(pal.bridge, 1.08, ruinFactor * 0.6));
          bg.addColorStop(1, shiftHex(pal.bridge, 0.82, ruinFactor * 0.6));
          g.fillStyle = bg;
          g.fillRect(px, py, TILE, TILE);

          for (let i = 0; i < 4; i++) {
            g.fillStyle = 'rgba(24, 14, 8, 0.36)';
            g.fillRect(px, py + i * 12, TILE, 2);
            g.fillStyle = 'rgba(255, 228, 178, 0.14)';
            g.fillRect(px, py + i * 12 + 2, TILE, 1.8);
          }

          // Top/Bottom brass-studded rails
          const horiz = !isWater(at(x - 1, y)) || !isWater(at(x + 1, y));
          if (horiz) {
            g.fillStyle = '#57371e';
            g.fillRect(px, py, TILE, 6);
            g.fillRect(px, py + TILE - 6, TILE, 6);
            g.fillStyle = '#f0cf7b';
            g.fillRect(px + 2, py, 7, 7);
            g.fillRect(px + TILE - 9, py, 7, 7);
            g.fillRect(px + 2, py + TILE - 7, 7, 7);
            g.fillRect(px + TILE - 9, py + TILE - 7, 7, 7);
          } else {
            g.fillStyle = '#57371e';
            g.fillRect(px, py, 6, TILE);
            g.fillRect(px + TILE - 6, py, 6, TILE);
            g.fillStyle = '#f0cf7b';
            g.fillRect(px, py + 2, 7, 7);
            g.fillRect(px + TILE - 7, py + 2, 7, 7);
          }
        }
      }
    }

    // PASS 2: Architectural Drop Shadows cast onto walkable ground
    g.fillStyle = 'rgba(7, 11, 26, 0.30)';
    for (let y = 0; y < zone.height; y++) {
      for (let x = 0; x < zone.width; x++) {
        if (isSolidElevated(zone.map[y][x])) continue;
        const px = x * TILE;
        const py = y * TILE;
        if (isSolidElevated(at(x, y - 1))) {
          g.fillRect(px, py, TILE, 11);
        }
        if (isSolidElevated(at(x - 1, y))) {
          g.fillRect(px, py, 9, TILE);
        }
      }
    }

    // PASS 3: Elevated Architecture (# Walls, B Buildings, T Biome Trees/Obelisks)
    for (let y = 0; y < zone.height; y++) {
      for (let x = 0; x < zone.width; x++) {
        const ch = zone.map[y][x];
        const px = x * TILE;
        const py = y * TILE;
        const hash = ((x * 73856093) ^ (y * 19349663)) & 255;

        if (ch === '#') {
          // 3D Beveled Parapet Stone Wall
          const wg = g.createLinearGradient(px, py, px, py + TILE);
          wg.addColorStop(0, wallTop);
          wg.addColorStop(0.35, wallBase);
          wg.addColorStop(1, shiftHex(pal.wall, 0.72, ruinFactor * 0.7));
          g.fillStyle = wg;
          g.fillRect(px, py, TILE, TILE);

          // Top coping stone lip + highlight
          g.fillStyle = wallTop;
          g.fillRect(px, py, TILE, 16);
          g.fillStyle = 'rgba(255, 240, 200, 0.22)';
          g.fillRect(px, py, TILE, 3);
          g.fillStyle = 'rgba(8, 12, 26, 0.42)';
          g.fillRect(px, py + 15, TILE, 3.5);

          // Recessed stone blocks
          g.strokeStyle = 'rgba(8, 12, 24, 0.34)';
          g.lineWidth = 1;
          g.strokeRect(px + 0.5, py + 18.5, TILE * 0.5 - 1, TILE - 19);
          g.strokeRect(px + TILE * 0.5 + 0.5, py + 18.5, TILE * 0.5 - 1, TILE - 19);

          // Wall cracks in Ruin
          if (ruinPresent && hash % 3 === 0) {
            g.strokeStyle = 'rgba(255, 96, 118, 0.38)';
            g.lineWidth = 1.6;
            g.beginPath();
            g.moveTo(px + 12, py + 4);
            g.lineTo(px + 22, py + 24);
            g.lineTo(px + 18, py + 44);
            g.stroke();
          }

          // Wrought-iron glowing wall lanterns facing south walkways
          if ((x + y) % 4 === 0 && (at(x, y + 1) === '.' || at(x, y + 1) === ',')) {
            g.fillStyle = '#25222b';
            g.fillRect(px + TILE * 0.5 - 5, py + TILE - 16, 10, 12);
            g.fillStyle = ruinPresent ? '#ff9d5c' : '#ffe285';
            g.fillRect(px + TILE * 0.5 - 3, py + TILE - 14, 6, 8);
            lampSources.push({
              x: px + TILE * 0.5,
              y: py + TILE - 6,
              r: 92,
              color: ruinPresent ? '255, 146, 86' : '255, 214, 128',
              alwaysOn: zone.id === 'lantern',
            });
          }
        } else if (ch === 'B') {
          // Layered JRPG Town Architecture (Timbered Cottages / Lantern Pagodas / Workshops)
          const isBlossom = zone.id === 'blossom';
          const isLantern = zone.id === 'lantern';

          // Plaster facade
          g.fillStyle = ruinPresent ? '#9e8d84' : isBlossom ? '#f2e8da' : '#e6dbc8';
          g.fillRect(px, py + 21, TILE, TILE - 21);

          // Timber framing beams
          g.fillStyle = ruinPresent ? '#3c2a24' : '#593d2b';
          g.fillRect(px, py + 21, 4, TILE - 21);
          g.fillRect(px + TILE - 4, py + 21, 4, TILE - 21);
          g.fillRect(px, py + TILE - 4, TILE, 4);

          // Layered shingled pitched roof
          const rg = g.createLinearGradient(px, py, px, py + 25);
          rg.addColorStop(0, shiftHex(pal.roof, 1.16, ruinFactor * 0.6));
          rg.addColorStop(1, shiftHex(pal.roof, 0.78, ruinFactor * 0.6));
          g.fillStyle = rg;
          g.fillRect(px, py, TILE, 25);

          // Shingle courses & ridge highlight
          g.fillStyle = 'rgba(255, 232, 188, 0.22)';
          g.fillRect(px, py + 1.5, TILE, 2.5);
          g.fillStyle = 'rgba(14, 10, 14, 0.28)';
          for (let r = 7; r < 23; r += 5) g.fillRect(px, py + r, TILE, 1.8);

          // Pagoda gold trim in Blossom / Lantern
          if (isBlossom || isLantern) {
            g.fillStyle = '#f0cf7b';
            g.fillRect(px, py + 22, TILE, 2.5);
          }

          // Eaves overhang shadow
          g.fillStyle = 'rgba(10, 12, 24, 0.45)';
          g.fillRect(px, py + 24.5, TILE, 3.5);

          // Warm lit mullioned windows or heavy arched doorway
          if (x % 2 === 0) {
            g.fillStyle = ruinPresent ? '#ffad66' : '#ffe082';
            g.fillRect(px + 12, py + 30, 24, 12);
            g.strokeStyle = '#3b2618';
            g.lineWidth = 1.6;
            g.strokeRect(px + 12, py + 30, 24, 12);
            g.beginPath();
            g.moveTo(px + 24, py + 30);
            g.lineTo(px + 24, py + 42);
            g.moveTo(px + 12, py + 36);
            g.lineTo(px + 36, py + 36);
            g.stroke();

            // Window light spill
            lampSources.push({
              x: px + 24,
              y: py + 44,
              r: 78,
              color: ruinPresent ? '255, 152, 92' : '255, 214, 122',
              alwaysOn: isLantern,
            });
          } else {
            g.fillStyle = '#663f24';
            g.fillRect(px + 15, py + 28, 18, 18);
            g.strokeStyle = '#29170b';
            g.lineWidth = 1.6;
            g.strokeRect(px + 15, py + 28, 18, 18);
            g.fillStyle = '#f0cf7b';
            g.fillRect(px + 28, py + 36, 3, 3);
            if (isLantern || zone.id === 'harbor') {
              // Hanging porch lantern
              g.fillStyle = '#ffcf66';
              g.beginPath();
              g.arc(px + 10, py + 31, 3.5, 0, Math.PI * 2);
              g.fill();
            }
          }
        } else if (ch === 'T') {
          drawBiomeLandmark(g, px + TILE * 0.5, py + TILE * 0.88, zone.id, ruinPresent, hash);
        }
      }
    }

    // PASS 4: Harbor boats are rendered live as animated illustrated sprites in render()

    // PASS 5: Stylized Persona angled destination plaques
    const seenLabels = new Set();
    for (const portal of zone.portals) {
      if (seenLabels.has(portal.label)) continue;
      seenLabels.add(portal.label);
      const px = (portal.x + 0.5) * TILE;
      const py = (portal.y + 0.5) * TILE;
      const tx = Math.max(88, Math.min(c.width - 88, px));
      const ty = Math.max(26, py - 24);
      const text = `→ ${portal.label.toUpperCase()}`;

      g.save();
      g.translate(tx, ty);
      g.rotate(-0.035);
      g.font = '700 11px "Space Grotesk", system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const w = g.measureText(text).width + 20;

      // Hard Persona graphic offset shadow
      g.fillStyle = isRuined ? '#e2182c' : '#f5c81a';
      g.beginPath();
      g.moveTo(-w * 0.5 + 5, -10 + 3);
      g.lineTo(w * 0.5 + 3, -10 + 3);
      g.lineTo(w * 0.5 - 1, 11 + 3);
      g.lineTo(-w * 0.5 + 1, 11 + 3);
      g.closePath();
      g.fill();

      // Main skewed ink-black cut-paper backing
      g.fillStyle = '#0b0b0f';
      g.strokeStyle = '#f8f5ec';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(-w * 0.5 + 2, -10);
      g.lineTo(w * 0.5, -10);
      g.lineTo(w * 0.5 - 4, 11);
      g.lineTo(-w * 0.5 - 2, 11);
      g.closePath();
      g.fill();
      g.stroke();

      g.fillStyle = isRuined ? '#f8f5ec' : '#f5c81a';
      g.fillText(text, -1, 0.5);
      g.restore();
    }

    bakedKey = `${zone.id}:${isRuined ? 'ruin' : 'balance'}`;
    bakedCanvas = c;
  }

  function initZone(gameState) {
    const zone = ZONES[gameState.zoneId];
    const atmo = resolveWorldAtmosphere(gameState, zone.id);
    bakeZoneMap(zone, atmo.isRuined);
    trail.length = 0;

    const face = gameState.facing || 'right';
    const backDx = face === 'right' ? -1 : face === 'left' ? 1 : 0;
    const backDy = face === 'down' ? -1 : face === 'up' ? 1 : 0;
    let curX = gameState.playerX;
    let curY = gameState.playerY;
    for (let i = 0; i < 42; i++) {
      trail.push({ x: curX, y: curY, facing: face });
      const nx = curX + backDx * 0.11;
      const ny = curY + backDy * 0.11;
      if (canStand(zone, nx, ny)) {
        curX = nx;
        curY = ny;
      }
    }
    runtimePatrols.clear();
    for (const p of zone.patrols) {
      if (gameState.defeatedPatrols.includes(p.id)) continue;
      if (p.requiresFlag && !gameState.flags?.[p.requiresFlag]) continue;
      runtimePatrols.set(p.id, {
        ...p,
        curX: p.x + 0.5,
        curY: p.y + 0.5,
        dirX: 1,
        dirY: 0,
        alertTimer: 0,
      });
    }
  }

  function tileAt(zone, tx, ty) {
    const x = Math.floor(tx);
    const y = Math.floor(ty);
    if (y < 0 || y >= zone.height || x < 0 || x >= zone.width) return '#';
    return zone.map[y][x] || '#';
  }

  function canStand(zone, x, y) {
    const r = 0.28;
    return (
      isWalkableTile(tileAt(zone, x - r, y - r)) &&
      isWalkableTile(tileAt(zone, x + r, y - r)) &&
      isWalkableTile(tileAt(zone, x - r, y + r)) &&
      isWalkableTile(tileAt(zone, x + r, y + r))
    );
  }

  function getNearestInteractable(gameState) {
    const zone = ZONES[gameState.zoneId];
    const px = gameState.playerX;
    const py = gameState.playerY;
    let best = null;
    let bestDist = 1.65;

    for (const npc of zone.npcs) {
      const d = Math.hypot(npc.x + 0.5 - px, npc.y + 0.5 - py);
      if (d < bestDist) {
        bestDist = d;
        best = {
          kind: npc.shopId ? 'shop' : 'npc',
          data: npc,
          label: npc.shopId ? `Open ${npc.name}’s Shop` : `Talk to ${npc.name}`,
        };
      }
    }
    for (const cr of zone.crystals) {
      const d = Math.hypot(cr.x + 0.5 - px, cr.y + 0.5 - py);
      if (d < bestDist) {
        bestDist = d;
        best = { kind: 'crystal', data: cr, label: `Rest & Save (${cr.label})` };
      }
    }
    for (const ch of zone.chests) {
      if (gameState.openedChests.includes(ch.id)) continue;
      const d = Math.hypot(ch.x + 0.5 - px, ch.y + 0.5 - py);
      if (d < bestDist) {
        bestDist = d;
        best = { kind: 'chest', data: ch, label: 'Open Treasure Chest' };
      }
    }
    for (const p of runtimePatrols.values()) {
      const d = Math.hypot(p.curX - px, p.curY - py);
      if (p.isBoss && d < 2.2) {
        best = { kind: 'boss', data: p, label: `Challenge ${p.bossName || 'Boss'}` };
        bestDist = 0;
      } else if (!p.isBoss && d < 1.85 && d < bestDist) {
        bestDist = d;
        best = { kind: 'ambush', data: p, label: 'Preemptive Strike!' };
      }
    }
    return best;
  }

  function update(gameState, input, dt, callbacks) {
    zoneTime += dt;
    const zone = ZONES[gameState.zoneId];
    if (!zone) return;

    let mx = 0;
    let my = 0;
    if (input.left) mx -= 1;
    if (input.right) mx += 1;
    if (input.up) my -= 1;
    if (input.down) my += 1;

    const moving = mx !== 0 || my !== 0;
    if (moving) {
      const len = Math.hypot(mx, my);
      mx /= len;
      my /= len;

      if (Math.abs(mx) >= Math.abs(my)) {
        gameState.facing = mx > 0 ? 'right' : 'left';
      } else {
        gameState.facing = my > 0 ? 'down' : 'up';
      }

      const speed = input.sprint ? 6.4 : 4.5;
      const nx = gameState.playerX + mx * speed * dt;
      const ny = gameState.playerY + my * speed * dt;

      if (canStand(zone, nx, gameState.playerY)) gameState.playerX = nx;
      if (canStand(zone, gameState.playerX, ny)) gameState.playerY = ny;

      const last = trail[0];
      if (!last || Math.hypot(gameState.playerX - last.x, gameState.playerY - last.y) > 0.14) {
        trail.unshift({ x: gameState.playerX, y: gameState.playerY, facing: gameState.facing });
        if (trail.length > 48) trail.pop();
      }
    }

    const tileX = Math.floor(gameState.playerX);
    const tileY = Math.floor(gameState.playerY);
    for (const portal of zone.portals) {
      if (portal.requiresFlag && !gameState.flags?.[portal.requiresFlag]) continue;
      if (portal.x === tileX && portal.y === tileY) {
        gameState.zoneId = portal.toZone;
        gameState.playerX = portal.toX + 0.5;
        gameState.playerY = portal.toY + 0.5;
        if (!gameState.discoveredZones.includes(portal.toZone)) {
          gameState.discoveredZones.push(portal.toZone);
        }
        initZone(gameState);
        callbacks.onZoneChange?.(ZONES[gameState.zoneId]);
        return;
      }
    }

    for (const p of runtimePatrols.values()) {
      if (p.isBoss) continue;
      const dx = gameState.playerX - p.curX;
      const dy = gameState.playerY - p.curY;
      const dist = Math.hypot(dx, dy);

      if (dist < 0.78) {
        callbacks.onEncounter?.(p, false);
        return;
      }

      if (dist < 3.6) {
        p.alertTimer = 0.5;
        const chaseX = p.curX + (dx / dist) * (p.speed * 1.15) * dt;
        const chaseY = p.curY + (dy / dist) * (p.speed * 1.15) * dt;
        if (canStand(zone, chaseX, p.curY)) p.curX = chaseX;
        if (canStand(zone, p.curX, chaseY)) p.curY = chaseY;
      } else {
        p.alertTimer = Math.max(0, p.alertTimer - dt);
        const nx = p.curX + p.dirX * p.speed * dt;
        if (nx > p.maxX + 0.5 || nx < p.minX + 0.5 || !canStand(zone, nx, p.curY)) {
          p.dirX *= -1;
        } else {
          p.curX = nx;
        }
      }
    }

    const near = getNearestInteractable(gameState);
    callbacks.onPrompt?.(near);

    if (input.interactPressed && near) {
      if (near.kind === 'shop') {
        callbacks.onShop?.(near.data);
      } else if (near.kind === 'npc') {
        callbacks.onDialogue?.(near.data);
      } else if (near.kind === 'crystal') {
        callbacks.onCrystal?.(near.data);
      } else if (near.kind === 'chest') {
        callbacks.onChest?.(near.data);
      } else if (near.kind === 'boss') {
        callbacks.onBossTrigger?.(near.data);
      } else if (near.kind === 'ambush') {
        callbacks.onEncounter?.(near.data, true);
      }
    }
  }

  function ensureHorizonCache(width, height, zone, atmo) {
    const padW = Math.round(width * 1.12);
    const padH = Math.round(height * 1.12);
    const key = `${padW}x${padH}:${zone.id}:${atmo.skyAsset}:${atmo.timePhaseId}:${atmo.isRuined ? 'r' : 'b'}`;
    if (horizonCacheKey === key && horizonCacheCanvas) return horizonCacheCanvas;

    const c = document.createElement('canvas');
    c.width = padW;
    c.height = padH;
    const g = c.getContext('2d');

    const grad = g.createLinearGradient(0, 0, 0, padH);
    grad.addColorStop(0, atmo.horizonTop);
    grad.addColorStop(0.55, atmo.horizonMid);
    grad.addColorStop(1, atmo.horizonBot);
    g.fillStyle = grad;
    g.fillRect(0, 0, padW, padH);

    const skyImg = spriteBank.bank.skyHorizons?.[atmo.skyAsset];
    if (skyImg && skyImg.width > 0) {
      const isRuinSky = atmo.skyAsset === 'skyRuin';
      const srcY = isRuinSky ? Math.round(skyImg.height * 0.14) : 0;
      const srcH = isRuinSky ? Math.round(skyImg.height * 0.72) : skyImg.height;
      const imgAspect = skyImg.width / srcH;
      const viewAspect = padW / padH;
      let dw = padW;
      let dh = padH;
      if (viewAspect > imgAspect) dh = dw / imgAspect;
      else dw = dh * imgAspect;
      const px = (padW - dw) * 0.5;
      const py = (padH - dh) * 0.5;

      g.save();
      g.globalAlpha = atmo.isRuined ? 0.88 : atmo.timePhaseId === 'night' ? 0.44 : 0.8;
      g.drawImage(skyImg, 0, srcY, skyImg.width, srcH, px, py, dw, dh);
      g.restore();
    }

    const zoneBg = spriteBank.bank.battleBgs?.[zone.id];
    if (zoneBg && zoneBg.width > 0) {
      g.save();
      g.globalAlpha = 0.22;
      g.drawImage(zoneBg, 0, 0, padW, padH);
      g.restore();
    }

    g.fillStyle = atmo.waterTint;
    g.fillRect(0, 0, padW, padH);

    horizonCacheCanvas = c;
    horizonCacheKey = key;
    return c;
  }

  function renderParallaxHorizon(ctx, width, height, camX, camY, zone, atmo) {
    const hc = ensureHorizonCache(width, height, zone, atmo);
    const ox = Math.max(width - hc.width, Math.min(0, (width - hc.width) * 0.5 - camX * 0.06));
    const oy = Math.max(height - hc.height, Math.min(0, (height - hc.height) * 0.5 - camY * 0.05));
    ctx.drawImage(hc, Math.round(ox), Math.round(oy));

    // Twinkling stars at Night / Sanctum / Glacier / Ruin
    if (atmo.starAlpha > 0.05) {
      ctx.save();
      for (let i = 0; i < 32; i++) {
        const sx = (i * 197 + 43) % width;
        const sy = (i * 89 + 19) % Math.round(height * 0.58);
        const tw = 0.45 + 0.55 * Math.sin(zoneTime * 2.2 + i * 1.3);
        ctx.fillStyle = `rgba(255, 246, 214, ${atmo.starAlpha * tw * 0.78})`;
        ctx.fillRect(sx, sy, (i % 3) + 1.2, (i % 3) + 1.2);
      }
      ctx.restore();
    }

    // Shimmering Aurora Borealis ribbons in 12,000 B.T. Glacier
    if (zone.id === 'glacier') {
      ctx.save();
      for (let r = 0; r < 2; r++) {
        const ag = ctx.createLinearGradient(0, height * (0.04 + r * 0.08), width, height * (0.28 + r * 0.08));
        ag.addColorStop(0, 'rgba(72, 245, 198, 0)');
        ag.addColorStop(0.45, 'rgba(84, 240, 218, 0.22)');
        ag.addColorStop(0.75, 'rgba(130, 148, 255, 0.16)');
        ag.addColorStop(1, 'rgba(72, 245, 198, 0)');
        ctx.fillStyle = ag;
        ctx.beginPath();
        ctx.moveTo(0, height * 0.14 + r * 26);
        for (let x = 0; x <= width; x += 160) {
          const wy = height * (0.1 + r * 0.06) + Math.sin(x * 0.005 + zoneTime * 0.8 + r) * 22;
          ctx.lineTo(x, wy);
        }
        ctx.lineTo(width, height * 0.34 + r * 24);
        ctx.lineTo(0, height * 0.34 + r * 24);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function render(ctx, width, height, gameState, moving, uiMode = 'overworld') {
    const zone = ZONES[gameState.zoneId];
    if (!zone) return;

    const atmo = resolveWorldAtmosphere(gameState, zone.id);
    const wantKey = `${zone.id}:${atmo.bakeVariant}`;
    if (bakedKey !== wantKey || !bakedCanvas) {
      bakeZoneMap(zone, atmo.isRuined);
    }

    const mapW = zone.width * TILE;
    const mapH = zone.height * TILE;
    const isNarrow = width <= 900;
    const safeTop = isNarrow ? 64 : 84;
    const safeBottom =
      uiMode === 'dialogue'
        ? isNarrow
          ? 208
          : 186
        : isNarrow
          ? 168
          : 60;
    const safeLeft = isNarrow ? 8 : 16;
    const safeRight = isNarrow ? 8 : 16;
    const availW = Math.max(240, width - safeLeft - safeRight);
    const availH = Math.max(180, height - safeTop - safeBottom);
    const zoom = isNarrow
      ? 1
      : Math.min(1, Math.max(0.72, Math.min(availW / mapW, availH / mapH)));

    const viewMapW = width / zoom;
    const viewMapH = height / zoom;
    const padTopW = safeTop / zoom;
    const padBotW = safeBottom / zoom;
    const padLeftW = safeLeft / zoom;
    const padRightW = safeRight / zoom;
    const availMapW = viewMapW - padLeftW - padRightW;
    const availMapH = viewMapH - padTopW - padBotW;
    const safeCenterX = (safeLeft + availW * 0.5) / zoom;
    const safeCenterY = (safeTop + availH * 0.5) / zoom;

    let camX = gameState.playerX * TILE - safeCenterX;
    let camY = gameState.playerY * TILE - safeCenterY;
    if (mapW > availMapW) {
      camX = Math.max(-padLeftW, Math.min(mapW - viewMapW + padRightW, camX));
    } else {
      camX = (mapW - availMapW) * 0.5 - padLeftW;
    }
    if (mapH > availMapH) {
      camY = Math.max(-padTopW, Math.min(mapH - viewMapH + padBotW, camY));
    } else {
      camY = (mapH - availMapH) * 0.5 - padTopW;
    }

    // 1. Parallax Scenic Horizon Backdrop (gives epic sense of height, sea & sky!)
    renderParallaxHorizon(ctx, width, height, camX, camY, zone, atmo);

    ctx.save();
    ctx.scale(zoom, zoom);
    ctx.translate(-Math.round(camX), -Math.round(camY));

    // 2. Persona Graphic Double-Offset Comic Ink Frame around the playable district
    ctx.save();
    ctx.fillStyle = 'rgba(11, 11, 15, 0.78)';
    ctx.fillRect(10, 12, mapW + 4, mapH + 4);
    ctx.fillStyle = atmo.isRuined ? 'rgba(226, 24, 44, 0.85)' : 'rgba(245, 200, 26, 0.85)';
    ctx.fillRect(5, 6, mapW + 2, mapH + 2);
    ctx.strokeStyle = '#f8f5ec';
    ctx.lineWidth = 3;
    ctx.strokeRect(-1.5, -1.5, mapW + 3, mapH + 3);
    ctx.restore();

    // 3. Single blit of rich biome & progression-baked tilemap
    ctx.drawImage(bakedCanvas, 0, 0);

    // 4. Live animated submerged brass gears (Viaduct & Sanctum)
    if (gearSpots.length) {
      ctx.save();
      ctx.strokeStyle = atmo.isRuined ? 'rgba(220, 118, 102, 0.28)' : 'rgba(240, 207, 123, 0.28)';
      ctx.lineWidth = 3;
      for (const gear of gearSpots) {
        ctx.save();
        ctx.translate(gear.x, gear.y);
        ctx.rotate(zoneTime * 0.45 * gear.dir);
        ctx.beginPath();
        ctx.arc(0, 0, gear.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, gear.r * 0.42, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * gear.r * 0.42, Math.sin(a) * gear.r * 0.42);
          ctx.lineTo(Math.cos(a) * (gear.r + 5), Math.sin(a) * (gear.r + 5));
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // 5. Animated ocean wave shimmer crests
    if (waterAnimatedSpots.length) {
      ctx.save();
      ctx.fillStyle = atmo.isRuined ? 'rgba(255, 134, 146, 0.28)' : 'rgba(220, 248, 255, 0.32)';
      for (const w of waterAnimatedSpots) {
        const waveShift = Math.sin(zoneTime * 1.9 + w.phase) * 7;
        const alpha = 0.22 + 0.18 * Math.sin(zoneTime * 2.4 + w.phase);
        ctx.globalAlpha = alpha;
        ctx.fillRect(w.x - 10 + waveShift, w.y - 2, 20, 2.2);
        ctx.fillRect(w.x - 6 - waveShift * 0.7, w.y + 7, 13, 1.8);
      }
      ctx.restore();
    }

    // 6. Animated Persona Star-Diamond Gateways & Epoch Rifts
    const glow = 0.65 + Math.sin(zoneTime * 4.5) * 0.3;
    for (const portal of zone.portals) {
      if (portal.requiresFlag && !gameState.flags?.[portal.requiresFlag]) continue;
      const px = (portal.x + 0.5) * TILE;
      const py = (portal.y + 0.5) * TILE;
      const isRift = portal.toZone === 'blossom' || portal.toZone === 'glacier' || portal.toZone === 'summit';
      const accent = isRift || atmo.isRuined ? '#e2182c' : '#f5c81a';
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(zoneTime * 1.4);
      const r = 13 + Math.sin(zoneTime * 3.8) * 2;
      ctx.strokeStyle = '#0b0b0f';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.fillStyle = `rgba(248, 245, 236, ${glow * 0.85})`;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(6, 0);
      ctx.lineTo(0, 6);
      ctx.lineTo(-6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 5b. Live animated illustrated Harbor Sailboats & Sloops moored in open water
    if (zone.id === 'harbor') {
      const harborBoats = [
        { id: 'harborBoat', x: 5.2 * TILE, y: 13.45 * TILE, h: 86, flipX: false, phase: 0.2 },
        { id: 'harborSloop', x: 11.4 * TILE, y: 13.7 * TILE, h: 74, flipX: false, phase: 2.1 },
        { id: 'harborBoat', x: 19.6 * TILE, y: 12.1 * TILE, h: 80, flipX: true, phase: 4.0 },
      ];
      for (const b of harborBoats) {
        spriteBank.drawProp(ctx, b.id, b.x, b.y, {
          height: b.h,
          flipX: b.flipX,
          time: zoneTime,
          phase: b.phase,
          bobAmp: 2.6,
          tiltAmp: 0.032,
          shadowRx: b.h * 0.44,
          shadowRy: b.h * 0.14,
          shadowY: 3,
          waterWake: true,
          ruinTint: atmo.isRuined,
          alpha: atmo.isRuined ? 0.9 : 1,
        });
      }
    }

    // 7. Y-sorted dynamic entities
    const drawList = [];

    for (const cr of zone.crystals) {
      drawList.push({
        y: (cr.y + 0.7) * TILE,
        draw: () => drawSaveCrystal(ctx, (cr.x + 0.5) * TILE, (cr.y + 0.75) * TILE, zoneTime, atmo.isRuined),
      });
    }

    for (const ch of zone.chests) {
      const opened = gameState.openedChests.includes(ch.id);
      drawList.push({
        y: (ch.y + 0.7) * TILE,
        draw: () => drawChest(ctx, (ch.x + 0.5) * TILE, (ch.y + 0.75) * TILE, opened, zoneTime, spriteBank),
      });
    }

    for (const npc of zone.npcs) {
      drawList.push({
        y: (npc.y + 0.75) * TILE,
        draw: () => {
          spriteBank.drawNpc(ctx, npc, (npc.x + 0.5) * TILE, (npc.y + 0.78) * TILE, zoneTime);
          const tagLabel = npc.shopId ? `${npc.name} · SHOP` : npc.name;
          const tagAccent = npc.shopId ? '#24d686' : '#f5c81a';
          drawNameTag(ctx, (npc.x + 0.5) * TILE, (npc.y + 0.78) * TILE - 84, tagLabel, '#f8f5ec', tagAccent);
          if (npc.questId && gameState.quests?.[npc.questId] !== 'completed' && gameState.quests?.[npc.questId] !== 'locked') {
            const qBob = Math.sin(zoneTime * 5) * 3;
            const qx = (npc.x + 0.5) * TILE;
            const qy = (npc.y + 0.78) * TILE - 107 + qBob;
            ctx.save();
            ctx.translate(qx, qy);
            ctx.rotate(-0.12);
            ctx.fillStyle = '#0b0b0f';
            ctx.fillRect(-10, -10, 20, 20);
            ctx.fillStyle = '#f5c81a';
            ctx.fillRect(-8, -8, 16, 16);
            ctx.font = '700 16px "Bebas Neue", Impact, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = '#0b0b0f';
            ctx.fillText('!', 0, 1);
            ctx.restore();
          }
        },
      });
    }

    for (const p of runtimePatrols.values()) {
      drawList.push({
        y: p.curY * TILE,
        draw: () => {
          if (p.isSuperboss) {
            const pulse = 0.4 + Math.sin(zoneTime * 4) * 0.25;
            ctx.strokeStyle = `rgba(255, 92, 114, ${pulse})`;
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(p.curX * TILE, p.curY * TILE + 8, 48, 15, 0, 0, Math.PI * 2);
            ctx.stroke();
          }
          spriteBank.drawEnemy(ctx, p.kind, p.curX * TILE, p.curY * TILE + 12, {
            time: zoneTime,
            scale: p.isBoss ? 0.78 : 0.62,
          });
          if (p.alertTimer > 0) {
            ctx.font = '700 20px "Cormorant Garamond", Georgia, serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#d45d56';
            ctx.fillText('!', p.curX * TILE, p.curY * TILE - 48);
          }
          if (p.isBoss) {
            drawNameTag(
              ctx,
              p.curX * TILE,
              p.curY * TILE - 150,
              p.bossName || 'Guardian',
              p.isSuperboss ? '#e88b84' : '#e2cb98',
            );
          }
        },
      });
    }

    const lyraPos = trail[Math.min(trail.length - 1, 8)] || { x: gameState.playerX - 0.8, y: gameState.playerY, facing: gameState.facing };
    const vancePos = trail[Math.min(trail.length - 1, 16)] || { x: gameState.playerX - 1.5, y: gameState.playerY, facing: gameState.facing };

    drawList.push({
      y: vancePos.y * TILE,
      draw: () =>
        spriteBank.drawCompanion(ctx, 'vance', vancePos.x * TILE, vancePos.y * TILE + 14, {
          facing: vancePos.facing,
          moving,
          time: zoneTime,
          scale: 0.78,
        }),
    });
    drawList.push({
      y: lyraPos.y * TILE,
      draw: () =>
        spriteBank.drawCompanion(ctx, 'lyra', lyraPos.x * TILE, lyraPos.y * TILE + 14, {
          facing: lyraPos.facing,
          moving,
          time: zoneTime,
          scale: 0.78,
        }),
    });
    drawList.push({
      y: gameState.playerY * TILE,
      draw: () =>
        spriteBank.drawRen(ctx, gameState.playerX * TILE, gameState.playerY * TILE + 14, {
          facing: gameState.facing,
          moving,
          time: zoneTime,
          scale: 0.78,
        }),
    });

    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.draw();

    // 8. Drifting soft cloud shadows across the map (gives huge epic scale!)
    ctx.save();
    ctx.fillStyle = atmo.isRuined ? 'rgba(20, 6, 16, 0.16)' : 'rgba(8, 16, 36, 0.11)';
    for (const cl of cloudBands) {
      const cx = ((cl.x + zoneTime * cl.speed) % (mapW + 420)) - 210;
      ctx.beginPath();
      ctx.ellipse(cx, cl.y % mapH, cl.rx, cl.ry, -0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 9. Dynamic HD-2D Lantern, Window & Crystal Light Pools (brighten at Dusk / Night / Ruin!)
    if (lampSources.length && (atmo.lampIntensity > 0.15 || zone.id === 'lantern' || zone.id === 'abyss')) {
      ctx.save();
      for (const src of lampSources) {
        const strength = src.alwaysOn ? Math.max(0.65, atmo.lampIntensity) : atmo.lampIntensity;
        if (strength <= 0.12) continue;
        const flicker = 0.92 + Math.sin(zoneTime * 5.3 + src.x * 0.04) * 0.08;
        ctx.fillStyle = `rgba(${src.color}, ${0.14 * strength * flicker})`;
        ctx.beginPath();
        ctx.arc(src.x, src.y, src.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(${src.color}, ${0.22 * strength * flicker})`;
        ctx.beginPath();
        ctx.arc(src.x, src.y, src.r * 0.48, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.restore(); // End world-space transform

    // 10. Screen-Space Time-of-Day & FF6 Progression Lighting + Volumetric Sunbeams
    if (atmo.ambientOverlay) {
      ctx.fillStyle = atmo.ambientOverlay;
      ctx.fillRect(0, 0, width, height);
    }

    if (atmo.sunBeamAlpha > 0.02) {
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const bx = width * (0.12 + i * 0.30) + Math.sin(zoneTime * 0.35 + i) * 22;
        ctx.fillStyle = atmo.isRuined
          ? `rgba(226, 24, 44, ${atmo.sunBeamAlpha * 0.24})`
          : `rgba(245, 200, 26, ${atmo.sunBeamAlpha * 0.20})`;
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + 92, 0);
        ctx.lineTo(bx + 260, height * 0.85);
        ctx.lineTo(bx + 152, height * 0.85);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // 11. Persona 5 Graphic Crimson Lightning / Sky Rift Slashes in Ruin
    if (atmo.riftGlowAlpha > 0.2) {
      ctx.save();
      const pulse = 0.65 + Math.sin(zoneTime * 3.2) * 0.3;
      ctx.strokeStyle = `rgba(226, 24, 44, ${atmo.riftGlowAlpha * 0.52 * pulse})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(width * 0.74, 0);
      ctx.lineTo(width * 0.80, 62);
      ctx.lineTo(width * 0.76, 118);
      ctx.lineTo(width * 0.86, 194);
      ctx.stroke();
      ctx.strokeStyle = `rgba(248, 245, 236, ${atmo.riftGlowAlpha * 0.42 * pulse})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // 12. Biome & Progression Weather Particles
    renderWeatherParticles(ctx, width, height, atmo.particleKind, zoneTime, particles);

    // 13. Subtle Persona 4/5 Bottom-Right Graphic Edge Ribbon (keeps top-left completely clear of map)
    ctx.save();
    const cornerAccent = atmo.isRuined ? '#e2182c' : '#f5c81a';
    ctx.fillStyle = 'rgba(11, 11, 15, 0.72)';
    ctx.beginPath();
    ctx.moveTo(width, height);
    ctx.lineTo(width - 118, height);
    ctx.lineTo(width, height - 48);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = cornerAccent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(width - 118, height);
    ctx.lineTo(width, height - 48);
    ctx.stroke();
    ctx.restore();
  }

  function removePatrol(patrolId) {
    runtimePatrols.delete(patrolId);
  }

  return {
    initZone,
    update,
    render,
    removePatrol,
    getNearestInteractable,
  };
}

function renderWeatherParticles(ctx, width, height, kind, t, particles) {
  ctx.save();
  if (kind === 'rain') {
    ctx.strokeStyle = 'rgba(186, 224, 255, 0.36)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    for (const p of particles) {
      const rx = ((p.x - t * 140) % (width + 120) + width + 120) % (width + 120) - 60;
      const ry = ((p.y + t * 440) % (height + 80)) - 40;
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 7, ry + 18);
    }
    ctx.stroke();
  } else if (kind === 'petals') {
    for (const p of particles) {
      const px = ((p.x + t * (p.speed * 1.3)) % (width + 40)) - 20;
      const py = ((p.y + t * 24 + Math.sin(t * 2 + p.phase) * 18) % (height + 40)) - 20;
      ctx.fillStyle = p.r > 2.2 ? 'rgba(255, 178, 208, 0.74)' : 'rgba(255, 226, 236, 0.65)';
      ctx.beginPath();
      ctx.ellipse(px, py, p.r * 2.1, p.r * 1.1, t + p.phase, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'snow') {
    ctx.fillStyle = 'rgba(232, 248, 255, 0.72)';
    for (const p of particles) {
      const sx = ((p.x + Math.sin(t * 1.4 + p.phase) * 28 + t * 18) % (width + 40) + width + 40) % (width + 40) - 20;
      const sy = ((p.y + t * (28 + p.speed)) % (height + 40)) - 20;
      ctx.beginPath();
      ctx.arc(sx, sy, p.r * 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'embers') {
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const isAsh = i % 2 === 0;
      const ex = ((p.x + t * p.speed + Math.sin(t * 2 + p.phase) * 22) % (width + 40)) - 20;
      const ey = isAsh
        ? ((p.y + t * 22) % (height + 40)) - 20
        : (((p.y - t * (26 + p.speed * 0.8)) % (height + 40)) + height + 40) % (height + 40) - 20;
      ctx.fillStyle = isAsh ? 'rgba(210, 192, 196, 0.42)' : 'rgba(255, 124, 82, 0.78)';
      ctx.beginPath();
      ctx.arc(ex, ey, isAsh ? p.r : p.r * 1.25, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'spores') {
    for (const p of particles) {
      const mx = ((p.x + Math.sin(t * 0.9 + p.phase) * 32) % (width + 40) + width + 40) % (width + 40) - 20;
      const my = (((p.y - t * (12 + p.speed * 0.4)) % (height + 40)) + height + 40) % (height + 40) - 20;
      ctx.fillStyle = p.r > 2 ? 'rgba(92, 232, 150, 0.65)' : 'rgba(92, 225, 255, 0.58)';
      ctx.beginPath();
      ctx.arc(mx, my, p.r * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = kind === 'starlight' ? 'rgba(130, 232, 255, 0.56)' : 'rgba(255, 236, 176, 0.46)';
    for (const p of particles) {
      const mx = ((p.x + t * p.speed) % (width + 40)) - 20;
      const my = ((p.y + Math.sin(t * 1.4 + p.phase) * 22 + height) % height);
      ctx.beginPath();
      ctx.arc(mx, my, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawBiomeLandmark(ctx, x, y, zoneId, isRuined, hash) {
  ctx.save();
  // Soft ground shadow
  ctx.fillStyle = 'rgba(7, 11, 24, 0.34)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y, 20, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  if (zoneId === 'sanctum' || zoneId === 'summit') {
    // Fluted celestial brass & obsidian obelisk
    ctx.fillStyle = zoneId === 'summit' ? '#361826' : '#35416e';
    ctx.fillRect(x - 10, y - 44, 20, 44);
    ctx.fillStyle = '#f0cf7b';
    ctx.fillRect(x - 13, y - 46, 26, 6);
    ctx.fillRect(x - 12, y - 6, 24, 6);
    ctx.fillStyle = zoneId === 'summit' ? '#ff6961' : '#64f0ff';
    ctx.beginPath();
    ctx.arc(x, y - 26, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (zoneId === 'glacier') {
    // Faceted ice crystal spire
    ctx.fillStyle = '#5eb8d9';
    ctx.beginPath();
    ctx.moveTo(x, y - 46);
    ctx.lineTo(x + 14, y - 14);
    ctx.lineTo(x + 7, y);
    ctx.lineTo(x - 9, y);
    ctx.lineTo(x - 14, y - 18);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#c4f4ff';
    ctx.beginPath();
    ctx.moveTo(x, y - 46);
    ctx.lineTo(x + 4, y - 16);
    ctx.lineTo(x - 9, y - 18);
    ctx.closePath();
    ctx.fill();
  } else if (zoneId === 'blossom') {
    // Iconic 400 A.T. Sakura Cherry Blossom Tree
    ctx.fillStyle = '#5a3a2e';
    ctx.fillRect(x - 5, y - 22, 10, 22);
    ctx.fillStyle = isRuined ? '#a85a72' : '#df7da1';
    ctx.beginPath();
    ctx.arc(x, y - 30, 19, 0, Math.PI * 2);
    ctx.arc(x - 12, y - 24, 12, 0, Math.PI * 2);
    ctx.arc(x + 12, y - 24, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isRuined ? '#d48ca0' : '#ffb8d2';
    ctx.beginPath();
    ctx.arc(x - 4, y - 35, 11, 0, Math.PI * 2);
    ctx.arc(x + 7, y - 30, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (isRuined) {
    // World of Ruin gnarled charred ash-tree with sparse autumn/crimson foliage
    ctx.fillStyle = '#382722';
    ctx.fillRect(x - 4.5, y - 26, 9, 26);
    ctx.strokeStyle = '#382722';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(x, y - 22);
    ctx.lineTo(x - 15, y - 36);
    ctx.moveTo(x, y - 24);
    ctx.lineTo(x + 14, y - 39);
    ctx.moveTo(x, y - 26);
    ctx.lineTo(x - 4, y - 44);
    ctx.stroke();
    if (hash % 2 === 0) {
      ctx.fillStyle = 'rgba(166, 68, 56, 0.72)';
      ctx.beginPath();
      ctx.arc(x - 12, y - 35, 6, 0, Math.PI * 2);
      ctx.arc(x + 12, y - 37, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Lush layered HD-2D coastal tree
    ctx.fillStyle = '#5c3c24';
    ctx.fillRect(x - 5, y - 20, 10, 20);
    ctx.fillStyle = '#1f5438';
    ctx.beginPath();
    ctx.arc(x, y - 27, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2f7a4e';
    ctx.beginPath();
    ctx.arc(x - 7, y - 32, 13, 0, Math.PI * 2);
    ctx.arc(x + 8, y - 30, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#57a86b';
    ctx.beginPath();
    ctx.arc(x - 4, y - 38, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawSaveCrystal(ctx, x, y, time, isRuined) {
  const hover = Math.sin(time * 3.2) * 4.5;
  ctx.save();
  ctx.fillStyle = isRuined ? 'rgba(255, 198, 108, 0.28)' : 'rgba(100, 240, 255, 0.28)';
  ctx.beginPath();
  ctx.ellipse(x, y, 22, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Outer radiance ring
  ctx.strokeStyle = isRuined ? 'rgba(255, 220, 148, 0.45)' : 'rgba(100, 240, 255, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(x, y, 26 + Math.sin(time * 4) * 3, 10, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.translate(x, y - 28 + hover);
  ctx.fillStyle = isRuined ? '#ffd573' : '#64f0ff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -21);
  ctx.lineTo(12, 0);
  ctx.lineTo(0, 19);
  ctx.lineTo(-12, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Inner facet highlight
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(5, -2);
  ctx.lineTo(0, 2);
  ctx.lineTo(-5, -2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawChest(ctx, x, y, opened, time, spriteBank) {
  if (
    spriteBank &&
    spriteBank.drawProp(ctx, 'treasureChest', x, y, {
      height: 44,
      shadowRx: 19,
      shadowRy: 6,
      shadowY: 1,
      alpha: opened ? 0.52 : 1,
    })
  ) {
    if (!opened) {
      const sparkle = 0.5 + Math.sin(time * 6) * 0.45;
      ctx.save();
      ctx.fillStyle = `rgba(255, 232, 148, ${sparkle})`;
      ctx.beginPath();
      ctx.arc(x + 12, y - 34, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    return;
  }

  ctx.save();
  ctx.translate(x, y - 12);
  ctx.fillStyle = 'rgba(5, 9, 20, 0.36)';
  ctx.beginPath();
  ctx.ellipse(0, 11, 17, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = opened ? '#594230' : '#96582a';
  ctx.strokeStyle = '#21140a';
  ctx.lineWidth = 2;
  ctx.fillRect(-14, -10, 28, 18);
  ctx.strokeRect(-14, -10, 28, 18);
  ctx.fillStyle = '#f0cf7b';
  ctx.fillRect(-14, -4, 28, 4);
  ctx.fillRect(-3, -6, 6, 8);
  if (!opened) {
    const sparkle = 0.5 + Math.sin(time * 6) * 0.45;
    ctx.fillStyle = `rgba(255, 232, 148, ${sparkle})`;
    ctx.beginPath();
    ctx.arc(10, -14, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawNameTag(ctx, x, y, text, color, accent = '#f5c81a') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.025);
  ctx.font = '700 11px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + 18;
  // Crisp skewed ink-black Persona comic tag
  ctx.fillStyle = 'rgba(11, 11, 15, 0.92)';
  ctx.beginPath();
  ctx.moveTo(-w * 0.5 + 3, -9);
  ctx.lineTo(w * 0.5 + 1, -9);
  ctx.lineTo(w * 0.5 - 3, 9);
  ctx.lineTo(-w * 0.5 - 1, 9);
  ctx.closePath();
  ctx.fill();
  // Bold P4/P5 left graphic slash stripe
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5 + 3, -9);
  ctx.lineTo(-w * 0.5 + 7, -9);
  ctx.lineTo(-w * 0.5 + 3, 9);
  ctx.lineTo(-w * 0.5 - 1, 9);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillText(text, 2, 0);
  ctx.restore();
}
