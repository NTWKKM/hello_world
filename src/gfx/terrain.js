// Rock, sand and coral blocks for every solid box, plus background ridges for depth.
import * as THREE from 'three';
import { sea, fbm, rng } from './sea.js';
import { isPixelSolid } from './pixel.js';

const Z_BACK = -6, Z_FRONT = 2.6;          // visual depth of play-plane blocks

const TOP = {
  grass: 0x6f9a4a, cave: 0x6f9a4a, sand: 0xd9c38f, coral: 0xe48a7a, rock: 0x8f8a82, crate: 0x9b7448, hull: 0x5a3f2a, abyss: 0x45558a,
  cloud: 0xfbfcff, basalt: 0x3a2f2c, snow: 0xf4f8fc, ice: 0xc6ecfb,
};
// Realm kinds keep their own side colour instead of the sea's depth bands.
const SIDE = { cloud: 0xe4ebf5, basalt: 0x2a2220, snow: 0x9aa7ba, ice: 0x8cc8e6 };
const SIDE_AIR = 0x7d776e, SIDE_SEA = 0x56656b, SIDE_DEEP = 0x2e3656;

// Displaces a box along a direction that depends only on position, so faces stay joined.
export function rockGeometry(s, seed, { amp = 0.45, topAmp = 0.08, zBack = Z_BACK, zFront = Z_FRONT } = {}) {
  const w = s.x1 - s.x0, h = s.y1 - s.y0, d = zFront - zBack;
  const g = new THREE.BoxGeometry(w, h, d, Math.max(2, Math.ceil(w / 1.1)), Math.max(2, Math.ceil(Math.min(h, 40) / 1.2)), 6);
  const cx = (s.x0 + s.x1) / 2, cy = (s.y0 + s.y1) / 2, cz = (zBack + zFront) / 2;
  const hw = w / 2, hh = h / 2, hd = d / 2;
  const p = g.attributes.position, col = [];
  const top = new THREE.Color(TOP[s.kind] ?? TOP.rock), tmp = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const wx = x + cx, wy = y + cy, wz = z + cz;
    const ex = Math.sign(x) * Math.pow(Math.abs(x) / hw, 8), ey = Math.sign(y) * Math.pow(Math.abs(y) / hh, 8), ez = Math.sign(z) * Math.pow(Math.abs(z) / hd, 8);
    const len = Math.hypot(ex, ey, ez) || 1;
    const dir = [ex / len, ey / len, ez / len];
    const n = fbm(wx * 0.35 + seed, wy * 0.35, wz * 0.35);
    const isTop = dir[1] > 0.6;
    const a = isTop ? topAmp : amp * (dir[1] < -0.5 ? 0.2 : 1);
    p.setXYZ(i, x + dir[0] * n * a, y + dir[1] * n * a, z + dir[2] * n * a * 1.6);
    // Colour: tops by kind, sides by depth, with noise streaks.
    if (isTop && !(s.kind === 'rock' && wy > 0)) tmp.set(top);
    else tmp.set(wy > 0.5 ? SIDE_AIR : wy > -24 ? SIDE_SEA : SIDE_DEEP);
    if (s.kind === 'abyss' && !isTop) tmp.set(SIDE_DEEP);
    if (s.kind === 'coral' && !isTop) tmp.set(0xc0706a);
    if (SIDE[s.kind] !== undefined && !isTop) tmp.set(SIDE[s.kind]);
    // Basalt glows where it meets the lava, fading upward.
    if (s.kind === 'basalt' && !isTop && wy < 193) tmp.lerp(new THREE.Color(0xff5a1a), Math.min(1, (193 - wy) / 6) * 0.8);
    const v = 0.85 + 0.3 * (fbm(wx * 0.8, wy * 1.6, wz * 0.8) * 0.5 + 0.5);
    tmp.multiplyScalar(v);
    col.push(tmp.r, tmp.g, tmp.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.translate(cx, cy, cz);
  return g;
}

export function buildTerrain(scene, level) {
  const mat = sea(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 }));
  const group = new THREE.Group();
  level.solids.forEach((s, i) => {
    if (s.kind === 'crate' || s.kind === 'hull' || isPixelSolid(s)) return;   // drawn by props / pixel.js
    // The cave roof reaches far back so the grotto reads as enclosed from inside.
    const opts = s.kind === 'cave' ? { amp: 0.9, topAmp: 0.5, zBack: -48 }
      : s.kind === 'cloud' ? { amp: 0.8, topAmp: 0.18, zBack: -4.5, zFront: 2.4 }
        : s.kind === 'ice' ? { amp: 0.25, topAmp: 0.02 } : {};
    const m = new THREE.Mesh(rockGeometry(s, i * 13.7, opts), mat);
    m.castShadow = s.y1 > -6 && s.kind !== 'cave';
    m.receiveShadow = true;
    group.add(m);
  });
  scene.add(group);

  // Background ridges follow the seabed line, set back from the play plane.
  const r = rng(42);
  const bedAt = (x) => {
    let y = -60;
    for (const s of level.solids) if (x >= s.x0 && x < s.x1 && s.y1 < 0.5 && s.kind !== 'crate' && s.kind !== 'hull') y = Math.max(y, s.y1);
    return y;
  };
  const ridgeMat = sea(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
  for (let layer = 0; layer < 2; layer++) {
    const z0 = layer ? -30 : -14, zf = z0 + (layer ? 10 : 6);
    for (let x = 44; x < 440; x += 9 + r() * 8) {
      const base = bedAt(x);
      if (base <= -60) continue;
      const h = 4 + r() * (layer ? 22 : 12);
      const w = 6 + r() * 10;
      const roof = x > 168 ? -4 : -1.5;
      const s = { x0: x - w / 2, x1: x + w / 2, y0: base - 30, y1: Math.min(base + h, roof), kind: 'rock' };
      const m = new THREE.Mesh(rockGeometry(s, x * 0.7 + layer * 50, { amp: 1.4, topAmp: 1.2, zBack: z0 - 4, zFront: zf }), ridgeMat);
      m.receiveShadow = true;
      group.add(m);
    }
  }
  // Land backdrop: cliffs behind the bluff.
  for (let x = -70; x < 30; x += 14 + r() * 8) {
    const h = 4 + r() * 6 - Math.max(0, x) * 0.12;
    const s = { x0: x - 10, x1: x + 10, y0: -20, y1: h, kind: 'grass' };
    const m = new THREE.Mesh(rockGeometry(s, x + 300, { amp: 2.4, topAmp: 1.6, zBack: -70 - r() * 10, zFront: -40 - r() * 6 }), ridgeMat);
    m.receiveShadow = true;
    group.add(m);
  }

  // Grass tufts on land tops.
  const blade = new THREE.ConeGeometry(0.06, 0.5, 3).translate(0, 0.25, 0);
  const grassMat = sea(new THREE.MeshStandardMaterial({ color: 0x86b25a, roughness: 1 }), { sway: 0.6, caustics: false });
  const tops = level.solids.filter((s) => s.kind === 'grass' || s.kind === 'cave');
  const N = 1400;
  const grass = new THREE.InstancedMesh(blade, grassMat, N);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  const tint = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const s = tops[Math.floor(r() * tops.length)];
    ps.set(s.x0 + r() * (s.x1 - s.x0), s.y1 - 0.05, Z_BACK + 0.5 + r() * (Z_FRONT - Z_BACK - 0.6));
    e.set((r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.5);
    sc.setScalar(0.6 + r() * 0.9);
    grass.setMatrixAt(i, mtx.compose(ps, q.setFromEuler(e), sc));
    grass.setColorAt(i, tint.setHSL(0.23 + r() * 0.06, 0.45, 0.35 + r() * 0.15));
  }
  grass.receiveShadow = true;
  scene.add(grass);
  return { bedAt };
}
