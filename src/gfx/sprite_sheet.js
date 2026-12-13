// Hand-Crafted Hero Sprite Sheet Loader (assets/sprites/hd/side.png + side.json).
// Renders the 96x96 HD pixel-art protagonist at exact 1:1 integer pixel scale
// (zero fractional row-dropping distortion!) matching the 2px pixel-art world grid.

import { selectHeroClip, detectSpriteHeadAnchor } from './cartoon_palette.js';

function extractFrameHeadAnchors(img, frames) {
  try {
    const off = document.createElement('canvas');
    off.width = img.naturalWidth || img.width;
    off.height = img.naturalHeight || img.height;
    const g = off.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    return frames.map((rect) => {
      const data = g.getImageData(rect.x, rect.y, rect.w, rect.h).data;
      return detectSpriteHeadAnchor(data, rect.w, rect.h);
    });
  } catch {
    return frames.map((rect) => ({
      x: Math.round((rect.w || 96) * 0.5),
      y: Math.round((rect.h || 96) * 0.22),
    }));
  }
}

export function createHeroSpriteBank() {
  const bank = {
    ready: false,
    meta: null,
    image: null,
    headAnchors: null,
    clipName: 'idle_side',
    clipTime: 0,
  };

  // Load metadata + image asynchronously (fails gracefully to pixel-art fallback hero)
  fetch('assets/sprites/hd/side.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((meta) => {
      if (!meta || !meta.frames || !meta.clips) return;
      const img = new Image();
      img.onload = () => {
        bank.meta = meta;
        bank.image = img;
        bank.headAnchors = extractFrameHeadAnchors(img, meta.frames);
        bank.ready = true;
      };
      img.src = `assets/sprites/hd/${meta.image || 'side.png'}`;
    })
    .catch(() => { /* pixel fallback renderer remains active */ });

  return bank;
}

export function drawHeroSprite(ctx, bank, player, dt, riderLift = 0) {
  if (!bank || !bank.ready || !bank.meta || !bank.image) return null;

  const { clip, speed } = selectHeroClip(player);
  const clipKey = clip;

  if (bank.clipName !== clipKey) {
    bank.clipName = clipKey;
    bank.clipTime = 0;
  } else {
    bank.clipTime += Math.min(0.05, dt || 0.016) * speed;
  }

  const def = bank.meta.clips[clipKey] || bank.meta.clips.idle_side;
  if (!def || !def.frames?.length) return null;

  const fps = def.fps || 12;
  const rawIdx = Math.floor(bank.clipTime * fps);
  const frameIdxInClip = def.loop
    ? rawIdx % def.frames.length
    : Math.min(def.frames.length - 1, rawIdx);
  const frameId = def.frames[frameIdxInClip];
  const rect = bank.meta.frames[frameId];
  if (!rect) return null;

  // HD Ghibli cel-shaded sprites render smoothly at displaySize (106px) from 192x192 source cells;
  // legacy pixel-art sheets keep exact 1:1 nearest-neighbor blitting.
  const isHdPainted = bank.meta.style === 'ghibli_hd';
  const drawSize = bank.meta.displaySize || rect.w || 96;
  const anchorX = Math.round((bank.meta.anchor?.[0] ?? 0.5) * drawSize);
  const anchorY = Math.round((bank.meta.anchor?.[1] ?? 1.0) * drawSize);
  const footPad = isHdPainted ? 2 : 4;
  const offsetY = -anchorY + footPad + Math.round(riderLift);

  ctx.save();
  ctx.imageSmoothingEnabled = isHdPainted;
  if (isHdPainted) {
    ctx.imageSmoothingQuality = 'high';
  }
  ctx.drawImage(
    bank.image,
    rect.x, rect.y, rect.w, rect.h,
    -anchorX, offsetY,
    drawSize, drawSize,
  );
  ctx.restore();

  const scaleToDraw = drawSize / Math.max(1, rect.w || drawSize);
  const localHead = bank.headAnchors?.[frameId] || { x: Math.round((rect.w || 96) * 0.5), y: 16 };
  return {
    headX: Math.round(localHead.x * scaleToDraw) - anchorX,
    headY: Math.round(localHead.y * scaleToDraw) + offsetY,
    frameId,
    clip: clipKey,
  };
}

export function createPropSpriteBank() {
  const bank = {
    ready: false,
    meta: null,
    image: null,
  };

  fetch('assets/sprites/hd/props.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((meta) => {
      if (!meta || !meta.sprites) return;
      const img = new Image();
      img.onload = () => {
        bank.meta = meta;
        bank.image = img;
        bank.ready = true;
      };
      img.src = `assets/sprites/hd/${meta.image || 'props.png'}`;
    })
    .catch(() => { /* procedural fallback remains active */ });

  return bank;
}

export function drawPropSprite(ctx, bank, name, x, y, drawW, drawH = drawW, anchorY = 1.0) {
  if (!bank || !bank.ready || !bank.meta || !bank.image) return false;
  const rect = bank.meta.sprites?.[name];
  if (!rect) return false;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    bank.image,
    rect.x, rect.y, rect.w, rect.h,
    x - drawW * 0.5, y - drawH * anchorY,
    drawW, drawH,
  );
  ctx.restore();
  return true;
}
