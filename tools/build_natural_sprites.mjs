// Builds aligned, green-screen-keyed, height-normalized HD sprite atlases
// (assets/sprites/hd/side.png + side.json and hero_dirs.png + hero_dirs.json)
// from the 6 generated 2x4 natural-pose reference sheets.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = process.cwd();
const IMG_DIR = path.join(ROOT, 'src/assets/images');
const OUT_DIR = path.join(ROOT, 'assets/sprites/hd');

const SHEETS = {
  back: 'hero_sheet_back_1797400562505.jpg',
  front: 'hero_sheet_front_1797400565941.jpg',
  diag_back: 'hero_sheet_diag_back_1797400569569.jpg',
  diag_front: 'hero_sheet_diag_front_1797400571815.jpg',
  side: 'hero_sheet_side_1797400574957.jpg',
  side_actions: 'hero_sheet_side_actions_1797400574252.jpg',
};

const CELL = 192;

function loadRawRGBA(filePath) {
  const idOut = execFileSync('identify', ['-format', '%w %h', filePath], { encoding: 'utf8' }).trim();
  const [w, h] = idOut.split(/\s+/).map(Number);
  const buf = execFileSync('convert', [filePath, '-depth', '8', 'rgba:-'], {
    maxBuffer: 64 * 1024 * 1024,
  });
  return { w, h, data: new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength) };
}

function saveRawRGBA(filePath, w, h, data) {
  execFileSync('convert', ['-size', `${w}x${h}`, '-depth', '8', 'rgba:-', `png32:${filePath}`], {
    input: Buffer.from(data.buffer, data.byteOffset, data.byteLength),
    maxBuffer: 64 * 1024 * 1024,
  });
}

function isChromaGreen(r, g, b) {
  const maxRB = r > b ? r : b;
  const ex = g - maxRB;
  return g > 105 && ex > 44;
}

function isStrongGreen(r, g, b) {
  const maxRB = r > b ? r : b;
  return g > 130 && (g - maxRB) > 68;
}

// Flood-fill chroma green background from borders + interior pure green holes,
// then cleanly de-spill edge pixels while preserving dark cel ink outlines.
function keySheet(img) {
  const { w, h, data } = img;
  const total = w * h;
  const bg = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  const tryPush = (idx) => {
    if (bg[idx]) return;
    const o = idx * 4;
    if (isChromaGreen(data[o], data[o + 1], data[o + 2])) {
      bg[idx] = 1;
      queue[qTail++] = idx;
    }
  };

  // Seed borders
  for (let x = 0; x < w; x++) {
    tryPush(x);
    tryPush((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    tryPush(y * w);
    tryPush(y * w + (w - 1));
  }
  // Seed interior pure green pockets (between legs / arms / scarf)
  for (let i = 0; i < total; i++) {
    if (bg[i]) continue;
    const o = i * 4;
    if (isStrongGreen(data[o], data[o + 1], data[o + 2])) {
      bg[i] = 1;
      queue[qTail++] = i;
    }
  }

  // BFS flood fill
  while (qHead < qTail) {
    const idx = queue[qHead++];
    const x = idx % w;
    const y = (idx - x) / w;
    if (x > 0) tryPush(idx - 1);
    if (x + 1 < w) tryPush(idx + 1);
    if (y > 0) tryPush(idx - w);
    if (y + 1 < h) tryPush(idx + w);
  }

  // Apply alpha + soft de-spill around edges
  const out = new Uint8Array(data);
  for (let i = 0; i < total; i++) {
    if (bg[i]) {
      out[i * 4 + 3] = 0;
    }
  }

  // 2 passes of edge fringe cleanup & green spill suppression
  for (let pass = 0; pass < 2; pass++) {
    const toZero = [];
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const idx = y * w + x;
        const o = idx * 4;
        if (out[o + 3] === 0) continue;
        const nearBg =
          out[(idx - 1) * 4 + 3] === 0 ||
          out[(idx + 1) * 4 + 3] === 0 ||
          out[(idx - w) * 4 + 3] === 0 ||
          out[(idx + w) * 4 + 3] === 0;
        if (!nearBg) continue;

        const r = out[o];
        const g = out[o + 1];
        const b = out[o + 2];
        const maxRB = r > b ? r : b;
        const ex = g - maxRB;
        if (ex > 24 && maxRB < 110) {
          if (pass === 0 && ex > 34) {
            toZero.push(idx);
          } else {
            // Despill edge outline to crisp dark charcoal ink
            out[o + 1] = Math.min(g, Math.round(maxRB * 0.94 + 2));
            if (maxRB < 72) {
              out[o] = Math.round(r * 0.72);
              out[o + 1] = Math.round(out[o + 1] * 0.72);
              out[o + 2] = Math.round(b * 0.76);
            }
          }
        } else if (ex > 10) {
          out[o + 1] = Math.min(g, Math.round(maxRB + 4));
        }
      }
    }
    for (const idx of toZero) {
      out[idx * 4 + 3] = 0;
    }
  }

  return { w, h, data: out };
}

// Segment a keyed 2x4 sheet into 8 individual sprite crops (using connected components
// so wide scarves never get clipped by hard grid lines, and tiny floating specks are dropped).
function extract2x4Cells(keyed) {
  const { w, h, data } = keyed;
  const total = w * h;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  const comps = [];

  for (let i = 0; i < total; i++) {
    if (visited[i] || data[i * 4 + 3] === 0) continue;
    let qHead = 0;
    let qTail = 0;
    visited[i] = 1;
    queue[qTail++] = i;
    let minX = w, minY = h, maxX = 0, maxY = 0;
    let sumX = 0, sumY = 0;
    const pixels = [];

    while (qHead < qTail) {
      const idx = queue[qHead++];
      pixels.push(idx);
      const x = idx % w;
      const y = (idx - x) / w;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      sumX += x;
      sumY += y;

      const pushN = (nIdx) => {
        if (!visited[nIdx] && data[nIdx * 4 + 3] > 0) {
          visited[nIdx] = 1;
          queue[qTail++] = nIdx;
        }
      };
      if (x > 0) pushN(idx - 1);
      if (x + 1 < w) pushN(idx + 1);
      if (y > 0) pushN(idx - w);
      if (y + 1 < h) pushN(idx + w);
    }

    if (pixels.length < 2500) continue; // drop tiny floating artifacts (breath clouds, specks)
    comps.push({
      pixels,
      minX, minY, maxX, maxY,
      cx: sumX / pixels.length,
      cy: sumY / pixels.length,
    });
  }

  // Assign each major component to its (row 0..1, col 0..3) slot
  const cellW = w / 4;
  const cellH = h / 2;
  const slots = Array.from({ length: 8 }, () => null);
  for (const c of comps) {
    const row = c.cy < cellH ? 0 : 1;
    const col = Math.max(0, Math.min(3, Math.floor(c.cx / cellW)));
    const slotIdx = row * 4 + col;
    if (!slots[slotIdx] || c.pixels.length > slots[slotIdx].pixels.length) {
      slots[slotIdx] = c;
    }
  }

  // Build isolated tight-cropped RGBA buffers per slot
  return slots.map((comp, sIdx) => {
    if (!comp) throw new Error(`Missing component at slot ${sIdx}`);
    const pad = 4;
    const x0 = Math.max(0, comp.minX - pad);
    const y0 = Math.max(0, comp.minY - pad);
    const x1 = Math.min(w - 1, comp.maxX + pad);
    const y1 = Math.min(h - 1, comp.maxY + pad);
    const cw = x1 - x0 + 1;
    const ch = y1 - y0 + 1;
    const buf = new Uint8Array(cw * ch * 4);
    for (const idx of comp.pixels) {
      const x = idx % w;
      const y = (idx - x) / w;
      const dst = ((y - y0) * cw + (x - x0)) * 4;
      const src = idx * 4;
      buf[dst] = data[src];
      buf[dst + 1] = data[src + 1];
      buf[dst + 2] = data[src + 2];
      buf[dst + 3] = data[src + 3];
    }
    return { w: cw, h: ch, data: buf };
  });
}

// Cleanly trim horizontal glider bar drawn in the top grip region while preserving hands/arms.
// Structural rule: arms continue downward past y=16% into the shoulder; the horizontal bar has
// empty transparent air directly underneath it (above the head).
function stripDrawnGliderBar(sprite) {
  const { w, h } = sprite;
  const data = new Uint8Array(sprite.data);
  const barBandEnd = Math.floor(h * 0.075);
  const checkBelowStart = Math.floor(h * 0.075);
  const checkBelowEnd = Math.floor(h * 0.135);

  for (let x = 0; x < w; x++) {
    // Only hands/wrists are solid continuously through y=7.5%..13.5%; bar above head has empty air there!
    let belowOpaque = 0;
    for (let y = checkBelowStart; y < checkBelowEnd; y++) {
      if (data[(y * w + x) * 4 + 3] > 60) belowOpaque++;
    }
    if (belowOpaque <= 4) {
      for (let y = 0; y < barBandEnd; y++) {
        data[(y * w + x) * 4 + 3] = 0;
      }
    }
  }

  return trimTransparent({ w, h, data });
}

function trimTransparent(sprite) {
  const { w, h, data } = sprite;
  let minX = w, minY = h, maxX = 0, maxY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 10) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (minX > maxX) return sprite;
  const pad = 2;
  const x0 = Math.max(0, minX - pad);
  const y0 = Math.max(0, minY - pad);
  const x1 = Math.min(w - 1, maxX + pad);
  const y1 = Math.min(h - 1, maxY + pad);
  const nw = x1 - x0 + 1;
  const nh = y1 - y0 + 1;
  const out = new Uint8Array(nw * nh * 4);
  for (let y = 0; y < nh; y++) {
    const srcOff = ((y + y0) * w + x0) * 4;
    const dstOff = y * nw * 4;
    out.set(data.subarray(srcOff, srcOff + nw * 4), dstOff);
  }
  return { w: nw, h: nh, data: out };
}

// Compute horizontal center of mass using torso + head (y from 5% to 65%)
// so fluttering scarves on one side NEVER pull the character off-center!
function computeBodyAnchorX(sprite) {
  const { w, h, data } = sprite;
  const yStart = Math.floor(h * 0.05);
  const yEnd = Math.floor(h * 0.65);
  // Use median-weighted core (ignore extreme red scarf tips far from center)
  let sumX = 0;
  let weight = 0;
  for (let y = yStart; y < yEnd; y++) {
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      if (data[o + 3] < 128) continue;
      const r = data[o], g = data[o + 1], b = data[o + 2];
      // Downweight pure bright red scarf pixels so scarf length doesn't shift body center
      const isScarf = r > 140 && r - g > 48 && r - b > 48;
      const wt = isScarf ? 0.15 : 1.0;
      sumX += x * wt;
      weight += wt;
    }
  }
  return weight > 0 ? sumX / weight : w * 0.5;
}

// Find exact head-top and foot-bottom Y bounds (excluding raised arms above head on glide poses if requested)
function measureVerticalBounds(sprite) {
  const { w, h, data } = sprite;
  let topY = h, botY = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 60) {
        if (y < topY) topY = y;
        if (y > botY) botY = y;
      }
    }
  }
  return { topY, botY, spanH: Math.max(1, botY - topY + 1) };
}

// Bilinear sampler for smooth non-pixelated warping and resizing
function sampleBilinear(sprite, sx, sy, outRgba) {
  const { w, h, data } = sprite;
  if (sx < 0 || sy < 0 || sx >= w - 1 || sy >= h - 1) {
    outRgba[0] = 0; outRgba[1] = 0; outRgba[2] = 0; outRgba[3] = 0;
    return;
  }
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  const fx = sx - x0;
  const fy = sy - y0;

  const i00 = (y0 * w + x0) * 4;
  const i10 = i00 + 4;
  const i01 = i00 + w * 4;
  const i11 = i01 + 4;

  const w00 = (1 - fx) * (1 - fy);
  const w10 = fx * (1 - fy);
  const w01 = (1 - fx) * fy;
  const w11 = fx * fy;

  const a00 = data[i00 + 3] * w00;
  const a10 = data[i10 + 3] * w10;
  const a01 = data[i01 + 3] * w01;
  const a11 = data[i11 + 3] * w11;
  const aSum = a00 + a10 + a01 + a11;

  if (aSum < 1) {
    outRgba[0] = 0; outRgba[1] = 0; outRgba[2] = 0; outRgba[3] = 0;
    return;
  }
  outRgba[0] = Math.round((data[i00] * a00 + data[i10] * a10 + data[i01] * a01 + data[i11] * a11) / aSum);
  outRgba[1] = Math.round((data[i00 + 1] * a00 + data[i10 + 1] * a10 + data[i01 + 1] * a01 + data[i11 + 1] * a11) / aSum);
  outRgba[2] = Math.round((data[i00 + 2] * a00 + data[i10 + 2] * a10 + data[i01 + 2] * a01 + data[i11 + 2] * a11) / aSum);
  outRgba[3] = Math.round(Math.min(255, aSum));
}

// Synthesize an anatomical, natural axial (straight-back or straight-front) walk/jog frame
// from our high-res standing sprite by articulating legs below the hip seam, swinging arms
// naturally at waist level, and adding subtle torso counter-roll and bounce.
function synthesizeAxialWalkFrame(baseSprite, opts) {
  const {
    leftLegScale = 1.0,
    rightLegScale = 1.0,
    leftLegShiftX = 0,
    rightLegShiftX = 0,
    leftLegShiftY = 0,
    rightLegShiftY = 0,
    leftArmScale = 1.0,
    rightArmScale = 1.0,
    leftArmTilt = 0,
    rightArmTilt = 0,
    bodyBobY = 0,
    bodyRollRad = 0,
    hipRatio = 0.56,
    armTopRatio = 0.25,
    armBotRatio = 0.60,
    leftArmU = 0.24,
    rightArmU = 0.76,
  } = opts;

  const pad = 28;
  const nw = baseSprite.w + pad * 2;
  const nh = baseSprite.h + pad * 2;
  const out = new Uint8Array(nw * nh * 4);
  const cx = computeBodyAnchorX(baseSprite);
  const bounds = measureVerticalBounds(baseSprite);
  const hipY = bounds.topY + bounds.spanH * hipRatio;
  const shY = bounds.topY + bounds.spanH * armTopRatio;
  const armBotY = bounds.topY + bounds.spanH * armBotRatio;
  const leftArmX = bounds.spanH * 0 + cx - baseSprite.w * (0.5 - leftArmU);
  const rightArmX = cx + baseSprite.w * (rightArmU - 0.5);

  const cosR = Math.cos(-bodyRollRad);
  const sinR = Math.sin(-bodyRollRad);
  const rgba = [0, 0, 0, 0];

  for (let dy = 0; dy < nh; dy++) {
    for (let dx = 0; dx < nw; dx++) {
      // Map destination to base-sprite coordinates
      const bx = dx - pad;
      const by = dy - pad - bodyBobY;

      let sx = bx;
      let sy = by;

      if (by >= hipY) {
        // Legs region: smooth blend over 12px transition band below waist
        const tLeg = Math.min(1, (by - hipY) / 14);
        const isLeft = bx < cx;
        const sc = 1 + ((isLeft ? leftLegScale : rightLegScale) - 1) * tLeg;
        const shX = (isLeft ? leftLegShiftX : rightLegShiftX) * tLeg;
        const shYLeg = (isLeft ? leftLegShiftY : rightLegShiftY) * tLeg;
        const legPivotX = isLeft ? cx - bounds.spanH * 0.08 : cx + bounds.spanH * 0.08;
        sx = legPivotX + (bx - legPivotX - shX);
        sy = hipY + (by - hipY - shYLeg) / sc;
      } else {
        // Upper body with gentle shoulder counter-roll around hip center
        const rx = bx - cx;
        const ry = by - hipY;
        sx = cx + rx * cosR - ry * sinR;
        sy = hipY + rx * sinR + ry * cosR;

        // Articulated subtle arm swing at waist height
        if (sy >= shY && sy <= armBotY) {
          if (sx < leftArmX) {
            const tArm = Math.min(1, (leftArmX - sx) / 16) * Math.min(1, (sy - shY) / 16);
            const ay = sy - shY;
            const ax = sx - leftArmX;
            const cA = Math.cos(-leftArmTilt * tArm);
            const sA = Math.sin(-leftArmTilt * tArm);
            const scA = 1 + (leftArmScale - 1) * tArm;
            sx = leftArmX + ax * cA - ay * sA;
            sy = shY + (ax * sA + ay * cA) / scA;
          } else if (sx > rightArmX) {
            const tArm = Math.min(1, (sx - rightArmX) / 16) * Math.min(1, (sy - shY) / 16);
            const ay = sy - shY;
            const ax = sx - rightArmX;
            const cA = Math.cos(-rightArmTilt * tArm);
            const sA = Math.sin(-rightArmTilt * tArm);
            const scA = 1 + (rightArmScale - 1) * tArm;
            sx = rightArmX + ax * cA - ay * sA;
            sy = shY + (ax * sA + ay * cA) / scA;
          }
        }
      }

      sampleBilinear(baseSprite, sx, sy, rgba);
      if (rgba[3] > 24) {
        const o = (dy * nw + dx) * 4;
        out[o] = rgba[0];
        out[o + 1] = rgba[1];
        out[o + 2] = rgba[2];
        out[o + 3] = rgba[3];
      }
    }
  }

  return trimTransparent({ w: nw, h: nh, data: out });
}

// Create a subtle organic sway/breathing variant of a sprite (for smooth multi-frame idle or glide)
function createSubtleVariant(baseSprite, scaleX = 1.0, scaleY = 1.0, shearX = 0, shiftY = 0) {
  const pad = 16;
  const nw = baseSprite.w + pad * 2;
  const nh = baseSprite.h + pad * 2;
  const out = new Uint8Array(nw * nh * 4);
  const cx = computeBodyAnchorX(baseSprite);
  const bounds = measureVerticalBounds(baseSprite);
  const pivotY = bounds.botY;
  const rgba = [0, 0, 0, 0];

  for (let dy = 0; dy < nh; dy++) {
    for (let dx = 0; dx < nw; dx++) {
      const bx = dx - pad;
      const by = dy - pad - shiftY;
      const normY = (pivotY - by) / bounds.spanH; // 0 at feet, 1 at head
      const sx = cx + (bx - cx - shearX * normY) / scaleX;
      const sy = pivotY - (pivotY - by) / scaleY;
      sampleBilinear(baseSprite, sx, sy, rgba);
      if (rgba[3] > 24) {
        const o = (dy * nw + dx) * 4;
        out[o] = rgba[0];
        out[o + 1] = rgba[1];
        out[o + 2] = rgba[2];
        out[o + 3] = rgba[3];
      }
    }
  }
  return trimTransparent({ w: nw, h: nh, data: out });
}

// Render a sprite cleanly into a 192x192 cell with supersampled area-averaged downsampling,
// normalized to targetHeight px tall, anchored at footY (default 184), centered on body anchor X.
function fitIntoCell(sprite, { targetHeight = 162, footY = 184, offsetX = 0, offsetY = 0 } = {}) {
  const cell = new Uint8Array(CELL * CELL * 4);
  const bounds = measureVerticalBounds(sprite);
  const anchorX = computeBodyAnchorX(sprite);

  // Compute uniform scale to hit exact canonical height (cap width so wide jumps/falls fit cleanly inside 192px)
  let scale = targetHeight / bounds.spanH;
  const maxWidth = CELL - 12;
  if (sprite.w * scale > maxWidth) {
    scale = maxWidth / sprite.w;
  }
  const maxHeight = CELL - 8;
  if (bounds.spanH * scale > maxHeight) {
    scale = maxHeight / bounds.spanH;
  }

  const dstCenterX = CELL * 0.5 + offsetX;
  const dstFootY = footY + offsetY;
  const rgba = [0, 0, 0, 0];

  // 2x2 supersampled box filter for razor-sharp anti-aliased lineart
  const subOffsets = [-0.25, 0.25];
  for (let cy = 0; cy < CELL; cy++) {
    for (let cx = 0; cx < CELL; cx++) {
      let rAcc = 0, gAcc = 0, bAcc = 0, aAcc = 0;
      for (let syi = 0; syi < 2; syi++) {
        for (let sxi = 0; sxi < 2; sxi++) {
          const px = cx + 0.5 + subOffsets[sxi];
          const py = cy + 0.5 + subOffsets[syi];
          const srcX = anchorX + (px - dstCenterX) / scale;
          const srcY = bounds.botY - (dstFootY - py) / scale;
          sampleBilinear(sprite, srcX, srcY, rgba);
          if (rgba[3] > 0) {
            rAcc += rgba[0] * rgba[3];
            gAcc += rgba[1] * rgba[3];
            bAcc += rgba[2] * rgba[3];
            aAcc += rgba[3];
          }
        }
      }
      const avgA = aAcc / 4;
      if (avgA > 32) {
        const o = (cy * CELL + cx) * 4;
        cell[o] = Math.round(rAcc / aAcc);
        cell[o + 1] = Math.round(gAcc / aAcc);
        cell[o + 2] = Math.round(bAcc / aAcc);
        // Keep crisp alpha so Three.js alphaTest: 0.42 renders super clean outlines
        cell[o + 3] = Math.min(255, Math.round(avgA));
      }
    }
  }
  return cell;
}

function packAtlas(cells, cols, rows) {
  const w = cols * CELL;
  const h = rows * CELL;
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < cells.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const cell = cells[i];
    if (!cell) continue;
    for (let y = 0; y < CELL; y++) {
      const dstOff = ((row * CELL + y) * w + col * CELL) * 4;
      const srcOff = y * CELL * 4;
      data.set(cell.subarray(srcOff, srcOff + CELL * 4), dstOff);
    }
  }
  return { w, h, data };
}

function makeGridFrames(cols, rows) {
  const frames = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      frames.push({ x: c * CELL, y: r * CELL, w: CELL, h: CELL });
    }
  }
  return frames;
}

console.log('Loading and chroma-keying 6 natural-pose sprite sheets...');
const extracted = {};
for (const [key, fname] of Object.entries(SHEETS)) {
  const fullPath = path.join(IMG_DIR, fname);
  const raw = loadRawRGBA(fullPath);
  const keyed = keySheet(raw);
  extracted[key] = extract2x4Cells(keyed);
  console.log(`  ✓ ${key}: 8 poses extracted`);
}

// Clean up stray horizontal grey bars on overhead glider poses
const glideBackClean = stripDrawnGliderBar(extracted.back[7]);
const glideFrontClean = stripDrawnGliderBar(extracted.front[7]);
const glideSideClean = extracted.side[7]; // already spotless!

// Synthesize ultra-natural 4-frame straight-back walk/jog cycle from straight-back standing poses!
// Arms swing naturally down at waist level (opposite to legs), alternating knee bend & heel lift!
const backIdleA = extracted.back[4];
const backIdleB = extracted.back[5];
const runBackFrames = [
  // Frame 0: Right foot forward contact, left leg trailing/lifted behind, left arm forward, right arm back
  synthesizeAxialWalkFrame(backIdleA, {
    leftLegScale: 0.77,
    rightLegScale: 1.03,
    leftLegShiftX: 6,
    rightLegShiftX: -3,
    leftLegShiftY: -5,
    rightLegShiftY: 3,
    leftArmScale: 0.84,
    rightArmScale: 1.06,
    leftArmTilt: 0.14,
    rightArmTilt: -0.15,
    bodyBobY: 5,
    bodyRollRad: -0.042,
  }),
  // Frame 1: Passing over right leg, subtle rise, left leg passing close, arms near hips
  synthesizeAxialWalkFrame(backIdleB, {
    leftLegScale: 0.88,
    rightLegScale: 1.04,
    leftLegShiftX: 3,
    rightLegShiftX: 0,
    leftLegShiftY: -6,
    rightLegShiftY: 0,
    leftArmScale: 0.97,
    rightArmScale: 0.98,
    leftArmTilt: 0.02,
    rightArmTilt: -0.02,
    bodyBobY: -5,
    bodyRollRad: -0.012,
  }),
  // Frame 2: Left foot forward contact, right leg trailing/lifted behind, right arm forward, left arm back
  synthesizeAxialWalkFrame(backIdleB, {
    leftLegScale: 1.03,
    rightLegScale: 0.77,
    leftLegShiftX: 3,
    rightLegShiftX: -6,
    leftLegShiftY: 3,
    rightLegShiftY: -5,
    leftArmScale: 1.06,
    rightArmScale: 0.84,
    leftArmTilt: -0.15,
    rightArmTilt: 0.14,
    bodyBobY: 5,
    bodyRollRad: 0.042,
  }),
  // Frame 3: Passing over left leg, subtle rise, right leg passing close, arms near hips
  synthesizeAxialWalkFrame(backIdleA, {
    leftLegScale: 1.04,
    rightLegScale: 0.88,
    leftLegShiftX: 0,
    rightLegShiftX: -3,
    leftLegShiftY: 0,
    rightLegShiftY: -6,
    leftArmScale: 0.98,
    rightArmScale: 0.97,
    leftArmTilt: -0.02,
    rightArmTilt: 0.02,
    bodyBobY: -5,
    bodyRollRad: 0.012,
  }),
];

// Synthesize ultra-natural 4-frame front walk/jog cycle from straight/contrapposto front standing poses!
const frontIdleA = extracted.front[4];
const frontIdleB = extracted.front[5];
const runFrontFrames = [
  synthesizeAxialWalkFrame(frontIdleA, {
    leftLegScale: 0.80,
    rightLegScale: 1.05,
    leftLegShiftX: 5,
    rightLegShiftX: -3,
    leftLegShiftY: -5,
    rightLegShiftY: 4,
    leftArmScale: 1.06,
    rightArmScale: 0.85,
    leftArmTilt: -0.13,
    rightArmTilt: 0.12,
    bodyBobY: 5,
    bodyRollRad: 0.038,
  }),
  synthesizeAxialWalkFrame(frontIdleB, {
    leftLegScale: 0.90,
    rightLegScale: 1.03,
    leftLegShiftX: 2,
    rightLegShiftX: 0,
    leftLegShiftY: -5,
    rightLegShiftY: 0,
    leftArmScale: 0.98,
    rightArmScale: 0.98,
    leftArmTilt: -0.02,
    rightArmTilt: 0.02,
    bodyBobY: -5,
    bodyRollRad: 0.010,
  }),
  synthesizeAxialWalkFrame(frontIdleB, {
    leftLegScale: 1.05,
    rightLegScale: 0.80,
    leftLegShiftX: 3,
    rightLegShiftX: -5,
    leftLegShiftY: 4,
    rightLegShiftY: -5,
    leftArmScale: 0.85,
    rightArmScale: 1.06,
    leftArmTilt: 0.12,
    rightArmTilt: -0.13,
    bodyBobY: 5,
    bodyRollRad: -0.038,
  }),
  synthesizeAxialWalkFrame(frontIdleA, {
    leftLegScale: 1.03,
    rightLegScale: 0.90,
    leftLegShiftX: 0,
    rightLegShiftX: -2,
    leftLegShiftY: 0,
    rightLegShiftY: -5,
    leftArmScale: 0.98,
    rightArmScale: 0.98,
    leftArmTilt: 0.02,
    rightArmTilt: -0.02,
    bodyBobY: -5,
    bodyRollRad: -0.010,
  }),
];

// Grounded relaxed 3/4 back-right idle derived from diag_back passing pose with rear foot softly lowered to ground
const diagBackBase = synthesizeAxialWalkFrame(extracted.diag_back[1], {
  leftLegScale: 1.08,
  rightLegScale: 1.0,
  leftLegShiftX: 4,
  leftLegShiftY: 6,
});
const diagBackIdleA = createSubtleVariant(diagBackBase, 1.0, 1.0, 0, 0);
const diagBackIdleB = createSubtleVariant(diagBackBase, 0.992, 1.012, 2.5, -1);

// Standard standing height in 192x192 cell
const H_STAND = 160;
const H_RUN = 162;
const H_CROUCH = 144;
const H_JUMP = 164;
const H_GLIDE = 178; // arms stretched overhead, so total height is taller while torso matches H_STAND!

// ---------------------------------------------------------------------------
// 1. Build assets/sprites/hd/side.png (8x4 = 32 cells) & side.json
// ---------------------------------------------------------------------------
const sideIdleA = extracted.side[4];
const sideIdleB = extracted.side[5];
const sideIdleMid1 = createSubtleVariant(sideIdleA, 0.996, 1.008, 1.2, 0);
const sideIdleMid2 = createSubtleVariant(sideIdleB, 0.994, 1.012, -1.0, 0);

const sideJumpA = extracted.side[6];
const sideJumpB = createSubtleVariant(sideJumpA, 0.98, 1.02, 2.0, -2);
const sideGlideA = glideSideClean;
const sideGlideB = createSubtleVariant(glideSideClean, 1.0, 1.0, 3.5, -1);
const sideGlideC = createSubtleVariant(glideSideClean, 1.0, 1.0, -2.5, 1);

const sideCells = new Array(32).fill(null);

// 0..3: idle_side
sideCells[0] = fitIntoCell(sideIdleA, { targetHeight: H_STAND });
sideCells[1] = fitIntoCell(sideIdleMid1, { targetHeight: H_STAND });
sideCells[2] = fitIntoCell(sideIdleB, { targetHeight: H_STAND });
sideCells[3] = fitIntoCell(sideIdleMid2, { targetHeight: H_STAND });

// 4..5: land_side (grounded cushioned knee-flex absorption + gentle rising recovery / inspect)
const sideLandCushion = createSubtleVariant(extracted.side_actions[7], 1.04, 0.90, 4.5, 0);
sideCells[4] = fitIntoCell(sideLandCushion, { targetHeight: H_CROUCH, footY: 184 });
sideCells[5] = fitIntoCell(extracted.side_actions[7], { targetHeight: 154, footY: 184 });

// 6..7: dash_side (energetic sprint contact poses)
sideCells[6] = fitIntoCell(extracted.side_actions[0], { targetHeight: H_RUN });
sideCells[7] = fitIntoCell(extracted.side_actions[2], { targetHeight: H_RUN });

// 8..11: run_side (natural relaxed side walk/jog)
sideCells[8] = fitIntoCell(extracted.side[0], { targetHeight: H_RUN, footY: 184 });
sideCells[9] = fitIntoCell(extracted.side[1], { targetHeight: H_RUN, footY: 181 });
sideCells[10] = fitIntoCell(extracted.side[2], { targetHeight: H_RUN, footY: 184 });
sideCells[11] = fitIntoCell(extracted.side[3], { targetHeight: H_RUN, footY: 181 });

// 12..15: glide_side (dedicated two-handed overhead paraglider hang!)
sideCells[12] = fitIntoCell(sideGlideA, { targetHeight: H_GLIDE, footY: 184 });
sideCells[13] = fitIntoCell(sideGlideB, { targetHeight: H_GLIDE, footY: 183 });
sideCells[14] = fitIntoCell(sideGlideA, { targetHeight: H_GLIDE, footY: 184 });
sideCells[15] = fitIntoCell(sideGlideC, { targetHeight: H_GLIDE, footY: 185 });

// 16..19: run_reach_side (natural athletic sprint)
sideCells[16] = fitIntoCell(extracted.side_actions[0], { targetHeight: H_RUN, footY: 184 });
sideCells[17] = fitIntoCell(extracted.side_actions[1], { targetHeight: H_RUN, footY: 180 });
sideCells[18] = fitIntoCell(extracted.side_actions[2], { targetHeight: H_RUN, footY: 184 });
sideCells[19] = fitIntoCell(extracted.side_actions[3], { targetHeight: H_RUN, footY: 180 });

// 20..21: double_jump_side
sideCells[20] = fitIntoCell(sideJumpA, { targetHeight: H_JUMP, footY: 178 });
sideCells[21] = fitIntoCell(sideJumpB, { targetHeight: H_JUMP, footY: 176 });

// 22..23: spring_launch_side
sideCells[22] = fitIntoCell(sideJumpB, { targetHeight: H_JUMP, footY: 174 });
sideCells[23] = fitIntoCell(sideGlideA, { targetHeight: H_GLIDE, footY: 182 });

// 24..27: jump_side (natural athletic leap — NO ground crouch!)
sideCells[24] = fitIntoCell(sideJumpA, { targetHeight: H_JUMP, footY: 180 });
sideCells[25] = fitIntoCell(sideJumpB, { targetHeight: H_JUMP, footY: 176 });
sideCells[26] = fitIntoCell(sideJumpA, { targetHeight: H_JUMP, footY: 178 });
sideCells[27] = fitIntoCell(extracted.side_actions[4], { targetHeight: 158, footY: 180 });

// 28..31: fall_side (composed balanced descent)
sideCells[28] = fitIntoCell(extracted.side_actions[4], { targetHeight: 158, footY: 180 });
sideCells[29] = fitIntoCell(extracted.side_actions[5], { targetHeight: 158, footY: 179 });
sideCells[30] = fitIntoCell(extracted.side_actions[4], { targetHeight: 158, footY: 180 });
sideCells[31] = fitIntoCell(extracted.side_actions[5], { targetHeight: 158, footY: 181 });

const sideAtlas = packAtlas(sideCells, 8, 4);
saveRawRGBA(path.join(OUT_DIR, 'side.png'), sideAtlas.w, sideAtlas.h, sideAtlas.data);

const sideMeta = {
  image: 'side.png',
  style: 'ghibli_hd',
  cell: [CELL, CELL],
  displaySize: 106,
  anchor: [0.5, 1.0],
  frames: makeGridFrames(8, 4),
  clips: {
    idle_side: { frames: [0, 1, 2, 3, 2, 1], fps: 3.2, loop: true, flipForLeft: true },
    land_side: { frames: [4, 5], fps: 7.0, loop: false, flipForLeft: true },
    inspect_side: { frames: [5], fps: 4.0, loop: true, flipForLeft: true },
    dash_side: { frames: [6, 7], fps: 8.5, loop: true, flipForLeft: true },
    run_side: { frames: [8, 9, 10, 11], fps: 6.4, loop: true, flipForLeft: true },
    glide_side: { frames: [12, 13, 14, 15], fps: 3.6, loop: true, flipForLeft: true },
    run_reach_side: { frames: [16, 17, 18, 19], fps: 7.8, loop: true, flipForLeft: true },
    double_jump_side: { frames: [20, 21], fps: 6.5, loop: false, flipForLeft: true },
    spring_launch_side: { frames: [22, 23], fps: 5.5, loop: false, flipForLeft: true },
    jump_side: { frames: [24, 25, 26], fps: 6.8, loop: false, flipForLeft: true },
    fall_side: { frames: [28, 29, 30, 31], fps: 4.8, loop: true, flipForLeft: true },
  },
};
fs.writeFileSync(path.join(OUT_DIR, 'side.json'), JSON.stringify(sideMeta, null, 2) + '\n');
console.log('✓ Wrote assets/sprites/hd/side.png & side.json');

// ---------------------------------------------------------------------------
// 2. Build assets/sprites/hd/hero_dirs.png (8x5 = 40 cells) & hero_dirs.json
// ---------------------------------------------------------------------------
const dirsCells = new Array(40).fill(null);

// 0..3: idle_front
dirsCells[0] = fitIntoCell(frontIdleA, { targetHeight: H_STAND });
dirsCells[1] = fitIntoCell(createSubtleVariant(frontIdleA, 0.995, 1.009, 1.0, 0), { targetHeight: H_STAND });
dirsCells[2] = fitIntoCell(frontIdleB, { targetHeight: H_STAND });
dirsCells[3] = fitIntoCell(createSubtleVariant(frontIdleB, 0.995, 1.011, -1.0, 0), { targetHeight: H_STAND });

// 4..7: idle_back (TRUE straight-back relaxed stance!)
dirsCells[4] = fitIntoCell(backIdleA, { targetHeight: H_STAND });
dirsCells[5] = fitIntoCell(createSubtleVariant(backIdleA, 0.996, 1.008, 1.0, 0), { targetHeight: H_STAND });
dirsCells[6] = fitIntoCell(backIdleB, { targetHeight: H_STAND });
dirsCells[7] = fitIntoCell(createSubtleVariant(backIdleB, 0.994, 1.011, -1.0, 0), { targetHeight: H_STAND });

// 8..11: idle_diag_front (relaxed 3/4 front-right!)
const dfIdleA = extracted.diag_front[4];
const dfIdleB = extracted.diag_front[5];
dirsCells[8] = fitIntoCell(dfIdleA, { targetHeight: H_STAND });
dirsCells[9] = fitIntoCell(createSubtleVariant(dfIdleA, 0.995, 1.009, 1.0, 0), { targetHeight: H_STAND });
dirsCells[10] = fitIntoCell(dfIdleB, { targetHeight: H_STAND });
dirsCells[11] = fitIntoCell(createSubtleVariant(dfIdleB, 0.995, 1.011, -1.0, 0), { targetHeight: H_STAND });

// 12..15: run_diag_front (4-frame alternating 3/4 front-right!)
dirsCells[12] = fitIntoCell(extracted.diag_front[0], { targetHeight: H_RUN, footY: 184 });
dirsCells[13] = fitIntoCell(extracted.diag_front[1], { targetHeight: H_RUN, footY: 181 });
dirsCells[14] = fitIntoCell(extracted.diag_front[2], { targetHeight: H_RUN, footY: 184 });
dirsCells[15] = fitIntoCell(extracted.diag_front[3], { targetHeight: H_RUN, footY: 181 });

// 16..19: idle_diag_back (relaxed 3/4 back-right!)
dirsCells[16] = fitIntoCell(diagBackIdleA, { targetHeight: H_STAND });
dirsCells[17] = fitIntoCell(diagBackIdleB, { targetHeight: H_STAND });
dirsCells[18] = fitIntoCell(createSubtleVariant(diagBackIdleB, 0.995, 1.008, -1.2, 0), { targetHeight: H_STAND });
dirsCells[19] = fitIntoCell(diagBackIdleA, { targetHeight: H_STAND });

// 20..23: run_diag_back (4-frame alternating 3/4 back-right!)
dirsCells[20] = fitIntoCell(extracted.diag_back[0], { targetHeight: H_RUN, footY: 184 });
dirsCells[21] = fitIntoCell(extracted.diag_back[1], { targetHeight: H_RUN, footY: 181 });
dirsCells[22] = fitIntoCell(extracted.diag_back[2], { targetHeight: H_RUN, footY: 184 });
dirsCells[23] = fitIntoCell(extracted.diag_back[3], { targetHeight: H_RUN, footY: 181 });

// 24..27: front airborne & landing actions (jump, fall, land, glide!)
dirsCells[24] = fitIntoCell(extracted.front[6], { targetHeight: H_JUMP, footY: 178 });
dirsCells[25] = fitIntoCell(extracted.diag_front[6], { targetHeight: 160, footY: 180 });
dirsCells[26] = fitIntoCell(extracted.diag_front[7], { targetHeight: 148, footY: 184 });
dirsCells[27] = fitIntoCell(glideFrontClean, { targetHeight: H_GLIDE, footY: 184 });

// 28..31: back airborne & landing actions (jump, fall, land, glide!)
dirsCells[28] = fitIntoCell(extracted.back[6], { targetHeight: H_JUMP, footY: 178 });
dirsCells[29] = fitIntoCell(extracted.diag_back[6], { targetHeight: 160, footY: 180 });
dirsCells[30] = fitIntoCell(extracted.diag_back[7], { targetHeight: 148, footY: 184 });
dirsCells[31] = fitIntoCell(glideBackClean, { targetHeight: H_GLIDE, footY: 184 });

// 32..35: run_front (4-frame natural front walk/jog!)
dirsCells[32] = fitIntoCell(runFrontFrames[0], { targetHeight: H_RUN, footY: 184 });
dirsCells[33] = fitIntoCell(runFrontFrames[1], { targetHeight: H_RUN, footY: 181 });
dirsCells[34] = fitIntoCell(runFrontFrames[2], { targetHeight: H_RUN, footY: 184 });
dirsCells[35] = fitIntoCell(runFrontFrames[3], { targetHeight: H_RUN, footY: 181 });

// 36..39: run_back (4-frame natural straight-back walk/jog — arms swinging down at waist!)
dirsCells[36] = fitIntoCell(runBackFrames[0], { targetHeight: H_RUN, footY: 184 });
dirsCells[37] = fitIntoCell(runBackFrames[1], { targetHeight: H_RUN, footY: 181 });
dirsCells[38] = fitIntoCell(runBackFrames[2], { targetHeight: H_RUN, footY: 184 });
dirsCells[39] = fitIntoCell(runBackFrames[3], { targetHeight: H_RUN, footY: 181 });

const dirsAtlas = packAtlas(dirsCells, 8, 5);
saveRawRGBA(path.join(OUT_DIR, 'hero_dirs.png'), dirsAtlas.w, dirsAtlas.h, dirsAtlas.data);

const dirsMeta = {
  image: 'hero_dirs.png',
  style: 'ghibli_hd',
  cell: [CELL, CELL],
  displaySize: 106,
  anchor: [0.5, 1.0],
  frames: makeGridFrames(8, 5),
  clips: {
    idle_front: { frames: [0, 1, 2, 3, 2, 1], fps: 3.2, loop: true, flipForLeft: false },
    idle_back: { frames: [4, 5, 6, 7, 6, 5], fps: 3.2, loop: true, flipForLeft: false },
    run_front: { frames: [32, 33, 34, 35], fps: 6.4, loop: true, flipForLeft: false },
    run_back: { frames: [36, 37, 38, 39], fps: 6.4, loop: true, flipForLeft: false },
    idle_diag_front: { frames: [8, 9, 10, 11, 10, 9], fps: 3.2, loop: true, flipForLeft: true },
    run_diag_front: { frames: [12, 13, 14, 15], fps: 6.6, loop: true, flipForLeft: true },
    idle_diag_back: { frames: [16, 17, 18, 19, 18, 17], fps: 3.2, loop: true, flipForLeft: true },
    run_diag_back: { frames: [20, 21, 22, 23], fps: 6.6, loop: true, flipForLeft: true },
    jump_front: { frames: [24], fps: 6.0, loop: false, flipForLeft: false },
    fall_front: { frames: [25], fps: 5.0, loop: true, flipForLeft: false },
    land_front: { frames: [26], fps: 7.0, loop: false, flipForLeft: false },
    glide_front: { frames: [27], fps: 4.0, loop: true, flipForLeft: false },
    dash_front: { frames: [32, 34], fps: 9.0, loop: true, flipForLeft: false },
    jump_back: { frames: [28], fps: 6.0, loop: false, flipForLeft: false },
    fall_back: { frames: [29], fps: 5.0, loop: true, flipForLeft: false },
    land_back: { frames: [30], fps: 7.0, loop: false, flipForLeft: false },
    glide_back: { frames: [31], fps: 4.0, loop: true, flipForLeft: false },
    dash_back: { frames: [36, 38], fps: 9.0, loop: true, flipForLeft: false },
  },
};
fs.writeFileSync(path.join(OUT_DIR, 'hero_dirs.json'), JSON.stringify(dirsMeta, null, 2) + '\n');
console.log('✓ Wrote assets/sprites/hd/hero_dirs.png & hero_dirs.json');
