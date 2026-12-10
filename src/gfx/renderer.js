// Realmwalker: City of Tides — Unified 16-bit/32-bit Nostalgic Pixel-Art 2D Sidescrolling Renderer.
// Harmonizes sky dithering, sculpted pixel cumulus clouds, multi-plane pixel skylines, Thai utility poles,
// authentic pixel-art architecture, 1:1 protagonist sprite + 2x pixel cast, gap-aligned streetlamps,
// crisp 5-slab pixel puddle reflections, cached vignette, and atmospheric weather lighting.

import {
  STRUCTURES, PUDDLES, GUIDE_NPCS, BENCHES, KEEPSAKES,
  districtAtX, groundYAt,
} from '../data/world_data.js';
import { computeLightingPalette } from '../sim/weather.js';
import { celShadeHex, getInkColor, hash2, snapPx } from './cartoon_palette.js';
import { createTextureBank } from './textures.js';
import { createHeroSpriteBank } from './sprite_sheet.js';
import { drawCartoonStructure } from './architecture.js';
import {
  drawCartoonPedestrian, drawCartoonGuideNpc, drawCartoonCat, drawCartoonSeagull, drawCartoonHero,
} from './actors.js';

// Precompute gap-aligned streetlamp X positions so lamps NEVER overlap shop signboards!
function buildStreetlampPositions() {
  const lamps = [];
  for (let i = 0; i < STRUCTURES.length - 1; i++) {
    const a = STRUCTURES[i];
    const b = STRUCTURES[i + 1];
    if (a.district !== b.district) continue;
    const gapStart = a.x + a.w;
    const gapEnd = b.x;
    if (gapEnd - gapStart >= 36) {
      lamps.push(Math.round((gapStart + gapEnd) * 0.5));
    }
  }
  return lamps;
}
const LAMP_POSITIONS = buildStreetlampPositions();

function createParticlePools() {
  const drops = [];
  for (let i = 0; i < 180; i++) {
    drops.push({
      x: Math.random() * 1800,
      y: Math.random() * 960,
      len: 14 + Math.random() * 18,
      spd: 600 + Math.random() * 300,
      layer: i % 3,
    });
  }
  const splashes = [];
  for (let i = 0; i < 36; i++) {
    splashes.push({
      x: Math.random() * 1600,
      yOffset: 4 + Math.random() * 64,
      age: Math.random(),
      maxAge: 0.24 + Math.random() * 0.2,
    });
  }
  const ripples = [];
  for (let i = 0; i < 48; i++) {
    ripples.push({
      x: Math.random(),
      y: 0.16 + Math.random() * 0.68,
      age: Math.random(),
      maxAge: 0.55 + Math.random() * 0.45,
      radius: 10 + Math.random() * 16,
      puddleIdx: i % Math.max(1, PUDDLES.length),
    });
  }
  const dust = [];
  for (let i = 0; i < 34; i++) {
    dust.push({
      x: Math.random() * 1600,
      y: 60 + Math.random() * 520,
      r: 2,
      phase: Math.random() * Math.PI * 2,
      spd: 12 + Math.random() * 18,
    });
  }
  return { drops, splashes, ripples, dust };
}

export function createRenderer(canvas, isSoftwareRenderer = false) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const pool = createParticlePools();
  const textures = createTextureBank(ctx);
  const heroSprites = createHeroSpriteBank();
  let width = 1280;
  let height = 720;
  let dpr = 1;
  let vignetteCanvas = null;

  function rebuildVignette() {
    const vc = document.createElement('canvas');
    vc.width = Math.max(2, Math.round(width * 0.25));
    vc.height = Math.max(2, Math.round(height * 0.25));
    const vctx = vc.getContext('2d');
    const vw = vc.width;
    const vh = vc.height;
    const vig = vctx.createRadialGradient(
      vw * 0.5, vh * 0.48, Math.min(vw, vh) * 0.40,
      vw * 0.5, vh * 0.5, Math.max(vw, vh) * 0.78,
    );
    vig.addColorStop(0, 'rgba(12, 14, 30, 0)');
    vig.addColorStop(1, 'rgba(12, 14, 30, 0.24)');
    vctx.fillStyle = vig;
    vctx.fillRect(0, 0, vw, vh);
    vignetteCanvas = vc;
  }

  function resize() {
    dpr = isSoftwareRenderer ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    rebuildVignette();
  }
  resize();

  const worldToScreenY = (wy, groundScreenY) => snapPx(groundScreenY + wy);

  // ---- 1. NOSTALGIC 16-BIT PIXEL SKY, CELESTIALS & SCULPTED PIXEL CUMULUS CLOUDS ----
  function drawPixelCumulusCloud(cx, cy, variant, pal, weather, clock) {
    const rain = weather.rainIntensity;
    const n = clock.nightFactor;
    const g = clock.goldenFactor;

    let topCol = '#fff6e4';
    let midCol = '#ecdcd2';
    let botCol = '#aeb9d4';

    if (rain > 0.42) {
      topCol = n > 0.5 ? '#55658c' : '#8da0b8';
      midCol = n > 0.5 ? '#3d496e' : '#6c7f99';
      botCol = n > 0.5 ? '#283254' : '#4e5f7c';
    } else if (n > 0.55) {
      topCol = '#7c88b4';
      midCol = '#54608e';
      botCol = '#38416c';
    } else if (g > 0.25) {
      topCol = '#ffeec8';
      midCol = '#f2b89b';
      botCol = '#9e7494';
    } else if (weather.mistDensity > 0.55) {
      topCol = '#f5f3ea';
      midCol = '#dce4e0';
      botCol = '#b4c6cb';
    }

    const shapes = [
      [
        [-84, 8, 168, 10],
        [-72, 0, 144, 10],
        [-54, -10, 104, 12],
        [-28, -20, 56, 12],
        [-12, -26, 26, 8],
      ],
      [
        [-96, 10, 192, 8],
        [-82, 2, 164, 10],
        [-48, -6, 98, 10],
        [-20, -12, 46, 8],
      ],
      [
        [-104, 12, 208, 10],
        [-86, 2, 174, 12],
        [-64, -10, 118, 14],
        [-36, -22, 68, 14],
        [-18, -32, 34, 12],
      ],
    ];
    const slabs = shapes[variant % shapes.length];
    const x0 = snapPx(cx);
    const y0 = snapPx(cy);

    ctx.fillStyle = botCol;
    for (const [ox, oy, w, h] of slabs) {
      ctx.fillRect(x0 + ox, y0 + oy + 4, w, h);
    }
    ctx.fillStyle = midCol;
    for (const [ox, oy, w, h] of slabs) {
      ctx.fillRect(x0 + ox, y0 + oy, w, h);
    }
    ctx.fillStyle = topCol;
    for (let i = 1; i < slabs.length; i++) {
      const [ox, oy, w] = slabs[i];
      ctx.fillRect(x0 + ox + 4, y0 + oy, Math.max(8, w - 8), 4);
    }
  }

  function drawSkyAndCelestials(pal, clock, weather, district, camX, time) {
    const grad = ctx.createLinearGradient(0, 0, 0, height * 0.80);
    grad.addColorStop(0, pal.skyTop);
    grad.addColorStop(0.56, pal.skyMid);
    grad.addColorStop(1, pal.skyBot);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    if (textures.ditherPattern) {
      ctx.save();
      ctx.globalAlpha = 0.24;
      ctx.fillStyle = textures.ditherPattern;
      ctx.fillRect(0, snapPx(height * 0.26), width, 28);
      ctx.fillRect(0, snapPx(height * 0.52), width, 24);
      ctx.restore();
    }

    if (clock.nightFactor < 0.75 && weather.rainIntensity < 0.7) {
      const hGlow = ctx.createLinearGradient(0, height * 0.44, 0, height * 0.78);
      hGlow.addColorStop(0, 'rgba(255, 232, 188, 0)');
      hGlow.addColorStop(1, `rgba(255, 218, 168, ${(0.28 * (1 - clock.nightFactor * 0.75)).toFixed(3)})`);
      ctx.fillStyle = hGlow;
      ctx.fillRect(0, height * 0.44, width, height * 0.36);
    }

    const starVis = Math.max(
      clock.nightFactor * (1 - weather.rainIntensity * 0.78) * (1 - weather.mistDensity * 0.5),
      district.id === 'astral_terminus' ? 0.86 : 0,
    );
    if (starVis > 0.04) {
      ctx.save();
      for (let i = 0; i < 84; i++) {
        const sx = snapPx(((i * 197.3 - camX * 0.035) % width + width) % width);
        const sy = snapPx((i * 89.7) % (height * 0.54));
        const tw = 0.45 + 0.55 * Math.sin(time * (1.4 + (i % 5) * 0.45) + i);
        ctx.fillStyle = `rgba(246, 248, 255, ${(starVis * (0.35 + tw * 0.65)).toFixed(3)})`;
        if (i % 11 === 0) {
          ctx.fillRect(sx - 4, sy, 10, 2);
          ctx.fillRect(sx, sy - 4, 2, 10);
        } else {
          ctx.fillRect(sx, sy, 2, 2);
        }
      }
      if (district.id === 'astral_terminus' || clock.nightFactor > 0.6) {
        const aurAlpha = district.id === 'astral_terminus' ? 0.30 : 0.10;
        const aGrad = ctx.createLinearGradient(0, height * 0.06, width, height * 0.42);
        aGrad.addColorStop(0, 'rgba(104, 214, 216, 0)');
        aGrad.addColorStop(0.32, `rgba(119, 224, 218, ${aurAlpha})`);
        aGrad.addColorStop(0.65, `rgba(136, 148, 255, ${aurAlpha * 0.92})`);
        aGrad.addColorStop(1, 'rgba(136, 148, 255, 0)');
        ctx.fillStyle = aGrad;
        for (let x = 0; x <= width; x += 24) {
          const ay = snapPx(height * 0.16 + Math.sin(x * 0.006 + time * 0.45) * 26);
          ctx.fillRect(x, ay, 24, 56);
        }
      }
      ctx.restore();
    }

    if (clock.nightFactor < 0.72) {
      const sunX = snapPx(width * (0.18 + clock.dayProgress * 0.64));
      const sunY = snapPx(height * (0.48 - clock.sunElevation * 0.34));
      const vis = (1 - clock.nightFactor) * (1 - weather.rainIntensity * 0.85);
      if (vis > 0.04) {
        const glowR = 110 + weather.sunGlare * 170;
        ctx.save();
        ctx.globalAlpha = Math.min(1, vis * (0.64 + weather.sunGlare * 0.34));
        ctx.drawImage(textures.glowSun, sunX - glowR, sunY - glowR, glowR * 2, glowR * 2);
        ctx.restore();

        if (weather.mistDensity < 0.72) {
          const r = snapPx(22 + weather.sunGlare * 6);
          ctx.fillStyle = `rgba(255, 249, 226, ${(vis * (1 - weather.mistDensity * 0.55)).toFixed(3)})`;
          ctx.fillRect(sunX - r + 4, sunY - r, r * 2 - 8, r * 2);
          ctx.fillRect(sunX - r, sunY - r + 4, r * 2, r * 2 - 8);
          ctx.fillStyle = `rgba(255, 255, 245, ${(vis * 0.85).toFixed(3)})`;
          ctx.fillRect(sunX - r + 10, sunY - r + 6, r * 2 - 20, r * 2 - 12);
        }
      }
    } else if (weather.rainIntensity < 0.78) {
      const moonX = snapPx(width * 0.78);
      const moonY = snapPx(height * 0.18);
      const mVis = clock.nightFactor * (1 - weather.rainIntensity * 0.75);
      const mg = ctx.createRadialGradient(moonX, moonY, 8, moonX, moonY, 88);
      mg.addColorStop(0, `rgba(232, 242, 255, ${(mVis * 0.58).toFixed(3)})`);
      mg.addColorStop(1, 'rgba(180, 205, 245, 0)');
      ctx.fillStyle = mg;
      ctx.fillRect(moonX - 88, moonY - 88, 176, 176);

      ctx.fillStyle = `rgba(252, 249, 238, ${(mVis * 0.96).toFixed(3)})`;
      ctx.fillRect(moonX - 14, moonY - 18, 28, 36);
      ctx.fillRect(moonX - 18, moonY - 14, 36, 28);
      ctx.fillStyle = `rgba(196, 204, 222, ${(mVis * 0.52).toFixed(3)})`;
      ctx.fillRect(moonX - 8, moonY - 6, 6, 6);
      ctx.fillRect(moonX + 4, moonY + 4, 6, 4);
      ctx.fillRect(moonX + 2, moonY - 10, 4, 4);
    }

    for (let i = 0; i < 6; i++) {
      const span = width + 660;
      const cx = (((i * 340 + time * (4 + weather.rainIntensity * 12) - camX * 0.05) % span) + span) % span - 330;
      const cy = 92 + (i % 3) * 48 + Math.sin(i * 2.1) * 16;
      drawPixelCumulusCloud(cx, cy, i, pal, weather, clock);
    }
  }

  // ---- 2. MULTI-PLANE PIXEL-ART PARALLAX HORIZONS ----
  function drawParallaxHorizons(camX, groundScreenY, district, weather, clock, time) {
    const n = clock.nightFactor;
    const rain = weather.rainIntensity;
    const mist = weather.mistDensity;

    const farCol = n > 0.5 || rain > 0.55
      ? 'rgba(42, 50, 82, 0.80)'
      : mist > 0.5
        ? 'rgba(148, 172, 178, 0.68)'
        : clock.goldenFactor > 0.3
          ? 'rgba(136, 98, 126, 0.66)'
          : 'rgba(104, 138, 166, 0.58)';
    ctx.fillStyle = farCol;
    for (let sx = 0; sx <= width + 16; sx += 16) {
      const wx = sx + camX * 0.12;
      const ridge = snapPx(Math.sin(wx * 0.0021) * 48 + Math.cos(wx * 0.0054) * 24 + Math.sin(wx * 0.011) * 10 + 106, 4);
      ctx.fillRect(sx, groundScreenY - ridge, 16, ridge);
    }

    if (district.coastalFactor >= 0.45 || district.waterMirror) {
      const seaY = snapPx(groundScreenY - 92);
      const seaBands = n > 0.5
        ? ['#2d416e', '#223359', '#192647']
        : clock.goldenFactor > 0.35
          ? ['#bf8b94', '#727a9c', '#455a7c']
          : rain > 0.5
            ? ['#4d6982', '#3d566e', '#2f465c']
            : ['#6eb0c2', '#4c8ca6', '#366b85'];

      for (let b = 0; b < 3; b++) {
        ctx.fillStyle = seaBands[b];
        ctx.fillRect(0, seaY + b * 32, width, 34);
      }

      ctx.fillStyle = clock.goldenFactor > 0.3
        ? `rgba(255, 228, 178, ${(0.45 + weather.sunGlare * 0.25).toFixed(2)})`
        : `rgba(238, 248, 246, ${(0.38 + weather.sunGlare * 0.28).toFixed(2)})`;
      for (let i = 0; i < 24; i++) {
        const wx = snapPx((((i * 112 - camX * 0.24 + Math.sin(time * 1.4 + i) * 8) % (width + 160)) + (width + 160)) % (width + 160) - 80);
        const wy = snapPx(seaY + 8 + (i % 5) * 14);
        ctx.fillRect(wx, wy, 24 + (i % 3) * 10, 2);
      }

      if (district.id === 'aow_lom' || district.id === 'lighthouse_cape' || district.id === 'salt_flats') {
        for (let b = 0; b < 3; b++) {
          const span = width + 360;
          const bx = snapPx((((b * 480 + 180 - camX * 0.26) % span) + span) % span - 180);
          const by = snapPx(seaY + 22 + Math.sin(time * 1.6 + b * 2.1) * 3);
          const ink = '#0c0e1e';

          ctx.fillStyle = ink;
          ctx.fillRect(bx - 34, by - 4, 72, 16);
          ctx.fillStyle = n > 0.5 ? '#20324a' : '#325d78';
          ctx.fillRect(bx - 32, by - 2, 68, 12);
          ctx.fillStyle = '#e6e5de';
          ctx.fillRect(bx - 30, by + 2, 64, 4);
          ctx.fillStyle = ink;
          ctx.fillRect(bx - 16, by - 20, 26, 18);
          ctx.fillStyle = n > 0.5 ? '#29394f' : '#c0413e';
          ctx.fillRect(bx - 14, by - 18, 22, 14);
          ctx.fillStyle = n > 0.35 || rain > 0.35 || mist > 0.35 ? '#ffd87e' : '#77b1a5';
          ctx.fillRect(bx - 10, by - 14, 14, 6);
          ctx.fillStyle = ink;
          ctx.fillRect(bx + 14, by - 32, 2, 30);
          ctx.fillStyle = '#e8584a';
          ctx.fillRect(bx + 36, by - 6, 4, 10);
          ctx.fillStyle = '#f5cc58';
          ctx.fillRect(bx + 32, by - 4, 4, 8);
        }
      }
    }

    const midCol = n > 0.5 || rain > 0.55
      ? 'rgba(34, 42, 72, 0.88)'
      : mist > 0.55
        ? 'rgba(124, 150, 160, 0.72)'
        : clock.goldenFactor > 0.3
          ? 'rgba(114, 86, 114, 0.74)'
          : 'rgba(78, 102, 128, 0.68)';
    const step = 104;
    const startIdx = Math.floor((camX * 0.34) / step) - 2;
    const endIdx = startIdx + Math.ceil(width / step) + 5;
    for (let i = startIdx; i <= endIdx; i++) {
      const sx = snapPx(i * step - camX * 0.34);
      const h = snapPx(76 + hash2(i, 4) * 108, 4);
      const w = snapPx(72 + Math.floor(hash2(i, 9) * 36), 4);

      ctx.fillStyle = midCol;
      if (district.id === 'civic_park' || district.id === 'lighthouse_cape') {
        ctx.fillRect(sx + 8, groundScreenY - h + 16, w - 16, h - 16);
        ctx.fillRect(sx + 16, groundScreenY - h + 6, w - 32, 12);
        ctx.fillRect(sx + 24, groundScreenY - h, w - 48, 8);
      } else {
        ctx.fillRect(sx, groundScreenY - h, w, h);
        if (i % 6 === 0) {
          const cx = snapPx(sx + w * 0.5);
          ctx.fillRect(cx - 12, groundScreenY - h - 10, 24, 10);
          ctx.fillRect(cx - 6, groundScreenY - h - 22, 12, 12);
          ctx.fillRect(cx - 2, groundScreenY - h - 36, 4, 14);
        } else if (i % 4 === 2) {
          ctx.fillRect(sx + Math.floor(w * 0.5) - 8, groundScreenY - h - 16, 16, 12);
          ctx.fillRect(sx + Math.floor(w * 0.5) - 6, groundScreenY - h - 4, 2, 4);
          ctx.fillRect(sx + Math.floor(w * 0.5) + 4, groundScreenY - h - 4, 2, 4);
        }

        if (n > 0.25 || rain > 0.45 || clock.goldenFactor > 0.35) {
          ctx.fillStyle = 'rgba(255, 222, 142, 0.52)';
          for (let wy = groundScreenY - h + 14; wy < groundScreenY - 26; wy += 18) {
            if ((i + Math.floor(wy)) % 3 === 0) ctx.fillRect(sx + 10, wy, 8, 8);
            if ((i + Math.floor(wy)) % 2 === 0) ctx.fillRect(sx + w - 20, wy, 8, 8);
          }
        }
      }
    }

    const nearStep = 210;
    const nStart = Math.floor((camX * 0.60) / nearStep) - 2;
    const nEnd = nStart + Math.ceil(width / nearStep) + 4;
    const hedgeCol = n > 0.5 ? '#263847' : rain > 0.5 ? '#395254' : '#4a705e';
    const hedgeHi = n > 0.5 ? '#364d5e' : rain > 0.5 ? '#4c6c6d' : '#638e72';
    for (let i = nStart; i <= nEnd; i++) {
      const sx = snapPx(i * nearStep - camX * 0.60);
      const r = snapPx(28 + hash2(i, 19) * 26, 4);
      ctx.fillStyle = hedgeCol;
      ctx.fillRect(sx - r, groundScreenY - r, r * 2, r);
      ctx.fillRect(sx - r + 8, groundScreenY - r - 10, r * 2 - 16, 12);
      ctx.fillStyle = hedgeHi;
      ctx.fillRect(sx - r + 10, groundScreenY - r - 8, r - 6, 8);
    }
  }

  // ---- 3. THAI CONCRETE UTILITY POLES & OVERHEAD POWERLINES ----
  function drawOverheadLines(camX, groundScreenY, district, weather, clock, time) {
    if (district.id === 'salt_flats' || district.id === 'astral_terminus') return;
    const poleStep = 430;
    const first = Math.floor(camX / poleStep) - 1;
    const last = first + Math.ceil(width / poleStep) + 3;
    const ink = getInkColor(clock.nightFactor, weather.rainIntensity, 0.86);

    for (let i = first; i <= last; i++) {
      const wx = i * poleStep + 90;
      const sx = snapPx(wx - camX);
      const gy = worldToScreenY(groundYAt(wx), groundScreenY);
      const topY = snapPx(gy - 224);

      ctx.fillStyle = '#0c0e1e';
      ctx.fillRect(sx - 5, topY, 10, gy - topY);
      ctx.fillStyle = '#6c737d';
      ctx.fillRect(sx - 3, topY + 2, 6, gy - topY - 2);
      ctx.fillStyle = '#8e96a0';
      ctx.fillRect(sx + 1, topY + 2, 2, gy - topY - 2);

      ctx.fillStyle = '#0c0e1e';
      ctx.fillRect(sx - 22, topY + 12, 44, 6);
      ctx.fillRect(sx - 16, topY + 26, 32, 4);
      ctx.fillStyle = '#e6e5de';
      ctx.fillRect(sx - 18, topY + 8, 4, 4);
      ctx.fillRect(sx + 14, topY + 8, 4, 4);

      if (i % 3 === 0) {
        ctx.fillStyle = '#0c0e1e';
        ctx.fillRect(sx - 12, topY + 34, 14, 18);
        ctx.fillStyle = '#4e5b68';
        ctx.fillRect(sx - 10, topY + 36, 10, 14);
      }

      const nextWx = (i + 1) * poleStep + 90;
      const nextSx = snapPx(nextWx - camX);
      const nextTopY = snapPx(worldToScreenY(groundYAt(nextWx), groundScreenY) - 224);
      const sag = 18 + Math.sin(time * 1.4 + i) * (weather.rainIntensity * 4 + 1.2);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1.6;
      for (const dy of [14, 24]) {
        ctx.beginPath();
        ctx.moveTo(sx + 14, topY + dy);
        ctx.quadraticCurveTo((sx + nextSx) * 0.5, (topY + nextTopY) * 0.5 + dy + sag, nextSx - 14, nextTopY + dy);
        ctx.stroke();
      }
    }
  }

  // ---- 4. GAP-ALIGNED PIXEL STREETLAMPS ----
  function drawStreetlamps(camX, groundScreenY, pal, weather, clock) {
    const ink = getInkColor(clock.nightFactor, weather.rainIntensity, 0.96);
    for (let i = 0; i < LAMP_POSITIONS.length; i++) {
      const wx = LAMP_POSITIONS[i];
      const sx = snapPx(wx - camX);
      if (sx < -60 || sx > width + 60) continue;
      const gy = worldToScreenY(groundYAt(wx), groundScreenY);

      ctx.fillStyle = ink;
      ctx.fillRect(sx - 4, gy - 144, 8, 144);
      ctx.fillRect(sx - 8, gy - 10, 16, 10);
      ctx.fillStyle = '#4a5661';
      ctx.fillRect(sx - 2, gy - 142, 4, 134);
      ctx.fillStyle = '#73828f';
      ctx.fillRect(sx, gy - 142, 2, 134);

      ctx.fillStyle = ink;
      ctx.fillRect(sx, gy - 146, 16, 4);
      ctx.fillRect(sx + 12, gy - 142, 4, 8);
      ctx.fillRect(sx + 6, gy - 134, 16, 6);
      ctx.fillStyle = '#323f43';
      ctx.fillRect(sx + 8, gy - 132, 12, 2);

      ctx.fillStyle = pal.lampGlow > 0.22 ? '#ffebb0' : '#9aa6b2';
      ctx.fillRect(sx + 10, gy - 128, 8, 6);

      if (pal.lampGlow > 0.2) {
        const haloR = 46 + weather.mistDensity * 36 + pal.lampGlow * 22;
        ctx.save();
        ctx.globalAlpha = Math.min(0.84, pal.lampGlow * 0.66);
        ctx.drawImage(textures.glowAmber, sx + 14 - haloR, gy - 126 - haloR, haloR * 2, haloR * 2);
        if (weather.wetness > 0.3) {
          ctx.globalAlpha = pal.lampGlow * weather.wetness * 0.34;
          ctx.drawImage(textures.glowAmber, sx - 16, gy + 12, 64, 72);
        }
        ctx.restore();
      }
    }
  }

  // ---- 5. PIXEL STREET, THAI CURBS, AND CRISP 5-SLAB PIXEL PUDDLE REFLECTIONS ----
  function tracePixelPuddlePath(px, py, pw, ph, seed, permanent) {
    ctx.beginPath();
    if (permanent) {
      ctx.rect(px, py, pw, ph);
      return;
    }
    const strips = 5;
    const sh = ph / strips;
    for (let s = 0; s < strips; s++) {
      const t = (s + 0.5) / strips;
      const arch = Math.sin(t * Math.PI);
      const jitter = Math.sin(s * 2.1 + seed) * 10;
      const sw = snapPx(pw * (0.48 + arch * 0.52));
      const sx = snapPx(px + (pw - sw) * 0.5 + jitter);
      const sy = snapPx(py + s * sh);
      ctx.rect(sx, sy, sw, Math.ceil(sh) + 1);
    }
  }

  function drawGroundAndPuddleReflections(camX, groundScreenY, district, pal, weather, clock, time, player, pedestrians, wildlife, trails, dt) {
    const ink = getInkColor(clock.nightFactor, weather.rainIntensity, 0.94);
    const isBoardwalk = district.id === 'aow_lom';
    const isMirror = district.waterMirror;

    const roadGrad = ctx.createLinearGradient(0, groundScreenY - 10, 0, height);
    roadGrad.addColorStop(0, celShadeHex(district.groundColor, 0.12));
    roadGrad.addColorStop(0.45, district.groundColor);
    roadGrad.addColorStop(1, '#1b1d2b');
    ctx.fillStyle = roadGrad;
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let sx = 0; sx <= width + 24; sx += 24) {
      ctx.lineTo(sx, worldToScreenY(groundYAt(sx + camX), groundScreenY));
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.clip();
    ctx.translate(-snapPx(camX % 96), 0);
    ctx.fillStyle = isBoardwalk ? textures.woodPattern : textures.asphaltPattern;
    ctx.fillRect(0, groundScreenY - 60, width + 192, height - groundScreenY + 120);
    ctx.restore();

    ctx.fillStyle = celShadeHex(district.curbColor, 0.14);
    ctx.beginPath();
    for (let sx = 0; sx <= width + 24; sx += 24) {
      const gy = worldToScreenY(groundYAt(sx + camX), groundScreenY);
      if (sx === 0) ctx.moveTo(sx, gy - 4);
      else ctx.lineTo(sx, gy - 4);
    }
    for (let sx = width + 24; sx >= 0; sx -= 24) {
      const gy = worldToScreenY(groundYAt(sx + camX), groundScreenY);
      ctx.lineTo(sx, gy + 12);
    }
    ctx.closePath();
    ctx.fill();

    const curbStep = 48;
    const cStart = Math.floor(camX / curbStep) * curbStep;
    for (let wx = cStart; wx < camX + width + curbStep; wx += curbStep) {
      const sx = snapPx(wx - camX);
      const gy = worldToScreenY(groundYAt(wx), groundScreenY);
      if (district.theme === 'urban' && !isMirror) {
        const blockIdx = Math.floor(wx / curbStep);
        if (blockIdx % 6 === 0 || blockIdx % 6 === 1) {
          ctx.fillStyle = blockIdx % 2 === 0 ? '#c0413e' : '#e6e5de';
          ctx.fillRect(sx, gy + 4, curbStep - 2, 6);
        }
      }
      ctx.fillStyle = 'rgba(12, 14, 30, 0.35)';
      ctx.fillRect(sx, gy - 4, 2, 16);
    }

    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let sx = 0; sx <= width + 24; sx += 24) {
      const gy = worldToScreenY(groundYAt(sx + camX), groundScreenY) + 12;
      if (sx === 0) ctx.moveTo(sx, gy);
      else ctx.lineTo(sx, gy);
    }
    ctx.stroke();

    if (!isMirror && !isBoardwalk) {
      const dashStep = 148;
      const dStart = Math.floor(camX / dashStep) * dashStep;
      for (let wx = dStart; wx < camX + width + dashStep; wx += dashStep) {
        const sx = snapPx(wx - camX);
        const gy = worldToScreenY(groundYAt(wx), groundScreenY);
        ctx.fillStyle = 'rgba(230, 224, 200, 0.28)';
        ctx.fillRect(sx, gy + 54, 52, 4);
        if (Math.floor(wx / dashStep) % 3 === 0) {
          ctx.fillStyle = '#0c0e1e';
          ctx.fillRect(sx + 18, gy + 16, 26, 8);
          ctx.fillStyle = '#52615a';
          for (let gx = sx + 22; gx < sx + 42; gx += 4) ctx.fillRect(gx, gy + 18, 2, 4);
        }
      }
    }

    for (let i = 0; i < PUDDLES.length; i++) {
      const pud = PUDDLES[i];
      const baseScale = pud.permanent ? 1.0 : (0.44 + weather.wetness * 0.78);
      const pw = snapPx(pud.w * baseScale * (pud.permanent ? 1 : 1.32));
      const px = snapPx(pud.x + (pud.w - pw) * 0.5 - camX);
      if (px + pw < -50 || px > width + 50) continue;

      const groundYHere = worldToScreenY(groundYAt(pud.x + pud.w * 0.5), groundScreenY);
      const py = snapPx(groundYHere + (pud.permanent ? 8 : 16));
      const ph = snapPx(pud.permanent ? (height - py + 10) : (26 + weather.wetness * 44));

      if (!pud.permanent) {
        ctx.save();
        tracePixelPuddlePath(px - 4, py - 2, pw + 8, ph + 4, i * 2.3, false);
        ctx.fillStyle = 'rgba(12, 14, 28, 0.26)';
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      tracePixelPuddlePath(px, py, pw, ph, i * 2.3, pud.permanent);
      ctx.clip();

      ctx.save();
      ctx.globalAlpha = pud.permanent ? 0.90 : (0.56 + weather.wetness * 0.28);
      const pGrad = ctx.createLinearGradient(0, py, 0, py + ph);
      pGrad.addColorStop(0, pal.skyBot);
      pGrad.addColorStop(0.55, pal.skyMid);
      pGrad.addColorStop(1, pal.skyTop);
      ctx.fillStyle = pGrad;
      ctx.fillRect(px - 10, py - 10, pw + 20, ph + 20);
      ctx.restore();

      ctx.save();
      const syScale = pud.permanent ? 0.62 : 0.46;
      const reflectAlpha = (0.50 + weather.wetness * 0.34) * weather.reflectionSharpness;
      ctx.globalAlpha = Math.min(0.84, reflectAlpha);
      const rippleShift = snapPx(Math.sin(time * 4.2 + i) * (1.2 + weather.rainIntensity * 2.5));
      ctx.translate(rippleShift, py + groundYHere * syScale);
      ctx.scale(1, -syScale);

      for (const s of STRUCTURES) {
        if (s.x + s.w < pud.x - 130 || s.x > pud.x + pud.w + 130) continue;
        drawCartoonStructure(ctx, s, camX, groundScreenY, width, pal, weather, clock, time, textures, true);
      }
      for (const ped of pedestrians) {
        if (ped.x < pud.x - 60 || ped.x > pud.x + pud.w + 60) continue;
        drawCartoonPedestrian(ctx, ped, camX, groundScreenY, width, pal, weather, clock, true);
      }
      for (const cat of wildlife.cats) {
        if (cat.x < pud.x - 60 || cat.x > pud.x + pud.w + 60) continue;
        drawCartoonCat(ctx, cat, camX, groundScreenY, width, weather, clock, true);
      }
      if (player.x >= pud.x - 80 && player.x <= pud.x + pud.w + 80) {
        drawPlayerTrails(trails, camX, groundScreenY, true);
        drawCartoonHero(ctx, heroSprites, player, camX, groundScreenY, pal, weather, clock, time, 0, true);
      }
      ctx.restore();

      ctx.fillStyle = pal.puddleTint;
      ctx.globalAlpha = 0.24 + weather.mistDensity * 0.20;
      ctx.fillRect(px, py, pw, ph);
      ctx.globalAlpha = 1;

      ctx.fillStyle = `rgba(255, 246, 224, ${(0.18 + weather.sunGlare * 0.42).toFixed(2)})`;
      for (let g = 0; g < 6; g++) {
        const gx = snapPx(px + 12 + ((g * 53 + Math.sin(time * 2.2 + g + i) * 10) % Math.max(24, pw - 32)));
        const gy = snapPx(py + 6 + (g % 3) * (Math.min(ph, 64) * 0.3));
        ctx.fillRect(gx, gy, 16 + (g % 2) * 16, 2);
      }

      if (weather.rainIntensity > 0.2) {
        ctx.strokeStyle = `rgba(228, 244, 255, ${(weather.rainIntensity * 0.68).toFixed(2)})`;
        ctx.lineWidth = 1.5;
        for (const rp of pool.ripples) {
          if (rp.puddleIdx !== i) continue;
          rp.age += dt * (0.9 + weather.rainIntensity * 0.7);
          if (rp.age >= rp.maxAge) {
            rp.age = 0;
            rp.x = Math.random();
            rp.y = 0.18 + Math.random() * 0.64;
          }
          const t = rp.age / rp.maxAge;
          const rx = snapPx(px + rp.x * pw);
          const ry = snapPx(py + rp.y * Math.min(ph, 70));
          ctx.globalAlpha = (1 - t) * weather.rainIntensity * 0.80;
          const rw = snapPx(4 + t * rp.radius * 2);
          const rh = snapPx(2 + t * rp.radius * 0.6);
          ctx.strokeRect(rx - rw * 0.5, ry - rh * 0.5, rw, rh);
        }
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    }
  }

  // ---- 6. PIXEL PARK BENCHES & GLOWING KEEPSAKE CHARMS ----
  function drawBenchesAndKeepsakes(camX, groundScreenY, save, weather, clock, time) {
    const ink = getInkColor(clock.nightFactor, weather.rainIntensity, 0.96);
    for (const b of BENCHES) {
      const sx = snapPx(b.x - camX);
      if (sx < -50 || sx > width + 50) continue;
      const sy = worldToScreenY(groundYAt(b.x), groundScreenY);

      ctx.fillStyle = 'rgba(12, 14, 28, 0.30)';
      ctx.fillRect(sx - 24, sy, 48, 4);

      ctx.fillStyle = ink;
      ctx.fillRect(sx - 20, sy - 24, 4, 24);
      ctx.fillRect(sx + 16, sy - 24, 4, 24);

      ctx.fillStyle = ink;
      ctx.fillRect(sx - 26, sy - 28, 52, 10);
      ctx.fillRect(sx - 26, sy - 16, 52, 8);
      ctx.fillStyle = '#b87b48';
      ctx.fillRect(sx - 24, sy - 26, 48, 6);
      ctx.fillRect(sx - 24, sy - 14, 48, 4);
      ctx.fillStyle = '#dfa064';
      ctx.fillRect(sx - 24, sy - 26, 48, 2);
    }

    for (const ks of KEEPSAKES) {
      if (save.keepsakes.includes(ks.id)) continue;
      const sx = snapPx(ks.x - camX);
      if (sx < -50 || sx > width + 50) continue;
      const sy = snapPx(worldToScreenY(groundYAt(ks.x) + ks.yOffset, groundScreenY) + Math.sin(time * 3.1 + ks.x) * 4);

      ctx.save();
      ctx.globalAlpha = 0.70 + Math.sin(time * 4 + ks.x) * 0.22;
      ctx.drawImage(textures.glowAmber, sx - 20, sy - 20, 40, 40);
      ctx.restore();

      ctx.fillStyle = ink;
      ctx.fillRect(sx - 2, sy - 10, 4, 20);
      ctx.fillRect(sx - 6, sy - 6, 12, 12);
      ctx.fillRect(sx - 10, sy - 2, 20, 4);
      ctx.fillStyle = '#ffd966';
      ctx.fillRect(sx - 2, sy - 8, 4, 16);
      ctx.fillRect(sx - 6, sy - 4, 12, 8);
      ctx.fillRect(sx - 8, sy - 2, 16, 4);
      ctx.fillStyle = '#fff9df';
      ctx.fillRect(sx - 4, sy - 4, 4, 4);
    }
  }

  // ---- 7. BIOLUMINESCENT EVENING FIREFLIES ----
  function drawFireflies(wildlife, camX, groundScreenY) {
    ctx.save();
    for (const ff of wildlife.fireflies) {
      if (ff.alpha < 0.03) continue;
      const sx = snapPx(ff.x - camX);
      if (sx < -30 || sx > width + 30) continue;
      const sy = worldToScreenY(ff.y, groundScreenY);
      const pulse = 0.45 + 0.55 * Math.sin(ff.phase);
      const intensity = Math.min(1, ff.alpha * (pulse + ff.flare * 0.65));
      if (intensity < 0.04) continue;

      const rad = 13 + ff.flare * 11 + pulse * 6;
      const sprite = ff.hue === '#7ff2ff'
        ? textures.glowCyan
        : ff.hue === '#ffd97a'
          ? textures.glowAmber
          : textures.glowFirefly;
      ctx.globalAlpha = intensity;
      ctx.drawImage(sprite, sx - rad, sy - rad, rad * 2, rad * 2);

      ctx.fillStyle = '#fffef0';
      ctx.fillRect(sx - 2, sy - 2, 4, 4);
    }
    ctx.restore();
  }

  // ---- 7B. PLAYER SPRINT & BICYCLE PARTICLE TRAILS (STORM SPRAY + GLOWING DISTRICTS) ----
  function drawPlayerTrails(trails, camX, groundScreenY, reflection = false) {
    if (!trails || !trails.particles || trails.particles.length === 0) return;
    ctx.save();
    for (let i = 0; i < trails.particles.length; i++) {
      const p = trails.particles[i];
      const sx = snapPx(p.x - camX);
      if (sx < -36 || sx > width + 36) continue;
      const sy = worldToScreenY(p.y, groundScreenY);
      const t = p.age / p.maxAge;
      const life = Math.max(0, 1 - t);
      const alpha = life * (reflection ? 0.62 : 0.94);
      if (alpha < 0.04) continue;

      if (p.kind === 'storm') {
        const s = life > 0.32 ? p.size : 2;
        if (p.shape === 'mist') {
          ctx.globalAlpha = alpha * (reflection ? 0.28 : 0.42);
          ctx.fillStyle = '#d6f0ff';
          const mw = life > 0.4 ? 8 : 6;
          ctx.fillRect(sx - Math.floor(mw * 0.5), sy - 2, mw, 4);
        } else {
          if (!reflection && s >= 4 && life > 0.25) {
            ctx.globalAlpha = alpha * 0.62;
            ctx.fillStyle = '#0c0e1e';
            ctx.fillRect(sx - 2, sy + 2, s + 2, s);
          }
          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color;
          if (p.shape === 'streak') {
            const w = life > 0.4 ? 8 : 4;
            ctx.fillRect(sx - Math.floor(w * 0.5), sy, w, 2);
            if (life > 0.45) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(sx - 2, sy, 4, 2);
            }
          } else {
            ctx.fillRect(sx - Math.floor(s * 0.5), sy - Math.floor(s * 0.5), s, s);
            if (s >= 4 && t < 0.48) {
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(sx - 2, sy - 2, 2, 2);
            }
          }
        }
      } else {
        const pulse = 0.75 + 0.25 * Math.sin(p.phase);
        const sprite = textures[p.glowSprite] || textures.glowAmber;
        const rad = (p.size >= 4 ? 18 : 11) * (0.55 + life * 0.65) * pulse;
        ctx.globalAlpha = alpha * (reflection ? 0.52 : 0.82);
        ctx.drawImage(sprite, sx - rad, sy - rad, rad * 2, rad * 2);

        ctx.globalAlpha = Math.min(1, alpha * 1.1);
        if (p.shape === 'star' && p.size >= 4 && life > 0.24 && Math.sin(p.phase) > -0.3) {
          ctx.fillStyle = p.color;
          ctx.fillRect(sx - 5, sy - 1, 10, 2);
          ctx.fillRect(sx - 1, sy - 5, 2, 10);
          ctx.fillStyle = '#fffef4';
          ctx.fillRect(sx - 1, sy - 1, 2, 2);
        } else {
          const s = p.size >= 4 && life > 0.28 ? 4 : 2;
          ctx.fillStyle = p.color;
          ctx.fillRect(sx - Math.floor(s * 0.5), sy - Math.floor(s * 0.5), s, s);
          if (s >= 4) {
            ctx.fillStyle = '#fffef0';
            ctx.fillRect(sx - 1, sy - 1, 2, 2);
          }
        }
      }
    }
    ctx.restore();
  }

  // ---- 8. FOREGROUND PARALLAX PIXEL SILHOUETTES (1.22x) ----
  function drawForegroundFraming(camX, district, weather, clock, time) {
    const step = 480;
    const fgX = camX * 1.22;
    const first = Math.floor(fgX / step) - 1;
    const last = first + Math.ceil(width / step) + 2;
    const silColor = clock.nightFactor > 0.5 ? '#15182c' : '#242234';

    ctx.save();
    ctx.fillStyle = silColor;
    ctx.globalAlpha = 0.72;
    for (let i = first; i <= last; i++) {
      const sx = snapPx(i * step - fgX + (hash2(i, 7) - 0.5) * 90);
      const sway = Math.sin(time * 1.7 + i) > 0.3 ? 2 : 0;
      if (district.id === 'aow_lom' || district.id === 'salt_flats') {
        ctx.fillRect(sx - 12, height - 42, 24, 42);
        ctx.fillRect(sx - 16, height - 34, 32, 6);
      } else {
        ctx.fillRect(sx - 24 + sway, height - 16, 48, 16);
        ctx.fillRect(sx - 16 + sway, height - 28, 32, 14);
        ctx.fillRect(sx - 8 + sway, height - 36, 16, 10);
      }
    }
    ctx.restore();
  }

  // ---- 9. WEATHER OVERLAYS & NOSTALGIC ATMOSPHERIC POST-PASS ----
  function drawWeatherAndPostPass(pal, weather, clock, camX, groundScreenY, time, dt) {
    if (weather.sunGlare > 0.12 && clock.nightFactor < 0.6) {
      ctx.save();
      const glare = weather.sunGlare * (1 - clock.nightFactor);
      for (let i = 0; i < 4; i++) {
        const bx = (((i * 420 - camX * 0.16) % (width + 520)) + (width + 520)) % (width + 520) - 180;
        const beamW = 220;
        ctx.save();
        ctx.translate(bx, 0);
        ctx.transform(1, 0, -0.34, 1, 0, 0);
        const crossGrad = ctx.createLinearGradient(0, 0, beamW, 0);
        crossGrad.addColorStop(0, 'rgba(255, 240, 198, 0)');
        crossGrad.addColorStop(0.5, `rgba(255, 236, 188, ${(glare * 0.12).toFixed(3)})`);
        crossGrad.addColorStop(1, 'rgba(255, 240, 198, 0)');
        ctx.fillStyle = crossGrad;
        ctx.fillRect(0, 0, beamW, groundScreenY + 40);
        ctx.restore();
      }
      ctx.fillStyle = '#fff5cf';
      for (const m of pool.dust) {
        m.x = (m.x + m.spd * dt) % (width + 40);
        m.phase += dt * 1.6;
        ctx.globalAlpha = glare * (0.28 + 0.35 * Math.sin(m.phase));
        ctx.fillRect(snapPx(m.x), snapPx(m.y + Math.sin(m.phase) * 8), 2, 2);
      }
      ctx.restore();
    }

    if (weather.mistDensity > 0.08) {
      ctx.save();
      const m = weather.mistDensity;
      for (let layer = 0; layer < 3; layer++) {
        const speed = 18 + layer * 14;
        const yBase = groundScreenY - 126 + layer * 56;
        const bandH = 120 + layer * 28;
        const mg = ctx.createLinearGradient(0, yBase - 40, 0, yBase + bandH);
        mg.addColorStop(0, 'rgba(210, 228, 232, 0)');
        mg.addColorStop(0.5, clock.isNight
          ? `rgba(68, 96, 118, ${(m * (0.18 + layer * 0.07)).toFixed(3)})`
          : `rgba(220, 234, 236, ${(m * (0.22 + layer * 0.09)).toFixed(3)})`);
        mg.addColorStop(1, 'rgba(210, 228, 232, 0)');
        ctx.fillStyle = mg;
        ctx.beginPath();
        ctx.moveTo(0, yBase + bandH);
        for (let sx = 0; sx <= width + 60; sx += 48) {
          const wave = Math.sin((sx + camX * (0.2 + layer * 0.25) + time * speed) * 0.008 + layer * 2) * 16;
          ctx.lineTo(sx, yBase + wave);
        }
        ctx.lineTo(width, yBase + bandH);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    if (weather.rainIntensity > 0.04) {
      ctx.save();
      const rInt = weather.rainIntensity;
      const windSlope = weather.windX * 0.0012;
      ctx.strokeStyle = `rgba(214, 234, 252, ${(0.28 + rInt * 0.44).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      const activeCount = Math.floor(pool.drops.length * rInt);
      for (let i = 0; i < activeCount; i++) {
        const d = pool.drops[i];
        d.x += weather.windX * dt * (0.7 + d.layer * 0.25);
        d.y += d.spd * dt * (0.85 + d.layer * 0.2);
        if (d.y > groundScreenY + 48) {
          d.y = -20 - Math.random() * 80;
          d.x = Math.random() * (width + 260);
        }
        if (d.x < -80) d.x += width + 220;
        if (d.x > width + 180) d.x -= width + 220;
        ctx.moveTo(snapPx(d.x), snapPx(d.y));
        ctx.lineTo(snapPx(d.x + d.len * windSlope), snapPx(d.y + d.len));
      }
      ctx.stroke();

      ctx.fillStyle = `rgba(228, 244, 255, ${(rInt * 0.65).toFixed(2)})`;
      for (const sp of pool.splashes) {
        sp.age += dt;
        if (sp.age >= sp.maxAge) {
          sp.age = 0;
          sp.x = Math.random() * width;
          sp.yOffset = 8 + Math.random() * Math.max(40, height - groundScreenY - 30);
        }
        const t = sp.age / sp.maxAge;
        const sx = snapPx(sp.x);
        const sy = snapPx(groundScreenY + sp.yOffset);
        const lift = snapPx(Math.sin(t * Math.PI) * 6);
        const spread = snapPx(2 + t * 6);
        ctx.globalAlpha = (1 - t) * rInt * 0.78;
        ctx.fillRect(sx - spread, sy - lift, 2, 2);
        ctx.fillRect(sx + spread, sy - lift, 2, 2);
        ctx.fillRect(sx - 2, sy, 4, 2);
      }
      ctx.globalAlpha = 1;

      if (weather.lightningFlash > 0.03) {
        ctx.fillStyle = `rgba(228, 242, 255, ${(weather.lightningFlash * 0.24).toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
      }
      ctx.restore();
    }

    if (weather.rainIntensity < 0.55) {
      ctx.save();
      const petalVis = (1 - weather.rainIntensity * 1.4) * (0.45 + clock.goldenFactor * 0.4);
      for (let i = 0; i < pool.dust.length; i++) {
        const m = pool.dust[i];
        m.x = (m.x + (m.spd * 0.72) * dt) % (width + 40);
        m.phase += dt * 1.25;
        const py = snapPx(m.y + Math.sin(m.phase) * 10);
        ctx.globalAlpha = Math.max(0.08, petalVis * (0.32 + 0.4 * Math.sin(m.phase)));
        ctx.fillStyle = i % 3 === 0 ? '#f7a074' : i % 3 === 1 ? '#fff4cf' : '#f2c8ce';
        ctx.fillRect(snapPx(m.x), py, 4, 2);
      }
      ctx.restore();
    }

    if (clock.goldenFactor > 0.15 && weather.rainIntensity < 0.7) {
      const gg = ctx.createLinearGradient(0, 0, 0, height);
      gg.addColorStop(0, `rgba(208, 122, 134, ${(clock.goldenFactor * 0.10).toFixed(3)})`);
      gg.addColorStop(1, `rgba(247, 160, 116, ${(clock.goldenFactor * 0.13).toFixed(3)})`);
      ctx.fillStyle = gg;
      ctx.fillRect(0, 0, width, height);
    }
    if (pal.ambientDim > 0.05) {
      ctx.fillStyle = `rgba(20, 26, 56, ${(pal.ambientDim * 0.36).toFixed(3)})`;
      ctx.fillRect(0, 0, width, height);
    }

    if (vignetteCanvas) {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(vignetteCanvas, 0, 0, width, height);
      ctx.restore();
    }
  }

  function render({ camX, player, pedestrians, wildlife, trails, weather, clock, save, time, dt }) {
    const district = districtAtX(camX + width * 0.5);
    const groundScreenY = snapPx(height * 0.78);
    const pal = computeLightingPalette(weather, clock, district);

    drawSkyAndCelestials(pal, clock, weather, district, camX, time);
    drawParallaxHorizons(camX, groundScreenY, district, weather, clock, time);
    drawOverheadLines(camX, groundScreenY, district, weather, clock, time);

    for (const s of STRUCTURES) {
      drawCartoonStructure(ctx, s, camX, groundScreenY, width, pal, weather, clock, time, textures, false);
    }

    drawStreetlamps(camX, groundScreenY, pal, weather, clock);
    drawGroundAndPuddleReflections(camX, groundScreenY, district, pal, weather, clock, time, player, pedestrians, wildlife, trails, dt);
    drawBenchesAndKeepsakes(camX, groundScreenY, save, weather, clock, time);

    for (const ped of pedestrians) {
      drawCartoonPedestrian(ctx, ped, camX, groundScreenY, width, pal, weather, clock, false);
    }
    for (const npc of GUIDE_NPCS) {
      drawCartoonGuideNpc(ctx, npc, camX, groundScreenY, width, groundYAt, pal, weather, clock, time);
    }

    for (const cat of wildlife.cats) {
      drawCartoonCat(ctx, cat, camX, groundScreenY, width, weather, clock, false);
    }
    for (const g of wildlife.gulls) {
      drawCartoonSeagull(ctx, g, camX, groundScreenY, width, weather, clock, false);
    }

    drawPlayerTrails(trails, camX, groundScreenY, false);
    drawCartoonHero(ctx, heroSprites, player, camX, groundScreenY, pal, weather, clock, time, dt, false);
    drawFireflies(wildlife, camX, groundScreenY);
    drawForegroundFraming(camX, district, weather, clock, time);
    drawWeatherAndPostPass(pal, weather, clock, camX, groundScreenY, time, dt);
  }

  return { render, resize, getSize: () => ({ width, height }) };
}
