// Cohesive 2px Pixel-Art World Atlas Builder.
// Art Direction Contract locked directly to assets/sprites/hd/side.png:
//   - Strict 2px pixel grid (PX = 2, imageSmoothingEnabled = false)
//   - Midnight-navy ink contours (#0c0e1e)
//   - Top-left warm sunlit highlights (#f7eae3 / #f3efe6) + cool slate shadows (#1f292f / #323f43)
//   - Semantic accents: crimson #c0413e, apricot #f7a074, seafoam #77b1a5, terracotta #df8663, sage #52615a

import { PALETTE } from './level.js';
import { PX, celShadeHex, hash2 } from '../gfx/cartoon_palette.js';

function makePixelCanvas(gridW, gridH) {
  const canvas = document.createElement('canvas');
  canvas.width = gridW * PX;
  canvas.height = gridH * PX;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const px = (gx, gy, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(gx) * PX, Math.round(gy) * PX, Math.round(w) * PX, Math.round(h) * PX);
  };

  const dot = (gx, gy, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(gx) * PX, Math.round(gy) * PX, PX, PX);
  };

  const outlineBox = (gx, gy, w, h, fill, hi, sh, ink = PALETTE.ink) => {
    px(gx, gy, w, h, ink);
    if (w > 2 && h > 2) {
      px(gx + 1, gy + 1, w - 2, h - 2, fill);
      if (hi) px(gx + 1, gy + 1, w - 2, 1, hi);
      if (sh && h > 3) px(gx + 1, gy + h - 2, w - 2, 1, sh);
    }
  };

  return { canvas, ctx, px, dot, outlineBox, gridW, gridH };
}

// 1. Seamless 96px-wide (48x72 grid) Coastal Stone Promenade & Ashlar Sea-Wall Tile
function buildGroundTile(baseHex, topHex, dark) {
  const gw = 48;
  const gh = 72;
  const b = makePixelCanvas(gw, gh);
  const ink = PALETTE.ink;
  const topHi = celShadeHex(topHex, dark ? 0.2 : 0.32);
  const topMid = topHex;
  const topSh = celShadeHex(topHex, -0.32);
  const wallBase = baseHex;
  const wallLight = celShadeHex(baseHex, 0.16);
  const wallDark = celShadeHex(baseHex, -0.28);
  const mortar = celShadeHex(baseHex, -0.45);

  // Fill deep base masonry
  b.px(0, 0, gw, gh, wallBase);

  // Crisp top ink rim + bevelled sunlit flagstone coping curb (rows 0..6)
  b.px(0, 0, gw, 1, ink);
  b.px(0, 1, gw, 1, topHi);
  b.px(0, 2, gw, 3, topMid);
  b.px(0, 5, gw, 1, topSh);
  b.px(0, 6, gw, 1, ink);

  // Coping stone slab joints (every 12 grid cells)
  for (let sx = 0; sx < gw; sx += 12) {
    b.px(sx, 1, 1, 5, topSh);
    b.dot(sx + 1, 1, topHi);
    b.dot(sx + 6, 3, topSh);
  }

  // Cast shadow beneath coping ledge
  b.px(0, 7, gw, 2, mortar);

  // Ashlar masonry courses below the ledge
  const rows = [9, 17, 25, 34, 44, 55, 66];
  for (let r = 0; r < rows.length - 1; r++) {
    const y0 = rows[r];
    const rh = rows[r + 1] - y0;
    const shift = (r % 2) * 8;

    // Horizontal mortar seam
    b.px(0, y0, gw, 1, mortar);

    for (let bx = -shift; bx < gw; bx += 16) {
      const x0 = Math.max(0, bx);
      const x1 = Math.min(gw, bx + 16);
      if (x1 <= x0) continue;
      const seed = hash2(r * 13 + bx, dark ? 7 : 3);
      const blockColor = seed > 0.68 ? wallLight : seed < 0.25 ? wallDark : wallBase;
      b.px(x0, y0 + 1, x1 - x0, rh - 1, blockColor);

      // Subtle top-left bevel highlight on alternating stones
      if (x1 - x0 > 3 && r < 4) {
        b.px(x0 + 1, y0 + 1, x1 - x0 - 2, 1, celShadeHex(blockColor, 0.14));
      }
      // Vertical mortar joint
      if (bx >= 0) {
        b.px(bx, y0 + 1, 1, rh - 1, mortar);
      }
    }
  }

  // Subtle coastal moss pixel tufts tucked under the stone lip
  const moss = dark ? '#3e5e5a' : '#5e7362';
  const mossHi = dark ? '#5b827a' : '#7c967a';
  for (const mx of [7, 29]) {
    b.px(mx, 6, 3, 2, moss);
    b.dot(mx + 1, 6, mossHi);
    b.dot(mx + 1, 8, moss);
  }

  return b.canvas;
}

// 2. Pushable Carved Rune Stone Block (46x46 px -> 23x23 grid)
function buildCrateSprite() {
  const s = 23;
  const b = makePixelCanvas(s, s);
  const stone = PALETTE.stone;
  const stoneHi = '#f7f3ea';
  const stoneMid = '#c8c1b2';
  const stoneSh = '#8d867a';
  const bronze = '#a66b43';
  const bronzeHi = '#e8b65a';

  b.outlineBox(0, 0, s, s, stone, stoneHi, stoneSh, PALETTE.ink);
  // Inner recessed panel
  b.px(2, 2, s - 4, s - 4, stoneMid);
  b.px(3, 3, s - 6, s - 6, stone);
  b.px(3, 3, s - 6, 1, stoneHi);
  b.px(3, s - 4, s - 6, 1, stoneSh);

  // Bronze corner brackets (4 corners)
  const corners = [[1, 1], [s - 5, 1], [1, s - 5], [s - 5, s - 5]];
  for (const [cx, cy] of corners) {
    b.px(cx, cy, 4, 4, PALETTE.ink);
    b.px(cx + 1, cy + 1, 2, 2, bronze);
    b.dot(cx + 1, cy + 1, bronzeHi);
  }

  // Center inlaid seafoam directional push glyph
  const cy = 11;
  b.px(7, cy, 8, 2, PALETTE.seafoamDeep);
  b.px(7, cy, 7, 1, PALETTE.seafoam);
  b.px(12, cy - 2, 2, 1, PALETTE.seafoam);
  b.px(13, cy - 1, 2, 1, PALETTE.seafoam);
  b.px(14, cy, 2, 2, PALETTE.seafoam);
  b.px(13, cy + 2, 2, 1, PALETTE.seafoamDeep);
  b.px(12, cy + 3, 2, 1, PALETTE.seafoamDeep);

  return b.canvas;
}

// 3. Elastic Crimson-and-Cream Striped Awning Spring (idle + compressed)
function buildSpringSprite(compressed) {
  const gw = 36;
  const gh = 16;
  const b = makePixelCanvas(gw, gh);
  const topY = compressed ? 5 : 1;
  const ink = PALETTE.ink;

  // Twin dark wooden support posts with iron footplates
  b.px(3, topY + 5, 3, gh - topY - 5, ink);
  b.px(4, topY + 5, 1, gh - topY - 6, '#663b2d');
  b.px(gw - 6, topY + 5, 3, gh - topY - 5, ink);
  b.px(gw - 5, topY + 5, 1, gh - topY - 6, '#663b2d');

  // Brass coil spring struts in center
  const coilTop = topY + 6;
  const coilBot = gh - 1;
  for (let y = coilTop; y < coilBot; y += 2) {
    const zig = ((y - coilTop) % 4 === 0) ? -1 : 1;
    b.px(15 + zig, y, 6, 1, '#e8b65a');
    b.px(15 - zig, y + 1, 6, 1, '#8a5a2b');
  }
  // Base plate
  b.px(2, gh - 2, gw - 4, 2, ink);
  b.px(4, gh - 2, gw - 8, 1, PALETTE.slate);

  // Curved crimson-and-cream striped scalloped canopy
  for (let x = 1; x < gw - 1; x++) {
    const t = (x - gw * 0.5) / (gw * 0.5);
    const arch = compressed ? Math.round(t * t * 1.5) : Math.round(t * t * 3);
    const y = topY + arch;
    const isStripe = Math.floor((x - 1) / 4) % 2 === 1;
    const fill = isStripe ? PALETTE.paper : PALETTE.crimson;
    const hi = isStripe ? '#ffffff' : '#e46960';
    const sh = isStripe ? '#c8c1b2' : '#7e2526';

    b.dot(x, y - 1, ink);
    b.dot(x, y, hi);
    b.px(x, y + 1, 1, 3, fill);
    b.dot(x, y + 4, sh);
    // Scalloped hem edge
    const hem = (x % 4 === 0 || x % 4 === 3) ? 5 : 6;
    b.dot(x, y + hem - 1, sh);
    b.dot(x, y + hem, ink);
  }
  // Left & right canopy ink caps
  b.px(0, topY + 2, 1, 6, ink);
  b.px(gw - 1, topY + 2, 1, 6, ink);

  // Crisp upward bounce chevron in center
  const cx = Math.floor(gw / 2);
  b.dot(cx, topY + 1, '#fff9eb');
  b.dot(cx - 1, topY + 2, '#fff9eb');
  b.dot(cx + 1, topY + 2, '#fff9eb');

  return b.canvas;
}

// 4. Coastal Torii Lantern Shrine (dormant & lit, regular & grand)
function buildShrineSprite(lit, grand) {
  const gw = grand ? 54 : 44;
  const gh = grand ? 58 : 48;
  const b = makePixelCanvas(gw, gh);
  const cx = Math.floor(gw / 2);
  const span = grand ? 17 : 13;
  const pillarX0 = cx - span;
  const pillarX1 = cx + span - 4;
  const ink = PALETTE.ink;

  const woodMain = lit ? PALETTE.crimson : '#505b63';
  const woodHi = lit ? '#e5685f' : '#72808a';
  const woodSh = lit ? '#7d2424' : '#313a42';
  const roofMain = lit ? '#2e3844' : '#2a323b';
  const roofHi = lit ? '#596b7c' : '#4a5562';

  // Stone pedestal bases at ground
  for (const px0 of [pillarX0 - 1, pillarX1 - 1]) {
    b.outlineBox(px0, gh - 5, 6, 5, '#8d8983', '#d8d2c5', '#524e49', ink);
  }

  // Twin vertical wooden pillars
  for (const px0 of [pillarX0, pillarX1]) {
    b.px(px0, 9, 4, gh - 13, ink);
    b.px(px0 + 1, 10, 1, gh - 15, woodHi);
    b.px(px0 + 2, 10, 1, gh - 15, woodMain);
    b.px(px0 + 3, 10, 1, gh - 15, woodSh);
  }

  // Secondary crossbeam (nuki) with protruding tenon ends
  b.outlineBox(pillarX0 - 4, 15, span * 2 + 8, 4, woodMain, woodHi, woodSh, ink);

  // Center tablet plaque between top beam and nuki
  b.outlineBox(cx - 3, 10, 6, 6, ink, '#3a4552', ink, ink);
  b.px(cx - 1, 12, 2, 2, lit ? PALETTE.apricot : '#8d8983');

  // Gently upturned curved kasagi lintel roof
  for (let x = 2; x < gw - 2; x++) {
    const t = Math.abs(x - cx) / (gw * 0.5);
    const curve = t > 0.62 ? Math.round((t - 0.62) * 7) : 0;
    const y = 5 - curve;
    b.dot(x, y - 1, ink);
    b.dot(x, y, roofHi);
    b.px(x, y + 1, 1, 2, roofMain);
    b.dot(x, y + 3, woodHi);
    b.px(x, y + 4, 1, 2, woodMain);
    b.dot(x, y + 6, ink);
  }
  // Roof end caps
  b.px(1, 3, 1, 6, ink);
  b.px(gw - 2, 3, 1, 6, ink);

  // Braided shimenawa rope + white paper shide zigzag pendants
  for (let x = pillarX0 + 4; x < pillarX1; x++) {
    const sag = Math.round(Math.cos(((x - cx) / span) * 1.3) * 2);
    b.dot(x, 19 + sag, '#d8c29d');
    b.dot(x, 20 + sag, '#8f724d');
  }
  for (const sx of [cx - 7, cx + 6]) {
    b.px(sx, 20, 2, 4, PALETTE.paper);
    b.dot(sx + 1, 21, '#c8c1b2');
  }

  // Hanging brass chain + diamond paper lantern
  const lanY = Math.floor(gh * 0.52);
  b.px(cx, 19, 1, lanY - 24, ink);
  // Lantern brass cap & base
  b.px(cx - 2, lanY - 6, 5, 2, ink);
  b.px(cx - 1, lanY - 6, 3, 1, '#e8b65a');
  b.px(cx - 2, lanY + 6, 5, 2, ink);

  // Diamond lantern body
  const lanFill = lit ? PALETTE.apricot : '#7f8c94';
  const lanCore = lit ? '#fff8df' : '#adb8bd';
  const lanEdge = lit ? '#df6a4b' : '#535e66';
  for (let dy = -5; dy <= 5; dy++) {
    const hw = 5 - Math.abs(dy);
    b.dot(cx - hw - 1, lanY + dy, ink);
    b.dot(cx + hw + 1, lanY + dy, ink);
    if (hw >= 0) {
      b.px(cx - hw, lanY + dy, hw * 2 + 1, 1, lanFill);
      if (hw >= 1) b.dot(cx + hw, lanY + dy, lanEdge);
    }
  }
  b.px(cx - 2, lanY - 2, 4, 4, lanCore);
  b.dot(cx - 1, lanY - 1, '#ffffff');
  // Crimson tassel beneath lantern
  b.px(cx, lanY + 8, 1, 4, lit ? PALETTE.crimson : '#52615a');

  return b.canvas;
}

// 5. Musical Glass Furin Wind Chime (uncollected vs rung)
function buildChimeSprite(collected) {
  const gw = 15;
  const gh = 26;
  const b = makePixelCanvas(gw, gh);
  const cx = 7;
  const ink = PALETTE.ink;

  // Suspension brass ring + thread
  b.px(cx - 1, 1, 3, 3, ink);
  b.dot(cx, 2, collected ? PALETTE.seafoam : '#e8b65a');
  b.px(cx, 4, 1, 4, ink);

  // Rounded glass furin bell dome
  const fill = collected ? PALETTE.seafoam : PALETTE.apricot;
  const hi = collected ? '#d8f0ea' : '#fff5d6';
  const sh = collected ? PALETTE.seafoamDeep : '#d16b47';

  b.px(cx - 3, 8, 7, 1, ink);
  b.px(cx - 4, 9, 9, 6, ink);
  b.px(cx - 3, 9, 7, 5, fill);
  b.px(cx - 2, 9, 5, 1, hi);
  b.px(cx - 2, 10, 2, 2, hi);
  b.dot(cx - 2, 10, '#ffffff');
  b.px(cx + 2, 10, 2, 4, sh);
  b.px(cx - 3, 14, 7, 1, sh);
  b.px(cx - 4, 15, 9, 1, ink);

  // Clapper & fluttering crimson tanzaku paper strip
  b.dot(cx, 16, '#e8b65a');
  b.px(cx - 1, 17, 3, 7, ink);
  b.px(cx, 18, 1, 5, collected ? 'rgba(192,65,62,0.75)' : PALETTE.crimson);
  b.dot(cx, 18, collected ? PALETTE.paper : '#f7a074');

  return b.canvas;
}

// 6. Alley Cat Companion Pixel-Art Frames (sleep, sit, walk0, walk1)
function buildCatFrames(coat, patch) {
  const ink = PALETTE.ink;
  const coatHi = celShadeHex(coat, 0.22);
  const coatSh = celShadeHex(coat, -0.22);

  const makeSleep = (breathe) => {
    const b = makePixelCanvas(18, 13);
    const yOff = breathe ? 1 : 0;
    // Curled sleeping body
    b.px(3, 5 + yOff, 11, 7 - yOff, ink);
    b.px(2, 6 + yOff, 13, 5 - yOff, ink);
    b.px(4, 6 + yOff, 9, 5 - yOff, coat);
    b.px(3, 7 + yOff, 11, 3 - yOff, coat);
    b.px(5, 6 + yOff, 5, 1, coatHi);
    b.px(5, 8 + yOff, 4, 2, patch);
    b.px(4, 10, 9, 1, coatSh);
    // Pointed ears on right
    b.px(10, 3 + yOff, 2, 3, ink);
    b.dot(11, 4 + yOff, coat);
    b.px(13, 3 + yOff, 2, 3, ink);
    b.dot(13, 4 + yOff, coat);
    // Closed happy eye
    b.px(12, 8 + yOff, 2, 1, ink);
    // Curled tail tip
    b.px(2, 9, 2, 2, coatSh);
    return b.canvas;
  };

  const makePose = (stepPhase, sitting) => {
    const b = makePixelCanvas(22, 18);
    const bob = sitting ? 0 : (stepPhase === 1 ? -1 : 0);

    // Expressive curled tail
    const tailWag = stepPhase === 1 ? -1 : 0;
    b.px(2, 4 + tailWag, 2, 4, ink);
    b.px(3, 7 + tailWag, 2, 4, ink);
    b.dot(3, 5 + tailWag, coat);
    b.dot(4, 8 + tailWag, coat);

    // Torso
    if (sitting) {
      b.outlineBox(6, 7, 9, 8, coat, coatHi, coatSh, ink);
      b.px(8, 9, 3, 3, patch);
      // Front paws tucked
      b.px(12, 15, 3, 2, ink);
      b.dot(13, 15, coatHi);
    } else {
      b.outlineBox(5, 8 + bob, 11, 6, coat, coatHi, coatSh, ink);
      b.px(8, 9 + bob, 4, 3, patch);
      // Animated trotting legs
      const lx1 = stepPhase === 0 ? 6 : 8;
      const lx2 = stepPhase === 0 ? 13 : 11;
      b.px(lx1, 14, 2, 3, ink);
      b.dot(lx1, 14, coatSh);
      b.px(lx2, 14, 2, 3, ink);
      b.dot(lx2, 14, coat);
    }

    // Head + pointed ears
    const hx = sitting ? 10 : 13;
    const hy = (sitting ? 2 : 4) + bob;
    b.outlineBox(hx, hy, 7, 6, coat, coatHi, coatSh, ink);
    // Ears
    b.px(hx, hy - 2, 2, 2, ink);
    b.dot(hx + 1, hy - 1, coat);
    b.px(hx + 4, hy - 2, 2, 2, ink);
    b.dot(hx + 4, hy - 1, coat);
    // Eyes & tiny nose
    b.dot(hx + 4, hy + 2, ink);
    b.dot(hx + 5, hy + 3, '#df8663');
    // Collar bell
    b.px(hx + 1, hy + 5, 4, 1, PALETTE.crimson);

    return b.canvas;
  };

  return {
    sleep0: makeSleep(false),
    sleep1: makeSleep(true),
    sit: makePose(0, true),
    walk0: makePose(0, false),
    walk1: makePose(1, false),
  };
}

// 7. Decorative Promenade Props (Coastal Lantern Post, Potted Olive/Pine Planter, Stone Bollard)
function buildLampSprite(lit) {
  const b = makePixelCanvas(14, 42);
  const cx = 7;
  const ink = PALETTE.ink;

  // Cast-iron pedestal base + slim post
  b.outlineBox(cx - 3, 37, 6, 5, '#323f43', '#5a6b73', '#1c242b', ink);
  b.px(cx - 1, 13, 2, 25, ink);
  b.px(cx, 14, 1, 23, '#4c5b63');

  // Curved iron lamp bracket & lantern hood
  b.px(cx - 3, 7, 7, 2, ink);
  b.px(cx - 2, 5, 5, 2, '#323f43');
  b.dot(cx, 4, ink);
  b.outlineBox(cx - 3, 8, 7, 6, lit ? PALETTE.apricot : '#cfd6d9', lit ? '#fff8df' : '#ffffff', lit ? '#d16b47' : '#8d99a0', ink);
  if (lit) {
    b.px(cx - 1, 10, 3, 2, '#fff9eb');
  }
  return b.canvas;
}

function buildPlanterSprite(variant) {
  const b = makePixelCanvas(18, 22);
  const ink = PALETTE.ink;
  const potMain = variant === 0 ? '#c67053' : '#b8b1a3';
  const potHi = celShadeHex(potMain, 0.25);
  const potSh = celShadeHex(potMain, -0.25);

  // Terracotta or carved stone pot
  b.outlineBox(4, 13, 10, 9, potMain, potHi, potSh, ink);
  b.outlineBox(3, 12, 12, 3, potMain, potHi, potSh, ink);

  // Pixel foliage cluster
  const leafDark = '#364a42';
  const leafMid = '#52615a';
  const leafHi = '#7b997a';
  b.px(5, 5, 8, 7, ink);
  b.px(4, 7, 10, 4, ink);
  b.px(6, 6, 6, 5, leafMid);
  b.px(5, 8, 8, 3, leafDark);
  b.px(6, 6, 4, 2, leafHi);
  if (variant === 1) {
    // Tiny crimson blossom buds
    b.dot(7, 7, PALETTE.crimson);
    b.dot(10, 9, PALETTE.apricot);
  } else if (variant === 2) {
    // Tall cypress tip
    b.px(7, 2, 4, 4, ink);
    b.px(8, 3, 2, 3, leafHi);
  }
  return b.canvas;
}

function buildBollardSprite() {
  const b = makePixelCanvas(10, 14);
  const ink = PALETTE.ink;
  b.outlineBox(2, 3, 6, 11, '#b8b1a3', '#e6e2d6', '#726c63', ink);
  b.outlineBox(1, 2, 8, 3, '#d8d2c5', '#f7f3ea', '#8d8983', ink);
  // Subtle bronze mooring ring
  b.px(4, 7, 2, 2, ink);
  b.dot(4, 7, '#e8b65a');
  return b.canvas;
}

export function createPixelAtlas() {
  return {
    groundDay: buildGroundTile('#2b343a', '#e6e2d6', false),
    groundTide: buildGroundTile('#26363a', '#dce6e3', false),
    groundSunset: buildGroundTile('#342d37', '#ebe0d6', false),
    groundNight: buildGroundTile('#161c2e', '#59698a', true),
    crate: buildCrateSprite(),
    springIdle: buildSpringSprite(false),
    springPressed: buildSpringSprite(true),
    shrineDormant: buildShrineSprite(false, false),
    shrineLit: buildShrineSprite(true, false),
    shrineGrandDormant: buildShrineSprite(false, true),
    shrineGrandLit: buildShrineSprite(true, true),
    chimeActive: buildChimeSprite(false),
    chimeRung: buildChimeSprite(true),
    lampOff: buildLampSprite(false),
    lampOn: buildLampSprite(true),
    planters: [buildPlanterSprite(0), buildPlanterSprite(1), buildPlanterSprite(2)],
    bollard: buildBollardSprite(),
    cats: {
      cat_1: buildCatFrames('#e69b5c', '#c0413e'),
      cat_2: buildCatFrames('#3c4752', '#f3efe6'),
      cat_3: buildCatFrames('#f3efe6', '#77b1a5'),
    },
  };
}
