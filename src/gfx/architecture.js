// Hero-Matched 16-bit / 32-bit Nostalgic Thai-Coastal Pixel-Art Architecture & Botanical Foliage.
// All structures snap to the 2px pixel grid with #0c0e1e / color-held contours, tiled pitched roofs,
// louvered wooden shutters, Thai rooftop water tanks, accordion steel grilles, AC units, potted plants,
// pixel-cluster tropical canopies, hanging lanterns, and clean unobstructed retro shop signboards.

import {
  celShadeHex, colorHoldInk, getInkColor, softenGouacheHex, hash2, snapPx,
} from './cartoon_palette.js';

function pxRect(ctx, x, y, w, h, fill, stroke = null) {
  const rx = snapPx(x);
  const ry = snapPx(y);
  const rw = snapPx(w);
  const rh = snapPx(h);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fillRect(rx, ry, rw, rh);
  }
  if (stroke) {
    ctx.fillStyle = stroke;
    ctx.fillRect(rx, ry, rw, 2);
    ctx.fillRect(rx, ry + rh - 2, rw, 2);
    ctx.fillRect(rx, ry, 2, rh);
    ctx.fillRect(rx + rw - 2, ry, 2, rh);
  }
}

// Stepped pixel-art pitched ceramic tile roof (matches Thai shophouses & coastal cottages)
function drawPixelPitchedRoof(ctx, sx, topY, w, roofH, color, ink) {
  const rx = snapPx(sx - 6);
  const rw = snapPx(w + 12);
  const steps = Math.max(4, Math.floor(roofH / 4));
  const hiCol = celShadeHex(color, 0.25);
  const shCol = celShadeHex(color, -0.34);

  for (let i = 0; i < steps; i++) {
    const t = i / steps;
    const inset = snapPx((1 - t) * 12);
    const sy = snapPx(topY - roofH + i * 4);
    const sw = Math.max(12, rw - inset * 2);
    ctx.fillStyle = i === 0 ? hiCol : i % 2 === 0 ? color : shCol;
    ctx.fillRect(rx + inset, sy, sw, 4);
    ctx.fillStyle = ink;
    ctx.fillRect(rx + inset - 2, sy, 2, 4);
    ctx.fillRect(rx + inset + sw, sy, 2, 4);
  }
  // Ridge cap & eave trim
  ctx.fillStyle = ink;
  ctx.fillRect(rx + 10, snapPx(topY - roofH - 2), rw - 20, 2);
  ctx.fillStyle = hiCol;
  ctx.fillRect(rx + 12, snapPx(topY - roofH), rw - 24, 2);
  ctx.fillStyle = ink;
  ctx.fillRect(rx - 2, snapPx(topY), rw + 4, 2);
}

// Crisp pixel-art shuttered window with louvers, glass glint, sill, and optional terracotta pot
function drawPixelWindow(ctx, x, y, w, h, lit, shutterColor, ink, seed, districtId) {
  const wx = snapPx(x);
  const wy = snapPx(y);
  const ww = snapPx(w);
  const wh = snapPx(h);

  if (lit) {
    const warm = districtId === 'astral_terminus' ? '#9cf2ff' : '#ffd878';
    const bright = districtId === 'astral_terminus' ? '#dcfbff' : '#fff5cf';
    pxRect(ctx, wx, wy, ww, wh, warm);
    ctx.fillStyle = bright;
    ctx.fillRect(wx + 2, wy + 2, ww - 4, Math.floor(wh * 0.45));
    ctx.fillStyle = '#5c4038';
    ctx.fillRect(wx + Math.floor(ww * 0.5) - 1, wy + 2, 2, 6);
    ctx.fillRect(wx + Math.floor(ww * 0.5) - 3, wy + 8, 6, 4);
  } else {
    pxRect(ctx, wx, wy, ww, wh, '#364a63');
    ctx.fillStyle = '#526f8c';
    ctx.fillRect(wx + 2, wy + 2, ww - 4, Math.floor(wh * 0.5));
    ctx.fillStyle = 'rgba(242, 240, 232, 0.36)';
    ctx.fillRect(wx + 4, wy + 4, 6, 2);
    ctx.fillRect(wx + 4, wy + 6, 4, 4);
    ctx.fillRect(wx + 4, wy + 10, 2, 4);
  }

  // Cream frame + cross mullions + dark ink border
  pxRect(ctx, wx, wy, ww, wh, null, ink);
  ctx.fillStyle = '#e6e5de';
  ctx.fillRect(wx + 2, wy + 2, ww - 4, 2);
  ctx.fillRect(wx + Math.floor(ww * 0.5) - 1, wy + 2, 2, wh - 4);
  ctx.fillRect(wx + 2, wy + Math.floor(wh * 0.52), ww - 4, 2);

  // Wooden louvered shutters flanking window
  const shW = 8;
  pxRect(ctx, wx - shW, wy, shW, wh, shutterColor, ink);
  pxRect(ctx, wx + ww, wy, shW, wh, shutterColor, ink);
  ctx.fillStyle = celShadeHex(shutterColor, -0.35);
  for (let ly = wy + 4; ly < wy + wh - 4; ly += 4) {
    ctx.fillRect(wx - shW + 2, ly, shW - 4, 2);
    ctx.fillRect(wx + ww + 2, ly, shW - 4, 2);
  }

  // Concrete sill ledge
  pxRect(ctx, wx - 4, wy + wh, ww + 8, 6, '#e6e5de', ink);

  // Tiny terracotta pixel flower pot on sill
  if (hash2(seed, 3) > 0.52) {
    const px = snapPx(wx + ww * 0.5);
    const py = wy + wh;
    pxRect(ctx, px - 4, py - 6, 8, 6, '#c05d44', ink);
    ctx.fillStyle = '#52805e';
    ctx.fillRect(px - 6, py - 10, 12, 4);
    ctx.fillStyle = '#7db078';
    ctx.fillRect(px - 4, py - 12, 8, 4);
    if (hash2(seed, 7) > 0.45) {
      ctx.fillStyle = '#f28c96';
      ctx.fillRect(px, py - 12, 2, 2);
      ctx.fillRect(px - 4, py - 10, 2, 2);
    }
  }
}

// Crisp pixel-art striped corrugated/canvas awning with stepped scalloped valance
function drawPixelAwning(ctx, sx, awY, w, color, ink, weather, clock, baseY, isReflection) {
  const rx = snapPx(sx);
  const ry = snapPx(awY);
  const rw = snapPx(w);
  const x0 = rx - 10;
  const span = rw + 20;
  const drop = 16;

  if (!isReflection) {
    const shadeAlpha = weather.sunGlare > 0.3 && clock.nightFactor < 0.5 ? 0.24 : 0.16;
    ctx.fillStyle = `rgba(18, 22, 40, ${shadeAlpha.toFixed(2)})`;
    ctx.fillRect(rx - 4, ry + drop, rw + 8, Math.min(26, Math.max(0, baseY - (ry + drop))));
  }

  const stripeW = 14;
  const stripeCount = Math.max(5, Math.floor(span / stripeW));
  const actualW = Math.max(8, snapPx(span / stripeCount));
  const hiCol = celShadeHex(color, 0.24);
  const shCol = celShadeHex(color, -0.30);

  for (let i = 0; i < stripeCount; i++) {
    const fx = x0 + i * actualW;
    const isAlt = i % 2 === 1;
    const col = isAlt ? '#e6e5de' : softenGouacheHex(color, 0.08);
    const colSh = isAlt ? '#bfb9af' : shCol;
    const colHi = isAlt ? '#f7eae3' : hiCol;

    ctx.fillStyle = colHi;
    ctx.fillRect(fx, ry - 4, actualW, 4);
    ctx.fillStyle = col;
    ctx.fillRect(fx, ry, actualW, 10);
    ctx.fillStyle = colSh;
    ctx.fillRect(fx, ry + 10, actualW, 6);
    ctx.fillRect(fx + 2, ry + 16, actualW - 4, 2);
    ctx.fillStyle = ink;
    ctx.fillRect(fx, ry - 4, 2, 20);
    ctx.fillRect(fx + 2, ry + 18, actualW - 4, 2);
  }
  ctx.fillStyle = ink;
  ctx.fillRect(x0, ry - 6, stripeCount * actualW + 2, 2);
  ctx.fillRect(x0 + stripeCount * actualW, ry - 4, 2, 20);
}

// Crisp pixel-art AC condenser unit with spinning pixel fan
function drawPixelAcUnit(ctx, x, y, ink, time) {
  const ax = snapPx(x);
  const ay = snapPx(y);
  pxRect(ctx, ax, ay, 24, 18, '#dcd6ca', ink);
  ctx.fillStyle = '#b4aea2';
  ctx.fillRect(ax + 2, ay + 12, 20, 4);
  pxRect(ctx, ax + 4, ay + 4, 10, 10, '#2a323e');
  const frame = Math.floor(time * 10 + x) % 2;
  ctx.fillStyle = '#8b97a6';
  if (frame === 0) {
    ctx.fillRect(ax + 8, ay + 5, 2, 8);
    ctx.fillRect(ax + 5, ay + 8, 8, 2);
  } else {
    ctx.fillRect(ax + 6, ay + 6, 2, 2);
    ctx.fillRect(ax + 10, ay + 6, 2, 2);
    ctx.fillRect(ax + 8, ay + 8, 2, 2);
    ctx.fillRect(ax + 6, ay + 10, 2, 2);
    ctx.fillRect(ax + 10, ay + 10, 2, 2);
  }
  ctx.fillStyle = '#6c727d';
  ctx.fillRect(ax + 16, ay + 4, 4, 2);
  ctx.fillRect(ax + 16, ay + 8, 4, 2);
  ctx.fillRect(ax + 16, ay + 12, 4, 2);
}

// Crisp pixel-art sidewalk potted tropical plant with bougainvillea blossoms
function drawPixelPlant(ctx, x, baseY, ink, time, seed) {
  const px = snapPx(x);
  const py = snapPx(baseY);
  const sway = Math.sin(time * 2 + seed) > 0.35 ? 2 : 0;

  pxRect(ctx, px - 6, py - 12, 12, 12, '#c05d44', ink);
  pxRect(ctx, px - 8, py - 16, 16, 6, '#df7c5a', ink);

  const leafDark = '#2d5444';
  const leafMid = '#4c805e';
  const leafHi = '#84b578';
  pxRect(ctx, px - 10 + sway, py - 26, 20, 10, leafDark, ink);
  ctx.fillStyle = leafMid;
  ctx.fillRect(px - 8 + sway, py - 28, 16, 8);
  ctx.fillStyle = leafHi;
  ctx.fillRect(px - 6 + sway, py - 30, 8, 4);
  ctx.fillRect(px + 2 + sway, py - 26, 6, 4);
  if (hash2(seed, 31) > 0.5) {
    ctx.fillStyle = '#d9546c';
    ctx.fillRect(px - 6 + sway, py - 26, 4, 4);
    ctx.fillRect(px + 4 + sway, py - 24, 4, 4);
  }
}

// Authentic pixel-art Thai rooftop water tank (แท้งก์น้ำ), TV antenna, or chimney
function drawRooftopDetail(ctx, sx, topY, w, ink, seed) {
  const rx = snapPx(sx);
  const ry = snapPx(topY);
  if (seed % 3 === 0) {
    const tx = rx + snapPx(w * 0.72);
    ctx.fillStyle = ink;
    ctx.fillRect(tx + 2, ry - 20, 2, 8);
    ctx.fillRect(tx + 12, ry - 20, 2, 8);
    pxRect(ctx, tx, ry - 38, 16, 20, '#4f86a6', ink);
    ctx.fillStyle = '#7bb4cc';
    ctx.fillRect(tx + 2, ry - 36, 4, 16);
    pxRect(ctx, tx + 4, ry - 42, 8, 4, '#36607a', ink);
  } else if (seed % 3 === 1) {
    const ax = rx + 26;
    ctx.fillStyle = ink;
    ctx.fillRect(ax, ry - 40, 2, 24);
    ctx.fillRect(ax - 8, ry - 36, 18, 2);
    ctx.fillRect(ax - 5, ry - 30, 12, 2);
  } else {
    const cx = rx + 20;
    pxRect(ctx, cx, ry - 34, 16, 18, '#8a6c62', ink);
    pxRect(ctx, cx - 2, ry - 38, 20, 6, '#3c424c', ink);
  }
}

// Crisp pixel-art shop signboard (raised cleanly at awY - 36 so awnings/cats/NPCs never block text!)
function drawPixelSignboard(ctx, s, sx, awY, ink, pal) {
  ctx.save();
  ctx.font = '700 10.5px "JetBrains Mono", "Sarabun", monospace';
  const tw = Math.ceil(ctx.measureText(s.label).width);
  const bw = snapPx(tw + 20);
  const bh = 22;
  const cx = snapPx(sx + s.w * 0.5);
  const sy = snapPx(awY - 36);

  ctx.fillStyle = 'rgba(12, 14, 30, 0.34)';
  ctx.fillRect(cx - bw * 0.5 + 2, sy + 4, bw, bh);

  const isNeon = s.kind === 'arcade' || s.district === 'night_market' || s.district === 'astral_terminus';
  const bg = isNeon ? '#1c2440' : '#f4ece0';
  const border = isNeon ? (s.district === 'astral_terminus' ? '#7ff2ff' : '#f07468') : '#0c0e1e';
  const inner = isNeon ? '#314070' : '#c0413e';

  pxRect(ctx, cx - bw * 0.5, sy, bw, bh, bg, border);
  ctx.fillStyle = inner;
  ctx.fillRect(cx - bw * 0.5 + 4, sy + 4, 2, 2);
  ctx.fillRect(cx + bw * 0.5 - 6, sy + 4, 2, 2);
  ctx.fillRect(cx - bw * 0.5 + 4, sy + bh - 6, 2, 2);
  ctx.fillRect(cx + bw * 0.5 - 6, sy + bh - 6, 2, 2);

  ctx.fillStyle = isNeon ? (pal.lampGlow > 0.25 ? '#ffeaa8' : '#e6eef8') : '#1c1926';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(s.label, cx, sy + bh * 0.5 + 1);
  ctx.restore();
}

// Crisp pixel-cluster botanical foliage canopy (Eastward / A Space for the Unbound pixel trees)
function drawPixelFoliageCluster(ctx, cx, cy, rx, ry, baseColor, ink, time, seed, isReflection) {
  const sway = Math.sin(time * 1.4 + seed) > 0.25 ? 2 : 0;
  const darkCol = celShadeHex(baseColor, -0.36);
  const midCol = softenGouacheHex(baseColor, 0.08);
  const hiCol = celShadeHex(baseColor, 0.34);
  const sunFlecks = celShadeHex(baseColor, 0.55);

  const puffs = [
    [-0.55, 0.14, 0.44, 0.44],
    [0.55, 0.14, 0.44, 0.44],
    [-0.32, -0.22, 0.46, 0.46],
    [0.32, -0.22, 0.46, 0.46],
    [0, -0.36, 0.50, 0.48],
    [0, 0.08, 0.62, 0.42],
  ];

  if (!isReflection) {
    ctx.fillStyle = ink;
    for (const [ox, oy, pw, ph] of puffs) {
      const px = snapPx(cx + sway + ox * rx - pw * rx);
      const py = snapPx(cy + oy * ry - ph * ry);
      const w = snapPx(pw * rx * 2);
      const h = snapPx(ph * ry * 2);
      ctx.fillRect(px - 2, py + 2, w + 4, h - 4);
      ctx.fillRect(px + 2, py - 2, w - 4, h + 4);
    }
  }

  ctx.fillStyle = darkCol;
  for (const [ox, oy, pw, ph] of puffs) {
    const px = snapPx(cx + sway + ox * rx - pw * rx);
    const py = snapPx(cy + oy * ry - ph * ry);
    ctx.fillRect(px, py, snapPx(pw * rx * 2), snapPx(ph * ry * 2));
  }

  ctx.fillStyle = midCol;
  for (const [ox, oy, pw, ph] of puffs) {
    const px = snapPx(cx + sway + ox * rx - pw * rx * 0.85);
    const py = snapPx(cy + oy * ry - ph * ry * 0.95);
    ctx.fillRect(px, py, snapPx(pw * rx * 1.7), snapPx(ph * ry * 1.4));
  }

  ctx.fillStyle = hiCol;
  for (const [ox, oy, pw, ph] of puffs) {
    if (oy > 0.1) continue;
    const px = snapPx(cx + sway + ox * rx - pw * rx * 0.6);
    const py = snapPx(cy + oy * ry - ph * ry * 0.95);
    ctx.fillRect(px, py, snapPx(pw * rx * 1.15), snapPx(ph * ry * 0.7));
  }

  ctx.fillStyle = sunFlecks;
  for (let i = 0; i < 9; i++) {
    const lx = snapPx(cx + sway + (hash2(seed + i, 5) - 0.5) * rx * 1.45);
    const ly = snapPx(cy - ry * 0.68 + hash2(seed + i, 13) * ry * 0.72);
    ctx.fillRect(lx, ly, 4, 2);
  }
}

export function drawCartoonStructure(ctx, s, camX, groundScreenY, width, pal, weather, clock, time, textures, isReflection = false) {
  const sx = snapPx(s.x - camX);
  if (sx + s.w < -110 || sx > width + 110) return;

  const baseY = snapPx(groundScreenY + s.baseY);
  const topY = snapPx(baseY - s.h);
  const sw = snapPx(s.w);
  const sh = snapPx(s.h);
  const ink = getInkColor(clock.nightFactor, weather.rainIntensity, isReflection ? 0.52 : 0.96);
  const heldInk = colorHoldInk(s.color, clock.nightFactor, isReflection ? 0.45 : 0.94);
  const wallBase = softenGouacheHex(s.color, 0.12);
  const wallShade = celShadeHex(s.color, -0.34);
  const wallHi = celShadeHex(s.color, 0.24);
  const lit = pal.lampGlow > 0.28 || s.district === 'night_market' || s.district === 'astral_terminus';
  const seed = Math.round(s.x * 0.1);

  // ---- 1. ANCIENT BANYAN & COASTAL PINE GROVES ----
  if (s.kind === 'banyan' || s.kind === 'pine_grove') {
    const cx = snapPx(sx + sw * 0.5);
    if (s.kind === 'banyan') {
      const trunkW = 34;
      pxRect(ctx, cx - 18, baseY - 102, trunkW, 102, '#694e3f', ink);
      ctx.fillStyle = '#4a342a';
      ctx.fillRect(cx - 16, baseY - 100, 10, 98);
      ctx.fillStyle = '#8b6a55';
      ctx.fillRect(cx + 6, baseY - 100, 6, 98);
      pxRect(ctx, cx - 30, baseY - 16, 60, 16, '#5c4335', ink);

      ctx.fillStyle = '#5a4437';
      for (let i = -3; i <= 3; i++) {
        if (i === 0) continue;
        const rx = cx + i * 16;
        const sway = Math.sin(time * 1.5 + i + seed) > 0.3 ? 2 : 0;
        ctx.fillRect(rx + sway, baseY - 110, 2, 76 + (Math.abs(i) % 2) * 14);
      }

      drawPixelFoliageCluster(ctx, cx, baseY - 128, sw * 0.62, 60, s.color, ink, time, seed, isReflection);
      drawPixelFoliageCluster(ctx, cx - 36, baseY - 102, sw * 0.34, 38, s.awningColor, ink, time, seed + 5, isReflection);
      drawPixelFoliageCluster(ctx, cx + 38, baseY - 104, sw * 0.34, 38, s.color, ink, time, seed + 9, isReflection);

      // Authentic Thai sacred colorful cloth sashes (ผ้าผูกต้นโพธิ์/ต้นไทร) wrapped around trunk
      pxRect(ctx, cx - 20, baseY - 46, 38, 6, '#e04f47', ink);
      pxRect(ctx, cx - 20, baseY - 40, 38, 6, '#f5cc58', ink);
      pxRect(ctx, cx - 20, baseY - 34, 38, 6, '#5bb58a', ink);
    } else {
      const trees = [-32, 4, 38];
      trees.forEach((off, idx) => {
        const tx = snapPx(cx + off);
        const th = snapPx(sh * (idx === 1 ? 0.96 : 0.78));
        pxRect(ctx, tx - 6, baseY - 70, 12, 70, '#5e4538', ink);
        ctx.fillStyle = '#402d24';
        ctx.fillRect(tx - 4, baseY - 68, 4, 66);
        for (let t = 0; t < 4; t++) {
          const ty = snapPx(baseY - 56 - t * (th * 0.19));
          const tw = snapPx((54 - t * 10) * (idx === 1 ? 1.1 : 0.9));
          const col = t >= 2 ? celShadeHex(s.color, 0.22) : s.color;
          pxRect(ctx, tx - tw, ty - 16, tw * 2, 16, col, ink);
          ctx.fillStyle = celShadeHex(col, -0.30);
          ctx.fillRect(tx - tw + 2, ty - 6, tw * 2 - 4, 4);
          ctx.fillStyle = celShadeHex(col, 0.35);
          ctx.fillRect(tx - tw + 6, ty - 14, Math.max(8, tw - 4), 4);
        }
      });
    }
    return;
  }

  // ---- 2. CAPE BEACON LIGHTHOUSE ----
  if (s.kind === 'lighthouse') {
    const cx = snapPx(sx + sw * 0.5);
    const botW = 68;
    const topW = 42;
    const segs = 6;
    const segH = snapPx((sh - 64) / segs);
    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const w0 = snapPx(botW + (topW - botW) * t0);
      const y0 = snapPx(baseY - (i + 1) * segH);
      const isRed = i % 2 === 1;
      const baseCol = isRed ? '#c0413e' : '#e6e5de';
      pxRect(ctx, cx - w0 * 0.5, y0, w0, segH + 2, baseCol, ink);
      ctx.fillStyle = celShadeHex(baseCol, -0.32);
      ctx.fillRect(cx - w0 * 0.5 + 2, y0 + 2, Math.floor(w0 * 0.28), segH - 2);
      ctx.fillStyle = celShadeHex(baseCol, 0.25);
      ctx.fillRect(cx + w0 * 0.14, y0 + 2, Math.floor(w0 * 0.26), segH - 2);
    }

    const galY = snapPx(topY + 58);
    pxRect(ctx, cx - 32, galY, 64, 8, '#323f43', ink);
    pxRect(ctx, cx - 22, galY - 26, 44, 26, '#fff4bf', ink);
    ctx.fillStyle = '#0c0e1e';
    ctx.fillRect(cx - 8, galY - 26, 2, 26);
    ctx.fillRect(cx + 6, galY - 26, 2, 26);
    drawPixelPitchedRoof(ctx, cx - 20, galY - 26, 40, 22, '#c0413e', ink);
    ctx.fillStyle = ink;
    ctx.fillRect(cx - 2, galY - 58, 4, 12);

    if (!isReflection) {
      const beamAlpha = Math.max(0.14, pal.lampGlow * 0.36);
      const beamDir = Math.sin(time * 0.55) >= 0 ? 1 : -1;
      const beamGrad = ctx.createLinearGradient(cx, galY - 12, cx + beamDir * 360, galY - 12);
      beamGrad.addColorStop(0, `rgba(255, 240, 178, ${beamAlpha.toFixed(3)})`);
      beamGrad.addColorStop(1, 'rgba(255, 232, 148, 0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(cx, galY - 14);
      ctx.lineTo(cx + beamDir * 360, galY - 82);
      ctx.lineTo(cx + beamDir * 360, galY + 54);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.globalAlpha = Math.min(0.95, 0.5 + pal.lampGlow * 0.45);
      ctx.drawImage(textures.glowEverlight, cx - 68, galY - 80, 136, 136);
      ctx.restore();
    }

    pxRect(ctx, cx - 10, baseY - 34, 20, 34, '#5a3f32', ink);
    ctx.fillStyle = '#f5cc66';
    ctx.fillRect(cx + 4, baseY - 18, 2, 4);
    return;
  }

  // ---- 3. SLEEPER CAR NO. 7 ----
  if (s.kind === 'train_car') {
    const carY = snapPx(baseY - 110);
    const carH = 88;
    ctx.fillStyle = '#323f43';
    ctx.fillRect(sx - 18, baseY - 6, sw + 36, 6);
    for (let t = sx - 12; t < sx + sw + 16; t += 16) {
      ctx.fillStyle = '#5c4637';
      ctx.fillRect(t, baseY - 4, 8, 4);
    }
    const wheels = [sx + 34, sx + 74, sx + sw - 74, sx + sw - 34];
    for (const wx of wheels) {
      pxRect(ctx, wx - 12, baseY - 22, 24, 18, '#2b333d', ink);
      pxRect(ctx, wx - 6, baseY - 18, 12, 10, '#62707d', ink);
    }

    pxRect(ctx, sx, carY, sw, carH, '#365875', ink);
    ctx.fillStyle = '#253f56';
    ctx.fillRect(sx + 2, carY + 58, sw - 4, 28);
    pxRect(ctx, sx + 2, carY + 46, sw - 4, 10, '#e6b85c', ink);
    pxRect(ctx, sx - 6, carY - 12, sw + 12, 14, '#52615a', ink);
    ctx.fillStyle = '#77b1a5';
    ctx.fillRect(sx - 2, carY - 10, sw + 4, 4);

    for (let wx = sx + 20; wx < sx + sw - 34; wx += 44) {
      pxRect(ctx, wx, carY + 14, 28, 26, lit ? '#ffdf86' : '#65859e', ink);
      ctx.fillStyle = '#e6e5de';
      ctx.fillRect(wx + 2, carY + 26, 24, 2);
      ctx.fillStyle = '#c0413e';
      ctx.fillRect(wx + 2, carY + 16, 4, 22);
      ctx.fillRect(wx + 22, carY + 16, 4, 22);
    }
    drawPixelSignboard(ctx, s, sx, carY + 14, ink, pal);
    return;
  }

  // ---- 4. CANAL VIADUCT ----
  if (s.kind === 'viaduct') {
    pxRect(ctx, sx, topY, sw, 36, '#6e6a65', ink);
    ctx.fillStyle = '#8c877f';
    ctx.fillRect(sx + 2, topY + 2, sw - 4, 8);
    for (let px = sx + 4; px < sx + sw - 8; px += 22) {
      pxRect(ctx, px, topY - 14, 4, 14, '#323f43');
    }
    pxRect(ctx, sx, topY - 16, sw, 4, '#323f43', ink);
    const cols = 3;
    const span = snapPx(sw / cols);
    for (let i = 0; i <= cols; i++) {
      const px = snapPx(sx + i * span - (i === cols ? 22 : 0));
      pxRect(ctx, px, topY + 34, 22, baseY - (topY + 34), '#5e5a55', ink);
      ctx.fillStyle = '#423f3c';
      ctx.fillRect(px + 2, topY + 36, 6, baseY - (topY + 38));
    }
    drawPixelSignboard(ctx, s, sx, topY + 46, ink, pal);
    return;
  }

  // ---- 5. SUNLIT SKATE PLAZA ----
  if (s.kind === 'skate_bowl') {
    pxRect(ctx, sx, baseY - 46, sw, 46, '#969c98', ink);
    ctx.fillStyle = '#b4bab4';
    ctx.fillRect(sx + 2, baseY - 44, sw - 4, 6);
    ctx.fillStyle = '#4c88a6';
    ctx.fillRect(sx + 28, baseY - 30, sw - 56, 26);
    ctx.fillStyle = '#c0413e';
    ctx.fillRect(sx + 40, baseY - 22, 34, 8);
    ctx.fillStyle = '#f5cc58';
    ctx.fillRect(sx + 84, baseY - 26, 24, 10);
    pxRect(ctx, sx + 12, baseY - 56, sw - 24, 4, '#323f43', ink);
    drawPixelSignboard(ctx, s, sx, baseY - 34, ink, pal);
    return;
  }

  // ---- 6. HARBOR TRAWLER DOCK & SALT-FLAT STILT PIER ----
  if (s.kind === 'trawler_dock' || s.kind === 'stilt_pier') {
    const deckY = snapPx(groundScreenY + s.awningY);
    for (let px = sx + 14; px <= sx + sw - 14; px += 46) {
      pxRect(ctx, px - 6, deckY + 12, 12, baseY - deckY - 12, '#694e3a', ink);
      ctx.fillStyle = '#4a3526';
      ctx.fillRect(px - 4, deckY + 14, 4, baseY - deckY - 16);
    }
    pxRect(ctx, sx - 10, deckY - 14, sw + 20, 26, s.awningColor, ink);
    ctx.fillStyle = celShadeHex(s.awningColor, 0.25);
    ctx.fillRect(sx - 8, deckY - 12, sw + 16, 6);
    pxRect(ctx, sx + 22, baseY - 24, 24, 24, '#b87d4b', ink);
    pxRect(ctx, sx + 48, baseY - 18, 18, 18, '#966238', ink);
    pxRect(ctx, sx + sw - 46, baseY - 22, 22, 22, '#77b1a5', ink);
    drawPixelSignboard(ctx, s, sx, deckY + 2, ink, pal);
    return;
  }

  // ---- 7. CLOUD CLOCKTOWER ----
  if (s.kind === 'clocktower') {
    pxRect(ctx, sx + 14, topY + 62, sw - 28, sh - 62, wallBase, ink);
    if (textures.stuccoPattern) {
      ctx.fillStyle = textures.stuccoPattern;
      ctx.fillRect(sx + 16, topY + 64, sw - 32, sh - 66);
    }
    ctx.fillStyle = wallShade;
    ctx.fillRect(sx + 16, topY + 64, 18, sh - 66);
    ctx.fillStyle = wallHi;
    ctx.fillRect(sx + sw - 28, topY + 64, 12, sh - 66);

    drawPixelPitchedRoof(ctx, sx + 12, topY + 62, sw - 24, 52, '#3d5370', ink);
    const cx = snapPx(sx + sw * 0.5);
    const cy = snapPx(topY + 114);
    pxRect(ctx, cx - 26, cy - 26, 52, 52, '#f5eee0', ink);
    pxRect(ctx, cx - 22, cy - 22, 44, 44, '#fffaf0', '#b88b48');
    const hrAngle = ((clock.minutes % 720) / 720) * Math.PI * 2 - Math.PI * 0.5;
    const mnAngle = ((clock.minutes % 60) / 60) * Math.PI * 2 - Math.PI * 0.5;
    ctx.strokeStyle = '#0c0e1e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(hrAngle) * 12, cy + Math.sin(hrAngle) * 12);
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(mnAngle) * 17, cy + Math.sin(mnAngle) * 17);
    ctx.stroke();
    pxRect(ctx, cx - 14, baseY - 46, 28, 46, lit ? '#ffdf88' : '#3d4c63', ink);
    drawPixelSignboard(ctx, s, sx, groundScreenY + s.awningY, ink, pal);
    return;
  }

  // ---- 8. ASTRAL HORIZON MIRROR SPIRE ----
  if (s.kind === 'monolith') {
    const cx = snapPx(sx + sw * 0.5);
    pxRect(ctx, cx - 32, baseY - 22, 64, 22, '#2d3b6b', ink);
    pxRect(ctx, cx - 20, topY + 34, 40, sh - 54, '#3c4d8a', ink);
    ctx.fillStyle = '#5c72bf';
    ctx.fillRect(cx - 10, topY + 38, 12, sh - 62);
    pxRect(ctx, cx - 12, topY + 14, 24, 20, '#5c72bf', ink);
    pxRect(ctx, cx - 6, topY, 12, 14, '#9ef6ff', ink);
    const pulse = 0.55 + Math.sin(time * 2.6) * 0.35;
    ctx.fillStyle = `rgba(148, 246, 255, ${pulse.toFixed(2)})`;
    ctx.fillRect(cx - 4, topY + 46, 8, sh - 84);
    if (!isReflection) {
      ctx.save();
      ctx.globalAlpha = 0.48 + pulse * 0.36;
      ctx.drawImage(textures.glowCyan, cx - 72, topY - 40, 144, 144);
      ctx.restore();
    }
    return;
  }

  // ---- 9. THAI SPIRIT SHRINE (ศาลเจ้า / ศาลพระภูมิทรงไทย) ----
  if (s.kind === 'shrine') {
    const cx = snapPx(sx + sw * 0.5);
    pxRect(ctx, sx + 12, baseY - 12, sw - 24, 12, '#dcd3c4', ink);
    pxRect(ctx, sx + 22, baseY - 68, sw - 44, 56, '#261b26', ink);
    pxRect(ctx, sx + 28, baseY - 62, sw - 56, 46, lit ? '#f7b862' : '#8a4c3e', ink);
    pxRect(ctx, sx + 18, baseY - 70, 10, 58, '#c0413e', ink);
    pxRect(ctx, sx + sw - 28, baseY - 70, 10, 58, '#c0413e', ink);

    const tierY = [baseY - 94, baseY - 114, baseY - 130];
    const tierW = [sw + 16, sw - 12, sw - 44];
    tierY.forEach((ty, idx) => {
      const tw = snapPx(tierW[idx]);
      pxRect(ctx, cx - tw * 0.5, ty, tw, 12, idx % 2 === 0 ? '#b83c36' : '#d65242', ink);
      ctx.fillStyle = '#f2be54';
      ctx.fillRect(cx - tw * 0.5 - 4, ty - 4, 6, 6);
      ctx.fillRect(cx + tw * 0.5 - 2, ty - 4, 6, 6);
      ctx.fillRect(cx - tw * 0.5 + 2, ty + 8, tw - 4, 2);
    });
    pxRect(ctx, cx - 4, baseY - 144, 8, 16, '#f2be54', ink);

    if (!isReflection) {
      ctx.fillStyle = 'rgba(242, 240, 232, 0.55)';
      for (let i = 0; i < 3; i++) {
        const phase = (time * 0.7 + i * 0.33) % 1;
        const ix = snapPx(cx + Math.sin(time * 2 + i) * 6);
        const iy = snapPx(baseY - 26 - phase * 36);
        ctx.fillRect(ix, iy, 2, 4);
      }
    }
    const awY = groundScreenY + s.awningY;
    drawPixelAwning(ctx, sx, awY, sw, s.awningColor, ink, weather, clock, baseY, isReflection);
    if (s.lanterns) {
      for (let i = 0; i < 3; i++) {
        const lx = snapPx(sx + 28 + i * ((sw - 56) * 0.5));
        pxRect(ctx, lx - 5, awY + 20, 10, 14, '#ffd26b', ink);
        ctx.fillStyle = '#fff9df';
        ctx.fillRect(lx - 2, awY + 22, 4, 8);
      }
    }
    if (!isReflection && s.label) drawPixelSignboard(ctx, s, sx, awY, ink, pal);
    return;
  }

  // ---- 10. STANDARD PIXEL SHOPHOUSES, CAFES, ARCADES, COTTAGES, STATION HALL, MARKET STALLS ----
  pxRect(ctx, sx, topY, sw, sh, wallBase, heldInk);

  if (textures.stuccoPattern) {
    ctx.fillStyle = s.kind === 'shophouse' && seed % 2 === 0 ? textures.brickPattern : textures.stuccoPattern;
    ctx.fillRect(sx + 2, topY + 2, sw - 4, sh - 4);
  }

  ctx.fillStyle = wallShade;
  ctx.fillRect(sx + 2, topY + 2, 14, sh - 4);
  ctx.fillStyle = wallHi;
  ctx.fillRect(sx + sw - 12, topY + 2, 10, sh - 4);

  if (s.stories >= 2) {
    for (let st = 1; st < s.stories; st++) {
      const ly = snapPx(baseY - 76 - st * 54);
      if (ly > topY + 14) {
        ctx.fillStyle = '#e6e5de';
        ctx.fillRect(sx + 2, ly, sw - 4, 4);
        ctx.fillStyle = heldInk;
        ctx.fillRect(sx + 2, ly + 4, sw - 4, 2);
      }
    }
  }

  const roofColor = s.kind === 'arcade' || s.district === 'astral_terminus'
    ? '#29355c'
    : s.awningColor;
  drawPixelPitchedRoof(ctx, sx, topY, sw, 18, roofColor, ink);

  if (!isReflection && (s.kind === 'shophouse' || s.kind === 'cafe' || s.kind === 'cottage')) {
    drawRooftopDetail(ctx, sx, topY, sw, ink, seed);
  }

  if (s.kind === 'shophouse' || s.kind === 'cafe' || s.kind === 'arcade' || s.kind === 'cottage' || s.kind === 'station_hall') {
    const winRows = Math.max(1, Math.min(2, s.stories - 1));
    const cols = Math.max(2, Math.floor((sw - 28) / 62));
    const cellW = (sw - 24) / cols;
    const shutterCol = s.district === 'aow_lom'
      ? '#3c7a96'
      : s.kind === 'cafe'
        ? '#963b36'
        : '#374d4c';

    for (let r = 0; r < winRows; r++) {
      const wy = snapPx(topY + 24 + r * 54);
      if (wy + 34 > baseY - 82) continue;
      for (let c = 0; c < cols; c++) {
        const wx = snapPx(sx + 12 + c * cellW + (cellW - 28) * 0.5);
        const wLit = lit && (hash2(seed + c, r + 1) > 0.25 || s.district === 'night_market');
        drawPixelWindow(ctx, wx, wy, 28, 30, wLit, shutterCol, ink, seed + c * 7 + r, s.district);
      }
      if (r === 1 && s.kind === 'shophouse') {
        const by = wy + 26;
        ctx.fillStyle = ink;
        ctx.fillRect(sx + 16, by, sw - 32, 2);
        ctx.fillRect(sx + 16, by + 12, sw - 32, 2);
        for (let bx = sx + 20; bx < sx + sw - 20; bx += 8) {
          ctx.fillRect(bx, by, 2, 12);
        }
      }
    }

    if (!isReflection && (s.kind === 'shophouse' || s.kind === 'cafe' || s.kind === 'arcade')) {
      drawPixelAcUnit(ctx, sx + sw - 36, Math.min(baseY - 122, topY + 76), ink, time);
    }

    if (!isReflection && (s.kind === 'shophouse' || s.kind === 'cafe' || s.kind === 'arcade') && seed % 2 === 0) {
      const bladeX = sx + sw + 2;
      const bladeY = topY + 40;
      const bladeCol = s.kind === 'arcade' ? '#e04f6d' : '#4a7a78';
      pxRect(ctx, bladeX, bladeY, 14, 34, bladeCol, ink);
      ctx.fillStyle = '#f7eae3';
      ctx.fillRect(bladeX + 4, bladeY + 6, 6, 4);
      ctx.fillRect(bladeX + 4, bladeY + 14, 6, 4);
      ctx.fillRect(bladeX + 4, bladeY + 22, 6, 4);
    }
  }

  // Ground-floor storefront opening + Thai accordion steel gate + warm interior glow
  const shopY = snapPx(baseY - 58);
  const shopH = 58;
  const shopW = Math.max(46, sw - 32);
  const shopX = snapPx(sx + (sw - shopW) * 0.5);

  if (s.kind !== 'greenhouse') {
    if (lit || s.kind === 'cafe' || s.kind === 'market_stall' || s.kind === 'arcade') {
      const glowFill = s.kind === 'arcade' || s.district === 'astral_terminus' ? '#4e8ea8' : '#e6a856';
      pxRect(ctx, shopX, shopY, shopW, shopH, glowFill, ink);
      ctx.fillStyle = s.kind === 'arcade' || s.district === 'astral_terminus' ? '#92f0ff' : '#fff0bd';
      ctx.fillRect(shopX + 4, shopY + 4, shopW - 8, 22);
      ctx.fillStyle = celShadeHex(glowFill, -0.35);
      ctx.fillRect(shopX + 4, shopY + 36, shopW - 8, 20);
      ctx.fillStyle = '#5c4036';
      ctx.fillRect(shopX + 8, shopY + 28, shopW - 16, 4);
    } else {
      pxRect(ctx, shopX, shopY, shopW, shopH, '#364454', ink);
      ctx.fillStyle = '#4e6378';
      ctx.fillRect(shopX + 4, shopY + 4, shopW - 8, 24);
    }

    if (!isReflection && s.kind === 'shophouse') {
      const gateW = 22;
      pxRect(ctx, shopX + 2, shopY + 2, gateW, shopH - 4, '#52615a', ink);
      ctx.fillStyle = '#323f43';
      for (let gx = shopX + 6; gx < shopX + gateW; gx += 4) {
        ctx.fillRect(gx, shopY + 4, 2, shopH - 8);
      }
    }

    pxRect(ctx, shopX, shopY, shopW, shopH, null, ink);
    ctx.fillStyle = ink;
    ctx.fillRect(snapPx(shopX + shopW * 0.68), shopY, 2, shopH);

    if (!isReflection && pal.lampGlow > 0.25) {
      const spillSprite = s.kind === 'arcade' || s.district === 'astral_terminus' ? textures.glowCyan : textures.glowAmber;
      ctx.save();
      ctx.globalAlpha = pal.lampGlow * 0.24;
      ctx.drawImage(spillSprite, shopX - 18, baseY - 34, shopW + 36, 72);
      ctx.restore();
    }

    if (!isReflection && (s.kind === 'market_stall' || s.kind === 'cafe')) {
      ctx.fillStyle = 'rgba(247, 244, 236, 0.58)';
      for (let k = 0; k < 3; k++) {
        const phase = (time * 1.1 + k * 0.33 + seed * 0.1) % 1;
        const stx = snapPx(shopX + 24 + k * 20 + Math.sin(time * 3 + k) * 4);
        const sty = snapPx(baseY - 22 - phase * 26);
        ctx.fillRect(stx, sty, 4, 4);
      }
    }

    if (!isReflection && hash2(seed, 19) > 0.28) {
      drawPixelPlant(ctx, sx + 8, baseY, ink, time, seed);
    }
    if (!isReflection && (s.kind === 'cafe' || s.kind === 'market_stall')) {
      pxRect(ctx, sx + sw - 22, baseY - 12, 12, 4, '#c0413e', ink);
      ctx.fillStyle = ink;
      ctx.fillRect(sx + sw - 20, baseY - 8, 2, 8);
      ctx.fillRect(sx + sw - 14, baseY - 8, 2, 8);
    }
  }

  // ---- 11. STRIPED PIXEL AWNING / CANOPY SHELTER ----
  if (s.hasAwning && s.kind !== 'banyan' && s.kind !== 'pine_grove' && s.kind !== 'lighthouse' && s.kind !== 'monolith' && s.kind !== 'trawler_dock' && s.kind !== 'stilt_pier') {
    const awY = groundScreenY + s.awningY;
    drawPixelAwning(ctx, sx, awY, sw, s.awningColor, ink, weather, clock, baseY, isReflection);
  }

  // ---- 12. HANGING PIXEL PAPER LANTERNS ----
  if (s.lanterns) {
    const awY = snapPx(groundScreenY + s.awningY + 18);
    const lCount = Math.max(3, Math.floor(sw / 46));
    ctx.fillStyle = ink;
    ctx.fillRect(sx + 10, awY - 2, sw - 20, 2);

    for (let i = 0; i < lCount; i++) {
      const frac = i / Math.max(1, lCount - 1);
      const lx = snapPx(sx + 22 + frac * (sw - 44));
      const sagY = snapPx(awY + Math.sin(frac * Math.PI) * 4);
      const sway = Math.sin(time * 2.4 + i + s.x * 0.01) > 0.35 ? 2 : 0;
      const glow = 0.42 + pal.lampGlow * 0.58;

      if (!isReflection && glow > 0.42) {
        const haloR = 30 + weather.mistDensity * 26 + pal.lampGlow * 16;
        const sprite = s.district === 'astral_terminus'
          ? textures.glowCyan
          : s.district === 'night_market'
            ? textures.glowCrimson
            : textures.glowAmber;
        ctx.save();
        ctx.globalAlpha = Math.min(0.84, glow * 0.62);
        ctx.drawImage(sprite, lx + sway - haloR, sagY + 8 - haloR, haloR * 2, haloR * 2);
        ctx.restore();
      }

      const lCol = s.district === 'astral_terminus' ? '#8ef0ff' : s.district === 'night_market' ? '#e85244' : '#f7c862';
      pxRect(ctx, lx + sway - 6, sagY + 2, 12, 14, lCol, ink);
      ctx.fillStyle = '#fff9df';
      ctx.fillRect(lx + sway - 2, sagY + 4, 4, 8);
      ctx.fillStyle = '#1f292f';
      ctx.fillRect(lx + sway - 4, sagY, 8, 2);
      ctx.fillStyle = '#c0413e';
      ctx.fillRect(lx + sway, sagY + 16, 2, 6);
    }
  }

  // ---- 13. RETRO PIXEL SHOP SIGNBOARD ----
  if (!isReflection && s.label && s.kind !== 'lighthouse' && s.kind !== 'monolith' && s.kind !== 'banyan' && s.kind !== 'pine_grove') {
    const awY = groundScreenY + s.awningY;
    drawPixelSignboard(ctx, s, sx, awY, ink, pal);
  }
}
