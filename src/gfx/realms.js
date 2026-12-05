// The realms above the sea: Cloudreach, Ember Hollow, the Aurora Steppe and the Aurora Crown.
// Their scenery is 2D pixel art (pixel.js), styled after the hero's art in each; this module owns
// the effects on top (the Lightwell, the updraft, embers, snow, the Crown), the movers' life,
// and the theme blend: sky, air fog, light, exposure and bloom follow where the player stands
// (and, in the Lightwell, how high they have climbed), through the shared uniforms in sea.js.
// The realms join one another with no doors: the scenery and the sky change across the seams.
import * as THREE from 'three';
import { CROWN, WELL } from '../level.js';
import { U, canvasTex } from './sea.js';
import { buildPixel } from './pixel.js';

const C = new THREE.Color();
const rgb = (r, g, b) => new THREE.Color(r, g, b);

// ---- themes --------------------------------------------------------------------------
export const THEMES = {
  sea: {
    air: new THREE.Color(0xb4cfdc), airDen: 0.0016, zen: rgb(0.08, 0.25, 0.6), hor: rgb(0.62, 0.74, 0.82), low: rgb(0.12, 0.3, 0.38),
    sunCol: rgb(1, 0.72, 0.42), stars: 0, aurora: 0, hemiSky: new THREE.Color(0xd8ecff), hemiGround: new THREE.Color(0x3b4a4f), hemi: 1.25,
    sunLight: new THREE.Color(0xffe0bc), sun: 2.6, exposure: 0.95, bloom: 0,
  },
  // Arcade night (the chibi art): dark navy, stars.
  sky: {
    air: new THREE.Color(0x0a0a28), airDen: 0.002, zen: rgb(0.004, 0.004, 0.02), hor: rgb(0.02, 0.015, 0.08), low: rgb(0.01, 0.01, 0.04),
    sunCol: rgb(0, 0, 0), stars: 1, aurora: 0, hemiSky: new THREE.Color(0xb8c4ff), hemiGround: new THREE.Color(0x2a2a60), hemi: 1.3,
    sunLight: new THREE.Color(0xc8d0ff), sun: 1.2, exposure: 1.0, bloom: 0.25,
  },
  // Fantasy dusk: violet above, orange at the horizon.
  ember: {
    air: new THREE.Color(0x3a1830), airDen: 0.003, zen: rgb(0.05, 0.02, 0.12), hor: rgb(0.85, 0.35, 0.15), low: rgb(0.2, 0.05, 0.08),
    sunCol: rgb(1, 0.45, 0.2), stars: 0.3, aurora: 0, hemiSky: new THREE.Color(0xffc8a0), hemiGround: new THREE.Color(0x40182a), hemi: 1.15,
    sunLight: new THREE.Color(0xffb080), sun: 1.6, exposure: 1.0, bloom: 0.15,
  },
  // Game Boy: bright and flat, so the four-green filter has every shade to work with.
  frost: {
    air: new THREE.Color(0x9bbc0f), airDen: 0.002, zen: rgb(0.3, 0.5, 0.01), hor: rgb(0.33, 0.5, 0.01), low: rgb(0.03, 0.12, 0.03),
    sunCol: rgb(0, 0, 0), stars: 0, aurora: 0, hemiSky: new THREE.Color(0xffffff), hemiGround: new THREE.Color(0x8090a0), hemi: 1.4,
    sunLight: new THREE.Color(0xffffff), sun: 1.6, exposure: 1.0, bloom: 0,
  },
  // Cyberpunk night: deep violet and magenta.
  crown: {
    air: new THREE.Color(0x2a0838), airDen: 0.004, zen: rgb(0.02, 0.0, 0.05), hor: rgb(0.4, 0.04, 0.3), low: rgb(0.05, 0.0, 0.08),
    sunCol: rgb(0, 0, 0), stars: 0.4, aurora: 0, hemiSky: new THREE.Color(0xff9ae8), hemiGround: new THREE.Color(0x2a0a40), hemi: 1.1,
    sunLight: new THREE.Color(0xa0f0ff), sun: 0.9, exposure: 1.0, bloom: 0.1,
  },
};
const NAMES = Object.keys(THEMES);
const smooth = (a, b, v) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
// How much of each theme shows at a place. Seams are bands, not lines, so nothing snaps.
export function themeWeights(x, y, w) {
  for (const n of NAMES) w[n] = 0;
  if (x < WELL.x0 - 6) { w.sea = 1; return w; }
  if (x < 452) { const k = smooth(20, 170, y); w.sky = k; w.sea = 1 - k; return w; }   // the climb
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
        // Fade in and out by dimming the colour: additive blending makes black invisible.
        const fade = Math.min(1, (it.life - it.t) * 2.5, it.t * 10);
        pos.set([it.x, it.y, it.z], i * 3);
        col.set([it.cr * fade, it.cg * fade, it.cb * fade], i * 3);
      }
      g.attributes.position.needsUpdate = true;
      g.attributes.color.needsUpdate = true;
    },
  };
}

export function buildRealms(scene, level, props) {
  const out = { anim: [] };
  const fx = sparks(scene, 700);
  out.fx = fx;
  const pixel = buildPixel(scene, level);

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

  // ---- Ember Hollow -----------------------------------------------------------------
  {
    const lava = level.solids.find((s) => s.kind === 'lava');
    // One warm light that follows the player over the lake.
    const glow = new THREE.PointLight(0xff6a2a, 0, 34, 1.4);
    scene.add(glow);
    out.anim.push((t, dt, w8, focus) => {
      glow.position.set(focus.x, lava.y1 + 3, 3);
      glow.intensity = w8.ember * (60 + Math.sin(t * 5) * 6);
      if (w8.ember > 0.05) {
        // Embers rise from the lake around the player.
        for (let k = 0; k < 2; k++) if (Math.random() < dt * 30) {
          fx.emit(focus.x + (Math.random() - 0.5) * 40, lava.y1 + 0.3, -6 + Math.random() * 8, (Math.random() - 0.5) * 0.6, 1.5 + Math.random() * 2.5, 3 + Math.random() * 2,
            Math.random() < 0.5 ? 0xff8a3a : 0xffc060, { sway: 0.5 });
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

  // ---- the Aurora Crown: the end of the journey ------------------------------------------
  {
    const g = new THREE.Group();
    // Neon pillars, magenta and cyan, for the cyberpunk Crown.
    const neon = [0xff2fb4, 0x2ff4ff].map((c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      const h = 4 + (i % 3) * 1.4;
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.35, h, 0.35).translate(0, h / 2, 0), neon[i % 2]);
      p.position.set(Math.cos(a) * 5.5, 0, Math.sin(a) * 2.6 - 2.4);
      p.rotation.z = Math.cos(a) * -0.15;
      p.castShadow = true;
      g.add(p);
    }
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.9, 0), new THREE.MeshBasicMaterial({ color: 0xfff0ff, toneMapped: false }));
    star.position.y = 5;
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.08, 8, 64), new THREE.MeshBasicMaterial({ color: 0x2ff4ff }));
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.06, 8, 64), new THREE.MeshBasicMaterial({ color: 0xff2fb4 }));
    ringA.position.y = ringB.position.y = 5;
    const light = new THREE.PointLight(0xff6ad8, 10, 20, 1.3);
    light.position.y = 5;
    g.add(star, ringA, ringB, light);
    g.position.set(CROWN.x, CROWN.y, -0.6);
    scene.add(g);
    out.anim.push((t, dt) => {
      star.rotation.set(t * 0.7, t * 1.1, 0);
      star.position.y = 5 + Math.sin(t * 1.4) * 0.3;
      ringA.rotation.set(t * 0.5, t * 0.8, 0);
      ringB.rotation.set(-t * 0.4, 0, t * 0.6);
      if (Math.random() < dt * 8) fx.emit(CROWN.x + (Math.random() - 0.5) * 8, CROWN.y + 0.3, -1.5 + Math.random() * 2, 0, 1 + Math.random(), 3, Math.random() < 0.5 ? 0x2ff4ff : 0xff2fb4, { sway: 0.4 });
    });
  }

  // ---- movers of the realms: clouds, the geyser, the raft and the shard ------------------
  for (const { m, g } of props.movers) {
    if (!pixel.skinMover(m, g)) continue;
    if (m.kind === 'geyser') {
      const mouth = g.userData.mouth;
      m.squash = 0;
      out.anim.push((t, dt) => {
        m.squash = Math.max(0, (m.squash || 0) - dt * 1.5);
        const n = m.squash > 0.3 ? 60 : 6;
        if (Math.random() < dt * n) {
          const big = m.squash > 0.3;
          fx.emit(m.cx + (Math.random() - 0.5) * m.w * 0.6, m.top, (Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 1.2,
            big ? 12 + Math.random() * 8 : 2 + Math.random() * 2, big ? 1.2 : 1.6, Math.random() < 0.6 ? 0xffa040 : 0xffe0a0, { g: -6, sway: 0.3 });
        }
        mouth.material.color.setRGB(1, 0.45 + Math.sin(t * 6) * 0.1 + m.squash * 0.4, 0.15);
      });
    }
  }

  // ---- theme blend ----------------------------------------------------------------------
  const w8 = { sea: 1, sky: 0, ember: 0, frost: 0, crown: 0 }, goal = { ...w8 };
  const mix = { air: new THREE.Color(), zen: new THREE.Color(), hor: new THREE.Color(), low: new THREE.Color(), sunCol: new THREE.Color(), hemiSky: new THREE.Color(), hemiGround: new THREE.Color(), sunLight: new THREE.Color() };
  const NUMS = ['airDen', 'stars', 'aurora', 'hemi', 'sun', 'exposure', 'bloom'];
  out.weights = w8;
  out.bloom = 0;
  let snap = true;
  out.snap = () => { snap = true; };

  out.update = (t, dt, cam, focus, env, renderer) => {
    themeWeights(focus.x, focus.y, goal);
    const k = snap ? 1 : 1 - Math.exp(-dt * 4);
    snap = false;
    for (const n of NAMES) w8[n] += (goal[n] - w8[n]) * k;
    for (const key in mix) mix[key].setRGB(0, 0, 0);
    const num = Object.fromEntries(NUMS.map((n) => [n, 0]));
    for (const n of NAMES) {
      const th = THEMES[n], w = w8[n];
      for (const key in mix) mix[key].r += th[key].r * w, mix[key].g += th[key].g * w, mix[key].b += th[key].b * w;
      for (const key of NUMS) num[key] += th[key] * w;
    }
    U.uAir.value.copy(mix.air); U.uZen.value.copy(mix.zen); U.uHor.value.copy(mix.hor); U.uLow.value.copy(mix.low); U.uSunCol.value.copy(mix.sunCol);
    U.uAirDen.value = num.airDen; U.uStars.value = num.stars; U.uAurora.value = num.aurora;
    env.hemi.color.copy(mix.hemiSky); env.hemi.groundColor.copy(mix.hemiGround);
    env.sun.color.copy(mix.sunLight);
    env.light.hemi = num.hemi; env.light.sun = num.sun;
    renderer.toneMappingExposure = num.exposure;
    out.bloom = num.bloom;
    fx.update(dt, t);
    pixel.update(t, dt, cam, w8);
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
