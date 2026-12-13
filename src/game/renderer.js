// High-Res Painted / Illustrated 2D Canvas Renderer (Studio Ghibli / Ori / GRIS aesthetic).
// Uses pre-baked offscreen radial glow sprites for silky 60fps performance, seamless crossfading
// across 6 bespoke hand-painted panoramas, monumental animated chapter landmarks, lush painted
// stone/wood/marble/crystal platforms with trailing ivy, carved mirror pools, and dynamic weather.

import { ZONES, ZONE_WIDTH, CHASMS, PALETTE, groundYAt, isChasmAt } from './level.js';
import { hexToRgb, rgbToCss } from '../gfx/cartoon_palette.js';
import {
  createHeroSpriteBank,
  drawHeroSprite,
  createPropSpriteBank,
  drawPropSprite,
} from '../gfx/sprite_sheet.js';
import {
  CHAPTER_BACKDROPS,
  computeBackdropBlend,
  computeParallaxCoverRect,
  buildPromenadeDecor,
} from './backdrop_math.js';

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function mixColor(hexA, hexB, t) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  return rgbToCss([
    lerp(a[0], b[0], t),
    lerp(a[1], b[1], t),
    lerp(a[2], b[2], t),
  ]);
}

function sampleZonePalette(centerX) {
  const f = Math.max(0, Math.min(ZONES.length - 1, (centerX - ZONE_WIDTH * 0.5) / ZONE_WIDTH));
  const i0 = Math.floor(f);
  const i1 = Math.min(ZONES.length - 1, i0 + 1);
  const t = f - i0;
  const s = t * t * (3 - 2 * t);
  const a = ZONES[i0];
  const b = ZONES[i1];
  return {
    skyTop: mixColor(a.skyTop, b.skyTop, s),
    skyBot: mixColor(a.skyBot, b.skyBot, s),
    hillFar: mixColor(a.hillFar, b.hillFar, s),
    hillNear: mixColor(a.hillNear, b.hillNear, s),
    ground: mixColor(a.ground, b.ground, s),
    groundTop: mixColor(a.groundTop, b.groundTop, s),
    groundMid: mixColor(a.groundMid, b.groundMid, s),
    accent: mixColor(a.accent, b.accent, s),
    sunColor: mixColor(a.sunColor, b.sunColor, s),
    darkFactor: lerp(a.dark ? 1 : 0, b.dark ? 1 : 0, s),
    zone0: i0,
    zone1: i1,
    blendT: s,
  };
}

// Pre-bake reusable soft radial glow sprites ONCE (eliminates 40+ per-frame gradient allocations!)
function bakeGlowSprite(innerRgba, midRgba) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, innerRgba);
  grad.addColorStop(0.45, midRgba);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}

function createBackdropBank() {
  const cache = new Map();
  return CHAPTER_BACKDROPS.map((meta) => {
    const entry = { meta, img: null, ready: false };
    let shared = cache.get(meta.src);
    if (!shared) {
      shared = { img: new Image(), ready: false, listeners: [] };
      shared.img.referrerPolicy = 'no-referrer';
      shared.img.onload = () => {
        shared.ready = true;
        for (const fn of shared.listeners) fn(shared.img);
      };
      shared.img.src = meta.src;
      cache.set(meta.src, shared);
    }
    if (shared.ready) {
      entry.img = shared.img;
      entry.ready = true;
    } else {
      shared.listeners.push((img) => {
        entry.img = img;
        entry.ready = true;
      });
    }
    return entry;
  });
}

function createAmbientMotes(count = 44) {
  const items = [];
  for (let i = 0; i < count; i++) {
    items.push({
      x: (i * 113) % 1600,
      y: (i * 71) % 760,
      phase: i * 0.97,
      speedX: 18 + (i % 6) * 9,
      speedY: 16 + (i % 5) * 11,
      size: 2.5 + (i % 4) * 1.3,
    });
  }
  return items;
}

export function createMinimalRenderer(canvas, isSoftware = false) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const heroSprites = createHeroSpriteBank();
  const propSprites = createPropSpriteBank();
  const backdrops = createBackdropBank();
  const ambientMotes = createAmbientMotes(isSoftware ? 24 : 46);
  const glows = {
    warm: bakeGlowSprite('rgba(255, 228, 158, 0.85)', 'rgba(247, 160, 102, 0.28)'),
    cyan: bakeGlowSprite('rgba(130, 250, 240, 0.85)', 'rgba(66, 206, 198, 0.28)'),
    crimson: bakeGlowSprite('rgba(255, 130, 104, 0.82)', 'rgba(208, 66, 62, 0.26)'),
    violet: bakeGlowSprite('rgba(196, 174, 255, 0.72)', 'rgba(134, 104, 240, 0.22)'),
    cloud: bakeGlowSprite('rgba(255, 242, 218, 0.82)', 'rgba(247, 198, 174, 0.34)'),
  };

  let decorCache = null;
  let width = 1280;
  let height = 720;
  let dpr = 1;

  function resize() {
    dpr = isSoftware ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) {
      ctx.imageSmoothingQuality = isSoftware ? 'medium' : 'high';
    }
  }
  resize();

  function blitGlow(kind, x, y, radius, alpha = 1) {
    const sprite = glows[kind] || glows.warm;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  function zoneWeight(blend, targetIdx) {
    if (blend.index0 === targetIdx) return blend.weight0;
    if (blend.index1 === targetIdx) return blend.weight1;
    return 0;
  }

  // === LAYER 1 & 2: Painted Panoramas + Monumental Animated Chapter Landmarks ===
  function drawBackdropsAndLandmarks(camX, groundScreenY, pal, time) {
    const skyGrad = ctx.createLinearGradient(0, 0, 0, groundScreenY + 40);
    skyGrad.addColorStop(0, pal.skyTop);
    skyGrad.addColorStop(1, pal.skyBot);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, height);

    const blend = computeBackdropBlend(camX + width * 0.5);
    const layers = [
      { idx: blend.index0, alpha: blend.weight0 },
      { idx: blend.index1, alpha: blend.weight1 },
    ];

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    for (const layer of layers) {
      if (layer.alpha <= 0.01) continue;
      const entry = backdrops[layer.idx];
      if (!entry?.ready || !entry.img) continue;
      const rect = computeParallaxCoverRect(
        width,
        groundScreenY + 48,
        entry.img.naturalWidth || 1376,
        entry.img.naturalHeight || 768,
        camX,
        0.16,
      );
      ctx.globalAlpha = layer.alpha;
      ctx.drawImage(entry.img, rect.x, rect.y, rect.w, rect.h);
      if (entry.meta.tint) {
        ctx.fillStyle = entry.meta.tint;
        ctx.fillRect(0, 0, width, groundScreenY + 48);
      }
    }
    ctx.restore();

    // Chapter I (Blossom) & V (Cloudsea): Volumetric sunlit diagonal God Rays
    const sunbeamW = Math.max(zoneWeight(blend, 0), zoneWeight(blend, 4) * 1.15);
    if (sunbeamW > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = sunbeamW * 0.14;
      ctx.fillStyle = '#fff5d8';
      for (let i = 0; i < 4; i++) {
        const sx = (((i * 390 + Math.sin(time * 0.25 + i) * 30 - camX * 0.06) % (width + 400)) + (width + 400)) % (width + 400) - 140;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + 115 + (i % 2) * 38, 0);
        ctx.lineTo(sx - 95, groundScreenY);
        ctx.lineTo(sx - 230, groundScreenY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Chapter III (Windmill Cliffs): Painted Emerald Ridge + Giant Rotating Canvas Windmills
    const millW = zoneWeight(blend, 2);
    if (millW > 0.05) {
      ctx.save();
      ctx.globalAlpha = millW;
      ctx.fillStyle = '#6da18b';
      ctx.beginPath();
      ctx.moveTo(0, groundScreenY + 20);
      for (let sx = 0; sx <= width + 80; sx += 80) {
        const wx = sx + camX * 0.22;
        const hy = groundScreenY - 95 - Math.sin(wx * 0.0024) * 46 - Math.cos(wx * 0.0052) * 18;
        ctx.lineTo(sx, hy);
      }
      ctx.lineTo(width, groundScreenY + 20);
      ctx.closePath();
      ctx.fill();

      const mills = [
        { wx: 4480, scale: 1.05, speed: 0.58 },
        { wx: 5120, scale: 0.85, speed: 0.45 },
        { wx: 5660, scale: 1.15, speed: 0.65 },
      ];
      for (const m of mills) {
        const mx = (m.wx - camX) * 0.42 + width * 0.34;
        if (mx < -220 || mx > width + 220) continue;
        const baseY = groundScreenY - 46;
        const h = 155 * m.scale;
        const w = 44 * m.scale;
        ctx.fillStyle = '#ece5d5';
        ctx.strokeStyle = '#384b46';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(mx - w * 0.55, baseY);
        ctx.lineTo(mx - w * 0.34, baseY - h);
        ctx.lineTo(mx + w * 0.34, baseY - h);
        ctx.lineTo(mx + w * 0.55, baseY);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#c85b4c';
        ctx.beginPath();
        ctx.moveTo(mx - w * 0.46, baseY - h + 2);
        ctx.lineTo(mx, baseY - h - 34 * m.scale);
        ctx.lineTo(mx + w * 0.46, baseY - h + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        const hubY = baseY - h + 14 * m.scale;
        ctx.save();
        ctx.translate(mx, hubY);
        ctx.rotate(time * m.speed + m.wx * 0.01);
        const sailLen = 94 * m.scale;
        for (let b = 0; b < 4; b++) {
          ctx.rotate(Math.PI * 0.5);
          ctx.strokeStyle = '#4a3d35';
          ctx.lineWidth = 3.5 * m.scale;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(0, -sailLen);
          ctx.stroke();
          ctx.fillStyle = 'rgba(249, 244, 232, 0.92)';
          ctx.strokeStyle = '#4c615b';
          ctx.lineWidth = 1.4;
          ctx.fillRect(3 * m.scale, -sailLen + 6, 18 * m.scale, sailLen * 0.72);
          ctx.strokeRect(3 * m.scale, -sailLen + 6, 18 * m.scale, sailLen * 0.72);
        }
        ctx.fillStyle = '#c84642';
        ctx.beginPath();
        ctx.arc(0, 0, 7 * m.scale, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }

    // Chapter IV (Rainy Lantern Market): Warm Glowing Overhead Lantern Strings
    const rainW = zoneWeight(blend, 3);
    if (rainW > 0.05) {
      ctx.save();
      ctx.globalAlpha = rainW;
      const spanW = 420;
      const startI = Math.floor((camX * 0.45) / spanW) - 1;
      for (let i = startI; i <= startI + Math.ceil(width / spanW) + 1; i++) {
        const x0 = i * spanW - camX * 0.45;
        const x1 = x0 + spanW;
        const yTop = 104 + ((i * 37) % 3) * 26;
        ctx.strokeStyle = 'rgba(20, 26, 44, 0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x0, yTop);
        ctx.quadraticCurveTo((x0 + x1) * 0.5, yTop + 44, x1, yTop);
        ctx.stroke();
        for (let k = 1; k <= 4; k++) {
          const t = k / 5;
          const lx = lerp(x0, x1, t);
          const sag = 4 * t * (1 - t) * 44;
          const ly = yTop + sag + 8;
          const sway = Math.sin(time * 2.2 + i + k) * 2.5;
          blitGlow('warm', lx + sway, ly, 24, 0.62 * rainW);
          ctx.fillStyle = k % 2 === 0 ? '#e35c44' : '#f7a660';
          ctx.beginPath();
          ctx.ellipse(lx + sway, ly, 5.5, 7.5, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // Chapter V (Cloudsea Skybridge): Rolling Painted Golden-Rose Cloudbank Beneath Horizon
    const cloudW = zoneWeight(blend, 4);
    if (cloudW > 0.05) {
      for (let i = -1; i < Math.ceil(width / 220) + 2; i++) {
        const cx = i * 220 - ((camX * 0.24 + time * 14) % 220);
        const cy = groundScreenY + 18 + Math.sin(i * 1.4 + time * 0.6) * 14;
        blitGlow('cloud', cx, cy, 130, 0.72 * cloudW);
      }
    }

    // Chapter VI (Bioluminescent Grotto): Radiant Ori-Style Turquoise Ceiling Light Shafts
    const grottoW = zoneWeight(blend, 5);
    if (grottoW > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = grottoW * 0.18;
      ctx.fillStyle = '#6cf2e4';
      for (let i = 0; i < 4; i++) {
        const sx = (((i * 380 - camX * 0.14) % (width + 360)) + (width + 360)) % (width + 360) - 100;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx + 84, 0);
        ctx.lineTo(sx - 40, groundScreenY);
        ctx.lineTo(sx - 160, groundScreenY);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Chapter VII (Crimson Torii Summit): Blazing Setting Sun + Colossal Silhouetted Torii Gates
    const crimsonW = zoneWeight(blend, 6);
    if (crimsonW > 0.05) {
      ctx.save();
      ctx.globalAlpha = crimsonW;
      const sunX = width * 0.56 - (camX - 12000) * 0.04;
      const sunY = groundScreenY - 175;
      blitGlow('warm', sunX, sunY, 220, 0.85 * crimsonW);
      ctx.fillStyle = '#ffe5ad';
      ctx.beginPath();
      ctx.arc(sunX, sunY, 70, 0, Math.PI * 2);
      ctx.fill();

      for (const tx of [12520, 13180, 13720]) {
        const sx = (tx - camX) * 0.52 + width * 0.25;
        if (sx < -240 || sx > width + 240) continue;
        const baseY = groundScreenY + 12;
        const h = 235;
        ctx.fillStyle = '#6c1f2c';
        ctx.fillRect(sx - 74, baseY - h, 18, h);
        ctx.fillRect(sx + 56, baseY - h, 18, h);
        ctx.fillRect(sx - 96, baseY - h + 32, 192, 14);
        ctx.fillStyle = '#8f2533';
        ctx.beginPath();
        ctx.moveTo(sx - 122, baseY - h - 10);
        ctx.quadraticCurveTo(sx, baseY - h + 14, sx + 122, baseY - h - 10);
        ctx.lineTo(sx + 114, baseY - h + 12);
        ctx.quadraticCurveTo(sx, baseY - h + 26, sx - 114, baseY - h + 12);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Chapter VIII (Aurora Fjord) & IX (Celestial Horizon): Flowing Live Aurora Ribbons
    const auroraW = Math.max(zoneWeight(blend, 7), zoneWeight(blend, 8) * 0.7);
    if (auroraW > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = auroraW * 0.34;
      for (let r = 0; r < 3; r++) {
        ctx.beginPath();
        const baseY = 92 + r * 52;
        ctx.moveTo(0, baseY);
        for (let sx = 0; sx <= width + 48; sx += 48) {
          const wave = Math.sin(sx * 0.0045 + time * (0.65 + r * 0.22) + r * 1.7) * 32
            + Math.cos(sx * 0.009 - time * 0.4 + r) * 14;
          ctx.lineTo(sx, baseY + wave);
        }
        ctx.lineTo(width, baseY + 130);
        ctx.lineTo(0, baseY + 130);
        ctx.closePath();
        const aGrad = ctx.createLinearGradient(0, baseY - 30, 0, baseY + 130);
        aGrad.addColorStop(0, 'rgba(0,0,0,0)');
        aGrad.addColorStop(0.35, r === 1 ? 'rgba(158, 123, 255, 0.72)' : 'rgba(94, 242, 168, 0.78)');
        aGrad.addColorStop(0.7, 'rgba(92, 230, 214, 0.25)');
        aGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = aGrad;
        ctx.fill();
      }
      ctx.restore();
    }

    // Chapter IX (Celestial Horizon): Monumental Rotating Golden Celestial Astrolabe!
    const celW = zoneWeight(blend, 8);
    if (celW > 0.05) {
      ctx.save();
      ctx.globalAlpha = celW * 0.82;
      const ox = Math.min(width * 0.72, Math.max(width * 0.35, (17650 - camX) * 0.65 + width * 0.18));
      const oy = groundScreenY - 255;
      blitGlow('warm', ox, oy, 200, 0.42 * celW);
      blitGlow('violet', ox, oy, 240, 0.28 * celW);
      ctx.translate(ox, oy);
      ctx.save();
      ctx.rotate(time * 0.09);
      ctx.strokeStyle = 'rgba(240, 196, 108, 0.62)';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 152, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 134, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI * 2 * i) / 12;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 134, Math.sin(a) * 134);
        ctx.lineTo(Math.cos(a) * 152, Math.sin(a) * 152);
        ctx.stroke();
      }
      ctx.restore();
      ctx.save();
      ctx.rotate(-time * 0.15);
      ctx.strokeStyle = 'rgba(255, 240, 194, 0.68)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 106, 56, 0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, 106, 56, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fff3cf';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.restore();
    }

    // Soft horizon atmospheric veil
    const activeMeta = CHAPTER_BACKDROPS[blend.weight1 > 0.5 ? blend.index1 : blend.index0];
    const hazeGrad = ctx.createLinearGradient(0, groundScreenY - 260, 0, groundScreenY + 18);
    hazeGrad.addColorStop(0, 'rgba(0,0,0,0)');
    hazeGrad.addColorStop(0.6, activeMeta.veilColor);
    hazeGrad.addColorStop(1, activeMeta.horizonGlow);
    ctx.fillStyle = hazeGrad;
    ctx.fillRect(0, groundScreenY - 260, width, 278);

    // Distant gliding seagulls in sunlit coastal chapters
    if (pal.darkFactor < 0.35 && blend.index0 <= 2) {
      ctx.save();
      ctx.strokeStyle = 'rgba(48, 62, 74, 0.52)';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const bx = (((i * 350 + time * (22 + i * 5) - camX * 0.16) % (width + 140)) + (width + 140)) % (width + 140) - 70;
        const by = 78 + i * 32 + Math.sin(time * 2.1 + i * 1.9) * 9;
        const wing = Math.sin(time * 5.2 + i * 1.7) * 5;
        ctx.beginPath();
        ctx.moveTo(bx - 10, by - wing);
        ctx.quadraticCurveTo(bx - 4, by - 5, bx, by);
        ctx.quadraticCurveTo(bx + 4, by - 5, bx + 10, by - wing);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // === LAYER 3: Delicate Painterly Promenade Decor (Iron Lanterns, Balustrades, Terracotta Urns, Pennants) ===
  function drawPromenadeDecor(world, camX, groundScreenY, pal, time) {
    if (!decorCache) decorCache = buildPromenadeDecor(world);
    const lampsLit = pal.darkFactor > 0.25 || pal.zone0 === 6;
    const outlineCol = pal.darkFactor > 0.45 ? '#12182b' : '#4a4038';

    ctx.save();
    for (const item of decorCache) {
      const sx = item.x - camX;
      if (sx < -120 || sx > width + 120) continue;
      const gy = groundScreenY + groundYAt(item.x);

      if (item.kind === 'lamp') {
        // Slender coastal wrought-iron lantern post
        ctx.strokeStyle = outlineCol;
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, gy);
        ctx.lineTo(sx, gy - 72);
        ctx.quadraticCurveTo(sx, gy - 84, sx + 13, gy - 82);
        ctx.stroke();

        const lx = sx + 13;
        const ly = gy - 76;
        if (lampsLit) {
          blitGlow('warm', lx, ly + 4, 48 + Math.sin(time * 3 + item.x) * 4, 0.65);
        }
        ctx.fillStyle = lampsLit ? '#ffe8a8' : '#e4edea';
        ctx.strokeStyle = outlineCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(lx - 5.5, ly - 2, 11, 14, 3);
        ctx.fill();
        ctx.stroke();
      } else if (item.kind === 'balustrade') {
        // Carved Mediterranean/coastal stone balustrade rail (blends harmoniously with painted ruins!)
        const stoneCol = pal.darkFactor > 0.45 ? '#354463' : '#e4dac7';
        const shadeCol = pal.darkFactor > 0.45 ? '#24304a' : '#c2b6a1';
        ctx.fillStyle = shadeCol;
        ctx.strokeStyle = outlineCol;
        ctx.lineWidth = 1.5;
        for (let b = -18; b <= 18; b += 12) {
          ctx.fillRect(sx + b - 2.5, gy - 20, 5, 20);
          ctx.strokeRect(sx + b - 2.5, gy - 20, 5, 20);
        }
        ctx.fillStyle = stoneCol;
        ctx.beginPath();
        ctx.roundRect(sx - 26, gy - 24, 52, 6, 2);
        ctx.fill();
        ctx.stroke();
      } else if (item.kind === 'planter') {
        // Hand-painted terracotta pot with delicate dappled blossoms
        ctx.fillStyle = pal.darkFactor > 0.45 ? '#3a4a68' : '#c97b59';
        ctx.strokeStyle = outlineCol;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(sx - 12, gy);
        ctx.lineTo(sx - 16, gy - 15);
        ctx.lineTo(sx + 16, gy - 15);
        ctx.lineTo(sx + 12, gy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Lush layered botanical foliage + blossom dots
        const leafDark = pal.darkFactor > 0.45 ? '#2c7578' : '#58825a';
        const leafLight = pal.darkFactor > 0.45 ? '#5ce6d6' : '#85ad74';
        ctx.fillStyle = leafDark;
        ctx.beginPath();
        ctx.arc(sx - 7, gy - 19, 8, 0, Math.PI * 2);
        ctx.arc(sx + 7, gy - 18, 7.5, 0, Math.PI * 2);
        ctx.arc(sx, gy - 23, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = leafLight;
        ctx.beginPath();
        ctx.arc(sx - 3, gy - 24, 5, 0, Math.PI * 2);
        ctx.arc(sx + 5, gy - 20, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = item.zoneIndex === 0 ? '#f7b2c2' : '#f7b47c';
        ctx.beginPath();
        ctx.arc(sx - 6, gy - 21, 2.5, 0, Math.PI * 2);
        ctx.arc(sx + 4, gy - 24, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (item.kind === 'banner') {
        // Fluttering coastal cloth ribbon pole
        ctx.strokeStyle = outlineCol;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(sx, gy);
        ctx.lineTo(sx, gy - 58);
        ctx.stroke();
        const wave = Math.sin(time * 4.2 + item.x * 0.02) * 5;
        ctx.fillStyle = item.zoneIndex === 5 ? '#5ce6d6' : item.zoneIndex === 7 ? '#5ef2a8' : PALETTE.crimson;
        ctx.beginPath();
        ctx.moveTo(sx, gy - 56);
        ctx.quadraticCurveTo(sx + 14, gy - 54 + wave * 0.5, sx + 26, gy - 50 + wave);
        ctx.lineTo(sx + 20, gy - 44 + wave * 0.7);
        ctx.quadraticCurveTo(sx + 10, gy - 44, sx, gy - 44);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // === LAYER 4: Lush Hand-Painted Platforms, Moving Ferries, Crumbling Slabs & Bridges ===
  function drawPlatformsAndMechanisms(world, camX, groundScreenY, pal, time) {
    ctx.save();
    const isDark = pal.darkFactor > 0.45;
    const warmOutline = isDark ? '#101629' : '#4a4036';

    // 1. Static Painted Stone / Timber / Marble / Crystal Platforms with Trailing Ivy!
    for (const pl of world.platforms) {
      const x0 = pl.x0 - camX;
      const x1 = pl.x1 - camX;
      if (x1 < -80 || x0 > width + 80) continue;
      const py = groundScreenY + pl.y;
      const w = x1 - x0;
      const gY = groundScreenY + groundYAt((pl.x0 + pl.x1) * 0.5);

      const topCol = pl.style === 'crystal' ? '#72ede3'
        : pl.style === 'eave' ? '#c84b44'
        : pl.style === 'marble' ? '#fcf6ea'
        : isDark ? '#788db3' : '#f4ecd9';
      const bodyCol = pl.style === 'crystal' ? '#1c4a5e'
        : pl.style === 'eave' ? '#4a323b'
        : pl.style === 'marble' ? '#cfc0be'
        : isDark ? '#2b3854' : '#b8aa95';
      const shadeCol = pl.style === 'crystal' ? '#122f40'
        : pl.style === 'eave' ? '#2e1d26'
        : pl.style === 'marble' ? '#a69599'
        : isDark ? '#1d273d' : '#948572';

      // Graceful stone aqueduct arch columns beneath shrine/landmark decks
      if (pl.style === 'arch') {
        const pillarH = Math.max(0, gY - py - 14);
        for (const px of [x0 + 18, x1 - 36]) {
          ctx.fillStyle = bodyCol;
          ctx.strokeStyle = warmOutline;
          ctx.lineWidth = 1.8;
          ctx.fillRect(px, py + 15, 18, pillarH);
          ctx.fillStyle = shadeCol;
          ctx.fillRect(px + 12, py + 15, 6, pillarH);
          ctx.strokeRect(px, py + 15, 18, pillarH);
          // Carved column capital
          ctx.fillStyle = topCol;
          ctx.fillRect(px - 3, py + 14, 24, 6);
          ctx.strokeRect(px - 3, py + 14, 24, 6);
        }
        if (w > 110) {
          ctx.strokeStyle = bodyCol;
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.arc(x0 + w * 0.5, py + 58, Math.min(w * 0.34, 48), Math.PI * 1.12, Math.PI * 1.88);
          ctx.stroke();
        }
      } else {
        // Painted wrought-iron scroll brackets under balcony slabs
        ctx.strokeStyle = warmOutline;
        ctx.lineWidth = 2;
        for (const bx of [x0 + 18, x1 - 18]) {
          ctx.beginPath();
          ctx.moveTo(bx, py + 17);
          ctx.quadraticCurveTo(bx, py + 28, bx + (bx < x0 + w * 0.5 ? -8 : 8), py + 28);
          ctx.stroke();
        }
      }

      // Soft ambient underside shadow
      ctx.fillStyle = 'rgba(24, 22, 26, 0.16)';
      ctx.beginPath();
      ctx.roundRect(x0 + 4, py + 16, w - 8, 6, 3);
      ctx.fill();

      // Carved stone/timber slab body
      ctx.fillStyle = bodyCol;
      ctx.strokeStyle = warmOutline;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(x0, py, w, 17, 5);
      ctx.fill();
      ctx.fillStyle = shadeCol;
      ctx.fillRect(x0 + 2, py + 11, w - 4, 5);
      ctx.stroke();

      // Sunlit coping slab top
      ctx.fillStyle = topCol;
      ctx.beginPath();
      ctx.roundRect(x0 + 1, py + 1, w - 2, 6.5, [4, 4, 1, 1]);
      ctx.fill();

      // Subtle carved stone mortar seams
      ctx.strokeStyle = 'rgba(42, 36, 32, 0.22)';
      ctx.lineWidth = 1.2;
      for (let mx = x0 + 28; mx < x1 - 18; mx += 34) {
        ctx.beginPath();
        ctx.moveTo(mx, py + 7);
        ctx.lineTo(mx, py + 16);
        ctx.stroke();
      }

      // Painterly hanging moss / ivy tufts on sunlit stone & aqueduct ledges
      if (pl.style === 'slab' || pl.style === 'arch') {
        ctx.fillStyle = isDark ? '#4db8b0' : '#739967';
        ctx.beginPath();
        ctx.arc(x0 + 16, py + 15, 5, 0, Math.PI * 2);
        ctx.arc(x0 + 22, py + 18, 3.8, 0, Math.PI * 2);
        ctx.arc(x1 - 20, py + 15, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }

      if (pl.style === 'crystal') {
        blitGlow('cyan', x0 + w * 0.5, py + 12, Math.min(80, w * 0.42), 0.34);
      }
    }

    // 2. Moving Lantern Ferries (with delicate dotted guide rail!)
    for (const mp of world.movingPlatforms) {
      const tx0 = mp.x0 - camX;
      const ty0 = groundScreenY + mp.y0 + 10;
      const tx1 = mp.x1 - camX;
      const ty1 = groundScreenY + mp.y1 + 10;
      if (Math.max(tx0, tx1) < -140 || Math.min(tx0, tx1) > width + 140) continue;

      ctx.save();
      ctx.setLineDash([6, 8]);
      ctx.strokeStyle = isDark ? 'rgba(240, 196, 108, 0.38)' : 'rgba(64, 56, 48, 0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(tx0, ty0);
      ctx.lineTo(tx1, ty1);
      ctx.stroke();
      ctx.restore();

      const sx = mp.x - camX;
      const sy = groundScreenY + mp.y;
      const hw = mp.w * 0.5;

      blitGlow('warm', sx, sy + 16, 36, 0.65);

      ctx.fillStyle = '#3d4f5c';
      ctx.strokeStyle = warmOutline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sx - hw, sy, mp.w, 16, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f2c872';
      ctx.beginPath();
      ctx.roundRect(sx - hw + 2, sy + 1, mp.w - 4, 5, [4, 4, 0, 0]);
      ctx.fill();

      ctx.fillStyle = '#fff5d1';
      ctx.beginPath();
      ctx.arc(sx, sy + 16, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Crumbling Stone / Ice Slabs
    for (const cm of world.crumblers) {
      const x0 = cm.x0 - camX;
      const x1 = cm.x1 - camX;
      if (x1 < -60 || x0 > width + 60) continue;
      const py = groundScreenY + cm.y;
      const w = x1 - x0;

      if (cm.state === 'broken') {
        ctx.save();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = 'rgba(240, 196, 108, 0.5)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x0 + 2, py + 2, w - 4, 12);
        ctx.restore();
        continue;
      }

      const jx = cm.state === 'shaking' ? Math.sin(time * 68) * 3.5 : 0;
      const jy = cm.state === 'shaking' ? Math.cos(time * 54) * 2 : 0;

      ctx.save();
      ctx.translate(jx, jy);
      ctx.fillStyle = cm.state === 'shaking' ? '#cf7659' : '#9c9286';
      ctx.strokeStyle = warmOutline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x0, py, w, 16, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = cm.state === 'shaking' ? '#ffda9e' : '#ebe2d0';
      ctx.fillRect(x0 + 3, py + 2, w - 6, 4);

      ctx.strokeStyle = cm.state === 'shaking' ? '#fff4cf' : warmOutline;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x0 + w * 0.34, py + 2);
      ctx.lineTo(x0 + w * 0.42, py + 9);
      ctx.lineTo(x0 + w * 0.36, py + 15);
      ctx.moveTo(x0 + w * 0.68, py + 2);
      ctx.lineTo(x0 + w * 0.62, py + 11);
      ctx.lineTo(x0 + w * 0.72, py + 15);
      ctx.stroke();
      ctx.restore();
    }

    // 4. Rising Hydraulic Tide Bridges
    for (const br of world.bridges) {
      if (br.progress <= 0.02) continue;
      const x0 = br.x0 - camX;
      const x1 = br.x1 - camX;
      if (x1 < -60 || x0 > width + 60) continue;
      const py = groundScreenY + br.y;
      const w = x1 - x0;
      const gY = groundScreenY + groundYAt((br.x0 + br.x1) * 0.5);
      const midX = x0 + w * 0.5;

      const stemH = Math.max(0, gY - py - 12);
      if (stemH > 0) {
        ctx.fillStyle = PALETTE.seafoamDeep;
        ctx.strokeStyle = warmOutline;
        ctx.lineWidth = 1.8;
        ctx.fillRect(midX - 6, py + 14, 12, stemH);
        ctx.strokeRect(midX - 6, py + 14, 12, stemH);
      }

      ctx.fillStyle = PALETTE.seafoam;
      ctx.strokeStyle = warmOutline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x0, py, w, 16, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d7f4ec';
      ctx.fillRect(x0 + 3, py + 2, w - 6, 4);
    }

    ctx.restore();
  }

  function drawWindColumns(world, camX, groundScreenY, time) {
    for (const wd of world.winds) {
      const x0 = wd.x0 - camX;
      const x1 = wd.x1 - camX;
      if (x1 < -70 || x0 > width + 70) continue;
      const w = x1 - x0;
      const baseY = groundScreenY + groundYAt((wd.x0 + wd.x1) * 0.5);
      const topY = baseY + wd.topY;

      ctx.fillStyle = '#2d3942';
      ctx.fillRect(x0 + 4, baseY - 3, w - 8, 7);
      ctx.fillStyle = wd.active ? '#6eb5a8' : wd.telegraph ? '#f0c46c' : '#4a5c63';
      for (let vx = x0 + 12; vx < x1 - 12; vx += 14) {
        ctx.fillRect(vx, baseY - 1, 8, 3);
      }

      if (wd.telegraph) {
        blitGlow('warm', x0 + w * 0.5, baseY - 14, 42, 0.72);
      }
      if (!wd.active) continue;

      const grad = ctx.createLinearGradient(0, baseY, 0, topY);
      grad.addColorStop(0, 'rgba(110, 181, 168, 0.26)');
      grad.addColorStop(0.6, 'rgba(246, 242, 233, 0.14)');
      grad.addColorStop(1, 'rgba(246, 242, 233, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(x0, topY, w, baseY - topY);

      ctx.save();
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const rx = x0 + 14 + ((i * 21) % Math.max(14, w - 28));
        const span = baseY - topY;
        const offset = (time * (155 + i * 24) + i * 62) % span;
        const ry = baseY - offset;
        const alpha = Math.sin((offset / span) * Math.PI) * 0.72;
        ctx.strokeStyle = i % 2 === 0 ? `rgba(255, 250, 240, ${alpha})` : `rgba(110, 181, 168, ${alpha})`;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.quadraticCurveTo(rx + Math.sin(time * 6 + i) * 9, ry - 18, rx, ry - 36);
        ctx.stroke();
      }
      ctx.restore();

      const kx = x0 + w * 0.5 + Math.sin(wd.kitePhase * 0.8) * 14;
      const ky = groundScreenY + wd.kiteY;
      ctx.save();
      ctx.translate(kx, ky);
      ctx.rotate(Math.sin(wd.kitePhase) * 0.16);
      ctx.strokeStyle = PALETTE.crimson;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.quadraticCurveTo(Math.sin(time * 7) * 9, 28, Math.cos(time * 7) * 7, 42);
      ctx.stroke();
      ctx.fillStyle = PALETTE.paper;
      ctx.strokeStyle = '#38302c';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -15);
      ctx.lineTo(12, 0);
      ctx.lineTo(0, 15);
      ctx.lineTo(-12, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.seafoam;
      ctx.beginPath();
      ctx.moveTo(0, -13);
      ctx.lineTo(10, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawHazards(world, camX, groundScreenY, time) {
    ctx.save();
    for (const hz of world.hazards) {
      const sx = hz.x - camX;
      if (sx < -80 || sx > width + 80) continue;
      const gy = groundScreenY + groundYAt(hz.x) + hz.y;
      const x0 = sx - hz.w * 0.5;
      const spikes = Math.max(3, Math.round(hz.w / 16));
      const step = hz.w / spikes;

      blitGlow(hz.kind === 'crystal' ? 'cyan' : 'crimson', sx, gy - 10, hz.w * 0.6, 0.52);

      const fillCol = hz.kind === 'crystal' ? '#38c7c4'
        : hz.kind === 'ember' ? '#e6553e'
        : '#c84642';
      const tipCol = hz.kind === 'crystal' ? '#c8fffa'
        : hz.kind === 'ember' ? '#ffe09e'
        : '#ffb3ab';

      const pulse = Math.sin(time * 4 + hz.x) * 1.4;
      for (let i = 0; i < spikes; i++) {
        const bx = x0 + i * step;
        const h = hz.h * (i % 2 === 0 ? 1 : 0.78) + pulse;
        ctx.fillStyle = fillCol;
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(bx, gy + 2);
        ctx.lineTo(bx + step * 0.5, gy - h);
        ctx.lineTo(bx + step, gy + 2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = tipCol;
        ctx.beginPath();
        ctx.moveTo(bx + step * 0.34, gy - h * 0.45);
        ctx.lineTo(bx + step * 0.5, gy - h + 2);
        ctx.lineTo(bx + step * 0.6, gy - h * 0.45);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawCheckpoints(world, camX, groundScreenY, time) {
    ctx.save();
    for (const cp of world.checkpoints) {
      const sx = cp.x - camX;
      if (sx < -80 || sx > width + 80) continue;
      const gy = groundScreenY + cp.y;

      const ly = gy - 56;
      if (cp.lit) {
        blitGlow('warm', sx, ly, 44 + Math.sin(time * 3.4 + cp.x) * 4, 0.72);
      }

      if (drawPropSprite(ctx, propSprites, cp.lit ? 'checkpoint_lit' : 'checkpoint_unlit', sx, gy + 2, 74, 74, 1.0)) {
        continue;
      }

      ctx.fillStyle = '#475461';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.8;
      ctx.fillRect(sx - 9, gy - 7, 18, 7);
      ctx.strokeRect(sx - 9, gy - 7, 18, 7);
      ctx.beginPath();
      ctx.moveTo(sx, gy - 7);
      ctx.lineTo(sx, gy - 52);
      ctx.stroke();

      ctx.fillStyle = cp.lit ? '#ffe8a8' : '#647280';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(sx, ly - 11);
      ctx.lineTo(sx + 8.5, ly);
      ctx.lineTo(sx, ly + 11);
      ctx.lineTo(sx - 8.5, ly);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      if (cp.lit) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(sx, ly, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawSpringsSwitchesCrates(world, camX, groundScreenY) {
    ctx.save();
    for (const sw of world.switches) {
      const br = world.bridges.find((b) => b.id === sw.bridgeId);
      if (!br) continue;
      const swX = sw.x - camX;
      const brMidX = (br.x0 + br.x1) * 0.5 - camX;
      if (Math.max(swX, brMidX + 100) < -120 || Math.min(swX, brMidX - 100) > width + 120) continue;
      const swY = groundScreenY + sw.y + 10;
      const traceY = swY + 22;

      ctx.strokeStyle = sw.pressed ? '#7af5e8' : 'rgba(110, 181, 168, 0.45)';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(swX, swY);
      ctx.lineTo(swX, traceY);
      ctx.lineTo(brMidX, traceY);
      ctx.lineTo(brMidX, groundScreenY + groundYAt((br.x0 + br.x1) * 0.5) + 4);
      ctx.stroke();

      const lift = (1 - sw.pressAnim) * 6;
      const gy = groundScreenY + sw.y;
      ctx.fillStyle = sw.pressed ? PALETTE.seafoam : PALETTE.apricot;
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(swX - sw.width * 0.5, gy - 7 - lift, sw.width, 8, 3);
      ctx.fill();
      ctx.stroke();
    }

    for (const cr of world.crates) {
      const sx = cr.x - camX;
      if (sx < -70 || sx > width + 70) continue;
      const gy = groundScreenY + cr.y;

      ctx.fillStyle = '#cec4b4';
      ctx.strokeStyle = '#3f362f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sx - cr.w * 0.5, gy - cr.h, cr.w, cr.h, 5);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = PALETTE.seafoamDeep;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, gy - cr.h + 10);
      ctx.lineTo(sx + 12, gy - cr.h * 0.5);
      ctx.lineTo(sx, gy - 10);
      ctx.lineTo(sx - 12, gy - cr.h * 0.5);
      ctx.closePath();
      ctx.stroke();
    }

    for (const sp of world.springs) {
      const sx = sp.x - camX;
      if (sx < -70 || sx > width + 70) continue;
      const gy = groundScreenY + groundYAt(sp.x) + sp.y;
      const stretchY = 1 - sp.compress * 0.24;
      const stretchX = 1 + sp.compress * 0.12;

      ctx.save();
      ctx.translate(sx, gy);
      ctx.scale(stretchX, stretchY);
      if (drawPropSprite(ctx, propSprites, 'spring_canopy', 0, 3, 76, 56, 1.0)) {
        ctx.restore();
        continue;
      }
      ctx.strokeStyle = '#3f362f';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(-22, 0);
      ctx.lineTo(-18, -22);
      ctx.moveTo(22, 0);
      ctx.lineTo(18, -22);
      ctx.stroke();

      ctx.fillStyle = PALETTE.crimson;
      ctx.strokeStyle = '#3f362f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-32, -18);
      ctx.quadraticCurveTo(0, -36, 32, -18);
      ctx.lineTo(28, -12);
      ctx.quadraticCurveTo(0, -24, -28, -12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = PALETTE.paper;
      ctx.beginPath();
      ctx.moveTo(-10, -24);
      ctx.quadraticCurveTo(0, -30, 10, -24);
      ctx.lineTo(8, -16);
      ctx.quadraticCurveTo(0, -21, -8, -16);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawShrines(world, camX, groundScreenY, time, isReflection = false) {
    ctx.save();
    for (const sh of world.shrines) {
      const sx = sh.x - camX;
      if (sx < -160 || sx > width + 160) continue;
      const sy = groundScreenY + sh.y;
      const scale = sh.grand ? 1.38 : 1.0;

      if (!isReflection && sh.wave > 0 && sh.wave < 1) {
        ctx.save();
        ctx.globalAlpha = (1 - sh.wave) * 0.8;
        ctx.strokeStyle = '#f0c46c';
        ctx.lineWidth = 3.5 * (1 - sh.wave) + 1.2;
        ctx.beginPath();
        ctx.arc(sx, sy - 54 * scale, 18 + sh.wave * 260, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (sh.lit) {
        blitGlow('warm', sx, sy - 54 * scale, (sh.grand ? 145 : 96) + Math.sin(sh.pulse) * 9, 0.8);
      }

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(scale, scale);
      if (drawPropSprite(ctx, propSprites, sh.lit ? 'shrine_lit' : 'shrine_unlit', 0, 3, 102, 102, 1.0)) {
        ctx.restore();
        continue;
      }
      ctx.fillStyle = sh.lit ? '#f2eadb' : '#b2b4ba';
      ctx.strokeStyle = '#2d2926';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-24, -14, 48, 14, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(-8, -42, 16, 28);
      ctx.strokeRect(-8, -42, 16, 28);

      ctx.fillStyle = sh.lit ? '#ffe8a8' : '#404c5e';
      ctx.beginPath();
      ctx.roundRect(-15, -66, 30, 26, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = sh.grand ? '#c84642' : '#435563';
      ctx.beginPath();
      ctx.moveTo(-30, -64);
      ctx.quadraticCurveTo(0, -86, 30, -64);
      ctx.lineTo(22, -60);
      ctx.quadraticCurveTo(0, -72, -22, -60);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = sh.lit ? '#fff6d6' : '#8e9ba8';
      ctx.beginPath();
      ctx.arc(0, -82, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawChimesAndRelics(world, camX, groundScreenY, time, isReflection = false) {
    ctx.save();
    // Delicate Glass & Brass Furin Wind Chimes with fluttering curved Tanzaku ribbon
    for (const ch of world.chimes) {
      const sx = ch.x - camX;
      if (sx < -60 || sx > width + 60) continue;
      const sy = groundScreenY + ch.y;

      if (!ch.collected && !isReflection) {
        blitGlow('warm', sx, sy, 26 + Math.sin(time * 3.4 + ch.x) * 3, 0.68);
      }

      if (!isReflection && ch.ringAge > 0) {
        const t = 1 - ch.ringAge / 0.7;
        ctx.save();
        ctx.globalAlpha = (1 - t) * 0.8;
        ctx.strokeStyle = '#f0c46c';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, 10 + t * 40, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      const bob = Math.sin(time * 2.5 + ch.x * 0.03) * 3;
      const flutter = Math.sin(time * 5 + ch.x * 0.05) * 3;
      ctx.save();
      ctx.translate(sx, sy - 8 + bob);
      ctx.rotate(ch.swing * 0.18);

      // Hanging brass ring
      ctx.strokeStyle = '#3f352e';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, -10, 3.5, 0, Math.PI * 2);
      ctx.stroke();

      // Fluttering curved paper tanzaku ribbon
      ctx.fillStyle = ch.collected ? '#8c969e' : PALETTE.crimson;
      ctx.beginPath();
      ctx.moveTo(-2.5, 6);
      ctx.quadraticCurveTo(flutter, 15, flutter * 1.4 - 2, 23);
      ctx.lineTo(flutter * 1.4 + 3.5, 22);
      ctx.quadraticCurveTo(flutter + 2.5, 14, 2.5, 6);
      ctx.closePath();
      ctx.fill();

      // Luminous glass furin orb
      ctx.fillStyle = ch.collected ? 'rgba(180, 192, 200, 0.72)' : '#ffcf7d';
      ctx.strokeStyle = '#3f352e';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 8, Math.PI * 0.88, Math.PI * 0.12, false);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Specular glass highlight
      if (!ch.collected) {
        ctx.fillStyle = '#fff9e6';
        ctx.beginPath();
        ctx.arc(-2.5, -2.5, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Hidden Sky Relics
    for (const rl of world.relics) {
      if (rl.collected) continue;
      const sx = rl.x - camX;
      if (sx < -80 || sx > width + 80) continue;
      const sy = groundScreenY + rl.y + Math.sin(rl.bobPhase) * 6;

      if (!isReflection) {
        blitGlow('cyan', sx, sy, 42, 0.72);
      }
      if (drawPropSprite(ctx, propSprites, 'sky_relic', sx, sy, 46, 46, 0.5)) {
        continue;
      }
      ctx.save();
      ctx.translate(sx, sy);
      ctx.strokeStyle = 'rgba(240, 196, 108, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 19, 8, time * 1.4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#e8ffff';
      ctx.strokeStyle = PALETTE.ink;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -15);
      ctx.lineTo(10, 0);
      ctx.lineTo(0, 15);
      ctx.lineTo(-10, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#5ce6d6';
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(6, 0);
      ctx.lineTo(0, 10);
      ctx.lineTo(-6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawCats(world, camX, groundScreenY, time, isReflection = false) {
    ctx.save();
    for (const cat of world.cats) {
      const sx = cat.x - camX;
      if (sx < -60 || sx > width + 60) continue;
      const sy = groundScreenY + cat.y;

      if (!isReflection) {
        ctx.fillStyle = 'rgba(24, 22, 26, 0.22)';
        ctx.beginPath();
        ctx.ellipse(sx, sy, 13, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(cat.facing, 1);

      const walkBob = cat.state === 'follow' && Math.abs(cat.vx) > 12 ? Math.abs(Math.sin(cat.bobPhase * 2.4)) * 3.5 : 0;
      ctx.translate(0, -walkBob);

      const isWalking = cat.state === 'follow' && Math.abs(cat.vx) > 12;
      if (drawPropSprite(ctx, propSprites, isWalking ? 'cat_walk' : 'cat_idle', 0, 3, 44, 44, 1.0)) {
        ctx.restore();
        if (!isReflection && cat.heartTimer > 0) {
          const lift = (2.4 - Math.min(2.4, cat.heartTimer)) * 9;
          ctx.save();
          ctx.globalAlpha = Math.min(1, cat.heartTimer);
          ctx.fillStyle = PALETTE.crimson;
          ctx.beginPath();
          ctx.arc(sx - 3, sy - 38 - lift, 3.5, 0, Math.PI * 2);
          ctx.arc(sx + 3, sy - 38 - lift, 3.5, 0, Math.PI * 2);
          ctx.moveTo(sx - 6.5, sy - 37 - lift);
          ctx.lineTo(sx, sy - 30 - lift);
          ctx.lineTo(sx + 6.5, sy - 37 - lift);
          ctx.fill();
          ctx.restore();
        }
        continue;
      }

      ctx.strokeStyle = '#382f2a';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-10, -7);
      ctx.quadraticCurveTo(-18, -16 + Math.sin(time * 3 + cat.bobPhase) * 3, -14, -22);
      ctx.stroke();
      ctx.strokeStyle = cat.coat;
      ctx.lineWidth = 2.4;
      ctx.stroke();

      ctx.fillStyle = cat.coat;
      ctx.strokeStyle = '#382f2a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      if (cat.state === 'sleep') {
        ctx.ellipse(0, -7, 13, 7, 0, 0, Math.PI * 2);
      } else {
        ctx.ellipse(-2, -9, 11, 7.5, 0, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();

      const hx = cat.state === 'sleep' ? 8 : 9;
      const hy = cat.state === 'sleep' ? -10 : -15;
      ctx.beginPath();
      ctx.arc(hx, hy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(hx - 5, hy - 5);
      ctx.lineTo(hx - 4, hy - 12);
      ctx.lineTo(hx, hy - 6);
      ctx.moveTo(hx + 1, hy - 6);
      ctx.lineTo(hx + 5, hy - 12);
      ctx.lineTo(hx + 6, hy - 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = cat.patch;
      ctx.beginPath();
      ctx.arc(-4, -9, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#241e1b';
      ctx.fillRect(hx + 1.5, hy - 1.5, 2.2, cat.state === 'sleep' ? 1 : 2.2);
      ctx.restore();

      if (!isReflection && cat.heartTimer > 0) {
        const lift = (2.4 - Math.min(2.4, cat.heartTimer)) * 9;
        ctx.save();
        ctx.globalAlpha = Math.min(1, cat.heartTimer);
        ctx.fillStyle = PALETTE.crimson;
        ctx.beginPath();
        ctx.arc(sx - 3, sy - 34 - lift, 3.5, 0, Math.PI * 2);
        ctx.arc(sx + 3, sy - 34 - lift, 3.5, 0, Math.PI * 2);
        ctx.moveTo(sx - 6.5, sy - 33 - lift);
        ctx.lineTo(sx, sy - 26 - lift);
        ctx.lineTo(sx + 6.5, sy - 33 - lift);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  function drawHero(world, camX, groundScreenY, dt, pal, isReflection = false) {
    if (world.respawnTimer > 0) return;
    const p = world.player;

    // Legacy procedural scarf ribbon — only for non-HD fallback sprites
    // (the HD Studio Ghibli sprite sheet already has a hand-painted animated scarf in every pose)
    const hasPaintedScarf = heroSprites.ready && heroSprites.meta?.style === 'ghibli_hd';
    if (!isReflection && !hasPaintedScarf && p.scarfTrail.length > 2) {
      ctx.save();
      ctx.strokeStyle = PALETTE.crimson;
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      for (let i = 0; i < p.scarfTrail.length; i++) {
        const pt = p.scarfTrail[i];
        const wave = Math.sin(world.time * 12 + i * 0.7) * (i * 0.7);
        const tx = pt.x - camX - p.facing * i * 2.2;
        const ty = groundScreenY + pt.y + wave;
        if (i === 0) ctx.moveTo(tx, ty);
        else ctx.lineTo(tx, ty);
      }
      ctx.stroke();
      ctx.restore();
    }

    if (!isReflection) {
      for (const g of world.ghosts.items) {
        if (!g.active) continue;
        const t = g.age / g.maxAge;
        ctx.save();
        ctx.globalAlpha = (1 - t) * 0.34;
        ctx.translate(g.x - camX, groundScreenY + g.y);
        ctx.scale(g.facing, 1);
        drawHeroSprite(ctx, heroSprites, p, 0, 0);
        ctx.restore();
      }
    }

    const sx = p.x - camX;
    const sy = groundScreenY + p.y;

    if (!isReflection && pal.darkFactor > 0.3) {
      blitGlow('warm', sx, sy - 38, 66, 0.32 * pal.darkFactor);
    }

    if (!isReflection && p.grounded) {
      ctx.fillStyle = 'rgba(24, 22, 26, 0.25)';
      ctx.beginPath();
      ctx.ellipse(sx, sy + 1, 17, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (!isReflection && !p.grounded && p.dashAvailable) {
      const dx = sx - p.facing * 24;
      const dy = sy - 48 + Math.sin(world.time * 9) * 3;
      blitGlow('warm', dx, dy, 14, 0.75);
      ctx.fillStyle = '#fff6d6';
      ctx.beginPath();
      ctx.moveTo(dx, dy - 5);
      ctx.lineTo(dx + 4, dy);
      ctx.lineTo(dx, dy + 5);
      ctx.lineTo(dx - 4, dy);
      ctx.closePath();
      ctx.fill();
    }

    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(p.facing * p.squashX, p.squashY);
    if (p.invulnTimer > 0 && Math.floor(world.time * 16) % 2 === 0) {
      ctx.globalAlpha = 0.65;
    }

    const drawn = drawHeroSprite(ctx, heroSprites, p, isReflection ? 0 : dt, 0);
    if (!drawn) {
      ctx.fillStyle = PALETTE.slate;
      ctx.fillRect(-10, -48, 20, 48);
      ctx.fillStyle = PALETTE.crimson;
      ctx.fillRect(-10, -34, 20, 6);
    }
    ctx.restore();
  }

  // === LAYER 5: Painterly Stone Promenade Terrain, Chasms & Carved Reflection Pools ===
  function drawGroundAndMirrorPools(world, camX, groundScreenY, pal, time) {
    const viewStart = Math.max(0, camX - 40);
    const viewEnd = camX + width + 40;
    const segments = [];
    let segStart = viewStart;
    for (const ch of CHASMS) {
      if (ch.x1 < viewStart) continue;
      if (ch.x0 > viewEnd) break;
      if (ch.x0 > segStart) segments.push([segStart, Math.min(ch.x0, viewEnd)]);
      segStart = Math.max(segStart, ch.x1);
    }
    if (segStart < viewEnd) segments.push([segStart, viewEnd]);

    // Glowing chasm depth mist
    for (const ch of CHASMS) {
      if (ch.x1 < viewStart || ch.x0 > viewEnd) continue;
      const cx0 = ch.x0 - camX;
      const cx1 = ch.x1 - camX;
      const mistGrad = ctx.createLinearGradient(0, groundScreenY - 10, 0, height);
      const mistCol = ch.kind === 'cloud' ? 'rgba(255, 232, 198, 0.72)'
        : ch.kind === 'grotto' ? 'rgba(24, 112, 128, 0.58)'
        : ch.kind === 'aurora' ? 'rgba(64, 190, 152, 0.42)'
        : ch.kind === 'crimson' ? 'rgba(186, 62, 62, 0.44)'
        : 'rgba(66, 134, 138, 0.46)';
      mistGrad.addColorStop(0, 'rgba(0,0,0,0)');
      mistGrad.addColorStop(0.55, mistCol);
      mistGrad.addColorStop(1, pal.ground);
      ctx.fillStyle = mistGrad;
      ctx.fillRect(cx0, groundScreenY - 10, cx1 - cx0, height - groundScreenY + 10);
    }

    const outlineCol = pal.darkFactor > 0.45 ? '#0e1424' : '#4a4036';

    // Solid painted promenade stonework
    for (const [a, b] of segments) {
      const sx0 = a - camX;
      const sx1 = b - camX;
      const step = 28;

      const bodyGrad = ctx.createLinearGradient(0, groundScreenY, 0, height);
      bodyGrad.addColorStop(0, pal.groundMid);
      bodyGrad.addColorStop(0.42, pal.ground);
      bodyGrad.addColorStop(1, pal.darkFactor > 0.45 ? '#0a0f1c' : '#26211e');

      ctx.fillStyle = bodyGrad;
      ctx.beginPath();
      ctx.moveTo(sx0, height);
      for (let wx = a; wx <= b; wx += step) {
        ctx.lineTo(wx - camX, groundScreenY + groundYAt(wx));
      }
      ctx.lineTo(sx1, groundScreenY + groundYAt(b));
      ctx.lineTo(sx1, height);
      ctx.closePath();
      ctx.fill();

      // Sunlit top limestone coping edge
      ctx.strokeStyle = pal.groundTop;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let wx = a; wx <= b; wx += step) {
        const sx = wx - camX;
        const gy = groundScreenY + groundYAt(wx) + 4;
        if (wx === a) ctx.moveTo(sx, gy);
        else ctx.lineTo(sx, gy);
      }
      ctx.lineTo(sx1, groundScreenY + groundYAt(b) + 4);
      ctx.stroke();

      ctx.strokeStyle = outlineCol;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      for (let wx = a; wx <= b; wx += step) {
        const sx = wx - camX;
        const gy = groundScreenY + groundYAt(wx);
        if (wx === a) ctx.moveTo(sx, gy);
        else ctx.lineTo(sx, gy);
      }
      ctx.lineTo(sx1, groundScreenY + groundYAt(b));
      ctx.stroke();

      // Multi-course ashlar stone block joints
      ctx.strokeStyle = 'rgba(20, 18, 16, 0.22)';
      ctx.lineWidth = 1.4;
      const firstStone = Math.ceil(a / 68) * 68;
      for (let wx = firstStone; wx < b - 16; wx += 68) {
        const sx = wx - camX;
        const gy = groundScreenY + groundYAt(wx);
        ctx.beginPath();
        ctx.moveTo(sx, gy + 9);
        ctx.lineTo(sx, gy + 38);
        ctx.moveTo(sx + 34, gy + 38);
        ctx.lineTo(sx + 34, gy + 68);
        ctx.stroke();
      }
      ctx.beginPath();
      for (let wx = a; wx <= b; wx += step) {
        const sx = wx - camX;
        const gy = groundScreenY + groundYAt(wx) + 38;
        if (wx === a) ctx.moveTo(sx, gy);
        else ctx.lineTo(sx, gy);
      }
      ctx.stroke();
    }

    // Carved Stone-Rimmed Mirror Water Pools
    for (const pool of world.pools) {
      const x0 = pool.x0 - camX;
      const x1 = pool.x1 - camX;
      if (x1 < -40 || x0 > width + 40) continue;
      const pw = x1 - x0;
      const gy = groundScreenY + groundYAt((pool.x0 + pool.x1) * 0.5);
      const py = gy + 12;
      const ph = pool.mirror ? height - py - 10 : Math.min(128, height - py - 24);
      if (ph <= 14) continue;

      // Painted carved stone basin border
      ctx.fillStyle = pal.groundTop;
      ctx.strokeStyle = outlineCol;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x0 - 5, py - 5, pw + 10, ph + 10, 7);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x0, py, pw, ph, 4);
      ctx.clip();

      const pGrad = ctx.createLinearGradient(0, py, 0, py + ph);
      pGrad.addColorStop(0, pal.darkFactor > 0.45 ? '#1c2f52' : '#5e9c9a');
      pGrad.addColorStop(0.5, pal.darkFactor > 0.45 ? '#283e69' : '#96c9c2');
      pGrad.addColorStop(1, pal.darkFactor > 0.45 ? '#131d36' : '#4a7a7b');
      ctx.fillStyle = pGrad;
      ctx.fillRect(x0, py, pw, ph);

      // Soft inner shadow along top water lip
      ctx.fillStyle = 'rgba(16, 21, 36, 0.22)';
      ctx.fillRect(x0, py, pw, 6);

      // Live inverted reflection pass
      ctx.save();
      const scaleY = pool.mirror ? 0.54 : 0.40;
      ctx.globalAlpha = pool.mirror ? 0.56 : 0.36;
      ctx.translate(Math.sin(time * 2.1) * 2, py + gy * scaleY);
      ctx.scale(1, -scaleY);
      drawShrines(world, camX, groundScreenY, time, true);
      drawChimesAndRelics(world, camX, groundScreenY, time, true);
      drawCats(world, camX, groundScreenY, time, true);
      if (world.player.x >= pool.x0 - 65 && world.player.x <= pool.x1 + 65) {
        drawHero(world, camX, groundScreenY, 0, pal, true);
      }
      ctx.restore();

      ctx.strokeStyle = pal.darkFactor > 0.45 ? 'rgba(240, 196, 108, 0.42)' : 'rgba(255, 250, 240, 0.52)';
      ctx.lineWidth = 1.8;
      for (let i = 0; i < 6; i++) {
        const lx = x0 + 20 + ((i * 97 + Math.sin(time * 1.4 + i) * 20) % Math.max(40, pw - 50));
        const ly = py + 14 + i * 17;
        if (ly < py + ph - 8) {
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(lx + 24 + (i % 3) * 14, ly);
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Reactive swaying coastal grass & glowing ferns
    const reedStep = 135;
    const rStart = Math.floor(camX / reedStep) - 1;
    const rEnd = rStart + Math.ceil(width / reedStep) + 2;
    ctx.save();
    ctx.lineCap = 'round';
    const reedMain = pal.darkFactor > 0.45 ? '#5ec2b6' : '#5b7c5c';
    for (let i = rStart; i <= rEnd; i++) {
      if (i < 1 || i % 2 === 0) continue;
      const wx = i * reedStep + 42;
      if (isChasmAt(wx - 20) || isChasmAt(wx) || isChasmAt(wx + 20)) continue;
      if (world.switches.some((sw) => Math.abs(sw.x - wx) < 48)) continue;
      if (world.springs.some((sp) => Math.abs(sp.x - wx) < 54)) continue;
      if (world.hazards.some((hz) => Math.abs(hz.x - wx) < 54)) continue;

      const sx = wx - camX;
      const gy = groundScreenY + groundYAt(wx);
      const heroPush = Math.abs(world.player.x - wx) < 38 && Math.abs(world.player.y - groundYAt(wx)) < 32
        ? Math.sign(world.player.vx || world.player.facing) * 9
        : 0;
      const sway = Math.sin(time * 2.2 + i) * 3.5 + heroPush;
      ctx.strokeStyle = reedMain;
      ctx.lineWidth = 2;
      for (let b = -1; b <= 1; b++) {
        const bh = b === 0 ? 15 : 10;
        ctx.beginPath();
        ctx.moveTo(sx + b * 4, gy);
        ctx.quadraticCurveTo(sx + b * 4 + sway * 0.4, gy - bh * 0.6, sx + b * 5 + sway, gy - bh);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // === LAYER 6: Per-Chapter Dynamic Painted Weather & Atmospheric VFX ===
  function drawAmbientAtmosphere(camX, groundScreenY, dt, time) {
    const blend = computeBackdropBlend(camX + width * 0.5);
    const kind = CHAPTER_BACKDROPS[blend.weight1 > 0.5 ? blend.index1 : blend.index0].ambientKind;

    ctx.save();
    for (const m of ambientMotes) {
      if (kind === 'rain') {
        m.x -= 130 * dt;
        m.y += 520 * dt;
      } else if (kind === 'lanterns') {
        m.x += Math.sin(time * 0.9 + m.phase) * 12 * dt;
        m.y -= (24 + m.size * 5) * dt;
      } else if (kind === 'spore') {
        m.x += Math.sin(time * 1.1 + m.phase) * 16 * dt;
        m.y += Math.cos(time * 1.3 + m.phase) * 12 * dt;
      } else if (kind === 'snow') {
        m.x += Math.sin(time * 1.2 + m.phase) * 20 * dt - 14 * dt;
        m.y += (32 + m.size * 6) * dt;
      } else if (kind === 'breeze') {
        m.x += m.speedX * 3.2 * dt;
        m.y += Math.sin(time * 3 + m.phase) * 14 * dt;
      } else if (kind === 'cloud') {
        m.x += m.speedX * 0.85 * dt;
        m.y += Math.sin(time * 1.1 + m.phase) * 7 * dt;
      } else {
        m.x += m.speedX * 0.95 * dt + Math.sin(time * 1.8 + m.phase) * 12 * dt;
        m.y += m.speedY * 0.9 * dt;
      }

      if (m.x > width + 32) m.x = -28;
      if (m.x < -32) m.x = width + 28;
      if (m.y > groundScreenY + 24) m.y = -18;
      if (m.y < -28) m.y = groundScreenY + 12;

      if (kind === 'rain') {
        ctx.strokeStyle = 'rgba(188, 212, 240, 0.46)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x - 6, m.y + 22);
        ctx.stroke();
        if (m.y > groundScreenY - 18) {
          ctx.strokeStyle = 'rgba(220, 236, 255, 0.35)';
          ctx.beginPath();
          ctx.ellipse(m.x, groundScreenY, 6, 2, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (kind === 'lanterns') {
        const pulse = 0.6 + 0.4 * Math.sin(time * 2.5 + m.phase);
        if (m.size > 4.2) {
          blitGlow('warm', m.x, m.y, 18, 0.52 * pulse);
          ctx.fillStyle = '#ffd58a';
          ctx.beginPath();
          ctx.roundRect(m.x - 3.5, m.y - 5, 7, 10, 2);
          ctx.fill();
        } else {
          ctx.fillStyle = `rgba(255, 244, 198, ${0.85 * pulse})`;
          ctx.beginPath();
          ctx.arc(m.x, m.y, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (kind === 'spore') {
        const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(time * 2.8 + m.phase));
        blitGlow('cyan', m.x, m.y, 13, 0.55 * pulse);
        ctx.fillStyle = '#e0fffb';
        ctx.beginPath();
        ctx.arc(m.x, m.y, 2.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'snow') {
        ctx.fillStyle = 'rgba(235, 248, 255, 0.78)';
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size * 0.45, 0, Math.PI * 2);
        ctx.fill();
      } else if (kind === 'petal') {
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(time * 1.6 + m.phase);
        ctx.fillStyle = m.size > 4 ? '#f9c2cf' : '#ffebf0';
        ctx.beginPath();
        ctx.ellipse(0, 0, m.size * 0.9, m.size * 0.45, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (kind === 'leaf') {
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(time * 2.4 + m.phase);
        ctx.fillStyle = m.size > 4 ? '#d9483b' : '#f7a668';
        ctx.beginPath();
        ctx.ellipse(0, 0, m.size, m.size * 0.52, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (kind === 'breeze') {
        ctx.strokeStyle = 'rgba(255, 252, 244, 0.36)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x + 22, m.y);
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(255, 248, 238, 0.28)';
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawParticlesAndCues(world, camX, groundScreenY) {
    for (const pt of world.particles.items) {
      if (!pt.active) continue;
      const t = pt.age / pt.maxAge;
      const sx = pt.x - camX;
      if (sx < -60 || sx > width + 60) continue;
      const sy = groundScreenY + pt.y;

      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - t);
      if (pt.kind === 'ring') {
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = 2.4 * (1 - t) + 1;
        ctx.beginPath();
        ctx.arc(sx, sy, pt.size * (0.45 + t * 1.65), 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const r = Math.max(1.5, pt.size * 0.65 * (1 - t * 0.45));
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.font = '700 13px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    for (const ft of world.floatingTexts) {
      const t = ft.age / ft.maxAge;
      const sx = Math.round(ft.x - camX);
      const sy = Math.round(groundScreenY + ft.y);
      ctx.globalAlpha = Math.min(1, (1 - t) * 1.45);
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = PALETTE.ink;
      ctx.strokeText(ft.text, sx, sy);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, sx, sy);
    }
    ctx.restore();
  }

  function render(world, camX, dt) {
    const groundScreenY = Math.round(height * 0.76);
    const pal = sampleZonePalette(camX + width * 0.5);

    const shakeMag = world.shake * world.shake * 7.5;
    const shakeX = shakeMag > 0.1 ? Math.sin(world.time * 55) * shakeMag : 0;
    const shakeY = shakeMag > 0.1 ? Math.cos(world.time * 47) * shakeMag * 0.7 : 0;

    ctx.save();
    ctx.translate(Math.round(shakeX), Math.round(shakeY));

    drawBackdropsAndLandmarks(camX, groundScreenY, pal, world.time);
    drawWindColumns(world, camX, groundScreenY, world.time);
    drawPlatformsAndMechanisms(world, camX, groundScreenY, pal, world.time);
    drawPromenadeDecor(world, camX, groundScreenY, pal, world.time);
    drawCheckpoints(world, camX, groundScreenY, world.time);
    drawShrines(world, camX, groundScreenY, world.time, false);
    drawGroundAndMirrorPools(world, camX, groundScreenY, pal, world.time);
    drawSpringsSwitchesCrates(world, camX, groundScreenY);
    drawHazards(world, camX, groundScreenY, world.time);
    drawChimesAndRelics(world, camX, groundScreenY, world.time, false);
    drawCats(world, camX, groundScreenY, world.time, false);
    drawHero(world, camX, groundScreenY, dt, pal, false);
    drawAmbientAtmosphere(camX, groundScreenY, dt, world.time);
    drawParticlesAndCues(world, camX, groundScreenY);

    ctx.restore();
  }

  return {
    render,
    resize,
    getSize: () => ({ width, height }),
  };
}
