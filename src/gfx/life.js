// Ambient life and particles: fish schools, gulls, marine snow, bubbles, sparkles and light shafts.
// Nothing here touches the player: the sea is calm company, not a threat.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { wave } from '../level.js';
import { sea, rng, canvasTex } from './sea.js';

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), V = new THREE.Vector3(), C = new THREE.Color();

const dot = canvasTex(64, 64, (c) => {
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
});
const ring = canvasTex(64, 64, (c) => {
  c.strokeStyle = 'rgba(230,250,255,0.95)'; c.lineWidth = 5; c.beginPath(); c.arc(32, 32, 24, 0, 7); c.stroke();
  c.fillStyle = 'rgba(255,255,255,0.9)'; c.beginPath(); c.arc(24, 23, 6, 0, 7); c.fill();
});

// A pool of points whose positions the CPU moves each frame.
function pool(scene, n, { map, size, color, blending = THREE.NormalBlending, under = false }) {
  const pos = new Float32Array(n * 3).fill(-9999);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ map, size, color, transparent: true, depthWrite: false, blending, sizeAttenuation: true });
  sea(mat, { caustics: false, absorb: 0.4, under });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  scene.add(pts);
  return { pts, pos, n, live: Array.from({ length: n }, () => ({ t: -1 })), next: 0 };
}

export function buildLife(scene, level, env) {
  const r = rng(99);
  const life = {};

  // ---- fish schools -------------------------------------------------------------
  const body = new THREE.SphereGeometry(0.22, 8, 6).scale(1.6, 0.75, 0.45);
  const tail = new THREE.ConeGeometry(0.17, 0.3, 4).rotateZ(Math.PI / 2).scale(1, 1, 0.3).translate(-0.45, 0, 0);
  const fishGeo = mergeGeometries([body.toNonIndexed(), tail.toNonIndexed()]);
  const fishMat = sea(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0.3 }), { caustics: false });
  const schools = [
    { x: 120, y: -5, z: -5, n: 26, c: [0xffb347, 0xffd27a], span: 18 },
    { x: 160, y: -9, z: -8, n: 34, c: [0x7ad7ff, 0xc0f0ff], span: 22 },
    { x: 205, y: -10, z: -6, n: 30, c: [0xffe066, 0xfff2a8], span: 26 },
    { x: 290, y: -14, z: -9, n: 36, c: [0xb0c4d8, 0xe8f0f8], span: 30 },
    { x: 85, y: -3, z: -4, n: 18, c: [0x9ad0b0, 0xd0f0e0], span: 14 },
    { x: 355, y: -30, z: -6, n: 22, c: [0x60fff0, 0x9b7bff], span: 20, glow: true },
  ];
  const total = schools.reduce((a, s) => a + s.n, 0);
  const fish = new THREE.InstancedMesh(fishGeo, fishMat, total);
  fish.frustumCulled = false;
  const members = [];
  for (const s of schools) for (let i = 0; i < s.n; i++) {
    members.push({ s, ox: (r() - 0.5) * 4, oy: (r() - 0.5) * 2.2, oz: (r() - 0.5) * 3, ph: r() * 6, sp: 0.9 + r() * 0.3, sc: 0.7 + r() * 0.6 });
    fish.setColorAt(members.length - 1, C.set(s.c[Math.floor(r() * 2)]));
  }
  scene.add(fish);
  const glowFish = schools.at(-1);
  glowFish.anchor = env ? env.addLightAnchor({ x: glowFish.x, y: glowFish.y, z: glowFish.z + 2, color: 0x7afff0, intensity: 16, distance: 16, pulse: 2.5, pulseAmp: 3 }) : null;

  // ---- Journey-style flowing luminous cloth-ribbon flyers (replaces literal gulls) ----
  const gullMat = sea(new THREE.MeshStandardMaterial({ color: 0xd64636, emissive: 0x7c2014, emissiveIntensity: 0.45, roughness: 0.55, side: THREE.DoubleSide }), { caustics: false, rim: 0.6 });
  const trimMat = new THREE.MeshBasicMaterial({ color: 0xffe4a0, toneMapped: false, side: THREE.DoubleSide });
  const gulls = [];
  for (let i = 0; i < 9; i++) {
    const g = new THREE.Group();
    const wl = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 0.34).translate(0.62, 0, 0).rotateX(-Math.PI / 2), gullMat);
    const wr = wl.clone(); wr.scale.x = -1;
    const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 1.35).translate(0, 0, -0.68).rotateX(-Math.PI / 2), trimMat);
    g.add(wl, wr, tail);
    g.userData = { cx: 18 + r() * 84, cy: 9 + r() * 10, cz: -6 - r() * 14, rad: 7 + r() * 11, sp: 0.22 + r() * 0.22, ph: r() * 6, wl, wr };
    g.rotation.order = 'YXZ';
    scene.add(g);
    gulls.push(g);
  }

  // ---- marine snow (only under water) -------------------------------------------------
  const SNOW = 900;
  const snowPos = new Float32Array(SNOW * 3);
  for (let i = 0; i < SNOW; i++) snowPos.set([r() * 60 - 30, -r() * 40, -r() * 24 + 4], i * 3);
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
  const snowMat = sea(new THREE.PointsMaterial({ map: dot, size: 0.12, color: 0xd8f4ff, transparent: true, opacity: 0.55, depthWrite: false }), { under: true, absorb: 0.2, caustics: false });
  const snow = new THREE.Points(snowGeo, snowMat);
  snow.frustumCulled = false;
  scene.add(snow);

  // ---- bubbles and sparkles -----------------------------------------------------------
  const bubbles = pool(scene, 260, { map: ring, size: 0.26, color: 0xe8fbff, under: true });
  const sparks = pool(scene, 140, { map: dot, size: 0.35, color: 0xfff0f8, blending: THREE.AdditiveBlending });
  const emit = (p, x, y, z, vx, vy, life, size) => {
    const it = p.live[p.next]; p.next = (p.next + 1) % p.n;
    Object.assign(it, { x, y, z, vx, vy, t: 0, life, size, ph: Math.random() * 6 });
  };
  life.bubble = (x, y, n = 1, spread = 0.3) => {
    for (let i = 0; i < n; i++) emit(bubbles, x + (Math.random() - 0.5) * spread, y + (Math.random() - 0.5) * spread, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.4, 1.2 + Math.random() * 1.4, 4 + Math.random() * 3);
  };
  life.sparkle = (x, y, n = 18) => {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 2 + Math.random() * 3;
      emit(sparks, x, y, 0.2, Math.cos(a) * s, Math.sin(a) * s, 0.7 + Math.random() * 0.4);
    }
  };
  const stepPool = (p, dt, t, rise) => {
    for (let i = 0; i < p.n; i++) {
      const it = p.live[i];
      if (it.t < 0) { p.pos[i * 3 + 1] = -9999; continue; }
      it.t += dt;
      if (rise) {
        it.vy = Math.min(it.vy + dt * 1.5, 3.2);
        it.x += (it.vx + Math.sin(t * 4 + it.ph) * 0.3) * dt;
        it.y += it.vy * dt;
        if (it.y > wave(it.x, t) - 0.05) it.t = it.life;
      } else {
        it.vx *= Math.exp(-3 * dt); it.vy *= Math.exp(-3 * dt);
        it.x += it.vx * dt; it.y += it.vy * dt;
      }
      if (it.t >= it.life) { it.t = -1; p.pos[i * 3 + 1] = -9999; continue; }
      const o = i * 3;
      p.pos[o] = it.x; p.pos[o + 1] = it.y; p.pos[o + 2] = it.z;
    }
    p.pts.geometry.attributes.position.needsUpdate = true;
  };

  // ---- light shafts ---------------------------------------------------------------
  const rayMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uTime: { value: 0 }, uCam: { value: 0 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
    fragmentShader: /* glsl */`
      uniform float uTime; uniform float uCam; varying vec2 vUv; varying vec3 vW;
      void main() {
        if (vW.y > -0.05 || vW.x > 170.0) discard;
        float edge = smoothstep(0.0, 0.5, vUv.x) * smoothstep(1.0, 0.5, vUv.x);
        float depth = exp(vW.y * 0.06);
        float flick = 0.55 + 0.45 * sin(uTime * 0.8 + vW.x * 0.35) * sin(uTime * 0.53 + vW.x * 0.17);
        float under = uCam < 0.0 ? 1.0 : 0.35;
        gl_FragColor = vec4(vec3(0.62, 0.92, 1.0) * edge * depth * flick * 0.13 * under * pow(vUv.y, 0.6), 1.0);
      }`,
  });
  const rays = [];
  for (let i = 0; i < 16; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2 + r() * 3, 46).translate(0, -23, 0), rayMat);
    m.rotation.z = 0.32 + (r() - 0.5) * 0.08;
    m.userData = { off: r() * 120, z: -1 - r() * 12 };
    m.frustumCulled = false;
    scene.add(m);
    rays.push(m);
  }

  life.update = (t, dt, cam, hero) => {
    // Always step sparkles (used by pearls & shells in every realm)
    stepPool(sparks, dt, t, false);

    // Cull all underwater/coastal life & particle CPU work while high in the upper realms.
    const low = cam.position.y < 58;
    fish.visible = snow.visible = bubbles.pts.visible = low;
    for (const g of gulls) g.visible = low;
    for (const m of rays) m.visible = low;
    if (!low) return;

    // Fish: each school drifts on a slow loop; members keep their offsets with a little wiggle.
    let i = 0;
    for (const mb of members) {
      const s = mb.s;
      const k = t * 0.12 * mb.sp + s.x;
      const cx = s.x + Math.sin(k) * s.span, cy = s.y + Math.sin(k * 1.7) * 1.5, cz = s.z + Math.cos(k * 0.8) * 2;
      const dir = Math.cos(k) >= 0 ? 1 : -1;
      let px = cx + mb.ox + Math.sin(t * 1.3 + mb.ph) * 0.4, py = cy + mb.oy + Math.sin(t * 2 + mb.ph) * 0.2;
      const dx = px - hero.x, dy = py - hero.y - 0.8;
      const d2 = dx * dx + dy * dy;
      if (d2 < 9 && cz + mb.oz > -3) { const f = (9 - d2) / 9 * 1.5; px += dx * f / 3; py += dy * f / 3; }
      E.set(0, dir > 0 ? 0 : Math.PI, Math.sin(t * 9 + mb.ph) * 0.12);
      fish.setMatrixAt(i++, M4.compose(V.set(px, Math.min(py, -0.6), cz + mb.oz), Q.setFromEuler(E), S.setScalar(mb.sc)));
      if (s.glow && s.anchor) { s.anchor.x = cx; s.anchor.y = cy; s.anchor.z = cz + 2; }
    }
    fish.instanceMatrix.needsUpdate = true;

    for (const g of gulls) {
      const u = g.userData, a = t * u.sp + u.ph;
      g.position.set(u.cx + Math.cos(a) * u.rad, u.cy + Math.sin(a * 2) * 1.2, u.cz + Math.sin(a) * u.rad * 0.4);
      g.rotation.y = -a - Math.PI / 2;
      g.rotation.z = 0.3;
      const flap = Math.sin(t * 7 + u.ph) * 0.5;
      u.wl.rotation.z = flap; u.wr.rotation.z = -flap;
    }

    // Marine snow wraps around the camera.
    const cx = cam.position.x, cy = cam.position.y;
    for (let j = 0; j < SNOW; j++) {
      let x = snowPos[j * 3], y = snowPos[j * 3 + 1];
      y -= dt * 0.25; x += Math.sin(t * 0.3 + j) * dt * 0.1;
      if (x < cx - 30) x += 60; else if (x > cx + 30) x -= 60;
      if (y < cy - 20) y += 40; else if (y > cy + 20) y -= 40;
      snowPos[j * 3] = x; snowPos[j * 3 + 1] = y;
    }
    snowGeo.attributes.position.needsUpdate = true;

    stepPool(bubbles, dt, t, true);
    for (const v of level.vents) if (v.y1 < 0 && Math.random() < dt * 30) life.bubble(v.x0 + Math.random() * (v.x1 - v.x0), v.y0 + 0.3, 1, 0.2);
    if (Math.random() < dt * 3) life.bubble(281 + Math.random() * 6, -16.5, 1, 0.5);

    rayMat.uniforms.uTime.value = t;
    rayMat.uniforms.uCam.value = cam.position.y;
    for (const m of rays) {
      const span = 120;
      const x = cx - span / 2 + ((((m.userData.off - cx) % span) + span) % span);
      m.position.set(x, 0, m.userData.z);
    }
  };
  return life;
}
