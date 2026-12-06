// Journey-inspired smooth sculptural dunes, monolithic sandstone terraces, velvet snowdrifts,
// and obsidian basalt pillars with warm-to-cool vertical gradient shading & sand/snow shimmer.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, GLSL_FOG, sea, fbm, rng, bumpTex } from './sea.js';

const Z_BACK = -6, Z_FRONT = 2.6;          // consistent visual depth across all realms

// Abstract Journey palette: warm sunlit ochre/sandstone tops, dusty terracotta/rose-indigo sides
const TOP = {
  grass: 0xe6be86, cave: 0xd9aa74, sand: 0xebd09e, coral: 0xe08a72, rock: 0xd4a678, crate: 0xc29264, hull: 0x6a4a3a, abyss: 0x2a3b64,
  cloud: 0xfff6ec, basalt: 0x2e2226, snow: 0xf4f7fc, ice: 0xb6e6fa,
};
const SIDE = { cloud: 0xe0c8cc, basalt: 0x1e151a, snow: 0x6d7fa4, ice: 0x569cc8 };
const SIDE_AIR = 0xb87f62, SIDE_SEA = 0x4b5c6e, SIDE_DEEP = 0x1f2848;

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
    const n = fbm(wx * 0.20 + seed, wy * 0.20, wz * 0.20);
    const isTop = dir[1] > 0.6;
    const a = isTop ? topAmp * 0.65 : amp * 0.55 * (dir[1] < -0.5 ? 0.2 : 1);
    p.setXYZ(i, x + dir[0] * n * a, y + dir[1] * n * a, z + dir[2] * n * a * 1.2);
    // Smooth Journey-style gradient: sunlit warm top blending cleanly into dusty shadowed sides
    if (isTop && !(s.kind === 'rock' && wy > 0)) tmp.set(top);
    else tmp.set(wy > 0.5 ? SIDE_AIR : wy > -24 ? SIDE_SEA : SIDE_DEEP);
    if (s.kind === 'abyss' && !isTop) tmp.set(SIDE_DEEP);
    if (s.kind === 'coral' && !isTop) tmp.set(0xb8665e);
    if (SIDE[s.kind] !== undefined && !isTop) tmp.set(SIDE[s.kind]);
    // Gentle vertical depth-shadow gradient on monolithic faces
    const vertShade = 0.84 + 0.22 * Math.max(0, Math.min(1, (y + hh) / Math.max(1, h)));
    if (s.kind === 'basalt' && !isTop && wy < 193) tmp.lerp(new THREE.Color(0xff5a1a), Math.min(1, (193 - wy) / 6) * 0.8);
    const v = vertShade * (0.94 + 0.12 * (fbm(wx * 0.4, wy * 0.8, wz * 0.4) * 0.5 + 0.5));
    tmp.multiplyScalar(v);
    col.push(tmp.r, tmp.g, tmp.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  g.translate(cx, cy, cz);
  return g;
}

export function buildTerrain(scene, level) {
  const rockBump = bumpTex(128, { freq: 7, ridge: false, seed: 3 });
  rockBump.repeat.set(3, 3);
  const basaltBump = bumpTex(128, { freq: 9, ridge: true, seed: 11 });
  basaltBump.repeat.set(4, 4);
  const iceBump = bumpTex(128, { freq: 5, ridge: true, seed: 23 });
  iceBump.repeat.set(2, 2);

  const mats = {
    sea: sea(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: false, roughness: 0.84, metalness: 0.03, bumpMap: rockBump, bumpScale: 0.04 }), { rim: 0.34, glitter: 0.65 }),
    cave: sea(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: false, roughness: 0.88, metalness: 0.02, bumpMap: rockBump, bumpScale: 0.05 }), { rim: 0.22, glitter: 0.25 }),
    cloud: sea(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: false, roughness: 0.86, metalness: 0.0 }), { caustics: false, absorb: 0, rim: 0.48, glitter: 0.2 }),
    basalt: sea(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: false, roughness: 0.78, metalness: 0.14, bumpMap: basaltBump, bumpScale: 0.08 }), { caustics: false, absorb: 0, rim: 0.42 }),
    snow: sea(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: false, roughness: 0.58, metalness: 0.04 }), { caustics: false, absorb: 0, rim: 0.42, glitter: 0.85 }),
    ice: sea(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: false, roughness: 0.12, metalness: 0.22, bumpMap: iceBump, bumpScale: 0.04 }), { caustics: false, absorb: 0, rim: 0.62, glitter: 0.6 }),
  };

  const buckets = { sea: [], seaNoCast: [], cloud: [], basalt: [], snow: [], ice: [] };
  const group = new THREE.Group();

  level.solids.forEach((s, i) => {
    if (s.kind === 'crate' || s.kind === 'hull') return;   // drawn by props.js
    if (s.kind === 'lava') {
      // Animated molten magma lake with glowing cracks and dark cooling crust
      const w = s.x1 - s.x0, h = s.y1 - s.y0, d = 14;
      const lavaGeo = new THREE.BoxGeometry(w, h, d, Math.ceil(w / 2), 1, 8);
      const lavaMat = new THREE.ShaderMaterial({
        uniforms: { ...U },
        vertexShader: /* glsl */`
          uniform float uTime;
          varying vec3 vWPos;
          void main() {
            vec4 wp = modelMatrix * vec4(position, 1.0);
            if (position.y > 0.0) {
              wp.y += sin(wp.x * 0.45 + uTime * 1.4) * 0.12 + cos(wp.z * 0.6 - uTime * 1.1) * 0.08;
            }
            vWPos = wp.xyz;
            gl_Position = projectionMatrix * viewMatrix * wp;
          }`,
        fragmentShader: /* glsl */`
          uniform float uTime;
          varying vec3 vWPos;
          ${GLSL_FOG}
          float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float n2(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            return mix(mix(h2(i), h2(i + vec2(1.0, 0.0)), f.x), mix(h2(i + vec2(0.0, 1.0)), h2(i + vec2(1.0, 1.0)), f.x), f.y);
          }
          void main() {
            vec2 p = vWPos.xz * 0.24;
            float flow = n2(p + vec2(uTime * 0.14, uTime * 0.06)) * 0.6 + n2(p * 2.3 - vec2(uTime * 0.1, -uTime * 0.12)) * 0.4;
            float crack = smoothstep(0.42, 0.72, flow);
            float core = smoothstep(0.68, 0.92, flow);
            vec3 crust = vec3(0.14, 0.05, 0.05);
            vec3 magma = vec3(1.65, 0.42, 0.05);
            vec3 hot = vec3(2.4, 1.45, 0.35);
            vec3 col = mix(crust, magma, crack);
            col = mix(col, hot, core * (0.85 + 0.15 * sin(uTime * 3.0 + vWPos.x)));
            col = seaFog(col, vWPos);
            gl_FragColor = vec4(col, 1.0);
          }`,
      });
      const lm = new THREE.Mesh(lavaGeo, lavaMat);
      lm.position.set((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, -2.5);
      group.add(lm);
      return;
    }

    const opts = s.kind === 'cave' ? { amp: 0.9, topAmp: 0.5, zBack: -48 }
      : s.kind === 'cloud' ? { amp: 0.72, topAmp: 0.16, zBack: Z_BACK, zFront: Z_FRONT }
        : s.kind === 'basalt' ? { amp: 0.35, topAmp: 0.05, zBack: Z_BACK, zFront: Z_FRONT }
          : s.kind === 'snow' ? { amp: 0.45, topAmp: 0.08, zBack: Z_BACK, zFront: Z_FRONT }
            : s.kind === 'ice' ? { amp: 0.18, topAmp: 0.015, zBack: Z_BACK, zFront: Z_FRONT } : {};
    const geo = rockGeometry(s, i * 13.7, opts);
    if (s.kind === 'cloud') buckets.cloud.push(geo);
    else if (s.kind === 'basalt') buckets.basalt.push(geo);
    else if (s.kind === 'snow') buckets.snow.push(geo);
    else if (s.kind === 'ice') buckets.ice.push(geo);
    else if (s.y1 > -6 && s.kind !== 'cave') buckets.sea.push(geo);
    else buckets.seaNoCast.push(geo);
  });

  const addMerged = (geos, mat, castShadow) => {
    if (!geos.length) return;
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = castShadow;
    m.receiveShadow = true;
    group.add(m);
  };
  addMerged(buckets.sea, mats.sea, true);
  addMerged(buckets.seaNoCast, mats.cave, false);
  addMerged(buckets.cloud, mats.cloud, true);
  addMerged(buckets.basalt, mats.basalt, true);
  addMerged(buckets.snow, mats.snow, true);
  addMerged(buckets.ice, mats.ice, true);

  // Background ridges follow the seabed line, merged into a single static draw call.
  const r = rng(42);
  const bedAt = (x) => {
    let y = -60;
    for (const s of level.solids) if (x >= s.x0 && x < s.x1 && s.y1 < 0.5 && s.kind !== 'crate' && s.kind !== 'hull') y = Math.max(y, s.y1);
    return y;
  };
  const ridgeMat = sea(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: false, roughness: 0.94 }), { rim: 0.24 });
  const ridgeGeos = [];
  for (let layer = 0; layer < 2; layer++) {
    const z0 = layer ? -30 : -14, zf = z0 + (layer ? 10 : 6);
    for (let x = 44; x < 440; x += 9 + r() * 8) {
      const base = bedAt(x);
      if (base <= -60) continue;
      const h = 4 + r() * (layer ? 22 : 12);
      const w = 6 + r() * 10;
      const roof = x > 168 ? -4 : -1.5;
      const s = { x0: x - w / 2, x1: x + w / 2, y0: base - 30, y1: Math.min(base + h, roof), kind: 'rock' };
      ridgeGeos.push(rockGeometry(s, x * 0.7 + layer * 50, { amp: 1.4, topAmp: 1.2, zBack: z0 - 4, zFront: zf }));
    }
  }
  for (let x = -70; x < 30; x += 14 + r() * 8) {
    const h = 4 + r() * 6 - Math.max(0, x) * 0.12;
    const s = { x0: x - 10, x1: x + 10, y0: -20, y1: h, kind: 'grass' };
    ridgeGeos.push(rockGeometry(s, x + 300, { amp: 2.4, topAmp: 1.6, zBack: -70 - r() * 10, zFront: -40 - r() * 6 }));
  }
  addMerged(ridgeGeos, ridgeMat, false);
  scene.add(group);

  // Sparse golden-ochre swaying wind ribbons / desert reeds (replaces busy spiky green grass)
  const blade = new THREE.PlaneGeometry(0.08, 0.72, 1, 4).translate(0, 0.36, 0);
  const grassMat = sea(new THREE.MeshStandardMaterial({ color: 0xe8bc7e, roughness: 0.85, side: THREE.DoubleSide }), { sway: 0.9, caustics: false, rim: 0.35 });
  const tops = level.solids.filter((s) => s.kind === 'grass' || s.kind === 'cave');
  const N = 260;
  const grass = new THREE.InstancedMesh(blade, grassMat, N);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
  const tint = new THREE.Color();
  for (let i = 0; i < N; i++) {
    const s = tops[Math.floor(r() * tops.length)];
    ps.set(s.x0 + r() * (s.x1 - s.x0), s.y1 - 0.05, Z_BACK + 0.6 + r() * (Z_FRONT - Z_BACK - 1.2));
    e.set((r() - 0.5) * 0.3, r() * 6, (r() - 0.5) * 0.25);
    sc.setScalar(0.7 + r() * 0.9);
    grass.setMatrixAt(i, mtx.compose(ps, q.setFromEuler(e), sc));
    grass.setColorAt(i, tint.setHSL(0.07 + r() * 0.05, 0.55, 0.58 + r() * 0.16));
  }
  grass.receiveShadow = true;
  scene.add(grass);
  return { bedAt };
}
