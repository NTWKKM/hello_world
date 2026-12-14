// Hero-Aligned 16-bit / 32-bit Nostalgic Pixel-Art Palette Math (Node-safe, zero DOM).
// Anchor palette extracted directly from assets/sprites/hd/side.png (protagonist sprite):
//   Midnight-navy ink (#0c0e1e), cream canvas (#e6e5de), crimson stripe (#c0413e),
//   pine-sage (#52615a), coastal seafoam (#77b1a5), slate trousers (#323f43),
//   warm skin terracotta (#f0b79b / #df8663), sunlit apricot (#f7a074).

export const PX = 2;

export const HERO_PALETTE = {
  ink: '#0c0e1e',
  cream: '#e6e5de',
  highlight: '#f7eae3',
  crimson: '#c0413e',
  sage: '#52615a',
  seafoam: '#77b1a5',
  slate: '#323f43',
  slateDark: '#1f292f',
  skin: '#f0b79b',
  terracotta: '#df8663',
  apricot: '#f7a074',
};

export function snapPx(v, grid = PX) {
  return Math.round(v / grid) * grid;
}

export function hexToRgb(hex) {
  const clean = String(hex || '#808080').replace('#', '');
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function rgbToCss(rgb, alpha = 1) {
  const r = Math.max(0, Math.min(255, Math.round(rgb[0])));
  const g = Math.max(0, Math.min(255, Math.round(rgb[1])));
  const b = Math.max(0, Math.min(255, Math.round(rgb[2])));
  return alpha < 0.999 ? `rgba(${r},${g},${b},${alpha.toFixed(3)})` : `rgb(${r},${g},${b})`;
}

// 16-bit pixel-art hue-shifted cel shading:
// Shadows shift toward cool midnight-slate indigo (#1c243d);
// Highlights lift toward crisp warm cream-apricot (#fff3d9).
export function celShadeHex(hex, shift = 0, alpha = 1) {
  const [r, g, b] = hexToRgb(hex);
  if (shift < 0) {
    const t = Math.min(1, -shift);
    return rgbToCss([
      r * (1 - t * 0.60) + 22 * t,
      g * (1 - t * 0.60) + 28 * t,
      b * (1 - t * 0.44) + 54 * t,
    ], alpha);
  }
  const t = Math.min(1, shift);
  return rgbToCss([
    r + (255 - r) * t * 0.80,
    g + (244 - g) * t * 0.74,
    b + (218 - b) * t * 0.58,
  ], alpha);
}

export function mixHex(hexA, hexB, t, alpha = 1) {
  const a = hexToRgb(hexA);
  const b = hexToRgb(hexB);
  const k = Math.max(0, Math.min(1, t));
  return rgbToCss([
    a[0] + (b[0] - a[0]) * k,
    a[1] + (b[1] - a[1]) * k,
    a[2] + (b[2] - a[2]) * k,
  ], alpha);
}

// Color-held dark pixel ink anchored toward the hero sprite's midnight-navy outline (#0c0e1e)
export function colorHoldInk(hex, nightFactor = 0, alpha = 0.94) {
  const [r, g, b] = hexToRgb(hex);
  const n = Math.max(0, Math.min(1, nightFactor));
  const tr = 18 * (1 - n) + 12 * n;
  const tg = 22 * (1 - n) + 14 * n;
  const tb = 38 * (1 - n) + 30 * n;
  return rgbToCss([
    r * 0.22 + tr * 0.78,
    g * 0.20 + tg * 0.80,
    b * 0.24 + tb * 0.76,
  ], alpha);
}

// Global pixel-art midnight-navy ink (#0c0e1e..#181c30) matching hero's bold sprite outlines
export function getInkColor(nightFactor = 0, rainIntensity = 0, alpha = 0.96) {
  const dark = Math.max(nightFactor, rainIntensity * 0.6);
  const r = Math.round(22 - dark * 10);
  const g = Math.round(24 - dark * 10);
  const b = Math.round(44 - dark * 14);
  return alpha < 0.999 ? `rgba(${r},${g},${b},${alpha.toFixed(3)})` : `rgb(${r},${g},${b})`;
}

// Gently harmonize building & prop colors with warm off-white canvas (#e6e5de) without washing out contrast
export function softenGouacheHex(hex, amount = 0.12, alpha = 1) {
  const [r, g, b] = hexToRgb(hex);
  const k = Math.max(0, Math.min(0.45, amount));
  return rgbToCss([
    r + (230 - r) * k,
    g + (226 - g) * k,
    b + (214 - b) * k,
  ], alpha);
}

// Deterministic [0, 1) hash for pixel brickwork, stucco speckles, foliage clusters, and puddle shapes
export function hash2(a, b = 0) {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453123;
  return v - Math.floor(v);
}

// Map live player physics state to animation clips in assets/sprites/hd/side.json
export function selectHeroClip(player) {
  if ((player.dashTimer || 0) > 0) {
    return { clip: 'dash_side', speed: 1.0 };
  }
  if (!player.grounded) {
    if (player.springLaunch && (player.vy || 0) < 40) {
      return { clip: 'spring_launch_side', speed: 1.0 };
    }
    if (player.vy < -60) {
      if (player.airJumpsLeft === 0) {
        return { clip: 'double_jump_side', speed: 1.0 };
      }
      return { clip: 'jump_side', speed: 1.0 };
    }
    return { clip: 'fall_side', speed: 1.0 };
  }
  if (player.squashY < 0.9) {
    return { clip: 'land_side', speed: 1.0 };
  }
  const absSpeed = Math.hypot(player.vx || 0, player.vz || 0);
  if (absSpeed > 245) {
    return { clip: 'run_reach_side', speed: 1.0 };
  }
  if (absSpeed > 14) {
    return { clip: 'run_side', speed: Math.max(0.65, Math.min(1.05, absSpeed / 245)) };
  }
  return { clip: 'idle_side', speed: 1.0 };
}

// Locate the topmost head-crown center (x, y) from a sprite frame's RGBA pixel buffer.
// Scans the top opaque band (crown rows) so headwear tracks bobbing, leaning, and crouch frames cleanly.
export function detectSpriteHeadAnchor(rgba, width, height) {
  let topY = -1;
  for (let y = 0; y < height; y++) {
    const rowOff = y * width * 4;
    for (let x = 0; x < width; x++) {
      if (rgba[rowOff + x * 4 + 3] > 128) {
        topY = y;
        break;
      }
    }
    if (topY !== -1) break;
  }

  if (topY === -1) {
    return { x: Math.round(width * 0.5), y: Math.round(height * 0.25) };
  }

  const bandEnd = Math.min(height - 1, topY + 6);
  let minX = width;
  let maxX = 0;
  for (let y = topY; y <= bandEnd; y++) {
    const rowOff = y * width * 4;
    for (let x = 0; x < width; x++) {
      if (rgba[rowOff + x * 4 + 3] > 128) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
  }

  return {
    x: minX <= maxX ? Math.round((minX + maxX) * 0.5) : Math.round(width * 0.5),
    y: topY,
  };
}
