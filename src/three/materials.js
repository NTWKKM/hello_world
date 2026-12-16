// Procedural Cel-Shaded Anime & PBR Material Library for Zelda x Honkai: Star Rail.
// Generates a 4-band anime toon DataTexture gradientMap, alabaster-gold carved ruin stone,
// warm sanctuary timber, soft contact shadow, glow sprite, and RoomEnvironment IBL.

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

function makeCanvas(w, h, drawFn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  drawFn(c.getContext('2d'), w, h);
  return c;
}

function makeTexture(canvas, { srgb = true, repeatX = 1, repeatY = 1, anisotropy = 1 } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function seededRand(seed) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

// 4-step anime cel-shading gradient map (Zelda BotW / Honkai: Star Rail crisp stylized shading)
export function createToonGradientMap() {
  const data = new Uint8Array([92, 152, 212, 255]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RedFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

// Tileable carved alabaster-gold Zonai / Astral ruin stone texture (albedo + bump)
function buildStoneTextures(anisotropy) {
  const size = 256;
  const colorCanvas = makeCanvas(size, size, (g) => {
    g.fillStyle = '#ece8df';
    g.fillRect(0, 0, size, size);
    const rows = 4;
    const cols = 4;
    const rh = size / rows;
    const cw = size / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + offset;
        const y = r * rh;
        const v = seededRand(r * 19 + c * 7 + 3);
        const shade = Math.round(230 + (v - 0.5) * 18);
        const warm = Math.round(shade * 0.98);
        const cool = Math.round(shade * 0.94);
        g.fillStyle = `rgb(${shade},${warm},${cool})`;
        g.fillRect(x + 2, y + 2, cw - 4, rh - 4);
        // Subtle sunlit ivory bevel highlight
        g.fillStyle = 'rgba(255,254,248,0.45)';
        g.fillRect(x + 3, y + 3, cw - 6, 4);
        // Fine gold-tinted geometric groove
        g.strokeStyle = 'rgba(132,126,114,0.34)';
        g.lineWidth = 2;
        g.strokeRect(x + 1, y + 1, cw - 2, rh - 2);
      }
    }
    // Delicate Zonai / Star Rail geometric hairline accent
    g.strokeStyle = 'rgba(218,186,112,0.22)';
    g.lineWidth = 1.5;
    g.strokeRect(10, 10, size - 20, size - 20);
  });

  const bumpCanvas = makeCanvas(size, size, (g) => {
    g.fillStyle = '#b4b4b4';
    g.fillRect(0, 0, size, size);
    const rows = 4;
    const cols = 4;
    const rh = size / rows;
    const cw = size / cols;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const x = c * cw + offset;
        const y = r * rh;
        const v = Math.round(182 + seededRand(r * 13 + c * 11) * 45);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(x + 3, y + 3, cw - 6, rh - 6);
        g.strokeStyle = '#404040';
        g.lineWidth = 3;
        g.strokeRect(x + 1, y + 1, cw - 2, rh - 2);
      }
    }
  });

  return {
    map: makeTexture(colorCanvas, { srgb: true, anisotropy }),
    bumpMap: makeTexture(bumpCanvas, { srgb: false, anisotropy }),
  };
}

// Tileable warm sunlit cedar / temple timber plank texture
function buildWoodTextures(anisotropy) {
  const size = 256;
  const colorCanvas = makeCanvas(size, size, (g) => {
    g.fillStyle = '#b4875d';
    g.fillRect(0, 0, size, size);
    const planks = 6;
    const ph = size / planks;
    for (let p = 0; p < planks; p++) {
      const y = p * ph;
      const v = seededRand(p * 17 + 5);
      const r = Math.round(176 + (v - 0.5) * 24);
      const gr = Math.round(134 + (v - 0.5) * 18);
      const b = Math.round(92 + (v - 0.5) * 16);
      g.fillStyle = `rgb(${r},${gr},${b})`;
      g.fillRect(0, y + 1, size, ph - 2);
      for (let s = 0; s < 10; s++) {
        const sy = y + 4 + seededRand(p * 31 + s) * (ph - 8);
        g.fillStyle = s % 2 === 0 ? 'rgba(84,52,28,0.14)' : 'rgba(255,230,196,0.14)';
        g.fillRect(0, sy, size, 1.5);
      }
      g.fillStyle = 'rgba(56,36,20,0.38)';
      g.fillRect(0, y, size, 2);
    }
  });

  const bumpCanvas = makeCanvas(size, size, (g) => {
    g.fillStyle = '#999999';
    g.fillRect(0, 0, size, size);
    const planks = 6;
    const ph = size / planks;
    for (let p = 0; p < planks; p++) {
      const y = p * ph;
      g.fillStyle = '#d4d4d4';
      g.fillRect(0, y + 2, size, ph - 4);
      g.fillStyle = '#383838';
      g.fillRect(0, y, size, 2);
    }
  });

  return {
    map: makeTexture(colorCanvas, { srgb: true, anisotropy }),
    bumpMap: makeTexture(bumpCanvas, { srgb: false, anisotropy }),
  };
}

// Soft cool-indigo contact shadow texture (matches BotW/HSR cool shadow palette)
function buildContactShadowTexture() {
  const c = makeCanvas(128, 128, (g, w, h) => {
    const grad = g.createRadialGradient(w * 0.5, h * 0.5, 6, w * 0.5, h * 0.5, w * 0.48);
    grad.addColorStop(0, 'rgba(18, 32, 62, 0.58)');
    grad.addColorStop(0.54, 'rgba(18, 32, 62, 0.24)');
    grad.addColorStop(1, 'rgba(18, 32, 62, 0.0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Soft luminous starlight glow sprite texture
function buildGlowTexture() {
  const c = makeCanvas(128, 128, (g, w, h) => {
    const grad = g.createRadialGradient(w * 0.5, h * 0.5, 2, w * 0.5, h * 0.5, w * 0.5);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.32, 'rgba(165, 245, 255, 0.62)');
    grad.addColorStop(0.7, 'rgba(255, 224, 156, 0.16)');
    grad.addColorStop(1, 'rgba(120, 210, 255, 0.0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createEnvironmentMap(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  return envTex;
}

export function createMaterialLibrary(renderer) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);
  const toonGradient = createToonGradientMap();
  const stone = buildStoneTextures(maxAniso);
  const wood = buildWoodTextures(maxAniso);
  const contactShadowTex = buildContactShadowTexture();
  const glowTex = buildGlowTexture();

  const cache = new Map();
  const textures = [toonGradient, stone.map, stone.bumpMap, wood.map, wood.bumpMap, contactShadowTex, glowTex];

  function getStandard(key, opts) {
    if (cache.has(key)) return cache.get(key);
    const mat = new THREE.MeshStandardMaterial(opts);
    cache.set(key, mat);
    return mat;
  }

  function getToon(key, opts) {
    if (cache.has(key)) return cache.get(key);
    const mat = new THREE.MeshToonMaterial({
      gradientMap: toonGradient,
      ...opts,
    });
    cache.set(key, mat);
    return mat;
  }

  function makeStoneDeckMaterial(hexColor, repeatX = 6, repeatY = 2) {
    const key = `deck_${hexColor}_${repeatX}_${repeatY}`;
    if (cache.has(key)) return cache.get(key);
    const map = stone.map.clone();
    map.repeat.set(repeatX, repeatY);
    map.needsUpdate = true;
    const bumpMap = stone.bumpMap.clone();
    bumpMap.repeat.set(repeatX, repeatY);
    bumpMap.needsUpdate = true;
    textures.push(map, bumpMap);
    const mat = new THREE.MeshToonMaterial({
      color: new THREE.Color(hexColor),
      map,
      bumpMap,
      bumpScale: 0.04,
      gradientMap: toonGradient,
    });
    cache.set(key, mat);
    return mat;
  }

  function makeWoodMaterial(hexColor = '#c49668', roughness = 0.72) {
    const key = `wood_${hexColor}_${roughness}`;
    if (cache.has(key)) return cache.get(key);
    const mat = new THREE.MeshToonMaterial({
      color: new THREE.Color(hexColor),
      map: wood.map,
      gradientMap: toonGradient,
    });
    cache.set(key, mat);
    return mat;
  }

  const shared = {
    // Cel-shaded bright Zonai / Astral alabaster masonry
    stoneBase: getToon('stoneBase', {
      color: 0xffffff,
      map: stone.map,
      bumpMap: stone.bumpMap,
      bumpScale: 0.04,
    }),
    // Honkai: Star Rail deep celestial indigo-navy enamel (used for roofs, monoliths, trims)
    crimsonLacquer: getToon('astralNavy', {
      color: 0x223866,
    }),
    // Xianzhou vermilion-coral accent for maple ridge accents & war banners
    coralBanner: getToon('coralBanner', {
      color: 0xd94b54,
    }),
    darkTimber: makeWoodMaterial('#7a5b44', 0.76),
    warmTimber: makeWoodMaterial('#c89c6c', 0.68),
    // Gleaming Champagne-Gold HSR / Zonai filigree (PBR metallic with RoomEnvironment reflection!)
    brassGold: getStandard('brassGold', {
      color: 0xf4d27a,
      emissive: 0x5c4214,
      emissiveIntensity: 0.22,
      roughness: 0.22,
      metalness: 0.88,
    }),
    // Luminous Zelda Zonai Emerald-Jade rune stone
    seafoamRune: getStandard('seafoamRune', {
      color: 0x5ce6c8,
      emissive: 0x24c9a8,
      emissiveIntensity: 0.95,
      roughness: 0.26,
      metalness: 0.25,
    }),
    // Honkai: Star Rail Space Anchor Astral Cyan crystal
    cyanCrystal: getStandard('cyanCrystal', {
      color: 0x70f4ff,
      emissive: 0x2ed8ff,
      emissiveIntensity: 1.35,
      roughness: 0.14,
      metalness: 0.22,
    }),
    // Warm Starlight Gold core glow
    amberGlow: getStandard('amberGlow', {
      color: 0xfff0b8,
      emissive: 0xffc65c,
      emissiveIntensity: 1.45,
      roughness: 0.22,
      metalness: 0.08,
    }),
    lanternUnlit: getToon('lanternUnlit', {
      color: 0xe6e2d8,
    }),
    // Crisp sunlit white-ivory marble (Temple of Time / Astral Express aesthetic)
    marble: getToon('marble', {
      color: 0xf7f4ec,
      map: stone.map,
    }),
    // Sleek Royal Sapphire Roof Slate (Zelda Castle & HSR architectural roofs!)
    darkIron: getToon('sapphireSlate', {
      color: 0x244675,
    }),
    // Warm Alabaster Plaster
    clothCream: getToon('clothCream', {
      color: 0xfaf7ef,
      side: THREE.DoubleSide,
    }),
    // Antimatter Legion Violet-Crimson Energy
    emberHazard: getStandard('emberHazard', {
      color: 0xb85cff,
      emissive: 0x8f2be8,
      emissiveIntensity: 1.25,
      roughness: 0.24,
      metalness: 0.30,
    }),
    brineHazard: getStandard('brineHazard', {
      color: 0x262040,
      emissive: 0x7c3aed,
      emissiveIntensity: 0.72,
      roughness: 0.36,
      metalness: 0.45,
    }),
    iceCrystal: getStandard('iceCrystal', {
      color: 0xb8f0ff,
      emissive: 0x4bc2f0,
      emissiveIntensity: 0.65,
      roughness: 0.16,
      metalness: 0.18,
    }),
    contactShadowMat: new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  };

  function dispose() {
    for (const mat of cache.values()) mat.dispose();
    shared.contactShadowMat.dispose();
    for (const tex of textures) tex.dispose();
  }

  return {
    toonGradient,
    stone,
    wood,
    contactShadowTex,
    glowTex,
    shared,
    getStandard,
    getToon,
    makeStoneDeckMaterial,
    makeWoodMaterial,
    dispose,
  };
}
