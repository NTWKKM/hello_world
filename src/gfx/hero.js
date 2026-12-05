// The hero: the author's own pixel sprites on a plane in the 3D world.
// Each zone gives the hero a look: which sprite sheet draws them (the side-scroller, the Pac-Man
// chibi or the Game Boy top-down set), an optional palette (fantasy, cyberpunk), a tint, an
// accessory and an aura. Changing look plays a transformation: a spin, a white silhouette flash,
// a ring, and the new art swapped in at the brightest moment.
import * as THREE from 'three';
import { sea, canvasTex } from './sea.js';

const SHEETS = ['side', 'chibi', 'top_down'];

// Clip names per sheet for each pose. The chibi and top-down sets only walk and stand, so the
// air poses hold one walking frame.
const POSES = {
  side: { idle: 'idle_side', run: 'run_side', reach: 'run_reach_side', jump: 'jump_side', fall: 'fall_side' },
  chibi: { idle: 'idle_side', run: 'walk_side', reach: 'walk_side', jump: ['walk_side', 1], fall: ['walk_side', 3] },
  top_down: { idle: 'idle_side', run: 'walk_side', reach: 'walk_side', jump: ['walk_side', 2], fall: ['walk_side', 6] },
};

// px: metres per sprite pixel, so every figure stands about 1.68 m (side 77 px, chibi 51 px,
// top-down 54 px tall, measured in the hd sheets). top: figure top in metres, for the crown.
// mode: 0 the art's own colours, 1 fantasy palette, 2 cyberpunk palette.
// acc: accessory. aura/rate: particle colour and rate. glow: inner light colour.
export const LOOKS = {
  sea: { name: 'Tidecaller', sheet: 'side', px: 2.1 / 96, top: 1.69, mode: 0, tint: 0xffffff, acc: null, aura: 0xbff2ff, rate: 0, glow: 0x000000 },
  sky: { name: 'Featherwake', sheet: 'chibi', px: 0.033, top: 1.74, mode: 0, tint: 0xffffff, acc: 'wings', aura: 0xffffff, rate: 10, glow: 0x9fc8ff },
  ember: { name: 'Emberheart', sheet: 'side', px: 2.1 / 96, top: 1.69, mode: 1, tint: 0xffffff, acc: 'flame', aura: 0xff8a3a, rate: 26, glow: 0xff6a20 },
  frost: { name: 'Frostbound', sheet: 'top_down', px: 0.031, top: 1.7, mode: 0, tint: 0xe4f2ff, acc: 'crown', aura: 0xcff4ff, rate: 14, glow: 0x7fd8ff },
  crown: { name: 'Neon Wake', sheet: 'side', px: 2.1 / 96, top: 1.69, mode: 2, tint: 0xffffff, acc: null, aura: 0xff4fd0, rate: 18, glow: 0xb04fff },
};

const dot = canvasTex(32, 32, (c) => {
  const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 32, 32);
});
const wingTex = canvasTex(128, 128, (c) => {
  // A feathered wing, drawn pointing up and back from its root at the bottom-right.
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 - 0.15 - i * 0.16, len = 112 - i * 9;
    c.save(); c.translate(112, 118); c.rotate(a + Math.PI / 2);
    const g = c.createLinearGradient(0, 0, 0, -len);
    // Sky blue at the root, pale at the tips: white wings vanish against Cloudreach's sky.
    g.addColorStop(0, 'rgba(120,160,230,0.97)'); g.addColorStop(1, 'rgba(225,238,255,0.9)');
    c.fillStyle = g;
    c.beginPath(); c.ellipse(0, -len / 2, 9, len / 2, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = 'rgba(40,70,140,0.75)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -len + 6); c.stroke();
    c.restore();
  }
});

async function loadSheet(name) {
  const [meta, tex] = await Promise.all([
    fetch(`assets/sprites/hd/${name}.json`).then((r) => r.json()),
    new THREE.TextureLoader().loadAsync(`assets/sprites/hd/${name}.png`),
  ]);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.W = tex.image.width; tex.H = tex.image.height;
  return { name, meta, tex };
}

export async function buildHero(scene) {
  const sheets = Object.fromEntries((await Promise.all(SHEETS.map(loadSheet))).map((s) => [s.name, s]));

  // The group carries position, facing and spin; the sprite plane inside it is scaled to the
  // current sheet's cell, so accessories keep their size whatever the art.
  const mesh = new THREE.Group();
  mesh.position.z = 0.35;
  scene.add(mesh);
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const mat = sea(new THREE.MeshBasicMaterial({ map: sheets.side.tex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }), { absorb: 0.55 });
  // Transformation flash, inner glow and the palettes, on top of the sea look.
  const uFlash = { value: 0 }, uGlow = { value: new THREE.Color(0, 0, 0) }, uMode = { value: 0 };
  const seaCompile = mat.onBeforeCompile, seaKey = mat.customProgramCacheKey;
  mat.customProgramCacheKey = () => `${seaKey()}hero`;   // its own program: it has extra uniforms
  mat.onBeforeCompile = (sh) => {
    seaCompile(sh);
    Object.assign(sh.uniforms, { uFlash, uGlow, uMode });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFlash; uniform vec3 uGlow; uniform float uMode;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (uMode > 0.5) {
          // Gradient-map the clothes and hair by brightness; keep the skin; recolour the outline.
          vec3 c = diffuseColor.rgb;
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          bool skin = c.r > 0.45 && c.g > 0.22 && c.r - c.b > 0.15 && c.g > c.b;
          float k = smoothstep(0.02, 0.8, l);
          vec3 ramp, line;
          if (uMode < 1.5) {          // fantasy: crimson cloth, gold trim, ivory highlights
            ramp = k < 0.5 ? mix(vec3(0.3, 0.02, 0.05), vec3(0.9, 0.45, 0.06), k * 2.0) : mix(vec3(0.9, 0.45, 0.06), vec3(1.0, 0.92, 0.7), k * 2.0 - 1.0);
            line = vec3(0.12, 0.02, 0.04);
          } else {                    // cyberpunk: violet and magenta, neon cyan outline
            ramp = k < 0.5 ? mix(vec3(0.06, 0.01, 0.18), vec3(1.0, 0.06, 0.55), k * 2.0) : mix(vec3(1.0, 0.06, 0.55), vec3(0.55, 1.0, 1.0), k * 2.0 - 1.0);
            line = vec3(0.15, 1.6, 2.0);
          }
          if (skin) ramp = uMode < 1.5 ? c : c * vec3(0.85, 0.9, 1.1);
          diffuseColor.rgb = l < 0.015 ? line : ramp;
        }`)
      .replace('#include <opaque_fragment>', `
        outgoingLight += uGlow * 0.18;
        outgoingLight = mix(outgoingLight, vec3(1.6), uFlash);
        #include <opaque_fragment>`);
  };
  const sprite = new THREE.Mesh(geo, mat);
  sprite.castShadow = true;
  mesh.add(sprite);

  // ---- accessories ---------------------------------------------------------------------
  const wingMat = new THREE.MeshBasicMaterial({ map: wingTex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const wings = new THREE.Group();
  const wingPivots = [];
  for (const [dz, s] of [[-0.06, 1], [-0.1, 0.82]]) {
    const pivot = new THREE.Group();
    const w = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5).translate(-0.62, 0.62, 0), wingMat);
    w.scale.setScalar(s);
    pivot.add(w);
    pivot.position.set(-0.12, 0, dz);
    wings.add(pivot);
    wingPivots.push(pivot);
  }
  mesh.add(wings);

  const crown = new THREE.Group();
  const iceMat = new THREE.MeshStandardMaterial({ color: 0xe0f6ff, emissive: 0x6ad0ff, emissiveIntensity: 1.6, flatShading: true });
  for (const [x, h, rz] of [[-0.18, 0.34, 0.35], [0, 0.48, 0], [0.18, 0.34, -0.35]]) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.07, h, 5).translate(0, h / 2, 0), iceMat);
    c.position.set(x, 0, 0.02);
    c.rotation.z = rz;
    crown.add(c);
  }
  mesh.add(crown);

  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10).scale(0.9, 1.3, 0.2),
    new THREE.MeshBasicMaterial({ color: 0xff6a20, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
  flame.position.z = -0.1;
  mesh.add(flame);

  const light = new THREE.PointLight(0xffffff, 0, 7, 1.6);
  light.position.set(0, 1.1, 0.8);
  mesh.add(light);

  // A ring that sweeps outward during a transformation.
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06, 8, 48),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(ring);

  // ---- aura particles ------------------------------------------------------------------
  const N = 90;
  const pos = new Float32Array(N * 3).fill(-9999);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pmat = new THREE.PointsMaterial({ map: dot, size: 0.22, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(pg, pmat);
  pts.frustumCulled = false;
  scene.add(pts);
  const parts = Array.from({ length: N }, () => ({ t: -1 }));
  let pNext = 0, pAcc = 0;

  // ---- look and animation state --------------------------------------------------------
  let look = 'sea', L = LOOKS.sea, sheet = sheets.side, morph = 0, swapped = true, pending = 'sea';
  let clip = '', start = 0;
  const apply = (name) => {
    look = name; L = LOOKS[name];
    sheet = sheets[L.sheet];
    mat.map = sheet.tex;
    const [cw, ch] = sheet.meta.cell;
    sprite.scale.set(cw * L.px, ch * L.px, 1);
    sprite.position.y = -0.04;
    sheet.tex.repeat.set(cw / sheet.tex.W, ch / sheet.tex.H);
    uMode.value = L.mode;
    mat.color.set(L.tint);
    uGlow.value.set(L.glow);
    pmat.color.set(L.aura);
    light.color.set(L.glow);
    wings.visible = L.acc === 'wings';
    crown.visible = L.acc === 'crown';
    flame.visible = L.acc === 'flame';
    crown.position.y = L.top - 0.06;
    for (const p of wingPivots) p.position.set(-0.3, L.top * 0.62, p.position.z);   // behind the shoulders
    flame.position.y = L.top * 0.53;
    clip = '';
  };
  apply('sea');
  const play = (pose, t) => {
    const want = POSES[L.sheet][pose];
    const key = Array.isArray(want) ? want.join(':') : want;
    if (key !== clip) { clip = key; start = t; }
    return want;
  };
  const frameOf = (want, t, slow) => {
    const clips = sheet.meta.clips;
    if (Array.isArray(want)) return clips[want[0]].frames[want[1]];
    const c = clips[want];
    let i = Math.floor((t - start) * c.fps * slow);
    i = c.loop ? i % c.frames.length : Math.min(i, c.frames.length - 1);
    return c.frames[i];
  };

  return {
    mesh,
    get look() { return look; },
    // Set a look at once (loading a save, starting over).
    setLook(name) { pending = name; morph = 0; swapped = true; apply(name); uFlash.value = 0; mesh.rotation.y = 0; ring.material.opacity = 0; },
    // Play the transformation; the art swaps at its brightest moment.
    morph(name) { pending = name; morph = 1.1; swapped = false; ring.material.color.set(LOOKS[name].aura); },
    update(b, t, dt) {
      const moving = Math.abs(b.vx) > 0.4;
      let pose;
      if (b.water && !b.ground) pose = moving || b.vy > 1 ? 'reach' : 'fall';
      else if (!b.ground) pose = b.vy > 0 ? 'jump' : (b.glide ? 'reach' : 'fall');
      else pose = moving ? 'run' : 'idle';
      const want = play(pose, t);
      const slow = (b.water && !b.ground) || b.glide ? 0.55 : 1;
      const r = sheet.meta.frames[frameOf(want, t, slow)];
      sheet.tex.offset.set(r.x / sheet.tex.W, 1 - (r.y + r.h) / sheet.tex.H);

      mesh.position.x = b.x;
      mesh.position.y = b.y;
      mesh.scale.x += ((b.facing < 0 ? -1 : 1) - mesh.scale.x) * Math.min(1, dt * 20);
      // Lean into the stroke while swimming, and into the wind while gliding.
      const tilt = b.water && !b.ground ? -b.facing * Math.min(0.5, Math.abs(b.vx) * 0.07) + b.vy * 0.02 * b.facing
        : b.glide ? -b.facing * 0.22 : 0;
      mesh.rotation.z += (tilt - mesh.rotation.z) * Math.min(1, dt * 6);

      // Transformation: spin up, flash white, swap the art at the peak, settle.
      if (morph > 0) {
        morph = Math.max(0, morph - dt);
        const k = 1 - morph / 1.1;                       // 0 -> 1
        const peak = Math.sin(Math.min(1, k) * Math.PI);
        uFlash.value = Math.pow(peak, 1.5) * 0.95;
        mesh.rotation.y = k * Math.PI * 4 * (1 - k * 0.3);
        if (!swapped && k > 0.5) { swapped = true; apply(pending); }
        ring.position.set(b.x, b.y + 1, 0.4);
        ring.scale.setScalar(0.4 + k * 3.2);
        ring.material.opacity = peak * 0.9;
        pAcc += dt * 120;
        if (morph === 0) { mesh.rotation.y = 0; uFlash.value = 0; ring.material.opacity = 0; }
      }

      // Wings flap; open wide while gliding.
      if (wings.visible) {
        const open = b.glide ? 0.15 : 0.5;
        const flap = b.glide ? Math.sin(t * 4) * 0.08 : (!b.ground ? Math.sin(t * 14) * 0.5 : Math.sin(t * 2) * 0.08);
        wingPivots[0].rotation.z = open + flap;
        wingPivots[1].rotation.z = open * 1.3 + flap * 0.8;
        wings.scale.setScalar(b.glide ? 1.25 : 0.9);
      }
      if (flame.visible) { const s = 1 + Math.sin(t * 13) * 0.08 + Math.sin(t * 7.3) * 0.06; flame.scale.set(s, s * 1.1, 1); }
      light.intensity = look === 'sea' ? 0 : 3 + (look === 'ember' ? Math.sin(t * 11) * 0.8 : 0);

      // Aura: wind motes trail the glider, embers rise, frost glitters down, neon sparks fizz.
      pAcc += dt * L.rate * (look === 'sky' ? (b.glide || !b.ground ? 2 : 0.3) : 1);
      while (pAcc >= 1) {
        pAcc -= 1;
        const it = parts[pNext]; pNext = (pNext + 1) % N;
        const a = Math.random() * Math.PI * 2, rr = 0.3 + Math.random() * 0.5;
        Object.assign(it, { x: b.x + Math.cos(a) * rr, y: b.y + 1 + Math.sin(a) * rr * 1.4, z: 0.4 + (Math.random() - 0.5) * 0.6, t: 0 });
        if (morph > 0) { it.vx = Math.cos(a) * 4; it.vy = Math.sin(a) * 4; it.life = 0.7; }
        else if (look === 'ember') { it.vx = (Math.random() - 0.5) * 0.6; it.vy = 1.4 + Math.random() * 1.2; it.life = 0.9; }
        else if (look === 'frost') { it.vx = (Math.random() - 0.5) * 0.4; it.vy = -0.5 - Math.random() * 0.5; it.life = 1.2; }
        else if (look === 'crown') { it.vx = (Math.random() - 0.5) * 3; it.vy = (Math.random() - 0.5) * 3; it.life = 0.35; }
        else { it.vx = -b.facing * (1.5 + Math.random()) - b.vx * 0.2; it.vy = (Math.random() - 0.5) * 0.4; it.life = 0.7; }
      }
      for (let k = 0; k < N; k++) {
        const it = parts[k];
        if (it.t < 0) continue;
        it.t += dt;
        if (it.t >= it.life) { it.t = -1; pos[k * 3 + 1] = -9999; continue; }
        it.x += it.vx * dt; it.y += it.vy * dt;
        pos.set([it.x, it.y, it.z], k * 3);
      }
      pg.attributes.position.needsUpdate = true;
    },
  };
}
