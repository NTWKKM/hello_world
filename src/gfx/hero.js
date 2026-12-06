// Dual-style Hero: switches live between 'classic' (the original pixel-art MC sprites)
// and 'nomad' (the articulated 3D cloaked traveler), both sharing all six realm looks.
import * as THREE from 'three';
import { sea, canvasTex } from './sea.js';

const SHEETS = ['side', 'chibi', 'top_down'];
const POSES = {
  side: { idle: 'idle_side', run: 'run_side', reach: 'run_reach_side', jump: 'jump_side', fall: 'fall_side' },
  chibi: { idle: 'idle_side', run: 'walk_side', reach: 'walk_side', jump: ['walk_side', 1], fall: ['walk_side', 3] },
  top_down: { idle: 'idle_side', run: 'walk_side', reach: 'walk_side', jump: ['walk_side', 2], fall: ['walk_side', 6] },
};

export const LOOKS = {
  meadow: {
    name: 'Wayfarer', cloak: 0xc23428, trim: 0xffde8c, scarf: 0xe64e38, eyes: 0xfff8dc,
    sheet: 'side', px: 2.1 / 96, top: 1.69, mode: 0, tint: 0xffffff,
    acc: null, aura: 0xffe080, rate: 0, glow: 0x000000,
  },
  crystal: {
    name: 'Crystalbearer', cloak: 0x2e4a8a, trim: 0xe8f4ff, scarf: 0x8ad8ff, eyes: 0xe6fbff,
    sheet: 'top_down', px: 0.031, top: 1.7, mode: 0, tint: 0xe4f0ff,
    acc: 'crown', aura: 0x9fe0ff, rate: 16, glow: 0x6a9cff,
  },
  keep: {
    name: 'Moonhunter', cloak: 0x4a121c, trim: 0xd8a848, scarf: 0xb01830, eyes: 0xffe08a,
    sheet: 'side', px: 2.1 / 96, top: 1.69, mode: 1, tint: 0xffffff,
    acc: 'flame', aura: 0xff5a4a, rate: 18, glow: 0xb01830,
  },
  hollow: {
    name: 'Lanternkin', cloak: 0x2a3446, trim: 0xdce8ff, scarf: 0xc8d8f0, eyes: 0xffffff,
    sheet: 'side', px: 2.1 / 96, top: 1.69, mode: 0, tint: 0xc8d2f0,
    acc: null, aura: 0xdce8ff, rate: 10, glow: 0x8090c0,
  },
  silk: {
    name: 'Silkwing', cloak: 0xb3242e, trim: 0xf2c46a, scarf: 0xe8343c, eyes: 0xfff8e2,
    sheet: 'chibi', px: 0.033, top: 1.74, mode: 0, tint: 0xffffff,
    acc: 'wings', aura: 0xff8a7a, rate: 12, glow: 0xffb090,
  },
  time: {
    name: 'Timeweaver', cloak: 0xfaf2e8, trim: 0x72f8e8, scarf: 0xffe09a, eyes: 0xffffff,
    sheet: 'side', px: 2.1 / 96, top: 1.69, mode: 2, tint: 0xffffff,
    acc: 'halo', aura: 0x8ef8ff, rate: 22, glow: 0xb080ff,
  },
};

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

const dot = canvasTex(32, 32, (c) => {
  const g = c.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 32, 32);
});

const stripeTex = canvasTex(64, 64, (c, w, h) => {
  c.fillStyle = '#f2f0ec';
  c.fillRect(0, 0, w, h);
  c.fillStyle = '#23262e';
  for (let y = 0; y < h; y += 12) c.fillRect(0, y, w, 5);
}, { repeat: true });

export async function buildHero(scene, initialStyle = 'classic') {
  const sheets = Object.fromEntries((await Promise.all(SHEETS.map(loadSheet))).map((s) => [s.name, s]));

  const mesh = new THREE.Group();
  mesh.position.z = 0.3;
  scene.add(mesh);

  // ---- Classic Original MC Sprite Rig ---------------------------------------------------
  const classicRig = new THREE.Group();
  mesh.add(classicRig);

  const spriteGeo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const spriteMat = sea(new THREE.MeshBasicMaterial({ map: sheets.side.tex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }), { absorb: 0.55 });
  const uFlash = { value: 0 }, uGlow = { value: new THREE.Color(0, 0, 0) }, uMode = { value: 0 };
  const seaCompile = spriteMat.onBeforeCompile, seaKey = spriteMat.customProgramCacheKey;
  spriteMat.customProgramCacheKey = () => `${seaKey()}heroClassic`;
  spriteMat.onBeforeCompile = (sh) => {
    seaCompile(sh);
    Object.assign(sh.uniforms, { uFlash, uGlow, uMode });
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uFlash; uniform vec3 uGlow; uniform float uMode;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        if (uMode > 0.5) {
          vec3 c = diffuseColor.rgb;
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          bool skin = c.r > 0.45 && c.g > 0.22 && c.r - c.b > 0.15 && c.g > c.b;
          float k = smoothstep(0.02, 0.8, l);
          vec3 ramp, line;
          if (uMode < 1.5) {
            ramp = k < 0.5 ? mix(vec3(0.3, 0.02, 0.05), vec3(0.9, 0.45, 0.06), k * 2.0) : mix(vec3(0.9, 0.45, 0.06), vec3(1.0, 0.92, 0.7), k * 2.0 - 1.0);
            line = vec3(0.12, 0.02, 0.04);
          } else {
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
  const spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
  spriteMesh.castShadow = true;
  classicRig.add(spriteMesh);

  // ---- Nomad 3D Journey Traveler Rig ----------------------------------------------------
  const rig = new THREE.Group();
  mesh.add(rig);

  // Shared PBR materials updated per form
  const cloakMat = sea(new THREE.MeshStandardMaterial({ color: 0xc23428, roughness: 0.72, metalness: 0.08, side: THREE.DoubleSide }), { absorb: 0.45, rim: 0.48 });
  const trimMat = sea(new THREE.MeshStandardMaterial({ color: 0xffde8c, emissive: 0xffc860, emissiveIntensity: 0.55, roughness: 0.3, metalness: 0.35 }), { absorb: 0.3, rim: 0.55 });
  const scarfMat = sea(new THREE.MeshStandardMaterial({ color: 0xe64e38, emissive: 0xd8462c, emissiveIntensity: 0.75, roughness: 0.4, side: THREE.DoubleSide }), { absorb: 0.25, rim: 0.5 });
  const bodyDarkMat = sea(new THREE.MeshStandardMaterial({ color: 0x242832, roughness: 0.85, metalness: 0.08 }), { absorb: 0.5, rim: 0.22 });
  const skinMat = sea(new THREE.MeshStandardMaterial({ color: 0xf0c8a4, roughness: 0.65, metalness: 0.02 }), { absorb: 0.45, rim: 0.28 });
  const hairMat = sea(new THREE.MeshStandardMaterial({ color: 0x19181e, roughness: 0.78, metalness: 0.06 }), { absorb: 0.5, rim: 0.25 });
  const shadesMat = sea(new THREE.MeshStandardMaterial({ color: 0x0b0e14, roughness: 0.08, metalness: 0.65 }), { absorb: 0.35, rim: 0.75 });
  const shirtMat = sea(new THREE.MeshStandardMaterial({ map: stripeTex, roughness: 0.8, metalness: 0.02 }), { absorb: 0.45, rim: 0.28 });
  const bagMat = sea(new THREE.MeshStandardMaterial({ color: 0xf4efe6, roughness: 0.68, metalness: 0.04 }), { absorb: 0.4, rim: 0.34 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc, toneMapped: false });
  const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });

  // ---- Torso: Classic striped shirt beneath an open-front Journey Nomad Cloak -----------
  const torso = new THREE.Group();
  torso.position.y = 0.72;
  rig.add(torso);

  // Inner striped shirt torso (visible through the open front of the cloak)
  const shirt = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, 0.76, 14), shirtMat);
  shirt.position.y = 0.04;
  shirt.castShadow = shirt.receiveShadow = true;
  torso.add(shirt);

  // Flowing open-front Journey cape/mantle draped over the shoulders & back so the
  // Classic striped shirt and white bag stay clearly visible from the 2.5D side camera
  const cloakPts = [
    new THREE.Vector2(0.42, -0.44),
    new THREE.Vector2(0.36, -0.18),
    new THREE.Vector2(0.29, 0.12),
    new THREE.Vector2(0.25, 0.38),
    new THREE.Vector2(0.18, 0.48),
  ];
  const cloakGeo = new THREE.LatheGeometry(cloakPts, 18, 0.9, Math.PI * 2 - 1.8);
  cloakGeo.rotateY(-Math.PI / 2);
  const cloak = new THREE.Mesh(cloakGeo, cloakMat);
  cloak.castShadow = cloak.receiveShadow = true;
  torso.add(cloak);

  // Luminous hem & shoulder mantle collar
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.028, 8, 24, Math.PI * 2 - 1.8).rotateX(Math.PI / 2).rotateY(0.9), trimMat);
  hem.position.y = -0.42;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.046, 8, 20).rotateX(Math.PI / 2), trimMat);
  collar.position.y = 0.44;
  torso.add(hem, collar);

  // Classic MC white crossbody messenger bag & strap (angled cleanly outside the shirt)
  const bagStrap = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.022, 6, 20), bodyDarkMat);
  bagStrap.position.set(0.04, 0.05, 0);
  bagStrap.rotation.set(0.35, 0.25, -0.58);
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.12), bagMat);
  bag.position.set(-0.02, -0.12, 0.28);
  bag.rotation.z = -0.12;
  bag.castShadow = true;
  torso.add(bagStrap, bag);

  // ---- Classic MC Head: stylized dark tousled hair + glossy sunglasses (facing +X) ------
  const head = new THREE.Group();
  head.position.y = 0.64;
  torso.add(head);

  const face = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 12), skinMat);
  face.scale.set(1.0, 1.05, 0.94);
  face.castShadow = true;

  // Sculpted dark hair cap + swept bangs & back tuft
  const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.228, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58), hairMat);
  hairCap.position.set(-0.02, 0.03, 0);
  hairCap.rotation.z = 0.18;
  hairCap.castShadow = true;
  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), hairMat);
  hairBack.position.set(-0.09, -0.02, 0);
  const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.28), hairMat);
  bangs.position.set(0.14, 0.14, 0);
  bangs.rotation.z = -0.22;

  // Classic MC sleek dark sunglasses + subtle luminous glint
  const lensGeo = new THREE.BoxGeometry(0.05, 0.075, 0.095);
  const lensL = new THREE.Mesh(lensGeo, shadesMat);
  lensL.position.set(0.20, 0.02, 0.062);
  const lensR = new THREE.Mesh(lensGeo, shadesMat);
  lensR.position.set(0.20, 0.02, -0.062);
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.022, 0.06), shadesMat);
  bridge.position.set(0.20, 0.035, 0);
  // Tiny luminous reflection glint on the sunglasses (tinted per form)
  const glintGeo = new THREE.BoxGeometry(0.01, 0.018, 0.035);
  const eyeL = new THREE.Mesh(glintGeo, eyeMat);
  eyeL.position.set(0.228, 0.038, 0.07);
  const eyeR = new THREE.Mesh(glintGeo, eyeMat);
  eyeR.position.set(0.228, 0.038, -0.054);

  head.add(face, hairCap, hairBack, bangs, lensL, lensR, bridge, eyeL, eyeR);

  // ---- Articulated Legs & Arms ----------------------------------------------------------
  const legGeo = new THREE.CapsuleGeometry(0.068, 0.24, 6, 8).translate(0, -0.16, 0);
  const legL = new THREE.Mesh(legGeo, bodyDarkMat);
  legL.position.set(0, 0.34, 0.11);
  legL.castShadow = true;
  const legR = new THREE.Mesh(legGeo, bodyDarkMat);
  legR.position.set(0, 0.34, -0.11);
  legR.castShadow = true;
  rig.add(legL, legR);

  const armGeo = new THREE.CapsuleGeometry(0.052, 0.26, 6, 8).translate(0, -0.15, 0);
  const armL = new THREE.Mesh(armGeo, cloakMat);
  armL.position.set(0.02, 0.34, 0.26);
  armL.castShadow = true;
  const armR = new THREE.Mesh(armGeo, cloakMat);
  armR.position.set(0.02, 0.34, -0.26);
  armR.castShadow = true;
  torso.add(armL, armR);

  // ---- Flowing 8-segment luminous Journey Scarf with gold rune embroidery ---------------
  const scarfPivots = [];
  let scarfParent = torso;
  for (let i = 0; i < 8; i++) {
    const pv = new THREE.Group();
    pv.position.set(i === 0 ? -0.18 : -0.22, i === 0 ? 0.42 : 0, 0);
    const segW = 0.26 - i * 0.016;
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.028, segW).translate(-0.11, 0, 0), scarfMat);
    seg.castShadow = true;
    pv.add(seg);
    // Glowing gold geometric rune pip on every alternate scarf segment
    if (i % 2 === 1) {
      const rune = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.034, segW * 0.45).translate(-0.11, 0, 0), trimMat);
      pv.add(rune);
    }
    scarfParent.add(pv);
    scarfPivots.push(pv);
    scarfParent = pv;
  }

  // Shared 3D form-specific accessories container (works on both Classic MC and Nomad!)
  const accAnchor = new THREE.Group();
  mesh.add(accAnchor);

  // ---- Form-Specific 3D Accessories -----------------------------------------------------
  // 1. Silkwing: Sculpted 3D layered luminous wings
  const wings = new THREE.Group();
  wings.position.set(-0.18, 1.02, -0.08);
  const wingMat = sea(new THREE.MeshStandardMaterial({
    color: 0xfff8ee, emissive: 0xffd294, emissiveIntensity: 0.45, roughness: 0.35, metalness: 0.15,
  }), { absorb: 0, caustics: false, rim: 0.65 });
  const wingPivots = [];
  for (const side of [-1, 1]) {
    const pv = new THREE.Group();
    pv.position.set(0, 0, side * 0.12);
    for (let f = 0; f < 5; f++) {
      const len = 0.85 - f * 0.11;
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.09, len, 5).rotateZ(Math.PI / 2).translate(-len * 0.5, 0, 0), wingMat);
      blade.scale.set(1, 0.28, 1);
      blade.rotation.y = side * (0.25 + f * 0.14);
      blade.rotation.z = 0.35 - f * 0.22;
      blade.position.y = 0.08 - f * 0.06;
      blade.castShadow = true;
      pv.add(blade);
    }
    wings.add(pv);
    wingPivots.push(pv);
  }
  accAnchor.add(wings);

  // 2. Moonhunter: Floating molten flame-crest shards
  const flame = new THREE.Group();
  flame.position.set(-0.08, 1.24, 0);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff9438, toneMapped: false });
  const flameShards = [];
  for (let i = 0; i < 4; i++) {
    const sh = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), flameMat);
    flame.add(sh);
    flameShards.push(sh);
  }
  accAnchor.add(flame);

  // 3. Crystalbearer: Faceted 3D ice-crystal crown
  const crown = new THREE.Group();
  crown.position.set(0, 1.66, 0);
  const iceMat = sea(new THREE.MeshStandardMaterial({
    color: 0xdff8ff, emissive: 0x62d8ff, emissiveIntensity: 1.1, roughness: 0.12, metalness: 0.3, flatShading: true,
  }), { caustics: false, absorb: 0, rim: 0.7 });
  for (const [z, h, rx] of [[-0.14, 0.24, 0.32], [0, 0.36, 0], [0.14, 0.24, -0.32]]) {
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.055, h, 5).translate(0, h / 2, 0), iceMat);
    sp.position.set(0.04, 0, z);
    sp.rotation.x = rx;
    crown.add(sp);
  }
  accAnchor.add(crown);

  // 4. Timeweaver: Orbiting aurora prism halo
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.36, 0.028, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0x8ef8ff, toneMapped: false }),
  );
  halo.position.set(-0.18, 1.38, -0.08);
  halo.rotation.y = Math.PI / 2;
  accAnchor.add(halo);

  // Transformation glow shell & expanding ring
  const flashShell = new THREE.Mesh(new THREE.SphereGeometry(0.95, 16, 12), flashMat);
  flashShell.position.y = 0.85;
  mesh.add(flashShell);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.055, 8, 48),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  scene.add(ring);

  // ---- Aura particles (zero per-frame array allocations) --------------------------------
  const N = 90;
  const pos = new Float32Array(N * 3).fill(-9999);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pmat = new THREE.PointsMaterial({ map: dot, size: 0.24, color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(pg, pmat);
  pts.frustumCulled = false;
  scene.add(pts);
  const parts = Array.from({ length: N }, () => ({ t: -1, x: 0, y: 0, z: 0, vx: 0, vy: 0, life: 1 }));
  let pNext = 0, pAcc = 0;

  // ---- Form, style & animation state ----------------------------------------------------
  let style = initialStyle === 'nomad' ? 'nomad' : 'classic';
  let look = 'meadow', L = LOOKS.meadow, sheet = sheets.side, morph = 0, swapped = true, pending = 'meadow';
  let yaw = 0, runPhase = 0, clip = '', start = 0;

  const setStyle = (next) => {
    style = next === 'nomad' ? 'nomad' : 'classic';
    classicRig.visible = style === 'classic';
    rig.visible = style === 'nomad';
  };
  setStyle(style);

  const apply = (name) => {
    look = name; L = LOOKS[name];
    // Nomad 3D colors
    cloakMat.color.set(L.cloak);
    trimMat.color.set(L.trim);
    trimMat.emissive.set(L.trim);
    scarfMat.color.set(L.scarf);
    scarfMat.emissive.set(L.scarf);
    eyeMat.color.set(L.eyes);
    pmat.color.set(L.aura);
    // Classic MC sprite sheet & palette
    sheet = sheets[L.sheet];
    spriteMat.map = sheet.tex;
    const [cw, ch] = sheet.meta.cell;
    spriteMesh.scale.set(cw * L.px, ch * L.px, 1);
    spriteMesh.position.y = -0.04;
    sheet.tex.repeat.set(cw / sheet.tex.W, ch / sheet.tex.H);
    uMode.value = L.mode;
    spriteMat.color.set(L.tint);
    uGlow.value.set(L.glow);
    clip = '';
    // Shared accessories
    wings.visible = L.acc === 'wings';
    flame.visible = L.acc === 'flame';
    crown.visible = L.acc === 'crown';
    halo.visible = L.acc === 'halo';
    crown.position.y = L.top - 0.04;
  };
  apply('meadow');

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
    get style() { return style; },
    setStyle,
    setLook(name) {
      pending = name; morph = 0; swapped = true; apply(name);
      flashMat.opacity = 0; uFlash.value = 0; rig.rotation.y = yaw; classicRig.rotation.y = 0; ring.material.opacity = 0;
    },
    morph(name) {
      pending = name; morph = 1.1; swapped = false;
      ring.material.color.set(LOOKS[name].aura);
    },
    update(b, t, dt) {
      const speed = Math.abs(b.vx);
      const moving = speed > 0.35;
      const inWater = b.water && !b.ground;

      mesh.position.x = b.x;
      mesh.position.y = b.y;

      // Smooth 3D Y-turn (0 = facing right +X, PI = facing left -X)
      const targetYaw = b.facing < 0 ? Math.PI : 0;
      const dYaw = ((targetYaw - yaw + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      yaw += dYaw * Math.min(1, dt * 16);

      // Transformation spin & flash
      let spinAdd = 0;
      if (morph > 0) {
        morph = Math.max(0, morph - dt);
        const k = 1 - morph / 1.1;
        const peak = Math.sin(Math.min(1, k) * Math.PI);
        flashMat.opacity = Math.pow(peak, 1.4) * 0.85;
        uFlash.value = Math.pow(peak, 1.5) * 0.95;
        flashShell.scale.setScalar(0.8 + peak * 0.6);
        spinAdd = k * Math.PI * 4 * (1 - k * 0.25);
        if (!swapped && k > 0.5) { swapped = true; apply(pending); }
        ring.position.set(b.x, b.y + 1, 0.35);
        ring.scale.setScalar(0.4 + k * 3.4);
        ring.material.opacity = peak * 0.9;
        pAcc += dt * 110;
        if (morph === 0) { flashMat.opacity = 0; uFlash.value = 0; ring.material.opacity = 0; }
      }

      // Body tilt: lean forward when running, pitch into swim strokes or glide
      const targetTilt = inWater
        ? -Math.min(0.55, speed * 0.08) + b.vy * 0.03
        : b.glide ? -0.28
          : !b.ground ? Math.max(-0.22, Math.min(0.22, b.vy * 0.02))
            : moving ? -Math.min(0.14, speed * 0.018) : 0;

      accAnchor.rotation.y = yaw + spinAdd;
      accAnchor.rotation.z += (targetTilt - accAnchor.rotation.z) * Math.min(1, dt * 10);

      if (style === 'classic') {
        let pose;
        if (inWater) pose = moving || b.vy > 1 ? 'reach' : 'fall';
        else if (!b.ground) pose = b.vy > 0 ? 'jump' : (b.glide ? 'reach' : 'fall');
        else pose = moving ? 'run' : 'idle';
        const want = play(pose, t);
        const slow = inWater || b.glide ? 0.55 : 1;
        const fr = sheet.meta.frames[frameOf(want, t, slow)];
        sheet.tex.offset.set(fr.x / sheet.tex.W, 1 - (fr.y + fr.h) / sheet.tex.H);
        // Clean horizontal flip (no 0-width squash) + spin during morph
        classicRig.scale.x = b.facing < 0 ? -1 : 1;
        classicRig.rotation.y = spinAdd;
        const cTilt = inWater ? -b.facing * Math.min(0.45, speed * 0.06) + b.vy * 0.02 * b.facing
          : b.glide ? -b.facing * 0.22 : 0;
        classicRig.rotation.z += (cTilt - classicRig.rotation.z) * Math.min(1, dt * 8);
      } else {
        rig.rotation.y = yaw + spinAdd;
        rig.rotation.z = accAnchor.rotation.z;
        if (b.ground && moving) runPhase += dt * (7 + speed * 1.1);
        else if (inWater) runPhase += dt * 5.5;
        else runPhase += dt * 2.2;

        const stride = b.ground && moving ? Math.sin(runPhase) * 0.72
          : inWater ? Math.sin(runPhase) * 0.45
            : !b.ground ? (b.vy > 0 ? 0.4 : -0.25) : 0;

        legL.rotation.z = stride;
        legR.rotation.z = -stride;
        armL.rotation.z = b.glide ? -0.9 : -stride * 0.75;
        armR.rotation.z = b.glide ? -0.9 : stride * 0.75;
        armL.rotation.x = b.glide ? 0.55 : 0.1;
        armR.rotation.x = b.glide ? -0.55 : -0.1;

        const bob = b.ground && moving ? Math.abs(Math.sin(runPhase)) * 0.08 : Math.sin(t * 2.4) * 0.035;
        torso.position.y = 0.72 + bob;

        const blink = Math.sin(t * 1.4) > 0.985 ? 0.15 : 1;
        eyeL.scale.y = eyeR.scale.y = blink;

        const wind = 0.35 + Math.min(1.2, speed * 0.12) + (b.glide ? 0.6 : 0);
        const lift = Math.max(-0.4, Math.min(0.6, -b.vy * 0.05));
        for (let i = 0; i < scarfPivots.length; i++) {
          const wave = Math.sin(t * (5 + wind * 2) - i * 0.85) * (0.14 + i * 0.04) * wind;
          scarfPivots[i].rotation.z = (i === 0 ? -0.18 + lift : 0) + wave;
          scarfPivots[i].rotation.y = Math.cos(t * 3.5 - i * 0.7) * 0.12;
        }
      }

      // Form-specific animations
      if (wings.visible) {
        const open = b.glide ? 0.12 : 0.55;
        const flap = b.glide ? Math.sin(t * 4.5) * 0.08 : (!b.ground ? Math.sin(t * 13) * 0.42 : Math.sin(t * 2.2) * 0.07);
        wingPivots[0].rotation.y = -(open + flap);
        wingPivots[1].rotation.y = open + flap;
        wings.scale.setScalar(b.glide ? 1.28 : 0.92);
      }
      if (flame.visible) {
        flameShards.forEach((sh, i) => {
          const a = t * 2.8 + (i / 4) * Math.PI * 2;
          sh.position.set(Math.cos(a) * 0.45, Math.sin(t * 5 + i) * 0.14, Math.sin(a) * 0.38);
          sh.rotation.set(t * 2, t * 3 + i, 0);
        });
      }
      if (halo.visible) {
        halo.rotation.x = t * 1.2;
        halo.rotation.z = Math.sin(t * 2) * 0.25;
      }

      // Aura particle stream
      pAcc += dt * L.rate * (look === 'silk' ? (b.glide || !b.ground ? 2 : 0.35) : 1);
      while (pAcc >= 1) {
        pAcc -= 1;
        const it = parts[pNext]; pNext = (pNext + 1) % N;
        const a = Math.random() * Math.PI * 2, rr = 0.28 + Math.random() * 0.45;
        it.x = b.x + Math.cos(a) * rr;
        it.y = b.y + 0.95 + Math.sin(a) * rr * 1.2;
        it.z = 0.3 + (Math.random() - 0.5) * 0.5;
        it.t = 0;
        if (morph > 0) { it.vx = Math.cos(a) * 4; it.vy = Math.sin(a) * 4; it.life = 0.7; }
        else if (look === 'keep') { it.vx = (Math.random() - 0.5) * 0.6; it.vy = 1.4 + Math.random() * 1.2; it.life = 0.9; }
        else if (look === 'crystal') { it.vx = (Math.random() - 0.5) * 0.4; it.vy = -0.5 - Math.random() * 0.5; it.life = 1.2; }
        else if (look === 'time') { it.vx = (Math.random() - 0.5) * 2.4; it.vy = 0.6 + (Math.random() - 0.5) * 1.8; it.life = 0.55; }
        else { it.vx = -b.facing * (1.5 + Math.random()) - b.vx * 0.2; it.vy = (Math.random() - 0.5) * 0.4; it.life = 0.7; }
      }
      for (let k = 0; k < N; k++) {
        const it = parts[k];
        if (it.t < 0) continue;
        it.t += dt;
        if (it.t >= it.life) { it.t = -1; pos[k * 3 + 1] = -9999; continue; }
        it.x += it.vx * dt; it.y += it.vy * dt;
        const o = k * 3;
        pos[o] = it.x; pos[o + 1] = it.y; pos[o + 2] = it.z;
      }
      pg.attributes.position.needsUpdate = true;
    },
  };
}
