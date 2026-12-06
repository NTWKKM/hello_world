// The realms above the sea: Cloudreach, Ember Hollow, the Aurora Steppe and the Aurora Crown.
// Unified modern atmospheric 3D scenery, parallax vistas, sculpted 3D movers, Lightwell,
// updraft, volcanic embers, snowfall, and smooth cross-faded lighting/sky/aurora themes.
import * as THREE from 'three';
import { CROWN, WELL } from '../level.js';
import { U, sea, rng, canvasTex } from './sea.js';

const C = new THREE.Color();
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), V = new THREE.Vector3();
const rgb = (r, g, b) => new THREE.Color(r, g, b);

// ---- unified modern atmospheric themes ------------------------------------------------
export const THEMES = {
  // Coast & Sea: Journey sunlit golden-ochre horizon & warm terracotta shadows meeting turquoise sea
  sea: {
    air: new THREE.Color(0xd8b896), airDen: 0.0017, zen: rgb(0.14, 0.26, 0.50), hor: rgb(0.92, 0.68, 0.48), low: rgb(0.26, 0.24, 0.34),
    sunCol: rgb(1.0, 0.86, 0.62), rimCol: new THREE.Color(0xffe0a8), stars: 0, aurora: 0,
    hemiSky: new THREE.Color(0xffe2c0), hemiGround: new THREE.Color(0x4a3846), hemi: 0.92,
    sunLight: new THREE.Color(0xffd8a4), sun: 2.9, exposure: 0.96, bloom: 0.04,
    grade: new THREE.Vector3(1.03, 1.0, 0.96),
  },
  // Cloudreach: dreamy rose-gold & dusty violet temple sky so the white-gold cloak glows
  sky: {
    air: new THREE.Color(0xb67e88), airDen: 0.0020, zen: rgb(0.11, 0.14, 0.36), hor: rgb(0.90, 0.50, 0.42), low: rgb(0.26, 0.18, 0.34),
    sunCol: rgb(1.0, 0.82, 0.54), rimCol: new THREE.Color(0xffd8a8), stars: 0.32, aurora: 0,
    hemiSky: new THREE.Color(0xffd6c2), hemiGround: new THREE.Color(0x3e2d52), hemi: 0.92,
    sunLight: new THREE.Color(0xffcca0), sun: 2.5, exposure: 0.96, bloom: 0.08,
    grade: new THREE.Vector3(1.04, 0.99, 0.96),
  },
  // Ember Hollow: dramatic volcanic dusk with crimson-amber horizon & smoky obsidian air
  ember: {
    air: new THREE.Color(0x341620), airDen: 0.0034, zen: rgb(0.05, 0.02, 0.07), hor: rgb(0.86, 0.30, 0.11), low: rgb(0.26, 0.06, 0.04),
    sunCol: rgb(1.0, 0.42, 0.14), rimCol: new THREE.Color(0xff7838), stars: 0.35, aurora: 0,
    hemiSky: new THREE.Color(0xffb48a), hemiGround: new THREE.Color(0x421410), hemi: 0.92,
    sunLight: new THREE.Color(0xff9a62), sun: 2.0, exposure: 1.0, bloom: 0.14,
    grade: new THREE.Vector3(1.04, 0.98, 0.95),
  },
  // Aurora Steppe: crisp arctic sapphire twilight with vivid animated Aurora Borealis
  frost: {
    air: new THREE.Color(0x12243e), airDen: 0.0022, zen: rgb(0.02, 0.05, 0.16), hor: rgb(0.14, 0.34, 0.48), low: rgb(0.04, 0.10, 0.20),
    sunCol: rgb(0.45, 0.82, 1.0), rimCol: new THREE.Color(0x7cf5d4), stars: 0.95, aurora: 1.45,
    hemiSky: new THREE.Color(0x8cd8f8), hemiGround: new THREE.Color(0x1f334d), hemi: 0.95,
    sunLight: new THREE.Color(0xbce8ff), sun: 1.9, exposure: 0.96, bloom: 0.08,
    grade: new THREE.Vector3(0.97, 1.01, 1.05),
  },
  // Aurora Crown: transcendent radiant aurora sanctuary
  crown: {
    air: new THREE.Color(0x161436), airDen: 0.0024, zen: rgb(0.02, 0.015, 0.12), hor: rgb(0.16, 0.14, 0.38), low: rgb(0.06, 0.05, 0.18),
    sunCol: rgb(0.85, 0.65, 1.0), rimCol: new THREE.Color(0xb88cff), stars: 1.0, aurora: 1.85,
    hemiSky: new THREE.Color(0xbcaef8), hemiGround: new THREE.Color(0x1c163c), hemi: 0.95,
    sunLight: new THREE.Color(0xcceeff), sun: 1.85, exposure: 0.96, bloom: 0.12,
    grade: new THREE.Vector3(1.0, 1.0, 1.05),
  },
};
const NAMES = Object.keys(THEMES);
const smooth = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

// Smooth 2D band blending so nothing ever snaps across the Lightwell or realm seams.
export function themeWeights(x, y, w) {
  for (const n of NAMES) w[n] = 0;
  const wellBlend = smooth(WELL.x0 - 14, WELL.x0 - 2, x);
  if (wellBlend <= 0) { w.sea = 1; return w; }
  if (x < 452) {
    const k = smooth(18, 172, y) * wellBlend;
    w.sky = k; w.sea = 1 - k;
    return w;
  }
  const e = smooth(596, 612, x), f = smooth(740, 756, x), c = smooth(862, 874, x);
  w.sky = 1 - e; w.ember = e - f; w.frost = f - c; w.crown = c;
  return w;
}

const dot = canvasTex(64, 64, (c) => {
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.4, 'rgba(255,255,255,0.5)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
});

// A pool of additive coloured points the CPU moves each frame.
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
    emit(x, y, z, vx, vy, life, color, { g = 0, drag = 0, sway = 0 } = {}) {
      const it = live[next]; next = (next + 1) % n;
      C.set(color);
      Object.assign(it, { x, y, z, vx, vy, t: 0, life, g, drag, sway, ph: Math.random() * 6, cr: C.r, cg: C.g, cb: C.b });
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

export function buildRealms(scene, level, props, env) {
  const out = { anim: [] };
  const r = rng(303);
  const fx = sparks(scene, 700);
  out.fx = fx;
  const realmGroup = new THREE.Group();
  scene.add(realmGroup);

  // ---- Modern 3D atmospheric architecture & parallax vistas for the upper realms --------
  {
    const lit = (o, rim = 0.3) => sea(new THREE.MeshStandardMaterial({ roughness: 0.78, ...o }), { caustics: false, absorb: 0, rim });

    // 1. Cloudreach: drifting sculptural cumulus cloud banks & ancient sky-ruin arches
    const puffGeo = new THREE.IcosahedronGeometry(1, 2);
    const cloudMat = lit({ color: 0xfff5ee, roughness: 0.88, flatShading: false }, 0.45);
    const cloudPuffs = [];
    for (let i = 0; i < 44; i++) {
      const x = 435 + r() * 150, y = 178 + r() * 36, z = -12 - r() * 42;
      const sc = 3.5 + r() * 7.0;
      cloudPuffs.push({ x, y, z, sx: sc * (1.3 + r() * 0.6), sy: sc * (0.45 + r() * 0.25), sz: sc * 0.7 });
    }
    const cloudIM = new THREE.InstancedMesh(puffGeo, cloudMat, cloudPuffs.length);
    cloudPuffs.forEach((p, i) => {
      cloudIM.setMatrixAt(i, M4.compose(V.set(p.x, p.y, p.z), Q.identity(), S.set(p.sx, p.sy, p.sz)));
    });
    realmGroup.add(cloudIM);

    // Sky-ruin stone pillars & weathered arches on Cloudreach islands
    const ruinMat = lit({ color: 0xe8dfd2, roughness: 0.85, flatShading: true }, 0.32);
    const archSpots = [[462, 200, -3.4], [545, 213.5, -3.2], [588, 206, -3.5]];
    for (const [ax, ay, az] of archSpots) {
      const ag = new THREE.Group();
      const pL = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 5.2, 8), ruinMat);
      pL.position.set(-2.1, 2.6, 0);
      const pR = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 4.9, 8), ruinMat);
      pR.position.set(2.1, 2.45, 0);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.55, 0.85), ruinMat);
      lintel.position.set(0, 4.95, 0);
      lintel.rotation.z = -0.06;
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), new THREE.MeshStandardMaterial({ color: 0xffe8c4, emissive: 0xffb870, emissiveIntensity: 2.0 }));
      orb.position.set(0, 3.6, 0);
      ag.add(pL, pR, lintel, orb);
      ag.position.set(ax, ay, az);
      ag.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      realmGroup.add(ag);
      out.anim.push((t) => { orb.position.y = 3.6 + Math.sin(t * 1.8 + ax) * 0.25; orb.rotation.y = t; });
    }

    // 2. Ember Hollow: towering distant volcanic obsidian spires & glowing lava veins
    const spireMat = lit({ color: 0x24191d, roughness: 0.85, metalness: 0.12, flatShading: true }, 0.35);
    const spireGeo = new THREE.ConeGeometry(1, 1, 6);
    const spireCount = 34;
    const spireIM = new THREE.InstancedMesh(spireGeo, spireMat, spireCount);
    for (let i = 0; i < spireCount; i++) {
      const x = 600 + (i / spireCount) * 165 + (r() - 0.5) * 6;
      const z = -14 - r() * 48;
      const h = 24 + r() * 42;
      const w = 3.5 + r() * 6.5;
      spireIM.setMatrixAt(i, M4.compose(V.set(x, 174 + h * 0.5, z), Q.setFromEuler(E.set(0, r() * 6, (r() - 0.5) * 0.12)), S.set(w, h, w)));
    }
    realmGroup.add(spireIM);

    // 3. Aurora Steppe: instanced snow-dusted 3D alpine pines & distant glacier peaks
    const peakMat = lit({ color: 0x3b5878, roughness: 0.72, flatShading: true }, 0.42);
    const peakIM = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 5), peakMat, 22);
    for (let i = 0; i < 22; i++) {
      const x = 748 + (i / 22) * 168 + (r() - 0.5) * 8;
      const z = -18 - r() * 52;
      const h = 22 + r() * 38;
      const w = 8 + r() * 14;
      peakIM.setMatrixAt(i, M4.compose(V.set(x, 178 + h * 0.5, z), Q.setFromEuler(E.set(0, r() * 6, 0)), S.set(w, h, w * 0.7)));
    }
    realmGroup.add(peakIM);

    // Sculpted 3D alpine pines on snow solids
    const pineSpots = [];
    for (const s of level.solids) {
      if (s.kind !== 'snow' || s.y1 > 210) continue;
      for (let x = s.x0 + 1.8; x < s.x1 - 1.8; x += 3.2 + r() * 2.5) {
        if (Math.abs(x - CROWN.x) < 7) continue;
        pineSpots.push({ x, y: s.y1, z: -2.2 - r() * 3.0, s: 0.75 + r() * 0.7 });
      }
    }
    if (pineSpots.length) {
      const trunkGeo = new THREE.CylinderGeometry(0.12, 0.18, 1.4, 6).translate(0, 0.7, 0);
      const tier1 = new THREE.ConeGeometry(1.15, 2.2, 7).translate(0, 2.0, 0);
      const tier2 = new THREE.ConeGeometry(0.85, 2.0, 7).translate(0, 3.2, 0);
      const trunkIM = new THREE.InstancedMesh(trunkGeo, lit({ color: 0x3b2c24 }, 0.15), pineSpots.length);
      const foliageMat = lit({ color: 0x264b5a, roughness: 0.75, flatShading: true }, 0.36);
      const snowCapMat = lit({ color: 0xdcf4ff, roughness: 0.55, flatShading: true }, 0.45);
      const t1IM = new THREE.InstancedMesh(tier1, foliageMat, pineSpots.length);
      const t2IM = new THREE.InstancedMesh(tier2, snowCapMat, pineSpots.length);
      pineSpots.forEach((p, i) => {
        M4.compose(V.set(p.x, p.y - 0.1, p.z), Q.setFromEuler(E.set(0, r() * 6, 0)), S.setScalar(p.s));
        trunkIM.setMatrixAt(i, M4); t1IM.setMatrixAt(i, M4); t2IM.setMatrixAt(i, M4);
      });
      t1IM.castShadow = t2IM.castShadow = true;
      t1IM.receiveShadow = t2IM.receiveShadow = true;
      realmGroup.add(trunkIM, t1IM, t2IM);
    }
  }

  // ---- the Lightwell: a column of light from the shrine's shaft up to Cloudreach ----------
  {
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: U.uTime },
      vertexShader: 'varying vec2 vUv; varying float vY; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vY = w.y; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: /* glsl */`
        uniform float uTime; varying vec2 vUv; varying float vY;
        void main() {
          float edge = pow(sin(vUv.x * 3.14159), 2.0);
          float flow = 0.55 + 0.45 * sin(vY * 0.9 - uTime * 9.0 + vUv.x * 12.0);
          float ends = smoothstep(-19.0, -15.0, vY) * (1.0 - smoothstep(190.0, 203.0, vY));
          gl_FragColor = vec4(vec3(1.0, 0.9, 0.97) * edge * flow * ends * 0.42, 1.0);
        }`,
    });
    const h = WELL.y1 - WELL.y0, rad = (WELL.x1 - WELL.x0) / 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, h, 24, 1, true), mat);
    col.position.set((WELL.x0 + WELL.x1) / 2, WELL.y0 + h / 2, -0.3);
    col.frustumCulled = false;
    scene.add(col);
    // Motes stream up past the player while they ride.
    out.anim.push((t, dt, w8, focus) => {
      if (focus.x < WELL.x0 - 30 || focus.x > WELL.x1 + 20) return;
      if (Math.random() < dt * 40) {
        const y = Math.max(WELL.y0, Math.min(WELL.y1 - 4, focus.y - 8 + Math.random() * 16));
        fx.emit(WELL.x0 + Math.random() * (WELL.x1 - WELL.x0), y, (Math.random() - 0.5) * 3, 0, 14 + Math.random() * 8, 0.9, Math.random() < 0.5 ? 0xffe8f6 : 0xcff4ff, { sway: 0.4 });
      }
    });
  }

  // ---- Cloudreach: the updraft --------------------------------------------------------
  {
    // The updraft: a pale shimmering column and rising wind motes.
    const draft = level.vents.find((v) => v.lift);
    if (draft) {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        uniforms: { uTime: U.uTime },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: /* glsl */`
          uniform float uTime; varying vec2 vUv;
          void main() {
            float edge = pow(sin(vUv.x * 3.14159), 1.5);
            float lines = smoothstep(0.7, 1.0, sin(vUv.x * 40.0 + sin(vUv.y * 6.0 - uTime) * 2.0) * sin(vUv.y * 9.0 - uTime * 5.0));
            float top = smoothstep(1.0, 0.75, vUv.y) * smoothstep(0.0, 0.15, vUv.y);
            gl_FragColor = vec4(vec3(0.75, 0.92, 1.0) * (edge * 0.12 + lines * 0.25) * top, 1.0);
          }`,
      });
      const w = draft.x1 - draft.x0, h = draft.y1 - draft.y0;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(w / 2, w / 2 * 0.8, h, 20, 1, true), mat);
      col.position.set((draft.x0 + draft.x1) / 2, draft.y0 + h / 2, -0.3);
      scene.add(col);
      out.anim.push((t, dt, w8) => {
        if (w8.sky > 0.05 && Math.random() < dt * 22) fx.emit(draft.x0 + Math.random() * w, draft.y0 + 6 + Math.random() * 4, (Math.random() - 0.5) * 2, 0, 7 + Math.random() * 3, 2.2, 0xcfefff, { sway: 0.6 });
      });
    }
  }

  // ---- Ember Hollow (pooled light anchor + rising volcanic embers) ---------------------
  {
    const lava = level.solids.find((s) => s.kind === 'lava');
    const glowAnchor = env ? env.addLightAnchor({ x: 660, y: lava.y1 + 3.5, z: 3, color: 0xff6828, intensity: 0, distance: 38, pulse: 5, pulseAmp: 7 }) : null;
    out.anim.push((t, dt, w8, focus) => {
      if (glowAnchor) {
        glowAnchor.x = focus.x;
        glowAnchor.intensity = w8.ember * 64;
      }
      if (w8.ember > 0.05) {
        for (let k = 0; k < 2; k++) if (Math.random() < dt * 32) {
          fx.emit(focus.x + (Math.random() - 0.5) * 40, lava.y1 + 0.3, -6 + Math.random() * 8, (Math.random() - 0.5) * 0.6, 1.5 + Math.random() * 2.5, 3 + Math.random() * 2,
            Math.random() < 0.5 ? 0xff8a3a : 0xffc860, { sway: 0.5 });
        }
      }
    });
  }

  // ---- Aurora Steppe: snowfall --------------------------------------------------------
  {
    const r = Math.random;
    // Snowfall around the camera.
    const N = 700;
    const pos = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) pos.set([r() * 70 - 35, r() * 40, -r() * 30 + 6], i * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const snowMat = new THREE.PointsMaterial({ map: dot, size: 0.22, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
    const snow = new THREE.Points(geo, snowMat);
    snow.frustumCulled = false;
    scene.add(snow);
    out.anim.push((t, dt, w8, focus, cam) => {
      snowMat.opacity = w8.frost * 0.85;
      snow.visible = w8.frost > 0.01;
      if (!snow.visible) return;
      const cx = cam.position.x, cy = cam.position.y;
      for (let j = 0; j < N; j++) {
        let x = pos[j * 3], y = pos[j * 3 + 1];
        y -= dt * (1.1 + (j % 5) * 0.15); x += Math.sin(t * 0.7 + j) * dt * 0.6;
        // Wrap into the camera's box in one step, however far it moved (teleports, respawns).
        x = cx - 35 + ((((x - cx + 35) % 70) + 70) % 70);
        y = cy - 20 + ((((y - cy + 20) % 40) + 40) % 40);
        pos[j * 3] = x; pos[j * 3 + 1] = y;
      }
      geo.attributes.position.needsUpdate = true;
    });
  }

  // ---- the Aurora Crown: transcendent crystal & light monument --------------------------
  {
    const g = new THREE.Group();
    const crystalMat = sea(new THREE.MeshStandardMaterial({
      color: 0xaef6ff, emissive: 0x3ad8e8, emissiveIntensity: 0.55,
      roughness: 0.12, metalness: 0.35, flatShading: true,
    }), { caustics: false, absorb: 0, rim: 0.7 });
    const crystalMat2 = sea(new THREE.MeshStandardMaterial({
      color: 0xe6b8ff, emissive: 0x8b4cff, emissiveIntensity: 0.55,
      roughness: 0.14, metalness: 0.35, flatShading: true,
    }), { caustics: false, absorb: 0, rim: 0.7 });

    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const h = 4.4 + (i % 3) * 1.6;
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.45, h, 5).translate(0, h / 2, 0), i % 2 ? crystalMat2 : crystalMat);
      shard.position.set(Math.cos(a) * 5.6, 0, Math.sin(a) * 2.6 - 2.4);
      shard.rotation.z = Math.cos(a) * -0.18;
      shard.castShadow = true;
      g.add(shard);
    }
    const dais = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.8, 0.5, 16), sea(new THREE.MeshStandardMaterial({ color: 0xcfe8f8, roughness: 0.35, metalness: 0.25 }), { caustics: false, absorb: 0, rim: 0.5 }));
    dais.position.y = 0.25;
    dais.receiveShadow = true;

    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdcf8ff, emissiveIntensity: 2.2, roughness: 0.08, metalness: 0.5 }));
    star.position.y = 5.2;
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.07, 12, 64), new THREE.MeshStandardMaterial({ color: 0x88f8ff, emissive: 0x3ef0ff, emissiveIntensity: 1.8, roughness: 0.2, metalness: 0.6 }));
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.055, 12, 64), new THREE.MeshStandardMaterial({ color: 0xe0a4ff, emissive: 0xb068ff, emissiveIntensity: 1.6, roughness: 0.2, metalness: 0.6 }));
    ringA.position.y = ringB.position.y = 5.2;
    g.add(dais, star, ringA, ringB);
    g.position.set(CROWN.x, CROWN.y, -0.6);
    realmGroup.add(g);

    if (env) env.addLightAnchor({ x: CROWN.x, y: CROWN.y + 5.2, z: 1.5, color: 0xa4d8ff, intensity: 42, distance: 32, pulse: 2.2, pulseAmp: 6 });

    out.anim.push((t, dt, w8) => {
      if (w8.crown + w8.frost < 0.05) return;
      star.rotation.set(t * 0.7, t * 1.1, 0);
      star.position.y = 5.2 + Math.sin(t * 1.4) * 0.32;
      ringA.rotation.set(t * 0.5, t * 0.8, 0);
      ringB.rotation.set(-t * 0.4, 0, t * 0.6);
      if (Math.random() < dt * 10) fx.emit(CROWN.x + (Math.random() - 0.5) * 8, CROWN.y + 0.4, -1.5 + Math.random() * 2, 0, 1.1 + Math.random(), 3, Math.random() < 0.5 ? 0x62f8e4 : 0xc08cff, { sway: 0.4 });
    });
  }

  // ---- Sculpted 3D movers of the upper realms: clouds, geyser, basalt raft, ice shard ---
  {
    const cloudMat = sea(new THREE.MeshStandardMaterial({ color: 0xfff8f4, roughness: 0.82 }), { caustics: false, absorb: 0, rim: 0.48 });
    const basaltMat = sea(new THREE.MeshStandardMaterial({ color: 0x2c2224, roughness: 0.8, metalness: 0.16, flatShading: true }), { caustics: false, absorb: 0, rim: 0.36 });
    const iceMat = sea(new THREE.MeshStandardMaterial({ color: 0xb6ecff, emissive: 0x2a7ca8, emissiveIntensity: 0.35, roughness: 0.14, metalness: 0.25, flatShading: true }), { caustics: false, absorb: 0, rim: 0.65 });

    for (const { m, g } of props.movers) {
      if (m.kind === 'cloud') {
        const core = new THREE.Mesh(new THREE.BoxGeometry(m.w * 0.88, 0.7, 2.6), cloudMat);
        core.position.y = -0.38;
        g.add(core);
        for (let i = -2; i <= 2; i++) {
          const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(0.68 - Math.abs(i) * 0.08, 1), cloudMat);
          puff.scale.set(1.15, 0.65, 1.35);
          puff.position.set(i * (m.w * 0.21), -0.42 - Math.abs(i) * 0.08, (i % 2) * 0.25);
          puff.castShadow = puff.receiveShadow = true;
          g.add(puff);
        }
      } else if (m.kind === 'geyser') {
        const cone = new THREE.Mesh(new THREE.CylinderGeometry(m.w * 0.46, m.w * 0.64, 1.8, 10), basaltMat);
        cone.position.y = -0.9;
        cone.castShadow = cone.receiveShadow = true;
        const mouthMat = new THREE.MeshBasicMaterial({ color: 0xff9a38, toneMapped: false });
        const mouth = new THREE.Mesh(new THREE.CylinderGeometry(m.w * 0.35, m.w * 0.35, 0.24, 10), mouthMat);
        mouth.position.y = -0.05;
        g.add(cone, mouth);
        m.squash = 0;
        out.anim.push((t, dt, w8) => {
          if (w8.ember < 0.02) return;
          m.squash = Math.max(0, (m.squash || 0) - dt * 1.5);
          const n = m.squash > 0.3 ? 60 : 8;
          if (Math.random() < dt * n) {
            const big = m.squash > 0.3;
            fx.emit(m.cx + (Math.random() - 0.5) * m.w * 0.6, m.top, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 1.2,
              big ? 12 + Math.random() * 8 : 2 + Math.random() * 2, big ? 1.2 : 1.6, Math.random() < 0.6 ? 0xff9a38 : 0xffe490, { g: -6, sway: 0.3 });
          }
          mouthMat.color.setRGB(1.4, 0.52 + Math.sin(t * 6) * 0.12 + m.squash * 0.5, 0.16);
        });
      } else if (m.kind === 'raft') {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(m.w, 0.72, 2.5), basaltMat);
        slab.position.y = -0.36;
        slab.castShadow = slab.receiveShadow = true;
        const rim = new THREE.Mesh(new THREE.BoxGeometry(m.w + 0.08, 0.16, 2.56), new THREE.MeshBasicMaterial({ color: 0xff6e24, toneMapped: false }));
        rim.position.y = -0.66;
        g.add(slab, rim);
      } else if (m.kind === 'shard') {
        const top = new THREE.Mesh(new THREE.BoxGeometry(m.w, 0.48, 2.4), iceMat);
        top.position.y = -0.24;
        const keel = new THREE.Mesh(new THREE.ConeGeometry(m.w * 0.45, 1.8, 6).rotateX(Math.PI), iceMat);
        keel.position.y = -1.35;
        keel.scale.set(1.1, 1, 0.55);
        top.castShadow = top.receiveShadow = keel.castShadow = true;
        g.add(top, keel);
      }
    }
  }

  // ---- theme blend ----------------------------------------------------------------------
  const w8 = { sea: 1, sky: 0, ember: 0, frost: 0, crown: 0 }, goal = { ...w8 };
  const mix = {
    air: new THREE.Color(), zen: new THREE.Color(), hor: new THREE.Color(), low: new THREE.Color(),
    sunCol: new THREE.Color(), rimCol: new THREE.Color(), hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), sunLight: new THREE.Color(),
  };
  const grade = new THREE.Vector3(1, 1, 1);
  const NUMS = ['airDen', 'stars', 'aurora', 'hemi', 'sun', 'exposure', 'bloom'];
  const num = { airDen: 0, stars: 0, aurora: 0, hemi: 0, sun: 0, exposure: 1, bloom: 0 };
  out.weights = w8;
  out.bloom = 0;
  out.grade = grade;
  let snap = true;
  out.snap = () => { snap = true; };

  out.update = (t, dt, cam, focus, envObj, renderer) => {
    themeWeights(focus.x, focus.y, goal);
    const k = snap ? 1 : 1 - Math.exp(-dt * 4);
    snap = false;
    for (const n of NAMES) w8[n] += (goal[n] - w8[n]) * k;
    for (const key in mix) mix[key].setRGB(0, 0, 0);
    for (const key of NUMS) num[key] = 0;
    grade.set(0, 0, 0);
    for (const n of NAMES) {
      const th = THEMES[n], w = w8[n];
      for (const key in mix) {
        mix[key].r += th[key].r * w;
        mix[key].g += th[key].g * w;
        mix[key].b += th[key].b * w;
      }
      for (const key of NUMS) num[key] += th[key] * w;
      grade.x += th.grade.x * w;
      grade.y += th.grade.y * w;
      grade.z += th.grade.z * w;
    }
    U.uAir.value.copy(mix.air); U.uZen.value.copy(mix.zen); U.uHor.value.copy(mix.hor); U.uLow.value.copy(mix.low);
    U.uSunCol.value.copy(mix.sunCol); U.uRimCol.value.copy(mix.rimCol);
    U.uAirDen.value = num.airDen; U.uStars.value = num.stars; U.uAurora.value = num.aurora;
    envObj.hemi.color.copy(mix.hemiSky); envObj.hemi.groundColor.copy(mix.hemiGround);
    envObj.sun.color.copy(mix.sunLight);
    envObj.light.hemi = num.hemi; envObj.light.sun = num.sun;
    renderer.toneMappingExposure = num.exposure;
    out.bloom = num.bloom;
    realmGroup.visible = cam.position.y > 40;
    fx.update(dt, t);
    for (const fn of out.anim) fn(t, dt, w8, focus, cam);
  };

  // A ring of coloured sparks: the transformation burst and the respawn sparkle.
  out.burst = (x, y, color, n = 60) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2, s = 5 + Math.random() * 3;
      fx.emit(x, y, 0.6, Math.cos(a) * s, Math.sin(a) * s, 0.9 + Math.random() * 0.5, color, { drag: 2.5 });
    }
  };
  return out;
}
