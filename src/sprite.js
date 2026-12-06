/**
 * Loads assets/sprites/native/side.json and side.png and plays clips.
 */
export async function loadSpriteSheet(jsonPath = 'assets/sprites/native/side.json') {
  const res = await fetch(jsonPath);
  if (!res.ok) throw new Error(`Failed to load sprite sheet: ${jsonPath}`);
  const meta = await res.json();

  const baseDir = jsonPath.slice(0, jsonPath.lastIndexOf('/') + 1);
  const img = new Image();
  img.src = baseDir + meta.image;
  await new Promise((resolve, reject) => {
    img.onload = resolve;
    img.onerror = () => reject(new Error(`Failed to load sprite image: ${img.src}`));
  });

  return { meta, img };
}

export function createSpriteAnimator(sheet) {
  return {
    sheet,
    clipName: 'idle_side',
    time: 0,
    frameIdx: 0,
  };
}

export function updateSpriteAnimator(anim, clipName, dt) {
  if (anim.clipName !== clipName) {
    anim.clipName = clipName;
    anim.time = 0;
    anim.frameIdx = 0;
  }
  const clip = anim.sheet.meta.clips[anim.clipName];
  if (!clip || clip.frames.length === 0) return;

  anim.time += dt;
  const rawIndex = Math.floor(anim.time * (clip.fps || 14));
  if (clip.loop) {
    anim.frameIdx = rawIndex % clip.frames.length;
  } else {
    anim.frameIdx = Math.min(rawIndex, clip.frames.length - 1);
  }
}

export function drawSprite(ctx, anim, footX, footY, facing = 1, scaleX = 1, scaleY = 1, drawScale = 0.56) {
  const clip = anim.sheet.meta.clips[anim.clipName];
  if (!clip) return;
  const frameId = clip.frames[anim.frameIdx] ?? clip.frames[0];
  const frame = anim.sheet.meta.frames[frameId];
  if (!frame) return;

  const anchorX = anim.sheet.meta.anchor?.[0] ?? 0.5;
  const anchorY = anim.sheet.meta.anchor?.[1] ?? 1.0;

  const dw = frame.w * drawScale;
  const dh = frame.h * drawScale;
  const flip = facing < 0 && clip.flipForLeft !== false ? -1 : 1;

  ctx.save();
  ctx.translate(Math.round(footX), Math.round(footY));
  ctx.scale(flip * scaleX, scaleY);
  ctx.drawImage(
    anim.sheet.img,
    frame.x,
    frame.y,
    frame.w,
    frame.h,
    -dw * anchorX,
    -dh * anchorY,
    dw,
    dh
  );
  ctx.restore();
}
