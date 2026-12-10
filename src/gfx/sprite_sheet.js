// Hand-Crafted Hero Sprite Sheet Loader (assets/sprites/hd/side.png + side.json).
// Renders the 96x96 HD pixel-art protagonist at exact 1:1 integer pixel scale
// (zero fractional row-dropping distortion!) matching the 2px pixel-art world grid.

import { selectHeroClip } from './cartoon_palette.js';

export function createHeroSpriteBank() {
  const bank = {
    ready: false,
    meta: null,
    image: null,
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
        bank.ready = true;
      };
      img.src = `assets/sprites/hd/${meta.image || 'side.png'}`;
    })
    .catch(() => { /* pixel fallback renderer remains active */ });

  return bank;
}

export function drawHeroSprite(ctx, bank, player, dt, riderLift = 0) {
  if (!bank || !bank.ready || !bank.meta || !bank.image) return false;

  const { clip, speed } = selectHeroClip(player);
  const clipKey = player.bikeActive ? 'idle_side' : clip;

  if (bank.clipName !== clipKey) {
    bank.clipName = clipKey;
    bank.clipTime = 0;
  } else {
    bank.clipTime += Math.min(0.05, dt || 0.016) * speed;
  }

  const def = bank.meta.clips[clipKey] || bank.meta.clips.idle_side;
  if (!def || !def.frames?.length) return false;

  const fps = def.fps || 12;
  const rawIdx = Math.floor(bank.clipTime * fps);
  const frameIdxInClip = def.loop
    ? rawIdx % def.frames.length
    : Math.min(def.frames.length - 1, rawIdx);
  const frameId = def.frames[frameIdxInClip];
  const rect = bank.meta.frames[frameId];
  if (!rect) return false;

  // Exact 1:1 96x96 integer pixel blit (~80px tall figure, ultra-crisp glasses, tote & striped tee!)
  const drawSize = rect.w || 96;
  const anchorX = Math.round((bank.meta.anchor?.[0] ?? 0.5) * drawSize);
  const anchorY = Math.round((bank.meta.anchor?.[1] ?? 1.0) * drawSize);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  // +4px Y seat plants the sprite's sneakers solidly onto the pixel sidewalk plane
  ctx.drawImage(
    bank.image,
    rect.x, rect.y, rect.w, rect.h,
    -anchorX, -anchorY + 4 + Math.round(riderLift),
    drawSize, drawSize,
  );
  ctx.restore();
  return true;
}
