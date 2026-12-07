// Realmwalker scenery: sky and light themes, platforms, hazards, movers, motes, lanterns,
// the Gate, six realm backdrops and ambient particles. Everything is built in code at load
// time; textures are painted with Canvas 2D. Every random choice is seeded, so the world is
// the same on every visit.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, GLSL_SKY, sea, rng, canvasTex } from './sea.js';
import { GEMS, LANTERNS, GATE, ZONES, zoneAt } from '../level.js';

const C = new THREE.Color();
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), V = new THREE.Vector3();
const rgb = (r, g, b) => new THREE.Color(r, g, b);
const Z0 = -3, Z1 = 2.4;                         // depth of play-plane blocks

// ---- themes -------------------------------------------------------------------------------
export const THEMES = {
  meadow: {
    air: new THREE.Color(0xcfe4f6), airDen: 0.0035, zen: rgb(0.16, 0.42, 0.86), hor: rgb(0.78, 0.9, 1.0), low: rgb(0.42, 0.6, 0.4),
    sunCol: rgb(1.0, 0.95, 0.8), rimCol: new THREE.Color(0xfff2c8), stars: 0, aurora: 0,
    hemiSky: new THREE.Color(0xdff0ff), hemiGround: new THREE.Color(0x5a7a40), hemi: 1.15,
    sunLight: new THREE.Color(0xfff0d8), sun: 3.0, exposure: 1.0, bloom: 0.02, grade: new THREE.Vector3(1.02, 1.02, 0.98),
  },
  crystal: {
    air: new THREE.Color(0x8b96d8), airDen: 0.0032, zen: rgb(0.06, 0.08, 0.32), hor: rgb(0.52, 0.6, 0.96), low: rgb(0.2, 0.22, 0.42),
    sunCol: rgb(0.7, 0.86, 1.0), rimCol: new THREE.Color(0xb8e8ff), stars: 0.45, aurora: 0.7,
    hemiSky: new THREE.Color(0xc8d8ff), hemiGround: new THREE.Color(0x40386a), hemi: 1.0,
    sunLight: new THREE.Color(0xd8e8ff), sun: 2.5, exposure: 1.0, bloom: 0.12, grade: new THREE.Vector3(0.98, 1.0, 1.05),
  },
  keep: {
    air: new THREE.Color(0x2a0a14), airDen: 0.006, zen: rgb(0.03, 0.0, 0.04), hor: rgb(0.42, 0.05, 0.08), low: rgb(0.08, 0.01, 0.03),
    sunCol: rgb(1.0, 0.16, 0.1), rimCol: new THREE.Color(0xff6a5a), stars: 0.8, aurora: 0,
    hemiSky: new THREE.Color(0xb07080), hemiGround: new THREE.Color(0x200810), hemi: 0.65,
    sunLight: new THREE.Color(0xff8a7a), sun: 1.7, exposure: 1.05, bloom: 0.16, grade: new THREE.Vector3(1.06, 0.95, 0.97),
  },
  hollow: {
    air: new THREE.Color(0x0e1624), airDen: 0.011, zen: rgb(0.02, 0.03, 0.06), hor: rgb(0.1, 0.14, 0.22), low: rgb(0.02, 0.03, 0.05),
    sunCol: rgb(0.4, 0.5, 0.7), rimCol: new THREE.Color(0xc8dcff), stars: 0, aurora: 0,
    hemiSky: new THREE.Color(0x9ab0d8), hemiGround: new THREE.Color(0x141c2c), hemi: 0.75,
    sunLight: new THREE.Color(0xc8d8ff), sun: 0.9, exposure: 1.1, bloom: 0.2, grade: new THREE.Vector3(0.96, 1.0, 1.06),
  },
  silk: {
    air: new THREE.Color(0xd89a80), airDen: 0.0038, zen: rgb(0.2, 0.08, 0.18), hor: rgb(1.0, 0.6, 0.38), low: rgb(0.36, 0.16, 0.18),
    sunCol: rgb(1.0, 0.76, 0.46), rimCol: new THREE.Color(0xffd0a0), stars: 0.15, aurora: 0,
    hemiSky: new THREE.Color(0xffd8c0), hemiGround: new THREE.Color(0x5a2a30), hemi: 1.0,
    sunLight: new THREE.Color(0xffc890), sun: 2.7, exposure: 1.0, bloom: 0.08, grade: new THREE.Vector3(1.05, 0.99, 0.95),
  },
  time: {
    air: new THREE.Color(0x14223e), airDen: 0.004, zen: rgb(0.01, 0.02, 0.1), hor: rgb(0.1, 0.2, 0.44), low: rgb(0.03, 0.05, 0.14),
    sunCol: rgb(0.5, 0.82, 1.0), rimCol: new THREE.Color(0x8ef8ff), stars: 1.0, aurora: 1.3,
    hemiSky: new THREE.Color(0x9cc8ff), hemiGround: new THREE.Color(0x1a2040), hemi: 0.95,
    sunLight: new THREE.Color(0xc0e0ff), sun: 1.9, exposure: 1.0, bloom: 0.16, grade: new THREE.Vector3(0.98, 1.0, 1.06),
  },
};
const NAMES = Object.keys(THEMES);
const smooth = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

// Weights of each theme at x: cross-fades 10 m on each side of a realm seam.
export function themeWeights(x, w) {
  for (const n of NAMES) w[n] = 0;
  for (let i = 0; i < ZONES.length; i++) {
    const a = i === 0 ? 0 : smooth(ZONES[i].x - 10, ZONES[i].x + 10, x);
    const b = i + 1 < ZONES.length ? smooth(ZONES[i + 1].x - 10, ZONES[i + 1].x + 10, x) : 0;
    w[ZONES[i].form] += (i === 0 ? 1 : a) - b;
  }
  return w;
}

// ---- textures -----------------------------------------------------------------------------
const T = 128;                                   // pixels per tile; a tile is 4 m
const tex = (draw) => {
  const t = canvasTex(T, T, (c) => draw(c, rng(draw.length * 31 + 7)), { repeat: true });
  t.anisotropy = 4;
  return t;
};
const speckle = (c, r, cols, n, s = 2) => { for (let i = 0; i < n; i++) { c.fillStyle = cols[Math.floor(r() * cols.length)]; c.fillRect(r() * T, r() * T, s, s); } };
const TEX = {
  dirt: tex((c, r) => {
    c.fillStyle = '#7a5134'; c.fillRect(0, 0, T, T);
    for (let y = 0; y < T; y += 24) { c.fillStyle = 'rgba(40,22,12,0.35)'; c.fillRect(0, y + r() * 6, T, 3); }
    speckle(c, r, ['#8e6340', '#5e3c24', '#a37a52'], 260, 3);
    for (let i = 0; i < 10; i++) { c.fillStyle = '#9a8a78'; c.beginPath(); c.ellipse(r() * T, r() * T, 4 + r() * 4, 3 + r() * 2, 0, 0, 7); c.fill(); }
  }),
  grass: tex((c, r) => {
    c.fillStyle = '#5cc04a'; c.fillRect(0, 0, T, T);
    speckle(c, r, ['#4aa83c', '#78d85a', '#3f9a34'], 500, 3);
  }),
  ivory: tex((c, r) => {
    c.fillStyle = '#e6dfd0'; c.fillRect(0, 0, T, T);
    c.fillStyle = '#b8ae9c';
    for (let y = 0; y < T; y += 32) {
      c.fillRect(0, y, T, 2);
      const off = (y / 32) % 2 ? 32 : 0;
      for (let x = off; x < T + 64; x += 64) c.fillRect(x % T, y, 2, 32);
    }
    speckle(c, r, ['#d4ccbc', '#f2ece0'], 200, 2);
    c.fillStyle = '#d6aa52'; c.fillRect(0, 62, T, 3);
  }),
  crystal: tex((c, r) => {
    const g = c.createLinearGradient(0, 0, T, T);
    g.addColorStop(0, '#9af0ff'); g.addColorStop(0.5, '#6a8cff'); g.addColorStop(1, '#c08cff');
    c.fillStyle = g; c.fillRect(0, 0, T, T);
    c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 2;
    for (let i = 0; i < 9; i++) { c.beginPath(); c.moveTo(r() * T, r() * T); c.lineTo(r() * T, r() * T); c.stroke(); }
  }),
  brick: tex((c, r) => {
    c.fillStyle = '#17111c'; c.fillRect(0, 0, T, T);
    for (let y = 0; y < T; y += 16) {
      const off = (y / 16) % 2 ? 16 : 0;
      for (let x = -off; x < T; x += 32) {
        const v = 44 + Math.floor(r() * 22);
        c.fillStyle = `rgb(${v},${v - 10},${v + 6})`;
        c.fillRect(x + 1, y + 1, 30, 14);
        if (r() < 0.2) { c.fillStyle = 'rgba(90,20,30,0.35)'; c.fillRect(x + 1, y + 1, 30, 14); }
      }
    }
  }),
  slab: tex((c, r) => {
    c.fillStyle = '#4a4050'; c.fillRect(0, 0, T, T);
    c.fillStyle = '#2a2230'; for (let x = 0; x < T; x += 32) c.fillRect(x, 0, 2, T);
    speckle(c, r, ['#5a5060', '#3a3040'], 220, 3);
  }),
  cavern: tex((c, r) => {
    c.fillStyle = '#1a2230'; c.fillRect(0, 0, T, T);
    speckle(c, r, ['#222c3c', '#141a26', '#2a3446'], 420, 4);
    c.strokeStyle = 'rgba(150,175,210,0.28)'; c.lineWidth = 2;
    for (let i = 0; i < 4; i++) {
      const x = r() * T, y = r() * T, rr = 6 + r() * 8;
      for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(x, y, rr - k * 2.5, Math.PI, Math.PI * 2); c.stroke(); }
    }
  }),
  moss: tex((c, r) => {
    c.fillStyle = '#41566e'; c.fillRect(0, 0, T, T);
    speckle(c, r, ['#5a7896', '#8aa8c8', '#33465a'], 400, 3);
  }),
  marble: tex((c, r) => {
    c.fillStyle = '#efe3cf'; c.fillRect(0, 0, T, T);
    c.strokeStyle = 'rgba(170,140,120,0.45)'; c.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) {
      c.beginPath(); let x = r() * T, y = 0; c.moveTo(x, y);
      while (y < T) { x += (r() - 0.5) * 18; y += 8 + r() * 10; c.lineTo(x, y); }
      c.stroke();
    }
    c.fillStyle = '#a3222c'; c.fillRect(0, 20, T, 6);
    c.fillStyle = '#e0b860'; c.fillRect(0, 18, T, 2); c.fillRect(0, 26, T, 2);
  }),
  gold: tex((c, r) => {
    c.fillStyle = '#d8a848'; c.fillRect(0, 0, T, T);
    speckle(c, r, ['#f0c868', '#b88a30'], 300, 2);
  }),
  brass: tex((c, r) => {
    c.fillStyle = '#6a4c24'; c.fillRect(0, 0, T, T);
    c.fillStyle = '#4a3418';
    for (let i = 0; i <= T; i += 64) { c.fillRect(i, 0, 3, T); c.fillRect(0, i, T, 3); }
    c.fillStyle = '#d8b060';
    for (let y = 8; y < T; y += 64) for (let x = 8; x < T; x += 64) for (const [dx, dy] of [[0, 0], [48, 0], [0, 48], [48, 48]]) { c.beginPath(); c.arc(x + dx, y + dy, 2.5, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(230,190,110,0.45)'; c.lineWidth = 2;
    c.beginPath(); c.arc(32, 32, 16, 0, 7); c.stroke();
    c.beginPath(); c.arc(96, 96, 12, 0, 7); c.stroke();
    speckle(c, r, ['#7c5a2c', '#5c4020'], 160, 2);
  }),
  plate: tex((c, r) => {
    c.fillStyle = '#a88444'; c.fillRect(0, 0, T, T);
    c.fillStyle = '#5ae8f0'; c.fillRect(0, 60, T, 4);
    speckle(c, r, ['#c09a52', '#8c6a34'], 200, 2);
  }),
  wood: tex((c, r) => {
    c.fillStyle = '#7a4e2c'; c.fillRect(0, 0, T, T);
    for (let y = 0; y < T; y += 4) { c.fillStyle = `rgba(40,20,8,${0.1 + r() * 0.2})`; c.fillRect(0, y, T, 1); }
  }),
};

// A box from (x0, y0, z0) to (x1, y1, z1) whose UVs are in world metres / 4, so one texture
// tiles evenly over boxes of any size.
function worldBox(x0, x1, y0, y1, z0 = Z0, z1 = Z1, tile = 4) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, x / tile, z / tile);
    else if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, z / tile, y / tile);
    else uv.setXY(i, x / tile, y / tile);
  }
  return g;
}

const std = (o, s = {}) => sea(new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0.02, ...o }), { caustics: false, absorb: 0, rim: 0.22, ...s });
const MAT = {
  dirt: std({ map: TEX.dirt }),
  grass: std({ map: TEX.grass, roughness: 0.9 }, { rim: 0.35 }),
  ivory: std({ map: TEX.ivory, roughness: 0.6 }),
  ivoryTop: std({ color: 0xbfe0ff, roughness: 0.5, emissive: 0x3060a0, emissiveIntensity: 0.25 }, { rim: 0.4, glitter: 0.6 }),
  crystal: std({ map: TEX.crystal, emissive: 0x4a7cff, emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.2, flatShading: true }, { rim: 0.7, glitter: 1 }),
  brick: std({ map: TEX.brick }),
  slab: std({ map: TEX.slab, roughness: 0.75 }),
  cavern: std({ map: TEX.cavern, roughness: 0.95 }),
  moss: std({ map: TEX.moss, emissive: 0x30486a, emissiveIntensity: 0.35 }, { rim: 0.5 }),
  marble: std({ map: TEX.marble, roughness: 0.4 }),
  gold: std({ map: TEX.gold, roughness: 0.3, metalness: 0.7 }, { rim: 0.45 }),
  brass: std({ map: TEX.brass, roughness: 0.45, metalness: 0.6 }),
  plate: std({ map: TEX.plate, roughness: 0.35, metalness: 0.65, emissive: 0x104048, emissiveIntensity: 0.4 }),
  wood: std({ map: TEX.wood }),
  iron: std({ color: 0x3a3a44, roughness: 0.45, metalness: 0.8 }),
  thorn: std({ color: 0x1a1020, roughness: 0.6 }),
  water: std({ color: 0x2a8ad8, roughness: 0.08, metalness: 0.3, transparent: true, opacity: 0.82 }, { rim: 0.8, glitter: 1.2 }),
  mist: new THREE.MeshBasicMaterial({ color: 0xd8d0ff, transparent: true, opacity: 0.32, depthWrite: false }),
  void: new THREE.MeshBasicMaterial({ color: 0x5a2aa8, transparent: true, opacity: 0.55, depthWrite: false }),
};
// Face material and top-cap material for each solid kind.
const KIND = {
  cliff: ['dirt', 'grass'], grass: ['dirt', 'grass'],
  stone: ['ivory', 'ivoryTop'], crystal: ['crystal', null],
  brick: ['brick', 'slab'], cavern: ['cavern', 'moss'], roof: ['cavern', null],
  marble: ['marble', 'gold'], clock: ['brass', 'plate'],
  pond: ['dirt', null], spikes: ['brick', null], thorns: ['cavern', null], mist: [null, null], void: [null, null],
};

// ---- particles ----------------------------------------------------------------------------
const dot = canvasTex(64, 64, (c) => {
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
});
function sparks(scene, n) {
  const pos = new Float32Array(n * 3).fill(-9999), col = new Float32Array(n * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ map: dot, size: 0.45, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false;
  scene.add(pts);
  const live = Array.from({ length: n }, () => ({ t: -1 }));
  let next = 0;
  return {
    emit(x, y, z, vx, vy, life, color, { g: grav = 0, drag = 0, sway = 0 } = {}) {
      const it = live[next]; next = (next + 1) % n;
      C.set(color);
      Object.assign(it, { x, y, z, vx, vy, t: 0, life, g: grav, drag, sway, ph: Math.random() * 6, cr: C.r, cg: C.g, cb: C.b });
    },
    update(dt, t) {
      for (let i = 0; i < n; i++) {
        const it = live[i];
        if (it.t < 0) continue;
        it.t += dt;
        if (it.t >= it.life) { it.t = -1; pos[i * 3 + 1] = -9999; continue; }
        it.vy += it.g * dt;
        it.vx *= Math.exp(-it.drag * dt); it.vy *= Math.exp(-it.drag * dt);
        it.x += (it.vx + Math.sin(t * 3 + it.ph) * it.sway) * dt; it.y += it.vy * dt;
        const fade = Math.min(1, (it.life - it.t) * 2.5, it.t * 10);
        const o = i * 3;
        pos[o] = it.x; pos[o + 1] = it.y; pos[o + 2] = it.z;
        col[o] = it.cr * fade; col[o + 1] = it.cg * fade; col[o + 2] = it.cb * fade;
      }
      g.attributes.position.needsUpdate = true;
      g.attributes.color.needsUpdate = true;
    },
  };
}

// Instanced copies of one geometry. Each item: [x, y, z, sx, sy, sz, rx, ry, rz, color?].
function instanced(scene, geo, mat, items, { shadow = false } = {}) {
  const m = new THREE.InstancedMesh(geo, mat, items.length);
  items.forEach((it, i) => {
    E.set(it[6] || 0, it[7] || 0, it[8] || 0); Q.setFromEuler(E);
    M4.compose(V.set(it[0], it[1], it[2]), Q, S.set(it[3], it[4], it[5]));
    m.setMatrixAt(i, M4);
    if (it[9] !== undefined) m.setColorAt(i, C.set(it[9]));
  });
  m.castShadow = shadow; m.receiveShadow = true;
  scene.add(m);
  return m;
}

// A gear outline as an extruded shape: radius r, n teeth, thickness d.
function gearGeo(r, n, d, hole = 0.35) {
  const sh = new THREE.Shape();
  for (let i = 0; i < n * 4; i++) {
    const a = (i / (n * 4)) * Math.PI * 2;
    const rr = i % 4 < 2 ? r : r * 0.84;
    if (i === 0) sh.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); else sh.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  const h = new THREE.Path(); h.absarc(0, 0, r * hole, 0, Math.PI * 2, true); sh.holes.push(h);
  return new THREE.ExtrudeGeometry(sh, { depth: d, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -d / 2);
}

// ===========================================================================================
export function buildWorld(scene, renderer, level) {
  const anim = [];
  const R = rng(2026);
  const fx = sparks(scene, 900);

  // ---- image-based light: a soft gradient so metals and crystals reflect something ------
  {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vP; void main(){ float y = vP.y; vec3 c = y > 0.0 ? mix(vec3(0.8,0.78,0.75), vec3(0.35,0.45,0.7), y) : mix(vec3(0.35,0.3,0.3), vec3(0.12,0.12,0.16), -y); c += vec3(1.4,1.2,1.0) * pow(max(dot(vP, normalize(vec3(0.4,0.7,0.6))),0.0), 10.0); gl_FragColor = vec4(c,1.0); }',
    })));
    scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    scene.environmentIntensity = 0.45;
    pmrem.dispose();
  }

  // ---- sky dome ---------------------------------------------------------------------------
  const sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: U,
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w; }',
    fragmentShader: `uniform float uTime; varying vec3 vD; ${GLSL_SKY} void main(){ gl_FragColor = vec4(skyColor(normalize(vD)), 1.0); }`,
  }));
  sky.renderOrder = -10; sky.frustumCulled = false;
  scene.add(sky);

  // ---- lights -----------------------------------------------------------------------------
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 2.5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -28, right: 28, top: 22, bottom: -22, near: 1, far: 120 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  scene.add(hemi, sun, sun.target);

  // ---- platforms --------------------------------------------------------------------------
  const byMat = {};
  const add = (mat, g) => (byMat[mat] ||= []).push(g);
  for (const s of level.solids) {
    const [face, top] = KIND[s.kind] || ['ivory', null];
    if (s.kind === 'pond') {
      add('dirt', worldBox(s.x0, s.x1, s.y0, s.y1 - 2.2));
      add('water', worldBox(s.x0, s.x1, s.y1 - 2.2, s.y1 - 0.3, Z0 + 0.05, Z1 - 0.05));
      continue;
    }
    if (s.kind === 'mist' || s.kind === 'void') {
      add(s.kind, worldBox(s.x0, s.x1, s.y0, s.y1, Z0 - 6, Z1 + 0.5));
      continue;
    }
    if (face) add(face, worldBox(s.x0, s.x1, s.y0, s.y1));
    if (top) add(top, worldBox(s.x0 - 0.06, s.x1 + 0.06, s.y1 - 0.28, s.y1 + 0.02, Z0 - 0.06, Z1 + 0.06));
  }
  // One-way ledges.
  const OW = { branch: 'wood', balcony: 'slab', beam: 'wood', shelf: 'moss' };
  for (const p of level.oneways) add(OW[p.kind] || 'wood', worldBox(p.x0, p.x1, p.y - 0.32, p.y, -1.4, 1.4));
  // Crimson Keep battlements and the Hushed Deep's back wall.
  for (const s of level.solids) {
    if (s.kind === 'brick') for (let x = s.x0 + 0.5; x < s.x1 - 0.8; x += 2.4) add('slab', worldBox(x, x + 1.2, s.y1, s.y1 + 1.0, Z0, Z0 + 1.1));
  }
  add('brick', worldBox(270, 420, 0, 44, -12, -10));
  add('cavern', worldBox(420, 560, 0, 50, -14, -12));
  for (const [k, geos] of Object.entries(byMat)) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), MAT[k]);
    mesh.receiveShadow = !['mist', 'void', 'water'].includes(k);
    mesh.castShadow = !['mist', 'void', 'water', 'grass', 'gold', 'plate', 'moss', 'slab'].includes(k);
    scene.add(mesh);
  }

  // Spikes and thorns along hazard floors.
  {
    const spikes = [], thorns = [];
    for (const s of level.solids) {
      if (s.kind === 'spikes') for (let x = s.x0 + 0.3; x < s.x1; x += 0.6) for (const z of [-2, -0.7, 0.6, 1.8]) spikes.push([x + (z % 2) * 0.1, s.y1 + 0.55, z, 1, 1, 1]);
      if (s.kind === 'thorns') for (let x = s.x0; x < s.x1; x += 0.45) for (const z of [-2.4, -1, 0.3, 1.6]) thorns.push([x + R() * 0.4, s.y1 + 0.4, z + R() * 0.6, 0.8 + R() * 0.6, 0.8 + R() * 1.6, 0.8 + R() * 0.6, (R() - 0.5) * 0.7, 0, (R() - 0.5) * 0.7]);
    }
    instanced(scene, new THREE.ConeGeometry(0.2, 1.1, 5), MAT.iron, spikes);
    instanced(scene, new THREE.ConeGeometry(0.12, 1.0, 4), MAT.thorn, thorns);
  }

  // ---- movers -----------------------------------------------------------------------------
  const movers = [];
  for (const m of level.movers) {
    const g = new THREE.Group();
    scene.add(g);
    const parts = {};
    if (m.kind === 'puff') {
      // A round, cream-pink hopping critter with leaf ears.
      const body = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), std({ color: 0xffd8d0, roughness: 0.6 }, { rim: 0.5 }));
      body.scale.set(m.w * 0.55, m.w * 0.45, m.w * 0.5); body.position.y = -m.w * 0.45; body.castShadow = true;
      const leaf = std({ color: 0x5cc04a });
      const e1 = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.7, 6), leaf); e1.position.set(-0.3, 0.1, 0); e1.rotation.z = 0.4;
      const e2 = e1.clone(); e2.position.x = 0.3; e2.rotation.z = -0.4;
      const eyeM = new THREE.MeshBasicMaterial({ color: 0x1a1018 });
      const eyes = [-0.25, 0.25].map((x) => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), eyeM); e.position.set(x, -0.35, 0.85); return e; });
      g.add(body, e1, e2, ...eyes);
      parts.body = body;
    } else if (m.kind === 'airship') {
      const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), MAT.wood);
      hull.scale.set(m.w * 0.55, 1.1, 1.3); hull.position.y = -0.9; hull.castShadow = true;
      const deck = new THREE.Mesh(worldBox(-m.w / 2, m.w / 2, -0.25, 0, -1.2, 1.2), MAT.wood);
      const balloon = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), std({ color: 0xf0e6d0, roughness: 0.7 }, { rim: 0.5 }));
      balloon.scale.set(m.w * 0.6, 1.6, 1.6); balloon.position.set(0, 5.2, -0.4); balloon.castShadow = true;
      const band = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.12, 8, 32), std({ color: 0x3a6ad8, metalness: 0.4 }));
      band.rotation.y = Math.PI / 2; band.position.copy(balloon.position);
      const ropes = [-2, 2].map((x) => { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 4), MAT.iron); r.position.set(x, 2, -0.4); return r; });
      const prop = new THREE.Group(); prop.position.set(-m.w * 0.62, -0.6, 0);
      for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.4, 0.25), MAT.brass); b.rotation.x = (i / 3) * Math.PI * 2; prop.add(b); }
      g.add(hull, deck, balloon, band, ...ropes, prop);
      parts.prop = prop;
    } else if (m.kind === 'chandelier') {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(m.w / 2, 0.12, 8, 24), MAT.iron);
      ring.rotation.x = Math.PI / 2; ring.position.y = -0.12;
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 20), MAT.iron); chain.position.y = 10;
      const wax = std({ color: 0xf0e8d8 });
      const flameM = new THREE.MeshBasicMaterial({ color: 0xffb050, toneMapped: false });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const cnd = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.45), wax);
        cnd.position.set(Math.cos(a) * m.w / 2, 0.1, Math.sin(a) * m.w / 2);
        const fl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), flameM); fl.scale.y = 1.8;
        fl.position.set(cnd.position.x, 0.45, cnd.position.z);
        g.add(cnd, fl);
      }
      g.add(ring, chain);
      const lamp = new THREE.PointLight(0xff9a50, 18, 12, 1.6); lamp.position.y = 1; g.add(lamp);
    } else if (m.kind === 'cap') {
      // A glowing mushroom cap on a long pale stalk rising out of the thorns.
      const cap = new THREE.Mesh(new THREE.SphereGeometry(m.w / 2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0x8ad8e0, emissive: 0x3ab8c8, emissiveIntensity: 0.8, roughness: 0.5 }, { rim: 0.6 }));
      cap.scale.y = 0.6; cap.position.y = -0.62;
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, m.y - 5), std({ color: 0xd8e0e8 }));
      stalk.position.y = -0.6 - (m.y - 5) / 2;
      const spots = new THREE.MeshBasicMaterial({ color: 0xe8ffff, toneMapped: false });
      for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4), spots); const a = i * 1.3; s.position.set(Math.cos(a) * 0.7, -0.3, Math.sin(a) * 0.7 + 0.2); g.add(s); }
      g.add(cap, stalk);
      parts.body = cap;
    } else if (m.kind === 'gear') {
      const r = m.w / 2;
      const gear = new THREE.Mesh(gearGeo(r, 10, 1.6), MAT.brass);
      gear.position.y = -r; gear.castShadow = true;
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.3, r * 0.3, 1.8, 12).rotateX(Math.PI / 2), MAT.plate);
      hub.position.y = -r;
      g.add(gear, hub);
      parts.gear = gear;
    }
    movers.push({ m, g, parts });
  }

  // ---- motes (collectibles) and lanterns (checkpoints) -------------------------------------
  const GEM_COL = { meadow: 0xffe066, crystal: 0x7fe8ff, keep: 0xff4a5a, hollow: 0xe8f0ff, silk: 0xff7a6a, time: 0x8ef8ff };
  const gemGeo = new THREE.OctahedronGeometry(0.32, 0);
  const gems = GEMS.map(([x, y]) => {
    const col = GEM_COL[zoneAt(x).form];
    const mesh = new THREE.Mesh(gemGeo, new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.6, roughness: 0.2, metalness: 0.3, flatShading: true }));
    mesh.position.set(x, y, 0.2);
    scene.add(mesh);
    return { mesh, x, y, col };
  });
  const taken = new Set(), pop = new Map();

  const lanterns = LANTERNS.map(([x, y]) => {
    const g = new THREE.Group(); g.position.set(x, y, -1.2);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.2), MAT.iron); post.position.y = 1.1; post.castShadow = true;
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.08, 0.08), MAT.iron); arm.position.set(0.3, 2.15, 0);
    const coreM = new THREE.MeshStandardMaterial({ color: 0xfff0c0, emissive: 0xffb050, emissiveIntensity: 0.15 });
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), coreM); core.position.set(0.6, 1.8, 0);
    const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.5, 6, 1, true), new THREE.MeshStandardMaterial({ color: 0x2a2a30, wireframe: true }));
    cage.position.copy(core.position);
    g.add(post, arm, core, cage);
    scene.add(g);
    return { g, core, coreM, on: false, open: 0 };
  });

  // ---- the Gate ---------------------------------------------------------------------------
  const gate = new THREE.Group(); gate.position.set(GATE.x, GATE.y + 3.4, -0.6);
  {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3, 0.32, 12, 48), MAT.brass);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.08, 8, 48), new THREE.MeshBasicMaterial({ color: 0x8ef8ff, toneMapped: false }));
    const swirl = new THREE.Mesh(new THREE.CircleGeometry(2.9, 48), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: U.uTime },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `uniform float uTime; varying vec2 vUv;
        void main(){ vec2 p = vUv - 0.5; float r = length(p) * 2.0; float a = atan(p.y, p.x);
          float s = sin(a * 5.0 + r * 12.0 - uTime * 3.0) * 0.5 + 0.5;
          vec3 c = mix(vec3(0.15, 0.85, 1.0), vec3(0.65, 0.3, 1.0), s);
          c += vec3(1.0) * pow(1.0 - r, 4.0);
          gl_FragColor = vec4(c * 1.6, smoothstep(1.0, 0.75, r)); }`,
    }));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.6, 0.4), MAT.plate);
      tick.position.set(Math.cos(a) * 3.6, Math.sin(a) * 3.6, 0); tick.rotation.z = a + Math.PI / 2;
      gate.add(tick);
    }
    gate.add(ring, ring2, swirl);
    scene.add(gate);
    anim.push((t) => { ring2.rotation.z = t * 0.6; swirl.rotation.z = -t * 0.2; });
  }

  // ===== realm backdrops ====================================================================
  const bg = std({ color: 0xffffff }, { rim: 0.15 });
  const glow = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });

  // --- Bloomvale: hills, mountains, round trees, clouds, tall grass, flowers, a signpost.
  {
    const hills = [], mounts = [], trunks = [], crowns = [], clouds = [];
    for (let i = 0; i < 14; i++) hills.push([-20 + i * 12 + R() * 6, -6, -40 - R() * 40, 14 + R() * 10, 12 + R() * 8, 10, 0, 0, 0, R() < 0.5 ? 0x6ac850 : 0x58b048]);
    for (let i = 0; i < 9; i++) mounts.push([-30 + i * 22 + R() * 10, 20, -170 - R() * 50, 30 + R() * 20, 50 + R() * 30, 30, 0, R(), 0, 0x7a98c0]);
    for (let i = 0; i < 26; i++) {
      const x = -10 + R() * 145, z = -6 - R() * 22, h = 3 + R() * 3;
      trunks.push([x, 8 + h / 2, z, 1, h, 1, 0, 0, 0, 0x6a4428]);
      for (let k = 0; k < 3; k++) crowns.push([x + (R() - 0.5) * 2, 8 + h + R() * 1.6, z + (R() - 0.5), 1.6 + R(), 1.5 + R() * 0.8, 1.6 + R(), 0, 0, 0, [0x48a83c, 0x5cc04a, 0x3c9434][k]]);
    }
    for (let i = 0; i < 16; i++) { const x = R() * 140, y = 48 + R() * 20, z = -80 - R() * 60; for (let k = 0; k < 4; k++) clouds.push([x + k * 3 - 4, y + R() * 1.5, z, 4 + R() * 2, 2.4 + R(), 3, 0, 0, 0, 0xffffff]); }
    instanced(scene, new THREE.SphereGeometry(1, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), bg, hills);
    instanced(scene, new THREE.ConeGeometry(1, 1, 7), bg, mounts);
    instanced(scene, new THREE.CylinderGeometry(0.22, 0.32, 1, 7), bg, trunks, { shadow: true });
    instanced(scene, new THREE.IcosahedronGeometry(1, 1), bg, crowns, { shadow: true });
    instanced(scene, new THREE.SphereGeometry(1, 12, 8), std({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.25 }), clouds);
    // Tall grass and flowers on the front and back edges of every grass top.
    const blades = [], flowers = [];
    for (const s of level.solids) {
      if (s.kind !== 'grass') continue;
      for (let x = s.x0 + 0.2; x < s.x1 - 0.1; x += 0.28) {
        for (const z of [Z1 - 0.3 - R() * 0.7, Z0 + 0.3 + R() * 1.2]) blades.push([x + R() * 0.2, s.y1 + 0.25, z, 1, 0.5 + R() * 0.9, 1, (R() - 0.5) * 0.4, 0, (R() - 0.5) * 0.5, R() < 0.5 ? 0x4aa83c : 0x78d85a]);
        if (R() < 0.12) flowers.push([x, s.y1 + 0.5 + R() * 0.3, Z0 + 0.4 + R() * 1.5, 1, 1, 1, 0, 0, 0, [0xff6a8a, 0xffe066, 0xffffff, 0x8a9aff][Math.floor(R() * 4)]]);
      }
    }
    instanced(scene, new THREE.ConeGeometry(0.06, 1, 3).translate(0, 0.5, 0), std({ color: 0xffffff, roughness: 0.9 }), blades);
    instanced(scene, new THREE.SphereGeometry(0.12, 6, 4), std({ color: 0xffffff, emissive: 0x222222 }), flowers);
    // Signpost at the start.
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.2), MAT.wood); post.position.set(8, 11.1, -1.5);
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.6, 0.12), MAT.wood); board.position.set(8.4, 11.8, -1.5);
    scene.add(post, board);
    // Little round critters hopping in the background meadow.
    const crit = [];
    const critMat = std({ color: 0xffd8d0, roughness: 0.6 }, { rim: 0.5 });
    for (let i = 0; i < 7; i++) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 10), critMat.clone());
      c.material.color.set([0xffd8d0, 0xd8f0a8, 0xa8d8ff, 0xffe0a0][i % 4]);
      c.scale.y = 0.85; c.castShadow = true;
      const bx = 6 + i * 17 + R() * 8, bz = -4 - R() * 4;
      scene.add(c);
      crit.push({ c, bx, bz, ph: R() * 6 });
    }
    anim.push((t) => {
      for (const k of crit) {
        const h = Math.abs(Math.sin(t * 2.4 + k.ph));
        const x = k.bx + Math.sin(t * 0.3 + k.ph) * 3;
        const ground = level.solids.find((s) => !s.hazard && x >= s.x0 && x < s.x1)?.y1 ?? 10;
        k.c.position.set(x, ground + 0.42 + h * 1.1, k.bz);
        k.c.scale.set(1 + (1 - h) * 0.12, 0.85 - (1 - h) * 0.12, 1);
      }
    });
  }

  // --- Skyglass Reach: giant floating crystals, floating isles, white ruin columns.
  {
    const crystals = [];
    const crysMat = std({ color: 0xa8e8ff, emissive: 0x4a8cff, emissiveIntensity: 0.9, roughness: 0.12, metalness: 0.2, flatShading: true }, { rim: 0.8 });
    const crysMat2 = std({ color: 0xe0b8ff, emissive: 0x9a4aff, emissiveIntensity: 0.8, roughness: 0.12, metalness: 0.2, flatShading: true }, { rim: 0.8 });
    for (let i = 0; i < 22; i++) {
      const m = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), R() < 0.5 ? crysMat : crysMat2);
      const s = 2 + R() * 5;
      m.scale.set(s * 0.6, s * 1.8, s * 0.6);
      m.position.set(130 + R() * 150, 30 + R() * 50, -30 - R() * 90);
      scene.add(m);
      crystals.push({ m, y: m.position.y, ph: R() * 6, sp: 0.1 + R() * 0.2 });
    }
    // The great crystal over the airship gap.
    const great = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), crysMat);
    great.scale.set(5, 14, 5); great.position.set(215, 46, -26); scene.add(great);
    crystals.push({ m: great, y: 46, ph: 0, sp: 0.08 });
    const isleRock = [], isleTop = [];
    for (let i = 0; i < 10; i++) {
      const x = 135 + i * 15 + R() * 8, y = 30 + R() * 30, z = -40 - R() * 50, s = 4 + R() * 5;
      isleRock.push([x, y - s * 0.6, z, s, s * 1.3, s, Math.PI, R(), 0, 0x8a7a8a]);
      isleTop.push([x, y, z, s * 1.02, 0.6, s * 1.02, 0, 0, 0, 0x7ad0a0]);
    }
    instanced(scene, new THREE.ConeGeometry(1, 1, 7), bg, isleRock);
    instanced(scene, new THREE.CylinderGeometry(1, 1, 1, 7), bg, isleTop);
    const cols = [];
    for (let x = 136; x < 268; x += 7 + R() * 5) { const h = 18 + R() * 16; cols.push([x, h / 2, -7 - R() * 6, 1, h, 1, 0, 0, (R() - 0.5) * 0.06, 0xece4d4]); }
    instanced(scene, new THREE.CylinderGeometry(0.8, 0.9, 1, 10), std({ color: 0xffffff, roughness: 0.55 }), cols, { shadow: true });
    anim.push((t) => {
      for (const c of crystals) { c.m.position.y = c.y + Math.sin(t * 0.5 + c.ph) * 1.2; c.m.rotation.y = t * c.sp + c.ph; }
    });
  }

  // --- Crimson Keep: towers against the red moon, stained-glass windows, candelabras, bats.
  {
    const towers = [], roofs = [], lit = [];
    for (let i = 0; i < 16; i++) {
      const x = 262 + i * 10 + R() * 6, z = -30 - R() * 60, w = 4 + R() * 5, h = 50 + R() * 45;
      towers.push([x, h / 2, z, w, h, w, 0, 0, 0, 0x2a1a2c]);
      roofs.push([x, h + w * 0.9, z, w * 0.75, w * 1.8, w * 0.75, 0, Math.PI / 4, 0, 0x1a1020]);
      for (let k = 0; k < 4; k++) if (R() < 0.6) lit.push([x + (R() - 0.5) * w * 0.6, h * (0.4 + R() * 0.5), z + w / 2 + 0.05, 0.5, 1.0, 0.1, 0, 0, 0, R() < 0.5 ? 0xffb050 : 0xff5040]);
    }
    instanced(scene, new THREE.BoxGeometry(1, 1, 1), bg, towers);
    instanced(scene, new THREE.ConeGeometry(1, 1, 4), bg, roofs);
    instanced(scene, new THREE.BoxGeometry(1, 1, 1), glow(0xffffff), lit);
    // Stained glass: an original rose-and-diamond pattern in an arched frame.
    const glass = canvasTex(128, 256, (c) => {
      c.fillStyle = '#100810'; c.fillRect(0, 0, 128, 256);
      c.save(); c.beginPath(); c.moveTo(8, 256); c.lineTo(8, 64); c.arc(64, 64, 56, Math.PI, 0); c.lineTo(120, 256); c.closePath(); c.clip();
      const cols = ['#c0283c', '#3a50c8', '#e8a838', '#2a9a6a', '#8a3ac8'];
      for (let y = 0; y < 256; y += 24) for (let x = 0; x < 128; x += 24) { c.fillStyle = cols[(x / 24 + y / 24 * 2) % cols.length]; c.beginPath(); c.moveTo(x + 12, y); c.lineTo(x + 24, y + 12); c.lineTo(x + 12, y + 24); c.lineTo(x, y + 12); c.fill(); }
      c.fillStyle = '#e83848'; c.beginPath(); c.arc(64, 70, 26, 0, 7); c.fill();
      c.fillStyle = '#ffd070'; c.beginPath(); c.arc(64, 70, 10, 0, 7); c.fill();
      c.restore();
      c.strokeStyle = '#08040a'; c.lineWidth = 3;
      for (let y = 0; y < 256; y += 24) for (let x = 0; x < 128; x += 24) { c.beginPath(); c.moveTo(x + 12, y); c.lineTo(x + 24, y + 12); c.lineTo(x + 12, y + 24); c.lineTo(x, y + 12); c.closePath(); c.stroke(); }
    });
    const glassMat = new THREE.MeshBasicMaterial({ map: glass, toneMapped: false, color: 0xbbbbbb });
    for (let x = 282; x < 418; x += 18) {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(4, 8), glassMat);
      w.position.set(x, 36, -9.95);
      scene.add(w);
    }
    // Candelabras along the front edge.
    const flames = [];
    for (let x = 276; x < 418; x += 12) {
      const s = level.solids.find((q) => !q.hazard && x >= q.x0 && x < q.x1);
      if (!s) continue;
      const g = new THREE.Group(); g.position.set(x, s.y1, Z1 - 0.4);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.18, 1.6), MAT.gold); stem.position.y = 0.8;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(1, 0.06, 0.06), MAT.gold); bar.position.y = 1.5;
      g.add(stem, bar);
      for (const dx of [-0.5, 0, 0.5]) {
        const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 4), glow(0xffa040)); f.scale.y = 2; f.position.set(dx, 1.75 + (dx ? 0 : 0.15), 0);
        g.add(f); flames.push(f);
      }
      scene.add(g);
    }
    // Bats circling the towers.
    const batShape = new THREE.Shape();
    batShape.moveTo(0, 0); batShape.lineTo(0.5, 0.25); batShape.lineTo(0.9, 0.1); batShape.lineTo(0.7, -0.05); batShape.lineTo(0.5, 0.05); batShape.lineTo(0.3, -0.1); batShape.lineTo(0, -0.05);
    batShape.lineTo(-0.3, -0.1); batShape.lineTo(-0.5, 0.05); batShape.lineTo(-0.7, -0.05); batShape.lineTo(-0.9, 0.1); batShape.lineTo(-0.5, 0.25); batShape.lineTo(0, 0);
    const bats = new THREE.InstancedMesh(new THREE.ShapeGeometry(batShape), sea(new THREE.MeshBasicMaterial({ color: 0x08040a, side: THREE.DoubleSide }), { caustics: false, absorb: 0, rim: 0 }), 26);
    bats.frustumCulled = false;
    scene.add(bats);
    const batData = Array.from({ length: 26 }, () => ({ cx: 290 + R() * 120, cy: 42 + R() * 18, z: -8 - R() * 30, r: 3 + R() * 8, sp: 0.6 + R() * 0.8, ph: R() * 6 }));
    anim.push((t) => {
      batData.forEach((b, i) => {
        const a = t * b.sp + b.ph;
        Q.setFromEuler(E.set(0, 0, Math.sin(a) * 0.3));
        M4.compose(V.set(b.cx + Math.cos(a) * b.r, b.cy + Math.sin(a * 2) * 1.5, b.z), Q, S.set(1.2, 0.4 + Math.abs(Math.sin(t * 14 + b.ph)) * 1.2, 1));
        bats.setMatrixAt(i, M4);
      });
      bats.instanceMatrix.needsUpdate = true;
      flames.forEach((f, i) => { f.scale.y = 1.7 + Math.sin(t * 13 + i * 1.7) * 0.4; });
    });
  }

  // --- The Hushed Deep: stalactites, pale lantern-fungi, sleeping shells, far arches.
  {
    const stal = [], shells = [];
    for (let x = 421; x < 559; x += 1.4 + R() * 1.6) {
      const h = 2 + R() * 7;
      stal.push([x, 47 - h / 2, -2 - R() * 8, 0.5 + R() * 0.8, h, 0.5 + R() * 0.8, Math.PI, 0, 0, R() < 0.5 ? 0x2a3446 : 0x1e2838]);
    }
    for (let x = 424; x < 558; x += 6 + R() * 8) {
      const s = level.solids.find((q) => !q.hazard && q.kind === 'cavern' && x >= q.x0 && x < q.x1);
      if (!s) continue;
      shells.push([x, s.y1 - 0.2, -2.2 - R() * 0.6, 1 + R() * 0.7, 0.8 + R() * 0.5, 0.9, 0, R(), (R() - 0.5) * 0.4, 0xb8c0d0]);
    }
    instanced(scene, new THREE.ConeGeometry(1, 1, 6), bg, stal);
    instanced(scene, new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), std({ color: 0xffffff, roughness: 0.4, metalness: 0.1 }, { rim: 0.5 }), shells, { shadow: true });
    // Distant arches carved in the back wall.
    for (let x = 430; x < 556; x += 22) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(7, 0.9, 6, 20, Math.PI), MAT.cavern);
      arch.position.set(x, 26, -11.5); scene.add(arch);
    }
    // Lantern-fungi: thin stalks with a pale glowing bulb; a few real lights among them.
    const bulbM = glow(0xdcecff);
    const bulbs = [];
    for (let x = 426; x < 558; x += 5 + R() * 6) {
      const s = level.solids.find((q) => !q.hazard && q.kind === 'cavern' && x >= q.x0 && x < q.x1);
      const base = s ? s.y1 : 6, h = 1.5 + R() * 3, z = s ? (R() < 0.5 ? Z0 + 0.3 : Z1 - 0.3) : -2;
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, h), std({ color: 0x8a9ab0 }));
      stalk.position.set(x, base + h / 2, z);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), bulbM);
      bulb.position.set(x, base + h, z);
      scene.add(stalk, bulb);
      bulbs.push(bulb);
    }
    for (const x of [440, 490, 535]) { const l = new THREE.PointLight(0xbfd8ff, 40, 26, 1.5); l.position.set(x, 30, 3); scene.add(l); }
    anim.push((t) => { bulbs.forEach((b, i) => b.scale.setScalar(0.85 + Math.sin(t * 1.5 + i) * 0.15)); });
  }

  // --- Threadspire: cream spires, red silk threads, golden bells.
  {
    const spires = [], tips = [];
    for (let i = 0; i < 18; i++) {
      const x = 556 + i * 8.5 + R() * 6, z = -22 - R() * 70, w = 2 + R() * 3, h = 70 + R() * 70;
      spires.push([x, h / 2, z, w, h, w, 0, 0, 0, 0xf0e2c8]);
      tips.push([x, h + w * 1.5, z, w * 1.1, w * 3, w * 1.1, 0, 0, 0, 0xe0b050]);
    }
    instanced(scene, new THREE.CylinderGeometry(0.5, 0.6, 1, 10), bg, spires);
    instanced(scene, new THREE.ConeGeometry(0.6, 1, 10), std({ color: 0xffffff, roughness: 0.3, metalness: 0.7 }), tips);
    const silk = std({ color: 0xc8202c, emissive: 0x801018, emissiveIntensity: 0.5, roughness: 0.6 }, { rim: 0.5 });
    const threads = [];
    for (let i = 0; i < 22; i++) {
      const x = 560 + R() * 140, y = 50 + R() * 40, len = 20 + R() * 30;
      const th = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, len), silk);
      th.position.set(x, y, -6 - R() * 26); th.rotation.z = (R() - 0.5) * 1.6;
      scene.add(th); threads.push({ th, rz: th.rotation.z, ph: R() * 6 });
    }
    const bellGeo = new THREE.LatheGeometry([[0, 0.9], [0.25, 0.85], [0.42, 0.6], [0.5, 0.2], [0.68, 0], [0.62, -0.05]].map(([x, y]) => new THREE.Vector2(x, y)), 18);
    const bells = [];
    for (let i = 0; i < 12; i++) {
      const g = new THREE.Group();
      const x = 562 + i * 11.5 + R() * 4, y = 46 + R() * 16, z = -3 - R() * 10;
      g.position.set(x, y, z);
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 6), silk); rope.position.y = -3;
      const bell = new THREE.Mesh(bellGeo, MAT.gold); bell.position.y = -6.9; bell.scale.setScalar(1 + R());
      g.add(rope, bell);
      scene.add(g);
      bells.push({ g, ph: R() * 6 });
    }
    anim.push((t) => {
      bells.forEach((b) => { b.g.rotation.z = Math.sin(t * 1.1 + b.ph) * 0.18; });
      threads.forEach((h) => { h.th.rotation.z = h.rz + Math.sin(t * 0.6 + h.ph) * 0.04; });
    });
  }

  // --- The Clockwork Gate: a giant clock face, floating gears, broken stones of time.
  {
    const face = new THREE.Group(); face.position.set(772, 82, -46);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(22, 1.2, 10, 64), MAT.brass);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(21, 64), std({ color: 0x182848, emissive: 0x0a1830, emissiveIntensity: 0.6, transparent: true, opacity: 0.85 }));
    face.add(rim, disc);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.6, i % 3 ? 2 : 4, 0.4), glow(0x8ef8ff));
      tick.position.set(Math.sin(a) * 18.5, Math.cos(a) * 18.5, 0.3); tick.rotation.z = -a;
      face.add(tick);
    }
    const hour = new THREE.Mesh(new THREE.BoxGeometry(1, 11, 0.4).translate(0, 5, 0), MAT.gold);
    const minute = new THREE.Mesh(new THREE.BoxGeometry(0.6, 16, 0.4).translate(0, 7.5, 0), MAT.gold);
    hour.position.z = 0.6; minute.position.z = 0.8;
    face.add(hour, minute);
    scene.add(face);
    const gears = [];
    for (let i = 0; i < 14; i++) {
      const r = 2 + R() * 6;
      const g = new THREE.Mesh(gearGeo(r, 8 + Math.floor(r * 2), 0.8 + R()), MAT.brass);
      g.position.set(698 + R() * 150, 40 + R() * 50, -14 - R() * 40);
      scene.add(g);
      gears.push({ g, sp: (R() < 0.5 ? -1 : 1) * (0.6 / r) });
    }
    const stones = [];
    for (let i = 0; i < 30; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), MAT.brass);
      const s = 0.6 + R() * 2;
      m.scale.set(s, s, s);
      m.position.set(700 + R() * 140, 20 + R() * 70, -6 - R() * 30);
      scene.add(m);
      stones.push({ m, y: m.position.y, ph: R() * 6 });
    }
    anim.push((t) => {
      minute.rotation.z = -t * 0.35; hour.rotation.z = -t * 0.03;
      for (const g of gears) g.g.rotation.z = t * g.sp;
      for (const s of stones) { s.m.position.y = s.y + Math.sin(t * 0.4 + s.ph) * 1.5; s.m.rotation.set(t * 0.2 + s.ph, t * 0.15, 0); }
    });
  }

  // ===== per-frame ==========================================================================
  const w = {};
  const grade = new THREE.Vector3(1, 1, 1);
  const out = {
    grade, bloom: 0,
    gems: { taken, pop },
    lanterns,
    burst(x, y, color, n = 40) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 5;
        fx.emit(x, y, 0.4, Math.cos(a) * s, Math.sin(a) * s, 0.6 + Math.random() * 0.5, color, { drag: 2.5 });
      }
    },
    sparkle(x, y, n = 16, color = 0xfff2c0) {
      for (let i = 0; i < n; i++) fx.emit(x + (Math.random() - 0.5) * 0.6, y + (Math.random() - 0.5) * 0.6, 0.4, (Math.random() - 0.5) * 3, 1 + Math.random() * 3, 0.7, color, { g: -2 });
    },
    snap() { snapped = true; },
    update(t, dt, camera, body) {
      // Theme blend.
      themeWeights(body.x, w);
      const k = snapped ? 1 : 1 - Math.exp(-dt * 2.5);
      snapped = false;
      const mixC = (target, field) => { C.setRGB(0, 0, 0); for (const n of NAMES) if (w[n]) { C.r += THEMES[n][field].r * w[n]; C.g += THEMES[n][field].g * w[n]; C.b += THEMES[n][field].b * w[n]; } target.lerp(C, k); };
      const mixN = (field) => NAMES.reduce((s, n) => s + THEMES[n][field] * w[n], 0);
      mixC(U.uAir.value, 'air'); mixC(U.uZen.value, 'zen'); mixC(U.uHor.value, 'hor'); mixC(U.uLow.value, 'low');
      mixC(U.uSunCol.value, 'sunCol'); mixC(U.uRimCol.value, 'rimCol');
      mixC(hemi.color, 'hemiSky'); mixC(hemi.groundColor, 'hemiGround'); mixC(sun.color, 'sunLight');
      U.uAirDen.value += (mixN('airDen') - U.uAirDen.value) * k;
      U.uStars.value += (mixN('stars') - U.uStars.value) * k;
      U.uAurora.value += (mixN('aurora') - U.uAurora.value) * k;
      hemi.intensity += (mixN('hemi') - hemi.intensity) * k;
      sun.intensity += (mixN('sun') - sun.intensity) * k;
      renderer.toneMappingExposure += (mixN('exposure') - renderer.toneMappingExposure) * k;
      out.bloom += (mixN('bloom') - out.bloom) * k;
      S.set(0, 0, 0); for (const n of NAMES) S.addScaledVector(THEMES[n].grade, w[n]);
      grade.lerp(S, k);

      // The sun (or moon) shadow box follows the player.
      sun.position.set(body.x + 14, body.y + 30, 22);
      sun.target.position.set(body.x, body.y, 0);

      // Movers.
      for (const { m, g, parts } of movers) {
        g.position.set(m.cx, m.top, 0);
        if (parts.body) {
          m.squash = Math.max(0, m.squash - dt * 3);
          const s = Math.sin(m.squash * Math.PI) * 0.35;
          parts.body.scale.y = (m.kind === 'puff' ? m.w * 0.45 : 0.6) * (1 - s);
        }
        if (parts.prop) parts.prop.rotation.x = t * 14;
        if (parts.gear) parts.gear.rotation.z = (m.top - m.y) * 0.8;
      }
      if (movers[2]) movers[2].g.rotation.z = Math.sin(t * 1.4) * 0.05;

      // Motes and lanterns.
      for (let i = 0; i < gems.length; i++) {
        const g = gems[i];
        if (taken.has(i)) {
          if (pop.has(i)) {
            const p = pop.get(i) + dt; pop.set(i, p);
            g.mesh.scale.setScalar(Math.max(0, 1 + p * 3 - p * p * 18));
            g.mesh.position.y = g.y + p * 2;
            if (p > 0.5) { pop.delete(i); g.mesh.visible = false; }
          } else g.mesh.visible = false;
          continue;
        }
        g.mesh.visible = true; g.mesh.scale.setScalar(1);
        g.mesh.rotation.y = t * 2 + i;
        g.mesh.position.y = g.y + Math.sin(t * 2 + i) * 0.12;
        if (Math.random() < dt * 1.5 && Math.abs(g.x - body.x) < 30) fx.emit(g.x, g.y, 0.3, 0, 0.6, 0.8, g.col);
      }
      for (const l of lanterns) {
        l.open += ((l.on ? 1 : 0) - l.open) * Math.min(1, dt * 4);
        l.coreM.emissiveIntensity = 0.15 + l.open * (2.4 + Math.sin(t * 6) * 0.2);
        l.core.rotation.y = t;
      }

      // Ambient particles near the camera, by realm.
      const cx = camera.position.x, cy = body.y;
      const rate = (n) => Math.random() < dt * n;
      for (let i = 0; i < 3; i++) {
        const x = cx + (Math.random() - 0.5) * 50, y = cy + (Math.random() - 0.3) * 26, z = -6 + Math.random() * 9;
        if (w.meadow > 0.1 && rate(12 * w.meadow)) fx.emit(x, y, z, 0.3, 0.2, 3, 0xfff0a0, { sway: 0.6 });
        if (w.crystal > 0.1 && rate(14 * w.crystal)) fx.emit(x, y, z, 0, 0.8, 2.6, Math.random() < 0.5 ? 0x8ae8ff : 0xd0a0ff, { sway: 0.2 });
        if (w.keep > 0.1 && rate(16 * w.keep)) fx.emit(x, y - 8, z, 0.2, 1.4, 2.5, 0xff4a30, { sway: 0.5 });
        if (w.hollow > 0.1 && rate(18 * w.hollow)) fx.emit(x, Math.min(y + 10, 46), z, 0, -0.5, 4, 0xc8d8f0, { sway: 0.25 });
        if (w.silk > 0.1 && rate(14 * w.silk)) fx.emit(x, y + 14, z, 1.2, -1.2, 5, 0xff5a5a, { sway: 1.2 });
        if (w.time > 0.1 && rate(14 * w.time)) fx.emit(x, y, z, Math.sin(t + x) * 0.8, Math.cos(t + x) * 0.8, 2.5, 0x8ef8ff);
      }
      // Rising silk updraft columns within each vent's bounds.
      for (const v of level.vents) {
        if (cx > v.x0 - 30 && cx < v.x1 + 30 && rate(18)) {
          const x = v.x0 + Math.random() * (v.x1 - v.x0);
          const y = v.y0 + Math.random() * Math.max(1, (v.y1 - v.y0) * 0.6);
          const z = -1.5 + Math.random() * 3;
          const vy = 4.5 + Math.random() * 2.5;
          const life = Math.min(2.4, Math.max(0.4, (v.y1 - y) / vy));
          fx.emit(x, y, z, 0, vy, life, 0xffd0d8, { sway: 0.35 });
        }
      }
      // The swirl of the Gate.
      if (Math.abs(body.x - GATE.x) < 40 && rate(30)) {
        const a = Math.random() * Math.PI * 2;
        fx.emit(GATE.x + Math.cos(a) * 3.2, GATE.y + 3.4 + Math.sin(a) * 3.2, -0.4, -Math.cos(a) * 2, -Math.sin(a) * 2, 1.2, Math.random() < 0.5 ? 0x8ef8ff : 0xc08cff);
      }
      // Mist and the time void shimmer.
      for (const s of level.solids) {
        if ((s.kind === 'mist' || s.kind === 'void') && body.x > s.x0 - 30 && body.x < s.x1 + 30 && rate(10)) {
          fx.emit(s.x0 + Math.random() * (s.x1 - s.x0), s.y1, -2 + Math.random() * 4, 0, 0.8, 2, s.kind === 'mist' ? 0xe8e0ff : 0xa060ff, { sway: 0.4 });
        }
      }

      for (const f of anim) f(t, dt);
      fx.update(dt, t);
    },
  };
  let snapped = true;
  return out;
}
