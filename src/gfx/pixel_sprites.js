// Crisp 16-bit / 32-bit Pixel-Art Sprite Synthesizer & Cache (2x integer scale).
// Generates pixel-perfect offscreen canvases with automatic 1px #0c0e1e midnight-navy outlines,
// 3-tone cel pixel shading, and realistic ~4.5-head proportions matching assets/sprites/hd/side.png.

import { hexToRgb, hash2 } from './cartoon_palette.js';

const INK_RGB = [12, 14, 30]; // Hero's exact #0c0e1e outline ink

function shadeRgb(rgb, delta) {
  if (delta < 0) {
    const t = Math.min(1, -delta);
    return [
      Math.round(rgb[0] * (1 - t * 0.58) + 20 * t),
      Math.round(rgb[1] * (1 - t * 0.58) + 24 * t),
      Math.round(rgb[2] * (1 - t * 0.45) + 44 * t),
    ];
  }
  const t = Math.min(1, delta);
  return [
    Math.round(rgb[0] + (255 - rgb[0]) * t * 0.72),
    Math.round(rgb[1] + (244 - rgb[1]) * t * 0.68),
    Math.round(rgb[2] + (220 - rgb[2]) * t * 0.52),
  ];
}

// Lightweight 1x pixel buffer helper with crisp integer primitives + 4-neighbor ink outline pass
function createPixelBuf(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  const set = (x, y, rgb, a = 255) => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= w || iy < 0 || iy >= h) return;
    const idx = (iy * w + ix) * 4;
    data[idx] = rgb[0];
    data[idx + 1] = rgb[1];
    data[idx + 2] = rgb[2];
    data[idx + 3] = a;
  };
  const rect = (x, y, rw, rh, rgb, a = 255) => {
    const x0 = Math.round(x);
    const y0 = Math.round(y);
    const x1 = x0 + Math.round(rw);
    const y1 = y0 + Math.round(rh);
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) set(px, py, rgb, a);
    }
  };
  const line = (x0, y0, x1, y1, rgb, thickness = 1) => {
    let ix0 = Math.round(x0);
    let iy0 = Math.round(y0);
    const ix1 = Math.round(x1);
    const iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;
    let guard = 0;
    while (guard++ < 128) {
      if (thickness <= 1) set(ix0, iy0, rgb);
      else rect(ix0, iy0, thickness, thickness, rgb);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = err * 2;
      if (e2 > -dy) { err -= dy; ix0 += sx; }
      if (e2 < dx) { err += dx; iy0 += sy; }
    }
  };
  const outline = (inkRgb = INK_RGB) => {
    const copy = new Uint8ClampedArray(data);
    const isSolid = (x, y) => {
      if (x < 0 || x >= w || y < 0 || y >= h) return false;
      return copy[(y * w + x) * 4 + 3] > 200;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (isSolid(x, y)) continue;
        if (isSolid(x - 1, y) || isSolid(x + 1, y) || isSolid(x, y - 1) || isSolid(x, y + 1)) {
          set(x, y, inkRgb, 255);
        }
      }
    }
  };
  const toCanvas = () => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    const img = g.createImageData(w, h);
    img.data.set(data);
    g.putImageData(img, 0, 0);
    return c;
  };
  return { w, h, set, rect, line, outline, toCanvas };
}

// ---- 1. REALISTIC-PROPORTION PIXEL HUMAN BUILDER (~40px tall at 1x -> 80px at 2x, matching hero!) ----
function bakePixelHuman(spec, pose = 'idle', holdingUmbrella = false) {
  const w = 32;
  const h = 48;
  const b = createPixelBuf(w, h);
  const cx = 15; // anchor X
  const footY = 45; // anchor Y (bottom of shoes)

  const skin = hexToRgb(spec.skin || '#f0b79b');
  const skinSh = shadeRgb(skin, -0.30);
  const skinHi = shadeRgb(skin, 0.22);
  const hair = hexToRgb(spec.hair || '#1c1d28');
  const hairHi = shadeRgb(hair, 0.25);
  const topCol = hexToRgb(spec.top || '#e6e5de');
  const topSh = shadeRgb(topCol, -0.34);
  const topHi = shadeRgb(topCol, 0.24);
  const botCol = hexToRgb(spec.bottom || '#323f43');
  const botSh = shadeRgb(botCol, -0.36);
  const shoeCol = hexToRgb(spec.shoe || '#262b33');
  const shoeSole = [230, 226, 216];
  const accCol = hexToRgb(spec.accent || '#c0413e');
  const accSh = shadeRgb(accCol, -0.30);

  // Walk cycle offsets (4 crisp frames: idle, stepA, pass, stepB)
  let lLegX = -2;
  let rLegX = 2;
  let lFootLift = 0;
  let rFootLift = 0;
  let armBack = -1;
  let armFront = 1;
  let bob = 0;

  if (pose === 'walk0') {
    lLegX = -5; rLegX = 4; lFootLift = 1; rFootLift = 0; armBack = 3; armFront = -3; bob = 1;
  } else if (pose === 'walk1') {
    lLegX = -1; rLegX = 1; lFootLift = 0; rFootLift = 2; armBack = 0; armFront = 0; bob = 0;
  } else if (pose === 'walk2') {
    lLegX = 4; rLegX = -4; lFootLift = 0; rFootLift = 1; armBack = -3; armFront = 3; bob = 1;
  } else if (pose === 'walk3') {
    lLegX = 1; rLegX = -1; lFootLift = 2; rFootLift = 0; armBack = 0; armFront = 0; bob = 0;
  } else if (pose === 'breathe') {
    bob = 1;
  }

  const hipY = footY - 14 + bob;
  const waistY = hipY - 2;
  const shoulderY = waistY - 11;
  const headY = shoulderY - 9;

  // Optional backpack behind torso
  if (spec.bag === 'backpack') {
    const bp = hexToRgb(spec.bagColor || '#52615a');
    b.rect(cx - 8, shoulderY + 2, 4, 10, shadeRgb(bp, -0.22));
    b.rect(cx - 7, shoulderY + 3, 2, 7, bp);
  }

  // Back arm (behind torso)
  const backHandX = cx + 4 + armBack;
  const backHandY = waistY + 1;
  b.line(cx + 3, shoulderY + 2, backHandX, backHandY, spec.shortSleeve ? skinSh : topSh, 2);
  if (spec.shortSleeve) {
    b.rect(cx + 2, shoulderY + 1, 3, 4, topSh);
  }
  b.rect(backHandX, backHandY, 2, 2, skinSh);

  // Back leg & shoe
  const blKneeX = cx + Math.round(lLegX * 0.45);
  const blFootX = cx + lLegX;
  const blFootY = footY - 2 - lFootLift;
  b.line(cx - 1, hipY, blKneeX, hipY + 6, botSh, 3);
  b.line(blKneeX, hipY + 6, blFootX, blFootY - 1, spec.shorts ? skinSh : botSh, 2);
  if (spec.shorts) b.rect(blKneeX - 1, hipY, 4, 6, botSh);
  b.rect(blFootX - 1, blFootY, 5, 2, shoeCol);
  b.rect(blFootX - 1, blFootY + 1, 5, 1, shoeSole);

  // Front leg & shoe
  const flKneeX = cx + Math.round(rLegX * 0.45);
  const flFootX = cx + rLegX;
  const flFootY = footY - 2 - rFootLift;
  b.line(cx + 1, hipY, flKneeX, hipY + 6, botCol, 3);
  b.line(flKneeX, hipY + 6, flFootX, flFootY - 1, spec.shorts ? skin : botCol, 2);
  if (spec.shorts) b.rect(flKneeX - 1, hipY, 4, 6, botCol);
  if (!spec.shorts) b.line(cx + 2, hipY + 1, flFootX + 1, flFootY - 2, shadeRgb(botCol, 0.16), 1);
  b.rect(flFootX - 1, flFootY, 5, 2, shoeCol);
  b.rect(flFootX - 1, flFootY + 1, 5, 1, shoeSole);

  // Skirt / long coat tails if specified
  if (spec.skirt) {
    b.rect(cx - 4, hipY - 1, 9, 7, botCol);
    b.rect(cx - 4, hipY - 1, 3, 7, botSh);
    b.rect(cx + 3, hipY - 1, 2, 7, shadeRgb(botCol, 0.14));
  } else if (spec.longCoat) {
    b.rect(cx - 5, hipY - 1, 10, 9, topCol);
    b.rect(cx - 5, hipY - 1, 3, 9, topSh);
    b.rect(cx + 2, hipY - 1, 2, 9, accCol);
  }

  // Torso (realistic grounded shoulders & 3-tone shading echoing hero sprite proportions)
  b.rect(cx - 5, shoulderY, 10, 12, topCol);
  b.rect(cx - 5, shoulderY, 3, 12, topSh); // shaded back
  b.rect(cx + 3, shoulderY + 1, 2, 10, topHi); // lit chest edge

  // Outfit pattern details (stripes / apron / vest / uniform / hoodie / scarf)
  if (spec.pattern === 'stripes') {
    for (let sy = shoulderY + 2; sy < waistY; sy += 3) {
      b.rect(cx - 5, sy, 10, 1, accCol);
    }
  } else if (spec.pattern === 'apron') {
    b.rect(cx - 2, shoulderY + 3, 7, 11, accCol);
    b.rect(cx - 2, shoulderY + 3, 2, 11, accSh);
    b.rect(cx - 1, shoulderY + 1, 1, 3, accSh);
    b.rect(cx + 2, shoulderY + 1, 1, 3, accCol);
    b.rect(cx, shoulderY + 8, 3, 2, shadeRgb(accCol, 0.2));
  } else if (spec.pattern === 'vest') {
    b.rect(cx - 5, shoulderY + 1, 4, 10, accSh);
    b.rect(cx + 1, shoulderY + 1, 4, 10, accCol);
    b.rect(cx - 1, shoulderY + 1, 2, 10, [242, 236, 224]);
    b.set(cx + 1, shoulderY + 4, [232, 192, 98]);
    b.set(cx + 1, shoulderY + 7, [232, 192, 98]);
  } else if (spec.pattern === 'uniform') {
    b.rect(cx - 5, shoulderY, 10, 2, accCol);
    b.rect(cx + 1, shoulderY + 2, 2, 8, [46, 54, 78]);
    b.rect(cx - 5, waistY - 1, 10, 2, [42, 34, 30]);
    b.rect(cx + 1, waistY - 1, 2, 2, [238, 196, 98]);
  } else if (spec.pattern === 'hoodie') {
    b.rect(cx - 5, shoulderY, 4, 3, topSh);
    b.rect(cx - 4, waistY - 2, 9, 2, topSh);
  } else if (spec.pattern === 'scarf') {
    b.rect(cx - 5, shoulderY, 10, 3, accCol);
    b.rect(cx - 5, shoulderY + 2, 3, 6, accSh);
  }

  // Collar / Neck
  b.rect(cx - 1, shoulderY - 2, 4, 3, skinSh);
  b.rect(cx, shoulderY - 2, 3, 2, skin);

  // Head (sculpted rounded 8x8 pixel profile with nose/chin contour matching hero sprite!)
  b.rect(cx - 3, headY + 1, 7, 7, skin);
  b.rect(cx + 4, headY + 2, 1, 5, skin); // subtle front brow/nose/cheek profile
  b.rect(cx - 3, headY + 1, 2, 7, skinSh); // back jaw/ear shadow
  b.rect(cx + 2, headY + 2, 2, 4, skinHi); // sunlit cheek highlight
  b.rect(cx - 2, headY + 4, 1, 2, skin); // ear highlight
  b.set(cx + 3, headY + 7, skinSh); // chin underside shadow

  // Crisp 1px facial features (expressive eye + eyebrow + subtle mouth shadow)
  b.set(cx + 2, headY + 4, [248, 246, 240]); // eye catchlight
  b.set(cx + 3, headY + 4, INK_RGB); // pupil
  b.set(cx + 3, headY + 5, INK_RGB);
  b.set(cx + 2, headY + 3, hair); // eyebrow
  b.set(cx + 3, headY + 3, hair);
  b.set(cx + 4, headY + 6, skinSh);

  if (spec.glasses) {
    const gCol = spec.glasses === 'brass' ? [216, 174, 86] : INK_RGB;
    b.rect(cx + 1, headY + 3, 4, 3, gCol);
    b.set(cx + 2, headY + 4, [242, 246, 250]);
    b.set(cx + 3, headY + 4, INK_RGB);
    b.set(cx, headY + 4, gCol);
  }

  // Hair silhouette (sculpted & tidy everyday Southeast Asian hairstyles)
  if (spec.hairStyle === 'bun') {
    b.rect(cx - 3, headY, 7, 3, hair);
    b.rect(cx - 4, headY + 1, 3, 5, hair);
    b.rect(cx - 6, headY, 2, 3, hair); // neat back bun
    b.set(cx - 5, headY, hairHi);
    b.rect(cx - 2, headY, 4, 1, hairHi);
  } else if (spec.hairStyle === 'ponytail') {
    b.rect(cx - 4, headY, 8, 3, hair);
    b.rect(cx - 4, headY + 2, 3, 4, hair);
    b.rect(cx - 6, headY + 2, 2, 5, hair);
    b.set(cx - 6, headY + 6, hairHi);
    b.rect(cx - 1, headY, 3, 1, hairHi);
  } else if (spec.hairStyle === 'long') {
    b.rect(cx - 4, headY, 8, 3, hair);
    b.rect(cx - 5, headY + 2, 4, 9, hair);
    b.rect(cx - 3, headY + 1, 2, 7, hairHi);
  } else if (spec.hairStyle === 'bob') {
    b.rect(cx - 4, headY, 9, 3, hair);
    b.rect(cx - 4, headY + 2, 3, 6, hair);
    b.rect(cx - 1, headY, 4, 1, hairHi);
  } else {
    b.rect(cx - 4, headY, 8, 3, hair);
    b.rect(cx - 4, headY + 2, 2, 3, hair);
    b.rect(cx - 2, headY, 4, 1, hairHi);
  }

  // Distinctive hats/headwear
  if (spec.hat === 'cap') {
    const hc = hexToRgb(spec.hatColor || '#3a5d73');
    b.rect(cx - 4, headY - 1, 8, 3, hc);
    b.rect(cx - 2, headY - 1, 4, 1, shadeRgb(hc, 0.25));
    b.rect(cx + 2, headY + 1, 5, 1, shadeRgb(hc, -0.25));
  } else if (spec.hat === 'backcap') {
    const hc = hexToRgb(spec.hatColor || '#3c8e99');
    b.rect(cx - 4, headY - 1, 8, 3, hc);
    b.rect(cx - 7, headY + 1, 4, 1, shadeRgb(hc, -0.2));
  } else if (spec.hat === 'peaked') {
    const hc = hexToRgb(spec.hatColor || '#2c3a6e');
    b.rect(cx - 4, headY - 2, 9, 3, hc);
    b.rect(cx + 2, headY + 1, 5, 1, INK_RGB);
    b.rect(cx + 1, headY - 1, 2, 2, [242, 202, 102]);
  } else if (spec.hat === 'bandana') {
    const hc = hexToRgb(spec.hatColor || '#c0413e');
    b.rect(cx - 4, headY, 8, 2, hc);
    b.rect(cx - 6, headY + 1, 2, 3, shadeRgb(hc, -0.2));
  } else if (spec.hat === 'ngob') {
    const straw = [226, 198, 134];
    const strawSh = [184, 148, 88];
    b.rect(cx - 7, headY + 1, 15, 2, strawSh);
    b.rect(cx - 6, headY, 13, 1, straw);
    b.rect(cx - 4, headY - 1, 9, 1, straw);
    b.rect(cx - 2, headY - 2, 5, 1, shadeRgb(straw, 0.2));
  } else if (spec.hat === 'straw') {
    const straw = [232, 202, 138];
    b.rect(cx - 6, headY + 1, 13, 1, straw);
    b.rect(cx - 4, headY - 1, 8, 2, straw);
    b.rect(cx - 4, headY, 8, 1, accCol);
  }

  // Front arm (in front of torso) + handheld district props!
  const frontHandX = cx - 1 + armFront;
  const frontHandY = waistY + 1;
  if (spec.prop) {
    b.line(cx - 1, shoulderY + 2, cx + 4, waistY - 1, spec.shortSleeve ? skin : topCol, 2);
    if (spec.shortSleeve) b.rect(cx - 2, shoulderY + 1, 4, 4, topCol);
    b.rect(cx + 4, waistY - 2, 2, 2, skin);

    if (spec.prop === 'coffee') {
      b.rect(cx + 6, waistY - 5, 4, 5, [236, 232, 224]);
      b.rect(cx + 7, waistY - 4, 2, 3, [196, 114, 56]);
      b.line(cx + 8, waistY - 5, cx + 9, waistY - 8, [192, 65, 62], 1);
    } else if (spec.prop === 'ladle') {
      b.line(cx + 5, waistY - 1, cx + 9, waistY - 7, [156, 166, 178], 1);
      b.rect(cx + 8, waistY - 8, 3, 2, [214, 220, 228]);
    } else if (spec.prop === 'skateboard') {
      b.rect(cx - 4, waistY - 4, 3, 13, [224, 108, 76]);
      b.rect(cx - 3, waistY - 3, 1, 11, [242, 212, 112]);
      b.set(cx - 5, waistY - 1, [236, 238, 242]);
      b.set(cx - 5, waistY + 6, [236, 238, 242]);
    } else if (spec.prop === 'clipboard') {
      b.rect(cx + 5, waistY - 5, 4, 6, [138, 92, 54]);
      b.rect(cx + 6, waistY - 4, 2, 4, [245, 240, 226]);
    } else if (spec.prop === 'basket') {
      b.rect(cx + 5, waistY - 1, 5, 6, [188, 144, 86]);
      b.rect(cx + 6, waistY, 3, 4, [152, 108, 58]);
    } else if (spec.prop === 'lantern') {
      b.rect(cx + 6, waistY - 3, 4, 6, [54, 62, 74]);
      b.rect(cx + 7, waistY - 2, 2, 4, [255, 226, 132]);
    } else if (spec.prop === 'rake') {
      b.line(cx + 7, headY + 1, cx + 7, footY - 1, [142, 102, 62], 1);
      b.rect(cx + 5, headY + 1, 5, 2, [176, 134, 86]);
    } else if (spec.prop === 'watch') {
      b.line(cx + 5, waistY - 1, cx + 8, waistY + 1, [238, 198, 96], 1);
      b.rect(cx + 7, waistY + 1, 3, 3, [245, 212, 118]);
    } else if (spec.prop === 'astral_lantern') {
      b.rect(cx + 6, waistY - 4, 4, 7, [58, 72, 128]);
      b.rect(cx + 7, waistY - 3, 2, 5, [156, 246, 255]);
    }
  } else if (holdingUmbrella) {
    // Raised forearm & clenched hand holding the umbrella handle cleanly at chest/shoulder height
    const elbowX = cx + 1;
    const elbowY = shoulderY + 6;
    const gripX = cx + 4;
    const gripY = shoulderY + 3;
    b.line(cx - 1, shoulderY + 2, elbowX, elbowY, spec.shortSleeve ? skin : topCol, 2);
    if (spec.shortSleeve) b.rect(cx - 2, shoulderY + 1, 4, 4, topCol);
    b.line(elbowX, elbowY, gripX, gripY, spec.shortSleeve ? skin : topCol, 2);
    b.rect(gripX - 1, gripY - 1, 3, 2, skin);
  } else {
    b.line(cx - 1, shoulderY + 2, frontHandX, frontHandY, spec.shortSleeve ? skin : topCol, 2);
    if (spec.shortSleeve) b.rect(cx - 2, shoulderY + 1, 4, 4, topCol);
    b.rect(frontHandX, frontHandY, 2, 2, skin);
  }

  // Optional canvas tote bag (echoing hero's urban Thai style)
  if (spec.bag === 'tote') {
    const tc = hexToRgb(spec.bagColor || '#e6e5de');
    b.line(cx - 1, shoulderY + 1, cx - 3, waistY - 1, INK_RGB, 1);
    b.rect(cx - 6, waistY - 1, 5, 6, tc);
    b.rect(cx - 6, waistY - 1, 2, 6, shadeRgb(tc, -0.22));
  }

  b.outline(INK_RGB);
  return b.toCanvas();
}

// ---- 2. PIXEL-ART STRAY ALLEY CAT BUILDER (2x scale) ----
function bakePixelCat(coat, pose) {
  const w = 28;
  const h = 22;
  const b = createPixelBuf(w, h);
  const body = hexToRgb(coat.body);
  const bodySh = shadeRgb(body, -0.28);
  const patch = hexToRgb(coat.patch);
  const belly = hexToRgb(coat.belly);
  const earPink = [238, 156, 164];
  const eyeGold = [252, 218, 92];
  const baseY = 19;

  if (pose === 'sleep') {
    b.rect(6, baseY - 6, 13, 6, body);
    b.rect(7, baseY - 7, 11, 2, body);
    b.rect(8, baseY - 7, 5, 3, patch);
    b.rect(6, baseY - 2, 13, 2, bodySh);
    b.rect(4, baseY - 3, 5, 2, patch);
    b.rect(16, baseY - 7, 6, 5, body);
    b.rect(16, baseY - 9, 2, 2, patch);
    b.rect(20, baseY - 9, 2, 2, patch);
    b.rect(19, baseY - 5, 2, 1, INK_RGB);
  } else {
    const arch = pose === 'startled' ? -2 : 0;
    const trot = pose === 'walk0' ? 1 : pose === 'walk1' ? -1 : 0;

    if (pose === 'startled') {
      b.line(7, baseY - 6, 3, baseY - 14, patch, 2);
      b.rect(2, baseY - 16, 3, 3, patch);
    } else if (pose === 'curious') {
      b.line(7, baseY - 6, 4, baseY - 14, patch, 2);
      b.rect(5, baseY - 16, 3, 2, body);
    } else {
      b.line(7, baseY - 6, 3, baseY - 11, patch, 2);
      b.rect(3, baseY - 13, 3, 2, body);
    }

    b.rect(8 - trot, baseY - 3, 2, 3, bodySh);
    b.rect(11 + trot, baseY - 3, 2, 3, body);
    b.rect(15 - trot, baseY - 3, 2, 3, bodySh);
    b.rect(17 + trot, baseY - 3, 2, 3, belly);

    b.rect(7, baseY - 8 + arch, 12, 6, body);
    b.rect(9, baseY - 9 + arch, 6, 3, patch);
    b.rect(13, baseY - 4 + arch, 5, 2, belly);
    b.rect(7, baseY - 4 + arch, 6, 2, bodySh);

    const hx = 17;
    const hy = baseY - 12 + (pose === 'startled' ? -1 : 0);
    b.rect(hx, hy, 6, 5, body);
    b.rect(hx, hy - 2, 2, 2, patch);
    b.rect(hx + 4, hy - 2, 2, 2, body);
    b.set(hx + 1, hy - 1, earPink);
    b.set(hx + 4, hy - 1, earPink);
    b.set(hx + 4, hy + 2, eyeGold);
    b.set(hx + 5, hy + 3, earPink);
    b.set(hx + 2, hy + 4, belly);
    b.set(hx + 3, hy + 4, belly);
  }

  b.outline(INK_RGB);
  return b.toCanvas();
}

// ---- 3. PIXEL-ART HARBOR SEAGULL BUILDER (2x scale) ----
function bakePixelGull(pose) {
  const w = 24;
  const h = 20;
  const b = createPixelBuf(w, h);
  const white = [245, 243, 236];
  const shade = [208, 214, 222];
  const wing = [132, 146, 162];
  const tip = [42, 50, 66];
  const beak = [232, 166, 66];
  const baseY = 17;

  if (pose === 'perched' || pose === 'alert') {
    const lift = pose === 'alert' ? -1 : 0;
    b.line(11, baseY - 4, 11, baseY, beak, 1);
    b.line(14, baseY - 4, 14, baseY, beak, 1);
    b.rect(7, baseY - 9, 10, 5, white);
    b.rect(7, baseY - 6, 9, 2, shade);
    b.rect(7, baseY - 9, 7, 3, wing);
    b.rect(5, baseY - 7, 3, 2, tip);
    b.rect(14, baseY - 12 + lift, 5, 4, white);
    b.set(17, baseY - 11 + lift, INK_RGB);
    b.rect(19, baseY - 10 + lift, 3, 2, beak);
  } else {
    const wy = pose === 'fly0' ? -5 : pose === 'fly2' ? 4 : -1;
    b.line(9, 9, 4, 9 + wy, shade, 2);
    b.rect(6, 9, 10, 3, white);
    b.rect(4, 10, 3, 2, shade);
    b.rect(16, 10, 3, 1, beak);
    b.set(14, 10, INK_RGB);
    b.line(11, 9, 17, 9 - wy, white, 2);
    b.line(14, 9 - Math.round(wy * 0.5), 18, 9 - wy, wing, 2);
    b.rect(18, 9 - wy, 2, 2, tip);
  }

  b.outline(INK_RGB);
  return b.toCanvas();
}

// ---- 4. PIXEL-ART VINTAGE CITY BIKE & RIBBED UMBRELLA ----
function bakePixelBike(frameIdx) {
  const w = 36;
  const h = 24;
  const b = createPixelBuf(w, h);
  const frame = [119, 177, 165]; // Hero's coastal seafoam #77b1a5
  const frameSh = [72, 122, 114];
  const tire = [38, 44, 52];
  const rim = [214, 222, 228];
  const basket = [216, 168, 102];
  const basketSh = [166, 120, 68];

  const drawWheel = (wx, wy) => {
    for (let dy = -5; dy <= 5; dy++) {
      for (let dx = -5; dx <= 5; dx++) {
        const d2 = dx * dx + dy * dy;
        if (d2 >= 18 && d2 <= 28) b.set(wx + dx, wy + dy, tire);
        else if (d2 >= 12 && d2 < 18) b.set(wx + dx, wy + dy, rim);
      }
    }
    b.set(wx, wy, rim);
    if (frameIdx === 0) {
      b.line(wx - 3, wy, wx + 3, wy, rim, 1);
      b.line(wx, wy - 3, wx, wy + 3, rim, 1);
    } else {
      b.line(wx - 2, wy - 2, wx + 2, wy + 2, rim, 1);
      b.line(wx - 2, wy + 2, wx + 2, wy - 2, rim, 1);
    }
  };

  drawWheel(8, 17);
  drawWheel(27, 17);

  b.line(8, 17, 16, 9, frame, 2);
  b.line(16, 9, 25, 9, frame, 2);
  b.line(25, 9, 27, 17, frameSh, 2);
  b.line(16, 9, 17, 17, frameSh, 2);
  b.line(8, 17, 17, 17, frameSh, 1);
  b.rect(13, 7, 5, 2, [74, 52, 42]);
  b.line(25, 9, 25, 5, rim, 1);
  b.rect(22, 4, 4, 2, [54, 44, 40]);
  b.rect(27, 6, 6, 5, basket);
  b.rect(27, 9, 6, 2, basketSh);

  b.outline(INK_RGB);
  return b.toCanvas();
}

// Full-length ribbed pixel-art umbrella with curved wooden J-handle (grip anchor at x=17, y=30)
export const UMBRELLA_GRIP_ANCHOR = { x: 17, y: 30 };

function bakePixelUmbrella(hexColor) {
  const w = 34;
  const h = 38;
  const cx = UMBRELLA_GRIP_ANCHOR.x;
  const b = createPixelBuf(w, h);
  const col = hexToRgb(hexColor);
  const hi = shadeRgb(col, 0.34);
  const sh = shadeRgb(col, -0.34);
  const rib = shadeRgb(col, -0.52);
  const shaft = [72, 66, 62];
  const shaftHi = [138, 134, 128];
  const wood = [156, 102, 58];
  const woodSh = [104, 64, 36];

  // Continuous straight shaft from ferrule tip down to wooden handle
  b.line(cx, 2, cx, 32, shaft, 1);
  b.line(cx + 1, 13, cx + 1, 29, shaftHi, 1);

  // Curved wooden J-hook handle peeking below the gripping fist
  b.rect(cx, 29, 2, 5, wood);
  b.set(cx, 34, woodSh);
  b.rect(cx - 3, 35, 4, 1, wood);
  b.set(cx - 3, 34, woodSh);

  // Wide ribbed scalloped canopy dome (29px wide -> 58 screen px, genuinely shelters head & shoulders!)
  for (let y = 4; y <= 13; y++) {
    const t = (y - 4) / 9;
    const halfW = Math.round(Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t))) * 14);
    for (let x = cx - halfW; x <= cx + halfW; x++) {
      // Subtle wet rain highlight ridge along upper-front curve + cool shaded rear panel
      let c = col;
      if (x < cx - 5) c = sh;
      else if (x > cx + 2 && y <= 9) c = hi;
      else if (x > cx + 8) c = shadeRgb(col, -0.14);
      // 4 crisp panel rib seams curving from peak
      const dx = x - cx;
      const ribOffset = Math.round(t * 7.5);
      if (y >= 6 && (Math.abs(dx) === ribOffset || dx === 0)) {
        c = rib;
      }
      b.set(x, y, c);
    }
  }

  // Scalloped hem & metal tip ferrule
  b.rect(cx - 13, 13, 27, 1, sh);
  b.set(cx - 10, 14, sh);
  b.set(cx - 4, 14, sh);
  b.set(cx + 4, 14, sh);
  b.set(cx + 10, 14, sh);
  b.set(cx, 2, [218, 224, 232]);
  b.set(cx, 3, shaft);

  b.outline(INK_RGB);
  return b.toCanvas();
}

// Wide-brimmed coastal explorer/rain hat for the protagonist (rendered at 2x -> 56x28 screen px).
// Warm waxed-canvas tan with signature crimson hatband (#c0413e) and rain-shedding curved wide brim.
export const WIDE_HAT_ANCHOR = { x: 14, y: 10 };

function bakeWideBrimHat() {
  const w = 28;
  const h = 14;
  const b = createPixelBuf(w, h);

  const tan = [216, 166, 98];
  const tanHi = [244, 214, 152];
  const tanSh = [164, 114, 62];
  const under = [98, 62, 38];
  const band = [192, 65, 62];
  const bandSh = [138, 42, 42];
  const bandHi = [228, 108, 96];

  // Sculpted pinched adventurer crown
  b.rect(10, 2, 8, 1, tan);
  b.rect(10, 2, 2, 1, tanSh);
  b.rect(14, 2, 3, 1, tanHi);
  b.set(13, 2, tanSh); // gentle center crown pinch

  b.rect(9, 3, 10, 2, tan);
  b.rect(9, 3, 3, 2, tanSh);
  b.rect(15, 3, 4, 2, tanHi);

  b.rect(8, 5, 12, 2, tan);
  b.rect(8, 5, 4, 2, tanSh);
  b.rect(16, 5, 4, 2, tanHi);

  // Signature coastal crimson hatband ribbon matching side.json
  b.rect(8, 7, 12, 1, band);
  b.rect(8, 7, 4, 1, bandSh);
  b.rect(16, 7, 3, 1, bandHi);

  // Wide sweeping rain-shedding brim (24px wide -> 48px screen span, sheltering forehead & back)
  b.rect(4, 8, 20, 1, tan);
  b.rect(4, 8, 6, 1, tanSh);
  b.rect(17, 8, 7, 1, tanHi);

  b.rect(2, 9, 24, 1, tan);
  b.rect(2, 9, 6, 1, tanSh);
  b.rect(19, 9, 7, 1, tanHi);

  // Curved outer tips & deep shaded underside cavity hugging the crown cleanly above the glasses
  b.rect(6, 10, 16, 1, under);
  b.rect(2, 10, 4, 1, tanSh);
  b.rect(22, 10, 4, 1, tan);
  b.rect(24, 10, 2, 1, tanHi);
  b.rect(2, 11, 2, 1, under);
  b.rect(24, 11, 2, 1, tanSh);

  b.outline(INK_RGB);
  return b.toCanvas();
}

// Compact clenched fist cap stamped over the umbrella grip so fingers wrap around the shaft
function bakeGripFist(skinHex = '#f0b79b') {
  const w = 7;
  const h = 7;
  const b = createPixelBuf(w, h);
  const skin = hexToRgb(skinHex);
  const skinSh = shadeRgb(skin, -0.26);
  const skinHi = shadeRgb(skin, 0.22);
  b.rect(2, 2, 3, 3, skin);
  b.rect(3, 2, 2, 1, skinHi);
  b.rect(2, 4, 3, 1, skinSh);
  b.outline(INK_RGB);
  return b.toCanvas();
}

// ---- 5. UNIQUE DISTRICT GUIDE NPC SPECIFICATIONS (All 9 Districts) ----
export const GUIDE_NPC_SPECS = {
  npc_barista: {
    skin: '#f0b79b', hair: '#231d24', hairStyle: 'bun',
    top: '#f4efe6', bottom: '#3a424d', shoe: '#332b28',
    pattern: 'apron', accent: '#6b4f3a', shortSleeve: true, prop: 'coffee',
  },
  npc_market_chef: {
    skin: '#e2a786', hair: '#262126', hairStyle: 'bun', hat: 'bandana', hatColor: '#c0413e',
    top: '#df8663', bottom: '#2f3842', shoe: '#2b2726',
    pattern: 'apron', accent: '#9e3430', shortSleeve: true, prop: 'ladle',
  },
  npc_skater: {
    skin: '#e8ad8d', hair: '#1d1c24', hairStyle: 'short', hat: 'backcap', hatColor: '#4c92a6',
    top: '#e6e5de', bottom: '#3a4c59', shoe: '#c0413e',
    pattern: 'stripes', accent: '#4c92a6', shortSleeve: true, shorts: true, prop: 'skateboard',
  },
  npc_stationmaster: {
    skin: '#e0a584', hair: '#383842', hairStyle: 'short', hat: 'peaked', hatColor: '#374863',
    top: '#c9a66b', bottom: '#2b3342', shoe: '#212228',
    pattern: 'uniform', accent: '#a88346', glasses: 'dark', prop: 'clipboard',
  },
  npc_fisherman: {
    skin: '#d19271', hair: '#2e2b30', hairStyle: 'short', hat: 'straw',
    top: '#3c6782', bottom: '#334048', shoe: '#473a32',
    pattern: 'scarf', accent: '#c0413e', shortSleeve: true, prop: 'basket',
  },
  npc_keeper: {
    skin: '#f0b79b', hair: '#2d242a', hairStyle: 'long',
    top: '#dca246', bottom: '#2d3f4d', shoe: '#4a3529',
    pattern: 'hoodie', accent: '#c0413e', prop: 'lantern',
  },
  npc_salt_watcher: {
    skin: '#dca180', hair: '#221f26', hairStyle: 'ponytail', hat: 'ngob',
    top: '#426085', bottom: '#2a3442', shoe: '#382f2a',
    pattern: 'scarf', accent: '#e6e5de', prop: 'rake',
  },
  npc_clockmaker: {
    skin: '#e8b699', hair: '#b8bcc4', hairStyle: 'short',
    top: '#e6e5de', bottom: '#3c3638', shoe: '#2e2624',
    pattern: 'vest', accent: '#8c5d42', glasses: 'brass', prop: 'watch',
  },
  npc_conductor: {
    skin: '#ebd0bf', hair: '#1d2236', hairStyle: 'short', hat: 'peaked', hatColor: '#253263',
    top: '#2e3e75', bottom: '#1d2545', shoe: '#171b2e',
    longCoat: true, accent: '#e8c468', prop: 'astral_lantern',
  },
};

function buildPedestrianSpec(p) {
  const seed = Math.round(p.minX * 0.1 + p.height * 17 + p.baseSpeed * 7);
  const skins = ['#f0b79b', '#e6aa89', '#d89b7a', '#f2c1a6'];
  const hairs = ['#1a1a24', '#2b2022', '#1f232e', '#382924'];
  const hairStyles = ['short', 'bob', 'ponytail', 'bun', 'long'];
  const bottoms = ['#323f43', '#2a3548', '#4a433d', '#3a4b44'];
  const bags = ['none', 'tote', 'backpack', 'tote'];
  const patterns = ['none', 'stripes', 'hoodie', 'scarf', 'vest'];
  const isCoastal = ['aow_lom', 'lighthouse_cape', 'salt_flats'].includes(p.district);

  const hatRoll = hash2(seed, 5);
  let hat = null;
  if (hatRoll > 0.78) hat = isCoastal ? 'straw' : 'cap';
  else if (isCoastal && hatRoll > 0.62) hat = 'ngob';

  return {
    skin: skins[seed % skins.length],
    hair: hairs[(seed * 3) % hairs.length],
    hairStyle: hairStyles[(seed * 5) % hairStyles.length],
    top: p.coatColor,
    bottom: bottoms[(seed * 7) % bottoms.length],
    shoe: seed % 3 === 0 ? '#e6e5de' : '#242933',
    accent: seed % 2 === 0 ? '#e6e5de' : '#c0413e',
    pattern: patterns[(seed * 11) % patterns.length],
    shortSleeve: hash2(seed, 17) > 0.42,
    shorts: hash2(seed, 19) > 0.74,
    skirt: hash2(seed, 23) > 0.76,
    glasses: hash2(seed, 29) > 0.80 ? 'dark' : null,
    bag: bags[seed % bags.length],
    bagColor: seed % 2 === 0 ? '#e6e5de' : '#52615a',
    hat,
    hatColor: '#3a5d73',
  };
}

export function createPixelSpriteCache() {
  const map = new Map();

  function getOrBake(key, fn) {
    let c = map.get(key);
    if (!c) {
      c = fn();
      map.set(key, c);
    }
    return c;
  }

  return {
    getGuideNpc(npcId, breatheFrame = 0) {
      const pose = breatheFrame ? 'breathe' : 'idle';
      return getOrBake(`npc_${npcId}_${pose}`, () => {
        const spec = GUIDE_NPC_SPECS[npcId] || GUIDE_NPC_SPECS.npc_barista;
        return bakePixelHuman(spec, pose);
      });
    },
    getPedestrian(p, pose, holdingUmbrella = false) {
      const u = holdingUmbrella ? 'u' : 'n';
      return getOrBake(`ped_${p.id}_${pose}_${u}`, () => bakePixelHuman(buildPedestrianSpec(p), pose, holdingUmbrella));
    },
    getCat(coat, pose) {
      return getOrBake(`cat_${coat.name}_${pose}`, () => bakePixelCat(coat, pose));
    },
    getGull(pose) {
      return getOrBake(`gull_${pose}`, () => bakePixelGull(pose));
    },
    getBike(frameIdx) {
      const idx = frameIdx === 1 ? 1 : 0;
      return getOrBake(`bike_${idx}`, () => bakePixelBike(idx));
    },
    getUmbrella(color) {
      return getOrBake(`umb_${color}`, () => bakePixelUmbrella(color));
    },
    getWideBrimHat() {
      return getOrBake('hero_wide_hat', () => bakeWideBrimHat());
    },
    getGripFist(skinHex = '#f0b79b') {
      return getOrBake(`fist_${skinHex}`, () => bakeGripFist(skinHex));
    },
  };
}
