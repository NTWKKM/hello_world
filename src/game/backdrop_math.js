// Pure Parallax & 9-Chapter Painterly Backdrop Crossfade Math (Node-safe, zero DOM).
// Pairs our 6 bespoke Studio Ghibli / Ori / GRIS painted panoramas with bespoke painterly
// sky/landmark layers for all 9 chapters, guaranteeing seamless crossfading & zero exposed edges.

import { ZONES, ZONE_WIDTH, WORLD_WIDTH, isChasmAt } from './level.js';

export const CHAPTER_BACKDROPS = [
  {
    id: 'blossom_promenade',
    src: '/src/assets/images/painted_blossom_courtyard_1797134387867.jpg',
    veilColor: 'rgba(251, 244, 228, 0.14)',
    horizonGlow: 'rgba(255, 211, 153, 0.22)',
    ambientKind: 'petal',
    tint: null,
  },
  {
    id: 'sunken_aqueduct',
    src: '/src/assets/images/painted_sunken_aqueduct_1797134387942.jpg',
    veilColor: 'rgba(220, 242, 236, 0.14)',
    horizonGlow: 'rgba(110, 181, 168, 0.22)',
    ambientKind: 'mist',
    tint: null,
  },
  {
    id: 'windmill_cliffs',
    // Uses painterly sunlit coastal sky base tinted crisp cerulean + live giant animated windmills
    src: '/src/assets/images/painted_blossom_courtyard_1797134387867.jpg',
    veilColor: 'rgba(196, 230, 242, 0.24)',
    horizonGlow: 'rgba(145, 214, 198, 0.20)',
    ambientKind: 'breeze',
    tint: 'rgba(84, 168, 210, 0.22)',
  },
  {
    id: 'rainy_lanterns',
    src: '/src/assets/images/painted_rainy_lantern_market_1797134390779.jpg',
    veilColor: 'rgba(20, 30, 54, 0.18)',
    horizonGlow: 'rgba(247, 166, 116, 0.18)',
    ambientKind: 'rain',
    tint: null,
  },
  {
    id: 'cloudsea_bridge',
    src: '/src/assets/images/painted_cloudsea_skybridge_1797134390574.jpg',
    veilColor: 'rgba(252, 226, 190, 0.14)',
    horizonGlow: 'rgba(240, 196, 108, 0.24)',
    ambientKind: 'cloud',
    tint: null,
  },
  {
    id: 'crystal_grotto',
    src: '/src/assets/images/painted_bioluminescent_grotto_1797134391873.jpg',
    veilColor: 'rgba(11, 28, 44, 0.18)',
    horizonGlow: 'rgba(92, 230, 214, 0.18)',
    ambientKind: 'spore',
    tint: null,
  },
  {
    id: 'crimson_summit',
    // Uses cloudsea skybridge with fiery sunset crimson grading + monumental silhouetted Torii gates
    src: '/src/assets/images/painted_cloudsea_skybridge_1797134390574.jpg',
    veilColor: 'rgba(200, 70, 66, 0.20)',
    horizonGlow: 'rgba(255, 138, 91, 0.28)',
    ambientKind: 'leaf',
    tint: 'rgba(176, 44, 58, 0.34)',
  },
  {
    id: 'aurora_fjord',
    src: '/src/assets/images/painted_aurora_fjord_1797134393700.jpg',
    veilColor: 'rgba(12, 24, 42, 0.14)',
    horizonGlow: 'rgba(94, 242, 168, 0.16)',
    ambientKind: 'snow',
    tint: null,
  },
  {
    id: 'celestial_mirror',
    // Uses aurora fjord deepened into royal cosmic indigo + live ascending paper lantern fleet & golden astrolabe
    src: '/src/assets/images/painted_aurora_fjord_1797134393700.jpg',
    veilColor: 'rgba(22, 24, 58, 0.22)',
    horizonGlow: 'rgba(240, 196, 108, 0.22)',
    ambientKind: 'lanterns',
    tint: 'rgba(42, 28, 86, 0.36)',
  },
];

// Smoothly crossfades between adjacent chapter panoramas centered around each 2000px chapter seam.
export function computeBackdropBlend(centerX) {
  const maxIdx = ZONES.length - 1;
  const raw = Math.max(0, Math.min(maxIdx, (centerX - ZONE_WIDTH * 0.5) / ZONE_WIDTH));
  const i0 = Math.floor(raw);
  const i1 = Math.min(maxIdx, i0 + 1);
  const t = raw - i0;
  // Hold each chapter's pure panorama cleanly across its middle, crossfade gracefully across seams
  const norm = Math.max(0, Math.min(1, (t - 0.30) / 0.40));
  const weight1 = norm * norm * (3 - 2 * norm);
  return {
    index0: i0,
    index1: i1,
    weight0: 1 - weight1,
    weight1,
  };
}

// Computes cover-fit draw rectangle with local-chapter parallax travel guaranteed to keep
// all four viewport edges covered (zero exposed seams, zero stretching at any aspect ratio).
export function computeParallaxCoverRect(viewW, viewH, imgW, imgH, camX, travelRatio = 0.16) {
  const safeW = Math.max(1, viewW);
  const safeH = Math.max(1, viewH);
  const iw = Math.max(1, imgW);
  const ih = Math.max(1, imgH);

  const targetW = safeW * (1 + travelRatio);
  const scale = Math.max(targetW / iw, safeH / ih);
  const drawW = Math.ceil(iw * scale);
  const drawH = Math.ceil(ih * scale);

  const slackX = Math.max(0, drawW - safeW);
  const maxCam = Math.max(1, WORLD_WIDTH - safeW);
  const progress = Math.max(0, Math.min(1, camX / maxCam));
  const drawX = -Math.round(slackX * progress);

  const slackY = Math.max(0, drawH - safeH);
  const drawY = -Math.round(slackY * 0.44);

  return { x: drawX, y: drawY, w: drawW, h: drawH };
}

// Deterministic decorative promenade prop placements across all 18,000px kept clear
// of interactive springs, switches, crates, hazards, checkpoints, shrines, and chasms.
export function buildPromenadeDecor(blueprint) {
  const blocked = [];
  for (const sp of blueprint.springs) blocked.push([sp.x - 64, sp.x + 64]);
  for (const sw of blueprint.switches) blocked.push([sw.x - 60, sw.x + 60]);
  for (const cr of blueprint.crates) blocked.push([cr.x - 66, cr.x + 66]);
  for (const wd of blueprint.winds) blocked.push([wd.x0 - 40, wd.x1 + 40]);
  for (const br of blueprint.bridges) blocked.push([br.x0 - 28, br.x1 + 28]);
  for (const sh of blueprint.shrines) blocked.push([sh.x - 78, sh.x + 78]);
  for (const hz of blueprint.hazards || []) blocked.push([hz.x - hz.w * 0.5 - 32, hz.x + hz.w * 0.5 + 32]);
  for (const cp of blueprint.checkpoints || []) blocked.push([cp.x - 52, cp.x + 52]);

  const isClear = (x) => {
    if (isChasmAt(x - 36) || isChasmAt(x) || isChasmAt(x + 36)) return false;
    return !blocked.some(([a, b]) => x >= a && x <= b);
  };

  const items = [];
  for (let z = 0; z < ZONES.length; z++) {
    const base = z * ZONE_WIDTH;
    const offsets = [
      { off: 195, kind: 'balustrade' },
      { off: 310, kind: 'lamp' },
      { off: 485, kind: 'planter' },
      { off: 640, kind: 'banner' },
      { off: 825, kind: 'balustrade' },
      { off: 1015, kind: 'lamp' },
      { off: 1185, kind: 'planter' },
      { off: 1365, kind: 'banner' },
      { off: 1560, kind: 'balustrade' },
      { off: 1835, kind: 'lamp' },
      { off: 1935, kind: 'planter' },
    ];
    for (let i = 0; i < offsets.length; i++) {
      const x = base + offsets[i].off;
      if (isClear(x)) {
        items.push({
          kind: offsets[i].kind,
          x,
          zoneIndex: z,
          variant: (z * 3 + i) % 3,
        });
      }
    }
  }

  return items;
}
