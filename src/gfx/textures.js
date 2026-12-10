// Procedural 16-bit / 32-bit Pixel-Art Tile Patterns & Atmospheric Glow Sprites (baked once at startup).
// Every material pattern snaps strictly to the 2px pixel grid to match assets/sprites/hd/side.png.

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function makeGlowSprite(size, innerRgba, midRgba, outerRgba) {
  const c = makeCanvas(size, size);
  const g = c.getContext('2d');
  const r = size * 0.5;
  const grad = g.createRadialGradient(r, r, r * 0.04, r, r, r);
  grad.addColorStop(0, innerRgba);
  grad.addColorStop(0.42, midRgba);
  grad.addColorStop(1, outerRgba);
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  return c;
}

// Crisp 2px pixel-art weathered Thai plaster stucco tile (64x64)
function makeStuccoPattern(ctx) {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  for (let i = 0; i < 64; i++) {
    const x = Math.floor(((i * 19 + 5) % 32)) * 2;
    const y = Math.floor(((i * 23 + 7) % 32)) * 2;
    g.fillStyle = i % 3 === 0 ? 'rgba(255, 250, 240, 0.08)' : 'rgba(12, 14, 30, 0.07)';
    g.fillRect(x, y, 2, 2);
  }
  // Subtle pixel plaster masonry seam lines
  g.fillStyle = 'rgba(12, 14, 30, 0.05)';
  g.fillRect(0, 30, 64, 2);
  g.fillRect(30, 0, 2, 30);
  g.fillRect(14, 32, 2, 32);
  return ctx.createPattern(c, 'repeat');
}

// Crisp 2px pixel-art running-bond terracotta/concrete brick pattern (32x16)
function makeBrickPattern(ctx) {
  const c = makeCanvas(32, 16);
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(12, 14, 30, 0.12)';
  g.fillRect(0, 6, 32, 2);
  g.fillRect(0, 14, 32, 2);
  g.fillRect(14, 0, 2, 6);
  g.fillRect(30, 8, 2, 6);
  g.fillStyle = 'rgba(255, 246, 230, 0.07)';
  g.fillRect(2, 2, 10, 2);
  g.fillRect(18, 10, 10, 2);
  return ctx.createPattern(c, 'repeat');
}

// Crisp 2px pixel-art urban asphalt & aggregate grain (64x64)
function makeAsphaltPattern(ctx) {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d');
  for (let i = 0; i < 120; i++) {
    const x = Math.floor(((i * 29 + 3) % 32)) * 2;
    const y = Math.floor(((i * 17 + 11) % 32)) * 2;
    g.fillStyle = i % 4 === 0 ? 'rgba(235, 232, 220, 0.065)' : 'rgba(12, 14, 28, 0.11)';
    g.fillRect(x, y, 2, 2);
  }
  return ctx.createPattern(c, 'repeat');
}

// Crisp 2px pixel-art cedar boardwalk planks for Aow Lom Harbor (96x32)
function makeWoodPattern(ctx) {
  const c = makeCanvas(96, 32);
  const g = c.getContext('2d');
  for (let x = 0; x < 96; x += 16) {
    g.fillStyle = 'rgba(12, 14, 30, 0.24)';
    g.fillRect(x, 0, 2, 32);
    g.fillStyle = 'rgba(255, 242, 214, 0.08)';
    g.fillRect(x + 2, 0, 2, 32);
    // Pixel nail heads
    g.fillStyle = 'rgba(12, 14, 30, 0.34)';
    g.fillRect(x + 6, 4, 2, 2);
    g.fillRect(x + 6, 26, 2, 2);
  }
  g.fillStyle = 'rgba(12, 14, 30, 0.08)';
  g.fillRect(0, 14, 96, 2);
  return ctx.createPattern(c, 'repeat');
}

// 4x4 ordered 16-bit checkerboard pixel dither for atmospheric sky transitions
function makeDitherPattern(ctx) {
  const c = makeCanvas(8, 8);
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255, 236, 204, 0.14)';
  g.fillRect(0, 0, 2, 2);
  g.fillRect(4, 4, 2, 2);
  g.fillStyle = 'rgba(12, 14, 30, 0.09)';
  g.fillRect(4, 0, 2, 2);
  g.fillRect(0, 4, 2, 2);
  return ctx.createPattern(c, 'repeat');
}

export function createTextureBank(ctx) {
  return {
    paperPattern: null, // Pure crisp pixel art — no blurry paper wash over pixels
    stuccoPattern: makeStuccoPattern(ctx),
    brickPattern: makeBrickPattern(ctx),
    asphaltPattern: makeAsphaltPattern(ctx),
    woodPattern: makeWoodPattern(ctx),
    ditherPattern: makeDitherPattern(ctx),
    glowAmber: makeGlowSprite(128, 'rgba(255,232,162,0.78)', 'rgba(247,160,116,0.28)', 'rgba(247,160,116,0)'),
    glowCrimson: makeGlowSprite(128, 'rgba(255,156,124,0.72)', 'rgba(192,65,62,0.26)', 'rgba(192,65,62,0)'),
    glowCyan: makeGlowSprite(128, 'rgba(176,246,255,0.78)', 'rgba(119,177,165,0.28)', 'rgba(119,177,165,0)'),
    glowFirefly: makeGlowSprite(64, 'rgba(255,250,196,0.92)', 'rgba(245,222,126,0.38)', 'rgba(245,222,126,0)'),
    glowEverlight: makeGlowSprite(160, 'rgba(255,244,198,0.85)', 'rgba(247,160,116,0.32)', 'rgba(247,160,116,0)'),
    glowSun: makeGlowSprite(256, 'rgba(255,248,220,0.88)', 'rgba(252,202,134,0.26)', 'rgba(252,202,134,0)'),
  };
}
