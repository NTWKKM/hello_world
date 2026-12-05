// Pixel-art scenery for the realms above the sea, painted in code with Canvas 2D and shown on
// flat planes: each realm takes the look of the hero's art there.
//   Cloudreach      arcade night: neon maze walls, pellets, a dark starry sky (the chibi art)
//   Ember Hollow    fantasy dusk: castle bricks, a pixel moon, torches and banners (fantasy palette)
//   Aurora Steppe   Game Boy: four greens, pines and snow (the top-down art)
//   Aurora Crown    cyberpunk: a neon city, lit windows and signs (cyberpunk palette)
// Nothing here is a 3D model: platforms are boxes with painted faces, the backdrop is three
// parallax layers per realm, and props are flat sprites. Every painter is seeded, so the
// scenery is the same on every visit. 16 sprite pixels make one metre on platform faces.
import * as THREE from 'three';
import { rng } from './sea.js';

export const PPM = 16;                     // pixels per metre on platform faces
const Z_BACK = -4, Z_FRONT = 2.6;          // depth of play-plane blocks, as in terrain.js
const GB = ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'];

// Which pixel style a place uses: the same seams as the hero's looks.
export const styleAt = (x) => (x < 604 ? 'arcade' : x < 748 ? 'fantasy' : x < 868 ? 'gb' : 'cyber');
export const REALM_KINDS = new Set(['cloud', 'basalt', 'snow', 'ice', 'lava']);
export const isPixelSolid = (s) => REALM_KINDS.has(s.kind) && s.x0 >= 437;

function pxTex(w, h, draw, { repeat = false } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const px = (g, x, y, w, h, col) => { g.fillStyle = col; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };

// A pixel rectangle outline with cut corners (arcade maze walls).
function wall(g, x, y, w, h, col, t = 1, r = 3) {
  px(g, x + r, y, w - 2 * r, t, col); px(g, x + r, y + h - t, w - 2 * r, t, col);
  px(g, x, y + r, t, h - 2 * r, col); px(g, x + w - t, y + r, t, h - 2 * r, col);
  for (let i = 0; i < r; i++) {
    px(g, x + r - 1 - i + (i ? 0 : 0), y + i + 1, t, t, col); px(g, x + w - r + i, y + i + 1, t, t, col);
    px(g, x + r - 1 - i, y + h - i - 2, t, t, col); px(g, x + w - r + i, y + h - i - 2, t, t, col);
  }
}

// ---- platform faces ---------------------------------------------------------------------
// Each painter gets the canvas, its size in pixels, the solid, and a seeded random.
const FRONT = {
  arcade(g, W, H, s, r) {
    px(g, 0, 0, W, H, '#07071f');
    for (let y = 4; y < H; y += 8) for (let x = 4; x < W; x += 8) px(g, x, y, 1, 1, '#16164c');
    wall(g, 1, 1, W - 2, H - 2, '#2438ff', 2, 4);
    wall(g, 6, 6, W - 12, H - 12, '#7d95ff', 1, 3);
    if (H > 40) for (let x = 14; x < W - 12; x += 16) px(g, x, Math.floor(H / 2) - 1, 2, 2, '#ffd7a8');
    void r;
  },
  fantasy(g, W, H, s, r) {
    px(g, 0, 0, W, H, '#2a1618');
    const shades = ['#5a3a36', '#6a443c', '#4e322f', '#634038'];
    for (let y = 0, row = 0; y < H; y += 8, row++) {
      for (let x = -(row % 2) * 8; x < W; x += 16) {
        px(g, x + 1, y + 1, 14, 6, shades[Math.floor(r() * shades.length)]);
        px(g, x + 1, y + 1, 14, 1, '#8a5a4a');
        px(g, x + 1, y + 6, 14, 1, '#3a2422');
      }
      // The stone glows where it meets the lava.
      const wy = s.y1 - y / PPM;
      if (wy < 193) { g.fillStyle = `rgba(255,${90 + Math.floor(r() * 30)},20,${Math.min(0.75, (193 - wy) / 8)})`; g.fillRect(0, y, W, 8); }
    }
    // Arched windows on tall towers, some lit.
    if (H > 160) for (let y = 40; y < H - 120; y += 72) for (let x = 12; x < W - 20; x += 40) {
      const lit = r() < 0.6;
      px(g, x, y + 3, 8, 12, '#140a10'); px(g, x + 1, y + 1, 6, 2, '#140a10'); px(g, x + 2, y, 4, 1, '#140a10');
      if (lit) { px(g, x + 2, y + 4, 4, 9, '#ffcf6a'); px(g, x + 2, y + 4, 4, 2, '#fff1b0'); }
    }
    // Moss and hanging vines along the top.
    for (let x = 0; x < W; x++) {
      px(g, x, 0, 1, 2 + Math.floor(r() * 3), r() < 0.5 ? '#5f7a3a' : '#7fa04a');
      if (r() < 0.05) px(g, x, 2, 1, 6 + Math.floor(r() * 20), '#4a6a2e');
    }
  },
  gb(g, W, H, s, r) {
    if (s.kind === 'ice') {
      // Light ice that darkens with depth (dithered), shine stripes and dark cracks.
      px(g, 0, 0, W, H, GB[2]);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const k = y / H;
        if (k > 0.35 && (x + y) % 2 === 0 && r() < (k - 0.35) * 2) px(g, x, y, 1, 1, k > 0.75 ? GB[0] : GB[1]);
      }
      for (let k = -H; k < W; k += 22) for (let i = 0; i < H * 0.4; i++) if ((i + k) % 3) px(g, k + i, i + 8, 1, 1, GB[3]);
      for (let k = 0; k < W / 8; k++) { let x = r() * W, y = 10 + r() * H; for (let i = 0; i < 6; i++) { px(g, x, y, 1, 1, GB[0]); x += r() < 0.5 ? 1 : -1; y += 1; } }
    } else {
      px(g, 0, 0, W, H, GB[1]);
      for (let y = 12; y < H; y++) for (let x = (y % 2); x < W; x += 2) if (r() < 0.35) px(g, x, y, 1, 1, GB[0]);
      for (let k = 0; k < W * H / 300; k++) { const x = r() * W, y = 14 + r() * H; px(g, x, y, 3, 2, GB[2]); px(g, x, y + 2, 3, 1, GB[0]); }
    }
    // A cap of snow with drips.
    px(g, 0, 0, W, 6, GB[3]);
    for (let x = 0; x < W; x++) { const d = r() < 0.2 ? 2 + Math.floor(r() * 6) : Math.floor(r() * 2); px(g, x, 6, 1, d, GB[3]); px(g, x, 6 + d, 1, 1, GB[0]); }
  },
  cyber(g, W, H, s, r) {
    px(g, 0, 0, W, H, '#120822');
    for (let y = 0; y < H; y += 32) px(g, 0, y, W, 1, '#2a1248');
    for (let x = 0; x < W; x += 32) px(g, x, 0, 1, H, '#2a1248');
    for (let y = 4; y < H; y += 32) for (let x = 4; x < W; x += 32) { px(g, x, y, 1, 1, '#4a2a70'); px(g, x + 23, y, 1, 1, '#4a2a70'); }
    for (let k = 0; k < W * H / 260; k++) {
      const x = 4 + Math.floor(r() * (W - 10) / 6) * 6, y = 14 + Math.floor(r() * (H - 18) / 6) * 6;
      px(g, x, y, 4, 3, r() < 0.6 ? '#ffcc4a' : '#4af0ff');
    }
    px(g, 0, 0, W, 2, '#2ff4ff'); px(g, 0, 2, W, 1, '#a8ffff');
    for (let x = 0; x < W; x += 12) px(g, x, H - 6, 6, 3, '#ff2fb4');
  },
};

const TOP = {
  arcade: (g) => { px(g, 0, 0, 16, 16, '#0a0a2e'); px(g, 0, 0, 16, 1, '#2438ff'); px(g, 0, 0, 1, 16, '#18229a'); },
  fantasy: (g, r) => { px(g, 0, 0, 16, 16, '#4e6a30'); for (let i = 0; i < 40; i++) px(g, r() * 16, r() * 16, 1, 1, r() < 0.5 ? '#6f8f3e' : '#3c5226'); },
  gb: (g, r) => { px(g, 0, 0, 16, 16, GB[2]); for (let i = 0; i < 14; i++) px(g, r() * 16, r() * 16, 1, 1, i % 3 ? GB[3] : GB[1]); },
  cyber: (g) => { px(g, 0, 0, 16, 16, '#1a0b2e'); px(g, 0, 0, 16, 1, '#ff2fb4'); px(g, 0, 0, 1, 16, '#7a1060'); },
};
const SIDE = { arcade: '#0a0a30', fantasy: '#3a2422', gb: '#306230', cyber: '#120822' };

// A box whose front face is painted for its own size, with a tiled top.
function paintedBox(s, style, seed, { zBack = Z_BACK, zFront = Z_FRONT } = {}) {
  const w = s.x1 - s.x0, h = s.y1 - s.y0, d = zFront - zBack;
  const r = rng(seed);
  const W = Math.max(8, Math.round(w * PPM)), H = Math.max(8, Math.round(Math.min(h, 48) * PPM));
  const front = pxTex(W, H, (g) => FRONT[style](g, W, H, s, r));
  if (h > 48) { front.wrapT = THREE.RepeatWrapping; front.repeat.y = h / 48; }     // tall cliffs repeat
  const topT = pxTex(16, 16, (g) => TOP[style](g, r), { repeat: true });
  topT.repeat.set(w, d);
  const flat = (o) => new THREE.MeshBasicMaterial({ toneMapped: false, ...o });   // painted colours stay exact
  const side = flat({ color: SIDE[style] });
  const mats = [side, side, flat({ map: topT }), side, flat({ map: front }), side];
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
  m.position.set((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, (zBack + zFront) / 2);
  return m;
}

// ---- parallax backdrops: [far, mid, near] per style ------------------------------------
const LAYERS = {
  arcade: [
    (g, W, H, r) => {
      for (let y = 0; y < H; y++) px(g, 0, y, W, 1, y < H * 0.5 ? '#04030c' : y < H * 0.8 ? '#08061c' : '#0e0a2c');
      for (let i = 0; i < 220; i++) px(g, r() * W, r() * H * 0.85, 1, 1, r() < 0.2 ? '#ffffff' : '#7a7ac8');
    },
    (g, W, H, r) => {
      // A faint maze across the lower sky.
      const C = 16;
      for (let cy = Math.floor(H * 0.35 / C); cy < H / C; cy++) for (let cx = 0; cx < W / C; cx++) {
        const x = cx * C, y = cy * C;
        if (r() < 0.4) { px(g, x, y, C, 2, '#121a6a'); px(g, x, y + 3, C, 1, '#0a0f40'); }
        if (r() < 0.3) { px(g, x, y, 2, C, '#121a6a'); px(g, x + 3, y, 1, C, '#0a0f40'); }
        if (r() < 0.25) px(g, x + 7, y + 7, 2, 2, '#c8a078');
      }
    },
    (g, W, H, r) => {
      // Neon-outlined clouds and rows of pellets.
      for (let k = 0; k < 3; k++) {
        const x = r() * W, y = H * (0.12 + r() * 0.2), n = 3 + Math.floor(r() * 2);
        for (let i = 0; i < n; i++) {
          const cx = x + i * 14, rad = 8 + r() * 6;
          for (let a = 0; a < 64; a++) {
            const t = (a / 64) * Math.PI * 2;
            px(g, cx + Math.cos(t) * rad, y + Math.sin(t) * rad * 0.7, 1, 1, i % 2 ? '#ff4fd8' : '#4fa0ff');
          }
        }
      }
      for (let k = 0; k < 6; k++) {
        const y = H * (0.3 + r() * 0.5), x0 = r() * W;
        for (let i = 0; i < 10; i++) px(g, (x0 + i * 10) % W, y, 2, 2, '#ffd7a8');
        px(g, (x0 + 104) % W, y - 2, 6, 6, '#ffd7a8');
      }
    },
  ],
  fantasy: [
    (g, W, H, r) => {
      const bands = ['#1e1036', '#2e1446', '#4a1a52', '#6e2458', '#9a3456', '#c04a4a', '#e2683e', '#f59440', '#ffc060'];
      for (let y = 0; y < H; y++) {
        const f = y / H * (bands.length - 1), i = Math.floor(f);
        for (let x = 0; x < W; x++) px(g, x, y, 1, 1, (f - i > ((x + y * 2) % 4) / 4) ? bands[Math.min(i + 1, bands.length - 1)] : bands[i]);
      }
      const mx = W * 0.7, my = H * 0.22, rr = 12;
      for (let y = -rr; y <= rr; y++) for (let x = -rr; x <= rr; x++) if (x * x + y * y <= rr * rr) px(g, mx + x, my + y, 1, 1, (x + 4) * (x + 4) + (y - 3) * (y - 3) < 18 ? '#ffd890' : '#ffe9b0');
      for (let i = 0; i < 60; i++) px(g, r() * W, r() * H * 0.4, 1, 1, '#fff0d0');
    },
    (g, W, H, r) => {
      // Mountains with a castle on the highest peak.
      let y = H * 0.6;
      const peak = Math.floor(W * 0.3);
      for (let x = 0; x < W; x++) {
        y += (r() - 0.5) * 3 + (x < peak ? -0.25 : 0.25) * (Math.abs(x - peak) < W * 0.25 ? 1 : 0);
        y = Math.max(H * 0.3, Math.min(H * 0.8, y));
        px(g, x, y, 1, H - y, '#3b1f4a');
        if (r() < 0.3) px(g, x, y, 1, 1, '#5a2e66');
      }
      const cx = peak - 20, base = H * 0.36;
      for (const [dx, w, h] of [[0, 10, 26], [12, 18, 18], [32, 10, 30], [44, 14, 16]]) {
        px(g, cx + dx, base - h, w, h + 20, '#24122e');
        for (let i = 0; i < w / 2; i++) px(g, cx + dx + i, base - h - (w / 2 - i), w - 2 * i, 1, '#24122e');
        for (let k = 0; k < 3; k++) if (r() < 0.7) px(g, cx + dx + 2 + Math.floor(r() * (w - 4)), base - h + 4 + Math.floor(r() * (h - 6)), 2, 3, '#ffcf6a');
      }
    },
    (g, W, H, r) => {
      // Dark hills and a pine-and-oak treeline.
      for (let x = 0; x < W; x++) {
        const y = H * 0.72 + Math.sin(x * 0.03) * 6 + Math.sin(x * 0.011) * 10;
        px(g, x, y, 1, H - y, '#1a0c20');
      }
      for (let k = 0; k < 40; k++) {
        const x = r() * W, y = H * 0.72 + Math.sin(x * 0.03) * 6 + Math.sin(x * 0.011) * 10, h = 10 + r() * 14;
        for (let i = 0; i < h; i++) px(g, x - i * 0.35, y - h + i, 1 + i * 0.7, 1, '#140818');
      }
    },
  ],
  gb: [
    (g, W, H, r) => {
      px(g, 0, 0, W, H, GB[3]);
      // The aurora, as dithered bands in the second green.
      for (let b = 0; b < 3; b++) for (let x = 0; x < W; x++) {
        const yc = H * (0.18 + b * 0.09) + Math.sin(x * 0.05 + b * 2) * 6;
        for (let y = -3; y <= 3; y++) if ((x + y) % 2 === 0 || Math.abs(y) < 2) px(g, x, yc + y, 1, 1, GB[2]);
      }
      for (let i = 0; i < 30; i++) px(g, r() * W, r() * H * 0.15, 1, 1, GB[2]);
    },
    (g, W, H, r) => {
      // Snowy mountains: outline, snow caps, shaded flanks.
      for (let k = 0; k < 7; k++) {
        const cx = r() * W, top = H * (0.25 + r() * 0.2), half = 40 + r() * 50;
        for (let y = top; y < H; y++) {
          const w = (y - top) * (half / (H - top)) * 1.6;
          px(g, cx - w, y, w * 2, 1, y < top + 14 ? GB[3] : GB[2]);
          px(g, cx - w, y, 1, 1, GB[1]); px(g, cx + w, y, 1, 1, GB[1]);
          if (y > top + 14) for (let x = cx; x < cx + w; x += 2) if ((x + y) % 4 === 0) px(g, x, y, 1, 1, GB[1]);
        }
      }
    },
    (g, W, H, r) => {
      // Pines on a snowy ridge.
      for (let x = 0; x < W; x++) { const y = H * 0.78 + Math.sin(x * 0.04) * 4; px(g, x, y, 1, H - y, GB[2]); px(g, x, y, 1, 1, GB[1]); }
      for (let k = 0; k < 34; k++) {
        const x = r() * W, base = H * 0.78 + Math.sin(x * 0.04) * 4, h = 14 + r() * 16;
        for (let i = 0; i < h; i++) { const w = 1 + Math.floor((i % 5) + i * 0.35); px(g, x - w, base - h + i, w * 2 + 1, 1, i % 5 === 0 ? GB[3] : GB[0]); }
        px(g, x, base, 1, 3, GB[1]);
      }
    },
  ],
  cyber: [
    (g, W, H, r) => {
      const bands = ['#07020f', '#100420', '#1c0630', '#2a0638', '#3e0a48', '#5a0e52', '#7a1060'];
      for (let y = 0; y < H; y++) px(g, 0, y, W, 1, bands[Math.min(bands.length - 1, Math.floor(y / H * bands.length))]);
      // A striped sun low on the horizon.
      const sx = W * 0.4, sy = H * 0.62, rr = 26;
      for (let y = -rr; y <= 0; y++) {
        if (y > -10 && (y + 30) % 4 < 2) continue;
        const w = Math.sqrt(rr * rr - y * y);
        px(g, sx - w, sy + y, w * 2, 1, y < -16 ? '#ffd04a' : y < -8 ? '#ff8a3a' : '#ff2fb4');
      }
      for (let i = 0; i < 80; i++) px(g, r() * W, r() * H * 0.5, 1, 1, '#b0a0ff');
    },
    (g, W, H, r) => {
      // A skyline with lit windows and antennas.
      for (let x = 0; x < W;) {
        const w = 10 + Math.floor(r() * 18), h = 30 + r() * (H * 0.45), y = H - h;
        px(g, x, y, w, h, '#1d0d33');
        for (let wy = y + 3; wy < H - 2; wy += 4) for (let wx = x + 2; wx < x + w - 2; wx += 3) if (r() < 0.3) px(g, wx, wy, 1, 2, r() < 0.7 ? '#ffcc4a' : '#4af0ff');
        if (r() < 0.4) { px(g, x + w / 2, y - 8, 1, 8, '#3a2060'); px(g, x + w / 2, y - 9, 1, 1, '#ff2fb4'); }
        x += w + Math.floor(r() * 3);
      }
    },
    (g, W, H, r) => {
      // Close towers with neon signs.
      const words = ['TIDE', 'WAKE', 'NEON', '24H', 'PEARL', 'NOVA'];
      for (let x = 0; x < W;) {
        const w = 26 + Math.floor(r() * 30), h = 50 + r() * (H * 0.4), y = H - h;
        px(g, x, y, w, h, '#0c0418');
        px(g, x, y, w, 1, '#3a2060');
        if (r() < 0.8) {
          const sw = w - 8, sh = 9, sy = y + 8 + Math.floor(r() * 30), col = r() < 0.5 ? '#ff2fb4' : '#2ff4ff';
          px(g, x + 4, sy, sw, 1, col); px(g, x + 4, sy + sh, sw, 1, col); px(g, x + 4, sy, 1, sh, col); px(g, x + 3 + sw, sy, 1, sh + 1, col);
          g.fillStyle = col; g.font = '7px monospace'; g.textBaseline = 'top';
          g.fillText(words[Math.floor(r() * words.length)], x + 6, sy + 2);
        }
        x += w + 4 + Math.floor(r() * 12);
      }
      // Rain streaks.
      for (let i = 0; i < 160; i++) px(g, r() * W, r() * H, 1, 3, 'rgba(160,140,255,0.35)');
    },
  ],
};
// [plane width, height, z, parallax, y offset] for far, mid, near.
const LAYER_GEO = [[460, 230, -160, 0.03, 0], [320, 160, -95, 0.1, -6], [190, 95, -48, 0.28, -10]];

// ---- sprites --------------------------------------------------------------------------
const SPRITES = {
  torch: (g) => {
    px(g, 3, 8, 2, 8, '#5a3a20'); px(g, 2, 7, 4, 2, '#3a2414');
    px(g, 2, 2, 4, 5, '#ff7a20'); px(g, 3, 1, 2, 4, '#ffd040'); px(g, 3, 4, 2, 2, '#fff1a0');
    px(g, 10, 8, 2, 8, '#5a3a20'); px(g, 9, 7, 4, 2, '#3a2414');
    px(g, 9, 3, 4, 4, '#ff7a20'); px(g, 10, 1, 2, 4, '#ffd040'); px(g, 10, 5, 2, 1, '#fff1a0');
  },
  banner: (g) => {
    px(g, 0, 0, 12, 1, '#e8b040'); px(g, 1, 1, 10, 20, '#b0283a');
    for (let i = 0; i < 5; i++) px(g, 1 + i, 21 + i, 10 - 2 * i, 1, '#b0283a');
    px(g, 4, 6, 4, 4, '#e8b040'); px(g, 5, 10, 2, 5, '#e8b040'); px(g, 3, 12, 6, 1, '#e8b040');
  },
  pine: (g) => {
    for (let i = 0; i < 20; i++) { const w = 1 + Math.floor((i % 6) + i * 0.3); px(g, 8 - w, i, w * 2, 1, i % 6 === 0 ? GB[3] : GB[0]); }
    px(g, 7, 20, 2, 4, GB[1]);
  },
  lamp: (g) => {
    px(g, 3, 6, 2, 26, '#2a1a40'); px(g, 0, 4, 8, 2, '#3a2060'); px(g, 1, 6, 6, 1, '#2ff4ff'); px(g, 2, 7, 4, 1, '#a8ffff');
  },
  holo: (g) => {
    px(g, 0, 0, 24, 14, 'rgba(47,244,255,0.25)');
    for (let x = 0; x < 24; x++) { px(g, x, 0, 1, 1, '#2ff4ff'); px(g, x, 13, 1, 1, '#2ff4ff'); }
    g.fillStyle = '#ff2fb4'; g.font = '8px monospace'; g.textBaseline = 'top'; g.fillText('END', 5, 3);
    px(g, 11, 14, 2, 10, '#3a2060');
  },
  cloud: (g) => {
    for (let i = 0; i < 3; i++) for (let a = 0; a < 48; a++) {
      const t = (a / 48) * Math.PI * 2;
      px(g, 8 + i * 8 + Math.cos(t) * 7, 9 + Math.sin(t) * 5, 1, 1, i === 1 ? '#ff4fd8' : '#4fa0ff');
    }
  },
};
const SPRITE_SIZE = { torch: [16, 16, 1.6], banner: [12, 26, 2.6], pine: [16, 24, 3.4], lamp: [8, 32, 3.6], holo: [24, 24, 3], cloud: [32, 18, 4.6] };

export function buildPixel(scene, level) {
  const out = { anim: [] };
  const r = rng(808);
  const topAt = (x) => { let y = -1e9; for (const s of level.solids) if (x >= s.x0 && x < s.x1 && s.y1 > y) y = s.y1; return y; };

  // ---- platforms ----------------------------------------------------------------------
  level.solids.forEach((s, i) => {
    if (!isPixelSolid(s) || s.kind === 'lava') return;
    scene.add(paintedBox(s, styleAt((s.x0 + s.x1) / 2), 4000 + i * 17));
  });

  // ---- the lava lake: a scrolling pixel tile on its top and front ------------------------
  {
    const lava = level.solids.find((s) => s.kind === 'lava');
    const tile = pxTex(32, 32, (g) => {
      const cols = ['#ff3d00', '#ff7a00', '#ffb000', '#fff1a0'];
      for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
        const v = Math.sin(x * 0.4 + Math.sin(y * 0.3) * 2) + Math.sin(y * 0.5 + x * 0.1);
        px(g, x, y, 1, 1, cols[Math.max(0, Math.min(3, Math.floor((v + 2) / 4 * 4)))]);
      }
      for (let i = 0; i < 18; i++) px(g, r() * 32, r() * 32, 3, 2, '#3a1208');
    }, { repeat: true });
    const top = tile.clone(); top.repeat.set((lava.x1 - lava.x0) / 2, 60 / 2);
    const front = tile.clone(); front.repeat.set((lava.x1 - lava.x0) / 2, (lava.y1 - lava.y0) / 2);
    const lake = new THREE.Mesh(new THREE.PlaneGeometry(lava.x1 - lava.x0, 60).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: top, toneMapped: false }));
    lake.position.set((lava.x0 + lava.x1) / 2, lava.y1, -27.4);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(lava.x1 - lava.x0, lava.y1 - lava.y0), new THREE.MeshBasicMaterial({ map: front, toneMapped: false }));
    face.position.set((lava.x0 + lava.x1) / 2, (lava.y0 + lava.y1) / 2, Z_FRONT);
    scene.add(lake, face);
    let acc = 0;
    out.anim.push((t, dt) => {
      acc += dt;
      if (acc < 0.12) return;                      // step the flow in pixel-art beats
      acc = 0;
      top.offset.x = Math.floor(t * 4) / 32; top.offset.y = Math.floor(t * 2) / 32;
      front.offset.y = Math.floor(t * 3) / 32;
    });
  }

  // ---- parallax backdrops ---------------------------------------------------------------
  const layers = [];
  for (const style of Object.keys(LAYERS)) {
    LAYERS[style].forEach((paint, k) => {
      const [w, h, z, par, yOff] = LAYER_GEO[k];
      const W = k === 0 ? 256 : 512, H = k === 0 ? 128 : 256;
      const lr = rng(900 + k * 31 + style.length * 7);
      const tex = pxTex(W, H, (g) => paint(g, W, H, lr), { repeat: true });
      tex.wrapT = THREE.ClampToEdgeWrapping;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthWrite: false, fog: false, toneMapped: false });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.renderOrder = -9 + k;
      m.frustumCulled = false;
      m.visible = false;
      scene.add(m);
      layers.push({ m, mat, tex, style, z, par, yOff, w });
    });
  }

  // ---- sprites on the platforms -----------------------------------------------------------
  const tex = {};
  for (const [name, paint] of Object.entries(SPRITES)) {
    const [w, h] = SPRITE_SIZE[name];
    tex[name] = pxTex(w, h, (g) => paint(g, w, h));
  }
  const sprite = (name, x, y, z, { frames = 1 } = {}) => {
    const [w, h, metres] = SPRITE_SIZE[name];
    const t = tex[name].clone();
    t.repeat.x = 1 / frames;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(metres * (w / frames) / h, metres).translate(0, metres / 2, 0),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false }));
    m.position.set(x, y, z);
    scene.add(m);
    return { m, t };
  };
  // Fantasy: torches on the columns, banners on the tall faces.
  for (const x of [608, 622, 631, 641, 660, 670, 681, 693, 724.5, 740]) {
    const s = sprite('torch', x + 1.2, topAt(x), -1.6, { frames: 2 });
    out.anim.push((t) => { s.t.offset.x = (Math.floor(t * 6 + x) % 2) / 2; });
  }
  for (const x of [610, 631, 682]) sprite('banner', x, topAt(x) - 3.4, Z_FRONT + 0.02);
  // Game Boy: pines behind the path.
  for (let i = 0; i < 26; i++) { const x = 760 + r() * 106; const y = topAt(x); if (y > 185) sprite('pine', x, y, -1.5 - r() * 2.4); }
  // Cyberpunk: lamps and a hologram at the Crown.
  for (const x of [872, 880, 896]) sprite('lamp', x, topAt(x), -1.8);
  sprite('holo', 893.5, topAt(893.5), -2.6);
  // Arcade: neon clouds drifting behind the play plane.
  const drift = [];
  for (let i = 0; i < 6; i++) drift.push({ ...sprite('cloud', 452 + i * 26 + r() * 10, 214 + r() * 10, -16 - r() * 10), ph: r() * 6 });
  out.anim.push((t) => { for (const d of drift) d.m.position.x += Math.sin(t * 0.2 + d.ph) * 0.01; });

  // ---- mover skins: painted boxes the size of each mover ------------------------------------
  out.skinMover = (m, g) => {
    const style = { cloud: 'arcade', raft: 'fantasy', geyser: 'fantasy', shard: 'gb' }[m.kind];
    if (!style) return false;
    const h = m.kind === 'geyser' ? 1.2 : 0.9;
    const box = paintedBox({ x0: -m.w / 2, x1: m.w / 2, y0: -h, y1: 0, kind: m.kind === 'shard' ? 'ice' : m.kind }, style, 7000 + m.id, { zBack: -1.4, zFront: 1.4 });
    g.add(box);
    if (m.kind === 'geyser') {
      const mouth = new THREE.Mesh(new THREE.PlaneGeometry(m.w * 0.7, 0.5), new THREE.MeshBasicMaterial({ color: 0xff8a30 }));
      mouth.rotation.x = -Math.PI / 2; mouth.position.y = 0.01;
      g.add(mouth);
      g.userData.mouth = mouth;
    }
    return true;
  };

  // ---- per frame ----------------------------------------------------------------------
  const STYLE_OF = { sky: 'arcade', ember: 'fantasy', frost: 'gb', crown: 'cyber' };
  out.update = (t, dt, cam, w8) => {
    for (const L of layers) {
      const theme = Object.keys(STYLE_OF).find((k) => STYLE_OF[k] === L.style);
      const w = w8[theme] || 0;
      L.mat.opacity = w;
      L.m.visible = w > 0.01;
      if (!L.m.visible) continue;
      L.m.position.set(cam.position.x, cam.position.y + L.yOff, L.z);
      L.tex.offset.x = (cam.position.x * L.par) / L.w;
    }
    for (const fn of out.anim) fn(t, dt);
  };
  return out;
}
