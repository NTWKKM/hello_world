// Hero-Matched 16-bit/32-bit Pixel-Art World Cast & Wildlife.
// Pedestrians, 9 Unique District Guide NPCs, Stray Alley Cats, Harbor Seagulls,
// and Protagonist Sprite Sheet (+ Pixel Vintage City Bike & Ribbed Pixel Umbrella).

import { snapPx, getInkColor } from './cartoon_palette.js';
import { drawHeroSprite } from './sprite_sheet.js';
import { createPixelSpriteCache } from './pixel_sprites.js';

let sharedCache = null;
function getCache() {
  if (!sharedCache) sharedCache = createPixelSpriteCache();
  return sharedCache;
}

function drawBlit2x(ctx, sprite, anchorX, anchorY) {
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, -Math.round(anchorX * 2), -Math.round(anchorY * 2), sprite.width * 2, sprite.height * 2);
}

function drawPixelContactShadow(ctx, sx, sy, rx, ry, pal) {
  const col = pal?.shadowRgba ? pal.shadowRgba(Math.min(0.46, (pal.shadowStrength || 0.25) * 0.62)) : 'rgba(18, 22, 38, 0.32)';
  ctx.fillStyle = col;
  const x = snapPx(sx);
  const y = snapPx(sy);
  const w = snapPx(rx * 2);
  ctx.fillRect(x - w * 0.5 + 2, y, w - 4, 4);
  ctx.fillRect(x - w * 0.5, y + 2, w, Math.max(2, snapPx(ry)));
}

export function drawCartoonPedestrian(ctx, p, camX, groundScreenY, width, pal, weather, clock, isReflection = false) {
  const sx = snapPx(p.x - camX);
  if (sx < -80 || sx > width + 80) return;
  const sy = snapPx(groundScreenY + p.y);
  const cache = getCache();

  const moving = Math.abs(p.vx) > 4;
  let pose = 'idle';
  if (moving) {
    const f = Math.floor(Math.abs(p.walkPhase * 1.4)) % 4;
    pose = `walk${f}`;
  }

  if (!isReflection && pal.shadowStrength > 0.06) {
    drawPixelContactShadow(ctx, sx, sy, 13, 3, pal);
  }

  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(p.dir, 1);

  const sprite = cache.getPedestrian(p, pose);
  const heightScale = p.height >= 46 ? 1.0 : p.height >= 43 ? 0.96 : 0.92;
  ctx.save();
  ctx.scale(heightScale, heightScale);
  drawBlit2x(ctx, sprite, 15, 45);
  ctx.restore();

  if (!isReflection && p.fanning) {
    const fanFlip = Math.sin(performance.now() * 0.014 + p.x) > 0 ? 0 : 2;
    ctx.fillStyle = '#0c0e1e';
    ctx.fillRect(10, -56 + fanFlip, 14, 10);
    ctx.fillStyle = '#f7eae3';
    ctx.fillRect(12, -54 + fanFlip, 10, 6);
    ctx.fillStyle = '#c0413e';
    ctx.fillRect(14, -52 + fanFlip, 6, 2);
  }

  if (p.umbrella) {
    const umb = cache.getUmbrella(p.umbrellaColor);
    const tilt = weather.windX < -80 ? -0.14 * p.dir : 0.03;
    ctx.save();
    ctx.translate(4, -76 * heightScale);
    ctx.rotate(tilt);
    drawBlit2x(ctx, umb, 14, 14);
    ctx.restore();
  }

  ctx.restore();
}

export function drawCartoonGuideNpc(ctx, npc, camX, groundScreenY, width, groundYAtFn, pal, weather, clock, time) {
  const sx = snapPx(npc.x - camX);
  if (sx < -80 || sx > width + 80) return;
  const sy = snapPx(groundScreenY + groundYAtFn(npc.x));
  const cache = getCache();
  const breatheFrame = Math.sin(time * 2.4 + npc.x) > 0.35 ? 1 : 0;

  drawPixelContactShadow(ctx, sx, sy, 15, 3, pal);

  if (npc.id === 'npc_keeper' || npc.id === 'npc_conductor') {
    const glowR = 32 + pal.lampGlow * 20;
    const gx = sx + 14;
    const gy = sy - 34;
    const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, glowR);
    if (npc.id === 'npc_conductor') {
      g.addColorStop(0, 'rgba(156, 246, 255, 0.45)');
      g.addColorStop(1, 'rgba(120, 176, 245, 0)');
    } else {
      g.addColorStop(0, 'rgba(255, 224, 138, 0.46)');
      g.addColorStop(1, 'rgba(242, 162, 82, 0)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(gx - glowR, gy - glowR, glowR * 2, glowR * 2);
  }

  ctx.save();
  ctx.translate(sx, sy);
  const sprite = cache.getGuideNpc(npc.id, breatheFrame);
  drawBlit2x(ctx, sprite, 15, 45);

  // Crisp pixel-art speech charm floating neatly beside the guide's upper shoulder (never blocking shop signs!)
  const floatY = snapPx(-78 + Math.sin(time * 2.8 + npc.x) * 2.5);
  const bx = 22;
  ctx.fillStyle = '#0c0e1e';
  ctx.fillRect(bx - 12, floatY - 10, 24, 14);
  ctx.fillRect(bx - 14, floatY - 2, 4, 4);
  ctx.fillStyle = '#f7eae3';
  ctx.fillRect(bx - 10, floatY - 8, 20, 10);
  ctx.fillRect(bx - 12, floatY - 2, 4, 2);
  ctx.fillStyle = npc.id === 'npc_conductor' ? '#5688d6' : '#c0413e';
  ctx.fillRect(bx - 6, floatY - 4, 2, 2);
  ctx.fillRect(bx - 1, floatY - 4, 2, 2);
  ctx.fillRect(bx + 4, floatY - 4, 2, 2);

  ctx.restore();
}

export function drawCartoonCat(ctx, cat, camX, groundScreenY, width, weather, clock, isReflection = false) {
  const sx = snapPx(cat.x - camX);
  if (sx < -60 || sx > width + 60) return;
  const sy = snapPx(groundScreenY + cat.y);
  const cache = getCache();

  if (!isReflection) {
    ctx.fillStyle = 'rgba(18, 22, 38, 0.30)';
    ctx.fillRect(sx - 12, sy, 24, 4);
  }

  let pose = 'idle';
  if (cat.state === 'sleep') pose = 'sleep';
  else if (cat.state === 'startled') pose = 'startled';
  else if (Math.abs(cat.vx) > 5) pose = Math.floor(cat.tailPhase * 1.8) % 2 === 0 ? 'walk0' : 'walk1';
  else if (cat.state === 'curious') pose = 'curious';

  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(cat.dir, 1);
  const sprite = cache.getCat(cat.coat, pose);
  drawBlit2x(ctx, sprite, 14, 19);
  ctx.restore();

  if (!isReflection) {
    if (cat.purrTimer > 0 || (cat.state === 'curious' && cat.vx === 0)) {
      const lift = snapPx(cat.purrTimer > 0 ? (2.8 - cat.purrTimer) * 7 : Math.sin(cat.tailPhase) * 2.5);
      const ey = sy - 34 - lift;
      if (cat.purrTimer > 0) {
        ctx.fillStyle = '#0c0e1e';
        ctx.fillRect(sx - 6, ey - 6, 12, 8);
        ctx.fillRect(sx - 4, ey + 2, 8, 2);
        ctx.fillRect(sx - 2, ey + 4, 4, 2);
        ctx.fillStyle = '#e05868';
        ctx.fillRect(sx - 4, ey - 4, 3, 4);
        ctx.fillRect(sx + 1, ey - 4, 3, 4);
        ctx.fillRect(sx - 4, ey - 2, 8, 3);
        ctx.fillRect(sx - 2, ey + 1, 4, 2);
      } else {
        ctx.fillStyle = '#0c0e1e';
        ctx.fillRect(sx - 3, ey - 8, 8, 12);
        ctx.fillStyle = '#ffd978';
        ctx.fillRect(sx - 1, ey - 6, 4, 2);
        ctx.fillRect(sx + 1, ey - 6, 2, 6);
        ctx.fillRect(sx - 1, ey - 2, 4, 3);
      }
    } else if (cat.state === 'sleep') {
      const zOff = snapPx((cat.tailPhase * 4) % 14);
      ctx.fillStyle = 'rgba(247, 234, 227, 0.85)';
      ctx.fillRect(sx + 12, sy - 20 - zOff, 6, 2);
      ctx.fillRect(sx + 14, sy - 18 - zOff, 2, 2);
      ctx.fillRect(sx + 12, sy - 16 - zOff, 6, 2);
    }
  }
}

export function drawCartoonSeagull(ctx, g, camX, groundScreenY, width, weather, clock, isReflection = false) {
  const sx = snapPx(g.x - camX);
  if (sx < -70 || sx > width + 70) return;
  const sy = snapPx(groundScreenY + g.y);
  const cache = getCache();

  let pose = 'perched';
  if (g.state === 'alert') pose = 'alert';
  else if (g.state !== 'perched') {
    const s = Math.sin(g.wingPhase);
    pose = s > 0.35 ? 'fly0' : s < -0.35 ? 'fly2' : 'fly1';
  }

  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(g.dir, 1);
  const sprite = cache.getGull(pose);
  drawBlit2x(ctx, sprite, 12, 17);
  ctx.restore();

  if (!isReflection && g.state === 'alert') {
    ctx.fillStyle = '#0c0e1e';
    ctx.fillRect(sx + 6, sy - 42, 6, 12);
    ctx.fillStyle = '#ffd978';
    ctx.fillRect(sx + 8, sy - 40, 2, 6);
    ctx.fillRect(sx + 8, sy - 32, 2, 2);
  }
}

export function drawCartoonHero(ctx, heroSprites, player, camX, groundScreenY, pal, weather, clock, time, dt, isReflection = false) {
  const sx = snapPx(player.x - camX);
  const sy = snapPx(groundScreenY + player.y);
  const cache = getCache();

  if (!isReflection && player.grounded && pal.shadowStrength > 0.06) {
    drawPixelContactShadow(ctx, sx, sy, player.bikeActive ? 24 : 15, 3, pal);
  }

  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(player.facing * player.squashX, player.squashY);

  if (player.bikeActive) {
    const wheelFrame = Math.floor((player.stepDist || 0) * 0.14) % 2;
    const bikeSprite = cache.getBike(wheelFrame);
    drawBlit2x(ctx, bikeSprite, 17, 23);
  }

  const riderLift = player.bikeActive ? -14 : 0;

  const drewSprite = drawHeroSprite(ctx, heroSprites, player, isReflection ? 0 : dt, riderLift);

  if (!drewSprite) {
    const ink = getInkColor(clock.nightFactor, weather.rainIntensity, 0.96);
    const fallback = cache.getGuideNpc('npc_skater', 0);
    ctx.save();
    ctx.translate(0, riderLift);
    drawBlit2x(ctx, fallback, 15, 45);
    ctx.fillStyle = ink;
    ctx.restore();
  }

  if (weather.rainIntensity > 0.45) {
    const tilt = weather.windX < -80 ? -0.14 * player.facing : 0.03;
    const umb = cache.getUmbrella('#e08a42');
    ctx.save();
    ctx.translate(6, -84 + riderLift);
    ctx.rotate(tilt);
    drawBlit2x(ctx, umb, 14, 14);
    ctx.restore();
  }

  ctx.restore();
}
