// Procedural PBR Surface Textures & Shared Material Library for Three.js.
// Generates tileable CanvasTextures (carved stone pavers, timber planks, marble, contact shadow)
// with SRGBColorSpace on color maps, linear bump maps, max anisotropy, and RoomEnvironment IBL.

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

// Tileable carved limestone ashlar paver texture (albedo + bump)
function buildStoneTextures(anisotropy) {
  const size = 256;
  const colorCanvas = makeCanvas(size, size, (g) => {
    g.fillStyle = '#ddd6c7';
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
        const shade = Math.round(212 + (v - 0.5) * 26);
        const warm = Math.round(shade * 0.96);
        const cool = Math.round(shade * 0.89);
        g.fillStyle = `rgb(${shade},${warm},${cool})`;
        g.fillRect(x + 2, y + 2, cw - 4, rh - 4);
        // subtle top highlight
        g.fillStyle = 'rgba(255,252,244,0.28)';
        g.fillRect(x + 3, y + 3, cw - 6, 4);
        // subtle mortar edge
        g.strokeStyle = 'rgba(72,66,58,0.42)';
        g.lineWidth = 2;
        g.strokeRect(x + 1, y + 1, cw - 2, rh - 2);
      }
    }
    // fine mineral grain
    for (let i = 0; i < 650; i++) {
      const gx = seededRand(i * 3.1) * size;
      const gy = seededRand(i * 5.7) * size;
      g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(40,36,30,0.08)';
      g.fillRect(gx, gy, 2, 2);
    }
  });

  const bumpCanvas = makeCanvas(size, size, (g) => {
    g.fillStyle = '#b0b0b0';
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
        const v = Math.round(175 + seededRand(r * 13 + c * 11) * 55);
        g.fillStyle = `rgb(${v},${v},${v})`;
        g.fillRect(x + 3, y + 3, cw - 6, rh - 6);
        g.strokeStyle = '#383838';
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

// Tileable weathered cedar / lacquered timber plank texture
function buildWoodTextures(anisotropy) {
  const size = 256;
  const colorCanvas = makeCanvas(size, size, (g) => {
    g.fillStyle = '#a47952';
    g.fillRect(0, 0, size, size);
    const planks = 6;
    const ph = size / planks;
    for (let p = 0; p < planks; p++) {
      const y = p * ph;
      const v = seededRand(p * 17 + 5);
      const r = Math.round(152 + (v - 0.5) * 28);
      const gr = Math.round(112 + (v - 0.5) * 22);
      const b = Math.round(78 + (v - 0.5) * 18);
      g.fillStyle = `rgb(${r},${gr},${b})`;
      g.fillRect(0, y + 1, size, ph - 2);
      // wood grain streaks
      for (let s = 0; s < 14; s++) {
        const sy = y + 3 + seededRand(p * 31 + s) * (ph - 6);
        g.fillStyle = s % 2 === 0 ? 'rgba(65,38,20,0.16)' : 'rgba(240,210,175,0.12)';
        g.fillRect(0, sy, size, 1.5);
      }
      g.fillStyle = 'rgba(38,24,14,0.48)';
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
      g.fillStyle = '#303030';
      g.fillRect(0, y, size, 2);
    }
  });

  return {
    map: makeTexture(colorCanvas, { srgb: true, anisotropy }),
    bumpMap: makeTexture(bumpCanvas, { srgb: false, anisotropy }),
  };
}

// Soft radial contact shadow texture (for actors, crates, pickups)
function buildContactShadowTexture() {
  const c = makeCanvas(128, 128, (g, w, h) => {
    const grad = g.createRadialGradient(w * 0.5, h * 0.5, 6, w * 0.5, h * 0.5, w * 0.48);
    grad.addColorStop(0, 'rgba(10, 14, 28, 0.72)');
    grad.addColorStop(0.52, 'rgba(10, 14, 28, 0.34)');
    grad.addColorStop(1, 'rgba(10, 14, 28, 0.0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Soft radial glow sprite texture (additive lantern halos & wind chimes)
function buildGlowTexture() {
  const c = makeCanvas(128, 128, (g, w, h) => {
    const grad = g.createRadialGradient(w * 0.5, h * 0.5, 2, w * 0.5, h * 0.5, w * 0.5);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
    grad.addColorStop(0.32, 'rgba(255, 240, 210, 0.55)');
    grad.addColorStop(0.7, 'rgba(255, 220, 170, 0.14)');
    grad.addColorStop(1, 'rgba(255, 200, 140, 0.0)');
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
  const stone = buildStoneTextures(maxAniso);
  const wood = buildWoodTextures(maxAniso);
  const contactShadowTex = buildContactShadowTexture();
  const glowTex = buildGlowTexture();

  const cache = new Map();
  const textures = [stone.map, stone.bumpMap, wood.map, wood.bumpMap, contactShadowTex, glowTex];

  function getStandard(key, opts) {
    if (cache.has(key)) return cache.get(key);
    const mat = new THREE.MeshStandardMaterial(opts);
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
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hexColor),
      map,
      bumpMap,
      bumpScale: 0.06,
      roughness: 0.82,
      metalness: 0.06,
    });
    cache.set(key, mat);
    return mat;
  }

  function makeWoodMaterial(hexColor = '#c89b6e', roughness = 0.72) {
    const key = `wood_${hexColor}_${roughness}`;
    if (cache.has(key)) return cache.get(key);
    const mat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(hexColor),
      map: wood.map,
      bumpMap: wood.bumpMap,
      bumpScale: 0.05,
      roughness,
      metalness: 0.08,
    });
    cache.set(key, mat);
    return mat;
  }

  const shared = {
    stoneBase: getStandard('stoneBase', {
      color: 0xffffff,
      map: stone.map,
      bumpMap: stone.bumpMap,
      bumpScale: 0.06,
      roughness: 0.84,
      metalness: 0.05,
    }),
    crimsonLacquer: getStandard('crimsonLacquer', {
      color: 0xc84642,
      roughness: 0.34,
      metalness: 0.14,
    }),
    darkTimber: makeWoodMaterial('#6e4e39', 0.78),
    warmTimber: makeWoodMaterial('#b5855a', 0.70),
    brassGold: getStandard('brassGold', {
      color: 0xf0c46c,
      roughness: 0.24,
      metalness: 0.86,
    }),
    seafoamRune: getStandard('seafoamRune', {
      color: 0x6eb5a8,
      emissive: 0x3b8f82,
      emissiveIntensity: 0.65,
      roughness: 0.32,
      metalness: 0.25,
    }),
    cyanCrystal: getStandard('cyanCrystal', {
      color: 0x5ce6d6,
      emissive: 0x2ec8ba,
      emissiveIntensity: 0.85,
      roughness: 0.18,
      metalness: 0.22,
    }),
    amberGlow: getStandard('amberGlow', {
      color: 0xffd78a,
      emissive: 0xff9e44,
      emissiveIntensity: 1.35,
      roughness: 0.28,
      metalness: 0.05,
    }),
    lanternUnlit: getStandard('lanternUnlit', {
      color: 0xd8d0c0,
      roughness: 0.68,
      metalness: 0.05,
    }),
    marble: getStandard('marble', {
      color: 0xf4ece0,
      bumpMap: stone.bumpMap,
      bumpScale: 0.025,
      roughness: 0.36,
      metalness: 0.10,
    }),
    darkIron: getStandard('darkIron', {
      color: 0x26303d,
      roughness: 0.42,
      metalness: 0.78,
    }),
    clothCream: getStandard('clothCream', {
      color: 0xf5efe2,
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
    emberHazard: getStandard('emberHazard', {
      color: 0xd44638,
      emissive: 0x991e14,
      emissiveIntensity: 0.85,
      roughness: 0.36,
      metalness: 0.2,
    }),
    brineHazard: getStandard('brineHazard', {
      color: 0x4b2a54,
      emissive: 0x9c3d7a,
      emissiveIntensity: 0.65,
      roughness: 0.4,
      metalness: 0.22,
    }),
    iceCrystal: getStandard('iceCrystal', {
      color: 0xa6e3f5,
      emissive: 0x3b8ea8,
      emissiveIntensity: 0.42,
      roughness: 0.16,
      metalness: 0.15,
    }),
    contactShadowMat: new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      opacity: 0.56,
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
    stone,
    wood,
    contactShadowTex,
    glowTex,
    shared,
    getStandard,
    makeStoneDeckMaterial,
    makeWoodMaterial,
    dispose,
  };
}
