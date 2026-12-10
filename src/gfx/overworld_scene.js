// 3D HD-2D Open-World Overworld Scene Builder & Dynamic Atmosphere Controller.
// Renders all 9 districts (Urban Slice-of-Life + Cozy Coastal Town + Urban Magical Realism)
// using composite 3-12 part architectural Groups, InstancedMesh foliage/props, and dynamic 24h sky/tide.
import * as THREE from 'three';
import {
  WORLD_HALF, DISTRICTS, BUILDINGS, TRANSIT_STOPS, BENCHES,
  OVERWORLD_KEEPSAKES, NPCS, FIELD_NOTES, TOOLS,
  groundHeightAt,
} from '../data/world_data.js';
import { PASSAGES } from '../data/passages.js';

function seededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvasTex(size, draw, { repeat = true, srgb = true, anisotropy = 4 } = {}) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = anisotropy;
  return t;
}

const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FRAG = /* glsl */`
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uGround;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform float uStars;
uniform float uAurora;
uniform float uTime;
varying vec3 vDir;

float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

void main() {
  vec3 d = normalize(vDir);
  float y = d.y;
  vec3 col = y >= 0.0
    ? mix(uHorizon, uZenith, pow(clamp(y, 0.0, 1.0), 0.52))
    : mix(uHorizon, uGround, clamp(-y * 4.5, 0.0, 1.0));

  float sun = max(dot(d, normalize(uSunDir)), 0.0);
  col += uSunColor * (pow(sun, 6.0) * 0.28 + pow(sun, 64.0) * 0.45 + pow(sun, 640.0) * 1.4);

  if (uStars > 0.01 && y > 0.02) {
    vec3 cell = floor(d * 240.0);
    float h = hash3(cell);
    float tw = 0.65 + 0.35 * sin(uTime * 2.2 + h * 42.0);
    float s = step(0.9965, h) * tw * uStars * smoothstep(0.02, 0.26, y);
    col += vec3(0.88, 0.94, 1.0) * s * 1.8;
  }

  if (uAurora > 0.01 && y > 0.04) {
    float a = atan(d.x, -d.z);
    float w = sin(a * 3.0 + uTime * 0.18) * 0.08 + sin(a * 6.5 - uTime * 0.25) * 0.03;
    float band = smoothstep(0.16 + w, 0.24 + w, y) * exp(-max(0.0, y - (0.24 + w)) * 5.2);
    vec3 aurCol = mix(vec3(0.20, 0.92, 0.78), vec3(0.58, 0.44, 0.98), clamp((y - 0.16) * 3.5, 0.0, 1.0));
    col += aurCol * band * uAurora * 0.65;
  }

  gl_FragColor = vec4(col, 1.0);
}`;

// Composite 3-12 part building constructor tailored to Urban, Coastal, and Surreal themes
function buildStructure(b, mats, windowMeshes, clockHands, lighthouseBeams) {
  const [x0, z0, x1, z1, h, kind] = b;
  const w = x1 - x0;
  const d = z1 - z0;
  const cx = (x0 + x1) * 0.5;
  const cz = (z0 + z1) * 0.5;
  const gy = groundHeightAt(cx, cz);

  const g = new THREE.Group();
  g.position.set(cx, gy, cz);

  if (kind === 'lighthouse') {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.4, 2.2, 16), mats.stone);
    base.position.y = 1.1;
    const lower = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 3.5, 6.2, 16), mats.whiteWall);
    lower.position.y = 5.2;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.7, 4.4, 16), mats.crimson);
    band.position.y = 10.4;
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.3, 3.6, 16), mats.whiteWall);
    upper.position.y = 14.3;
    const deck = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.4, 0.5, 16), mats.darkIron);
    deck.position.y = 16.3;
    const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 2.1, 14), mats.warmWindow);
    lanternGlass.position.y = 17.6;
    const dome = new THREE.Mesh(new THREE.ConeGeometry(1.9, 1.8, 14), mats.crimson);
    dome.position.y = 19.5;

    // Rotating volumetric beam cone
    const beamPivot = new THREE.Group();
    beamPivot.position.y = 17.6;
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xffe8a4, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.ConeGeometry(7.5, 42, 12, 1, true).rotateZ(-Math.PI / 2).translate(21, 0, 0), beamMat);
    beamPivot.add(beam);
    lighthouseBeams.push({ pivot: beamPivot, mat: beamMat });

    g.add(base, lower, band, upper, deck, lanternGlass, dome, beamPivot);
    return g;
  }

  if (kind === 'clocktower') {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 3.2, d * 0.85), mats.stone);
    plinth.position.y = 1.6;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(w * 0.66, h - 5, d * 0.66), mats.creamWall);
    shaft.position.y = 3.2 + (h - 5) * 0.5;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(w * 0.78, 1.2, d * 0.78), mats.roofTile);
    crown.position.y = h - 1.6;
    const spire = new THREE.Mesh(new THREE.ConeGeometry(w * 0.32, 4.8, 4).rotateY(Math.PI / 4), mats.brass);
    spire.position.y = h + 1.4;
    // Glowing clock dial on front & back
    const dialGeo = new THREE.CylinderGeometry(2.1, 2.1, 0.24, 20).rotateX(Math.PI / 2);
    const dialFront = new THREE.Mesh(dialGeo, mats.warmWindow);
    dialFront.position.set(0, h - 4.2, d * 0.34);
    const dialBack = new THREE.Mesh(dialGeo, mats.warmWindow);
    dialBack.position.set(0, h - 4.2, -d * 0.34);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.5, 0.35), mats.darkIron);
    hand.position.set(0, h - 4.2, d * 0.36);
    clockHands.push(hand);
    g.add(plinth, shaft, crown, spire, dialFront, dialBack, hand);
    return g;
  }

  if (kind === 'monolith' || kind === 'astral_canopy') {
    if (kind === 'monolith') {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 3.4, 1.0, 6), mats.astralDeck);
      base.position.y = 0.5;
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 2.2, h, 6), mats.astralCrystal);
      spire.position.y = h * 0.5 + 0.5;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.12, 8, 24), mats.cyanGlow);
      halo.position.y = h * 0.75;
      g.add(base, spire, halo);
      return g;
    }
    const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.8, d), mats.astralDeck);
    deck.position.y = 0.4;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 0.6, d + 1.2), mats.darkIron);
    roof.position.y = h;
    const strip = new THREE.Mesh(new THREE.BoxGeometry(w, 0.2, 0.35), mats.cyanGlow);
    strip.position.set(0, h - 0.4, d * 0.45);
    g.add(deck, roof, strip);
    for (const sx of [-w * 0.4, 0, w * 0.4]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, h, 8), mats.chrome);
      col.position.set(sx, h * 0.5, 0);
      g.add(col);
    }
    return g;
  }

  // Standard urban / coastal / station composite architecture (6-10 distinct parts)
  const wallMap = {
    shophouse_coral: mats.coralWall,
    shophouse_cream: mats.creamWall,
    shophouse_teal: mats.tealWall,
    shophouse_ochre: mats.ochreWall,
    shophouse_mint: mats.mintWall,
    cafe: mats.woodWall,
    seaside_cafe: mats.whiteWall,
    cottage_blue: mats.coastalBlue,
    cottage_white: mats.whiteWall,
    boathouse: mats.woodWall,
    keeper_house: mats.stone,
    salt_barn: mats.weatheredWood,
    driftwood_shrine: mats.weatheredWood,
    station_hall: mats.ochreWall,
    signal_tower: mats.crimson,
    depot: mats.stone,
    market_hall: mats.crimson,
    arcade_hall: mats.tealWall,
    stall_row: mats.coralWall,
    shrine_hall: mats.crimson,
    pavilion: mats.woodWall,
    park_kiosk: mats.mintWall,
    greenhouse: mats.glassWall,
  };
  const wallMat = wallMap[kind] || mats.creamWall;

  // 1. Primary hull & plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, 0.55, d + 0.3), mats.stone);
  plinth.position.y = 0.275;
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  body.position.y = h * 0.5;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(plinth, body);

  // 2. Roof silhouette (pitched coastal/shrine/station vs parapet urban shophouse)
  const isPitched = kind.startsWith('cottage') || kind === 'boathouse' || kind === 'keeper_house' ||
    kind === 'salt_barn' || kind === 'station_hall' || kind === 'pavilion' || kind === 'shrine_hall' || kind === 'driftwood_shrine';
  if (isPitched) {
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(w, d) * 0.74, 2.4, 4).rotateY(Math.PI / 4),
      kind === 'shrine_hall' || kind === 'market_hall' ? mats.crimson : (kind.startsWith('cottage') ? mats.coastalBlue : mats.roofTile),
    );
    roof.scale.set(w / Math.max(w, d), 1, d / Math.max(w, d));
    roof.position.y = h + 1.2;
    g.add(roof);
  } else {
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.55, 0.48, d + 0.55), mats.stone);
    cornice.position.y = h + 0.24;
    const acBox = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.1), mats.chrome);
    acBox.position.set(w * 0.24, h + 0.9, -d * 0.2);
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 1.4, 10), mats.coastalBlue);
    tank.position.set(-w * 0.26, h + 1.1, d * 0.16);
    g.add(cornice, acBox, tank);
  }

  // 3. Striped street awning & storefront fascia (gives unmistakable Thai/Asian shophouse vibe!)
  const awningMat = (kind === 'cafe' || kind === 'seaside_cafe' || kind === 'arcade_hall') ? mats.awningTeal : mats.awningRed;
  const awning = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.22, 1.8), awningMat);
  awning.position.set(0, 2.85, d * 0.5 + 0.8);
  awning.rotation.x = 0.24;
  g.add(awning);

  // 4. Illuminated window panes (toggle emissive intensity with Day/Night cycle)
  const cols = Math.max(2, Math.floor(w / 3.4));
  const floors = Math.max(1, Math.min(3, Math.floor((h - 1.5) / 2.6)));
  for (let fl = 0; fl < floors; fl++) {
    const wy = fl === 0 ? 1.55 : 2.2 + fl * 2.45;
    for (let ci = 0; ci < cols; ci++) {
      const wx = -w * 0.34 + (cols === 1 ? 0 : (ci / (cols - 1)) * w * 0.68);
      const win = new THREE.Mesh(new THREE.BoxGeometry(1.35, fl === 0 ? 1.85 : 1.25, 0.18), mats.warmWindow);
      win.position.set(wx, wy, d * 0.5 + 0.04);
      g.add(win);
      windowMeshes.push(win);
    }
  }

  // 5. Accent neon / painted vertical sign board on urban/market buildings
  if (kind.startsWith('shophouse') || kind === 'cafe' || kind === 'arcade_hall' || kind === 'market_hall') {
    const signMat = kind === 'arcade_hall' ? mats.cyanGlow : (kind === 'market_hall' ? mats.neonRed : mats.amberSign);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.2, 0.95), signMat);
    sign.position.set(w * 0.5 + 0.45, Math.min(h - 1.2, 4.5), d * 0.32);
    g.add(sign);
  }

  return g;
}

// Composite 8-part Vintage Sleeper Train Car parked at Klong Rail Station
function buildVintageTrain(mats) {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(15.5, 3.1, 3.2), mats.tealWall);
  hull.position.y = 2.3;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.52, 3.28), mats.amberSign);
  stripe.position.y = 1.9;
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(1.58, 1.58, 15.6, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), mats.stone);
  roof.scale.set(1, 0.42, 1);
  roof.position.y = 3.85;
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.55, 2.9), mats.darkIron);
  chassis.position.y = 0.72;
  g.add(hull, stripe, roof, chassis);

  for (let i = -5.4; i <= 5.4; i += 2.7) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.1, 3.3), mats.warmWindow);
    win.position.set(i, 2.7, 0);
    g.add(win);
  }
  for (const bx of [-5.2, 5.2]) {
    const bogie = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.7, 2.4), mats.darkIron);
    bogie.position.set(bx, 0.38, 0);
    g.add(bogie);
  }
  return g;
}

// Composite 5-part Coastal Fishing Boat bobbing in Aow Lom Harbor
function buildFishingBoat(mats) {
  const g = new THREE.Group();
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.9, 6.2), mats.whiteWall);
  hull.position.y = 0.35;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.25, 6.3), mats.coastalBlue);
  trim.position.y = 0.78;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.35, 2.1), mats.creamWall);
  cabin.position.set(0, 1.35, -0.6);
  const cabRoof = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.2, 2.4), mats.crimson);
  cabRoof.position.set(0, 2.1, -0.6);
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 2.6, 6), mats.woodWall);
  mast.position.set(0, 2.2, 1.4);
  g.add(hull, trim, cabin, cabRoof, mast);
  return g;
}

// Composite 5-part Stylized NPC Townsperson (matching pixel-art proportions & warm palette)
function buildNpcMesh(npc) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: npc.color, roughness: 0.72, metalness: 0.05 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf0be9c, roughness: 0.65 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e2028, roughness: 0.8 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x2c323c, roughness: 0.82 });

  const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.62, 10), pantsMat);
  legs.position.y = 0.31;
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.68, 10), bodyMat);
  torso.position.y = 0.94;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), skinMat);
  head.position.y = 1.5;
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.275, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.56), hairMat);
  hair.position.y = 1.54;
  const marker = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16, 0),
    new THREE.MeshBasicMaterial({ color: 0xffe082 }),
  );
  marker.position.y = 2.15;

  g.add(legs, torso, head, hair, marker);
  return { group: g, marker };
}

export function buildOverworldScene(scene, renderer, isSoftwareGl) {
  const group = new THREE.Group();
  scene.add(group);

  const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // ---- Sky Dome & Dynamic Lighting Rig -------------------------------------------------
  const skyUniforms = {
    uZenith: { value: new THREE.Color(0x2a66b8) },
    uHorizon: { value: new THREE.Color(0xcde2f2) },
    uGround: { value: new THREE.Color(0x6e8496) },
    uSunDir: { value: new THREE.Vector3(0.4, 0.6, -0.5).normalize() },
    uSunColor: { value: new THREE.Color(0xfff1cc) },
    uStars: { value: 0 },
    uAurora: { value: 0 },
    uTime: { value: 0 },
  };
  const skyMesh = new THREE.Mesh(
    new THREE.SphereGeometry(750, 24, 16),
    new THREE.ShaderMaterial({
      uniforms: skyUniforms,
      vertexShader: SKY_VERT,
      fragmentShader: SKY_FRAG,
      side: THREE.BackSide,
      depthWrite: false,
    }),
  );
  scene.add(skyMesh);

  const hemi = new THREE.HemisphereLight(0xdcecff, 0x6c6556, 1.05);
  scene.add(hemi);

  const sunLight = new THREE.DirectionalLight(0xfff2d6, 2.2);
  sunLight.position.set(42, 68, 34);
  if (!isSoftwareGl) {
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 190;
    const d = 56;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
  }
  scene.add(sunLight);
  scene.add(sunLight.target);

  scene.fog = new THREE.FogExp2(0xc8deee, 0.0046);

  // ---- Shared Procedural Textures & Calibrated PBR Materials ---------------------------
  const grainTex = makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#f5f2eb';
    ctx.fillRect(0, 0, s, s);
    const r = seededRng(17);
    for (let i = 0; i < 650; i++) {
      const v = 218 + Math.floor(r() * 34);
      ctx.fillStyle = `rgb(${v},${v - 2},${v - 5})`;
      ctx.fillRect(r() * s, r() * s, 3, 3);
    }
    ctx.strokeStyle = 'rgba(130,122,110,0.16)';
    ctx.lineWidth = 2;
    for (let y = 0; y < s; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke(); }
  }, { anisotropy: maxAniso });
  grainTex.repeat.set(44, 44);

  const roadTex = makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#474c54';
    ctx.fillRect(0, 0, s, s);
    const r = seededRng(42);
    for (let i = 0; i < 360; i++) {
      const v = 64 + Math.floor(r() * 26);
      ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
      ctx.fillRect(r() * s, r() * s, 2, 2);
    }
    ctx.fillStyle = '#e8d89c';
    ctx.fillRect(s * 0.48, 8, 5, 42);
    ctx.fillRect(s * 0.48, 72, 5, 42);
  }, { anisotropy: maxAniso });
  roadTex.repeat.set(1, 24);

  const woodPlankTex = makeCanvasTex(128, (ctx, s) => {
    ctx.fillStyle = '#b48a60';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 16) {
      ctx.fillStyle = y % 32 === 0 ? '#a87d54' : '#be956c';
      ctx.fillRect(0, y, s, 14);
      ctx.fillStyle = '#6e4e32';
      ctx.fillRect(0, y + 14, s, 2);
    }
  }, { anisotropy: maxAniso });
  woodPlankTex.repeat.set(2, 18);

  const awningRedTex = makeCanvasTex(64, (ctx, s) => {
    for (let x = 0; x < s; x += 16) {
      ctx.fillStyle = (x / 16) % 2 === 0 ? '#c9453c' : '#f4ead8';
      ctx.fillRect(x, 0, 16, s);
    }
  }, { anisotropy: maxAniso });
  awningRedTex.repeat.set(3, 1);

  const awningTealTex = makeCanvasTex(64, (ctx, s) => {
    for (let x = 0; x < s; x += 16) {
      ctx.fillStyle = (x / 16) % 2 === 0 ? '#327b86' : '#f4ead8';
      ctx.fillRect(x, 0, 16, s);
    }
  }, { anisotropy: maxAniso });
  awningTealTex.repeat.set(3, 1);

  const mats = {
    coralWall: new THREE.MeshStandardMaterial({ color: 0xe39b86, roughness: 0.84, metalness: 0.04 }),
    creamWall: new THREE.MeshStandardMaterial({ color: 0xefe3ce, roughness: 0.86, metalness: 0.03 }),
    tealWall: new THREE.MeshStandardMaterial({ color: 0x5c969c, roughness: 0.8, metalness: 0.06 }),
    ochreWall: new THREE.MeshStandardMaterial({ color: 0xd9a864, roughness: 0.84, metalness: 0.04 }),
    mintWall: new THREE.MeshStandardMaterial({ color: 0x9fc2a8, roughness: 0.84, metalness: 0.04 }),
    whiteWall: new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.82, metalness: 0.04 }),
    coastalBlue: new THREE.MeshStandardMaterial({ color: 0x3b7fa8, roughness: 0.72, metalness: 0.08 }),
    crimson: new THREE.MeshStandardMaterial({ color: 0xb83834, roughness: 0.7, metalness: 0.08 }),
    woodWall: new THREE.MeshStandardMaterial({ color: 0x9c6e46, roughness: 0.88, metalness: 0.02 }),
    weatheredWood: new THREE.MeshStandardMaterial({ color: 0x8e8476, roughness: 0.92, metalness: 0.02 }),
    stone: new THREE.MeshStandardMaterial({ color: 0x8b8a88, roughness: 0.9, metalness: 0.05 }),
    roofTile: new THREE.MeshStandardMaterial({ color: 0x9c4c38, roughness: 0.76, metalness: 0.05 }),
    darkIron: new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.45, metalness: 0.24 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xc2ccd4, roughness: 0.28, metalness: 0.24 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xd4a852, roughness: 0.34, metalness: 0.24 }),
    glassWall: new THREE.MeshStandardMaterial({ color: 0xaad8e6, roughness: 0.18, metalness: 0.15, transparent: true, opacity: 0.72 }),
    awningRed: new THREE.MeshStandardMaterial({ map: awningRedTex, color: 0xffffff, roughness: 0.85 }),
    awningTeal: new THREE.MeshStandardMaterial({ map: awningTealTex, color: 0xffffff, roughness: 0.85 }),
    warmWindow: new THREE.MeshStandardMaterial({ color: 0x3c4b5c, emissive: 0xffd28a, emissiveIntensity: 0.15, roughness: 0.22, metalness: 0.18 }),
    amberSign: new THREE.MeshStandardMaterial({ color: 0xffb85c, emissive: 0xff9838, emissiveIntensity: 0.55, roughness: 0.35 }),
    neonRed: new THREE.MeshStandardMaterial({ color: 0xff5a52, emissive: 0xff3b30, emissiveIntensity: 0.75, roughness: 0.3 }),
    cyanGlow: new THREE.MeshStandardMaterial({ color: 0x7ef2f0, emissive: 0x48d8e8, emissiveIntensity: 0.85, roughness: 0.2 }),
    astralDeck: new THREE.MeshStandardMaterial({ color: 0x262d48, roughness: 0.38, metalness: 0.22 }),
    astralCrystal: new THREE.MeshStandardMaterial({ color: 0x94a8f8, emissive: 0x4858b8, emissiveIntensity: 0.35, roughness: 0.18, metalness: 0.22 }),
  };

  // ---- Displaced Multi-Biome Terrain Mesh (vertex-colored per district!) ---------------
  const segs = 96;
  const terrainGeo = new THREE.PlaneGeometry(WORLD_HALF * 2.25, WORLD_HALF * 2.25, segs, segs).rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position;
  const colArr = new Float32Array(posAttr.count * 3);
  const cTmp = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = groundHeightAt(x, z);
    posAttr.setY(i, y);

    // Smooth district biome blending
    if (z > 102 && x < -66) cTmp.setHex(0xdce6ec); // Salt Flats pale crystal ground
    else if (z > 88 && x > 68) cTmp.setHex(0x6c8c5e); // Pine Ridge hillside grass
    else if (z > 98) cTmp.setHex(0xe2cca4); // Aow Lom Harbor warm beach sand
    else if (z < -72 && Math.abs(x) < 68) cTmp.setHex(0x6da666); // Civic Park lush lawn
    else if (z < -72 && x > 68) cTmp.setHex(0x3a4364); // Astral Terminus twilight stone
    else if (z < -72 && x < -68) cTmp.setHex(0xc9b49a); // Sky Terrace sunlit terracotta/concrete
    else cTmp.setHex(0xc4b9a6); // Urban warm sandstone sidewalk base

    colArr[i * 3] = cTmp.r;
    colArr[i * 3 + 1] = cTmp.g;
    colArr[i * 3 + 2] = cTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    map: grainTex,
    vertexColors: true,
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.02,
  });
  const terrain = new THREE.Mesh(terrainGeo, terrainMat);
  terrain.receiveShadow = true;
  group.add(terrain);

  // ---- Roads, Crosswalks & Coastal Cedar Boardwalk (disjoint Y + polygonOffset) --------
  const roadMat = new THREE.MeshStandardMaterial({
    map: roadTex, color: 0xffffff, roughness: 0.88, metalness: 0.04,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const roadCrossMat = new THREE.MeshStandardMaterial({
    color: 0x4b515a, roughness: 0.88, metalness: 0.04,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  // Main North-South Avenue (Civic Park -> Soi Phloen -> Aow Lom Harbor)
  const nsRoad = new THREE.Mesh(new THREE.PlaneGeometry(10.5, 224).rotateX(-Math.PI / 2), roadMat);
  nsRoad.position.set(0, 1.25, -8);
  nsRoad.receiveShadow = true;
  // Main East-West Avenue (Night Market -> Soi Phloen -> Klong Rail Station)
  const ewRoad = new THREE.Mesh(new THREE.PlaneGeometry(264, 10.5).rotateX(-Math.PI / 2), roadCrossMat);
  ewRoad.position.set(0, 1.24, -8);
  ewRoad.receiveShadow = true;
  group.add(nsRoad, ewRoad);

  // Zebra crosswalk at Soi Phloen Square (iconic urban focal cue right at spawn!)
  const stripeMat = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.82, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  for (let i = -3.6; i <= 3.6; i += 1.45) {
    const st = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 2.8).rotateX(-Math.PI / 2), stripeMat);
    st.position.set(i, 1.27, -1.5);
    group.add(st);
  }

  // Aow Lom Cedar Pier extending out over the turquoise ocean
  const pierMat = new THREE.MeshStandardMaterial({ map: woodPlankTex, color: 0xffffff, roughness: 0.84, metalness: 0.03 });
  const pier = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.55, 38), pierMat);
  pier.position.set(0, 0.72, 134);
  pier.receiveShadow = true;
  group.add(pier);
  for (let pz = 118; pz <= 150; pz += 6) {
    for (const px of [-4.6, 4.6]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 2.2, 8), mats.woodWall);
      post.position.set(px, 0.3, pz);
      group.add(post);
    }
  }

  // ---- Ocean, Civic Park Lotus Pond & Astral Mirror Water ------------------------------
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2686a4,
    roughness: 0.2,
    metalness: 0.22,
    transparent: true,
    opacity: 0.84,
  });
  const ocean = new THREE.Mesh(new THREE.PlaneGeometry(980, 520).rotateX(-Math.PI / 2), waterMat);
  ocean.position.set(0, 0.0, 360);
  group.add(ocean);

  // Shallow mirror sheet across Mirror Salt Flats (rises/falls with tide!)
  const saltWaterMat = new THREE.MeshStandardMaterial({
    color: 0x8cc2dc, roughness: 0.12, metalness: 0.24, transparent: true, opacity: 0.58,
  });
  const saltPool = new THREE.Mesh(new THREE.CircleGeometry(46, 28).rotateX(-Math.PI / 2), saltWaterMat);
  saltPool.position.set(-124, 0.28, 124);
  group.add(saltPool);

  // Civic Park Lotus Pond
  const pond = new THREE.Mesh(new THREE.CircleGeometry(15, 24).rotateX(-Math.PI / 2), waterMat);
  pond.position.set(4, 0.96, -128);
  group.add(pond);

  // Astral Terminus Reflection Pool
  const astralWater = new THREE.Mesh(
    new THREE.CircleGeometry(44, 28).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0x1d2d5c, emissive: 0x16244e, emissiveIntensity: 0.4, roughness: 0.12, metalness: 0.24 }),
  );
  astralWater.position.set(124, 1.32, -122);
  group.add(astralWater);

  // ---- Composite Buildings + Iconic District Centerpieces ------------------------------
  const windowMeshes = [];
  const clockHands = [];
  const lighthouseBeams = [];
  for (const b of BUILDINGS) {
    group.add(buildStructure(b, mats, windowMeshes, clockHands, lighthouseBeams));
  }

  // Vintage Sleeper Train Car at Klong Station
  const train = buildVintageTrain(mats);
  train.position.set(138, groundHeightAt(138, 4), 4);
  group.add(train);

  // Steel tracks running East from Klong Station
  const railMat = mats.darkIron;
  for (const rz of [2.9, 5.1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(58, 0.16, 0.18), railMat);
    rail.position.set(136, groundHeightAt(136, rz) + 0.08, rz);
    group.add(rail);
  }

  // Bobbing Fishing Boats in Aow Lom Harbor
  const boats = [];
  for (const [bx, bz, ry] of [[-24, 138, 0.3], [-14, 146, -0.2], [22, 142, 0.5], [34, 138, -0.4]]) {
    const bMesh = buildFishingBoat(mats);
    bMesh.position.set(bx, 0.0, bz);
    bMesh.rotation.y = ry;
    group.add(bMesh);
    boats.push({ mesh: bMesh, phase: bx * 0.2 });
  }

  // Soi Sang Night Market Red Lantern Garland Arch (tall focal landmark!)
  const archGroup = new THREE.Group();
  archGroup.position.set(-94, groundHeightAt(-94, -8), -8);
  for (const az of [-5.8, 5.8]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 7.6, 8), mats.crimson);
    pole.position.set(0, 3.8, az);
    archGroup.add(pole);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 13.2), mats.crimson);
  beam.position.set(0, 7.4, 0);
  archGroup.add(beam);
  for (let lz = -4.5; lz <= 4.5; lz += 1.5) {
    const lant = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), mats.neonRed);
    lant.position.set(0, 6.45, lz);
    archGroup.add(lant);
  }
  group.add(archGroup);

  // ---- Instanced Trees & Streetlamps (Zero draw-call bloat!) ---------------------------
  const rTree = seededRng(2026);
  const treePositions = [];
  // Civic Park Banyan & Jacaranda trees
  for (let i = 0; i < 42; i++) {
    const ang = rTree() * Math.PI * 2;
    const rad = 18 + rTree() * 44;
    const x = Math.cos(ang) * rad;
    const z = -122 + Math.sin(ang) * rad;
    if (Math.abs(x) < 7) continue;
    treePositions.push({ x, z, style: i % 3 === 0 ? 'jacaranda' : 'banyan', scale: 0.85 + rTree() * 0.4 });
  }
  // Pine Ridge & Lighthouse Cape coastal pines
  for (let i = 0; i < 48; i++) {
    const x = 78 + rTree() * 88;
    const z = 82 + rTree() * 64;
    if (Math.hypot(x - 139, z - 129) < 12) continue;
    treePositions.push({ x, z, style: 'pine', scale: 0.9 + rTree() * 0.45 });
  }
  // Soi Phloen & roadside shade trees + natural perimeter groves
  for (let i = 0; i < 55; i++) {
    const a = (i / 55) * Math.PI * 2;
    const x = Math.cos(a) * 195 + (rTree() - 0.5) * 16;
    const z = Math.sin(a) * 195 + (rTree() - 0.5) * 16;
    if (z > 130) continue; // keep southern ocean horizon open!
    treePositions.push({ x, z, style: 'banyan', scale: 1.0 + rTree() * 0.5 });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.46, 3.4, 7).translate(0, 1.7, 0);
  const crownGeo = new THREE.IcosahedronGeometry(2.1, 1).translate(0, 4.2, 0);
  const pineGeo = new THREE.ConeGeometry(1.7, 5.4, 7).translate(0, 4.4, 0);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, mats.woodWall, treePositions.length);
  const crownInst = new THREE.InstancedMesh(crownGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 }), treePositions.length);
  const pineInst = new THREE.InstancedMesh(pineGeo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.84 }), treePositions.length);

  const m4 = new THREE.Matrix4();
  const q0 = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  const pos = new THREE.Vector3();
  const tc = new THREE.Color();

  treePositions.forEach((tp, i) => {
    const ty = groundHeightAt(tp.x, tp.z);
    pos.set(tp.x, ty, tp.z);
    sc.setScalar(tp.scale);
    m4.compose(pos, q0, sc);
    trunkInst.setMatrixAt(i, m4);

    if (tp.style === 'pine') {
      pineInst.setMatrixAt(i, m4);
      tc.setHex(0x366d52).offsetHSL(0, 0, (rTree() - 0.5) * 0.08);
      pineInst.setColorAt(i, tc);
      m4.makeScale(0, 0, 0);
      crownInst.setMatrixAt(i, m4);
    } else {
      crownInst.setMatrixAt(i, m4);
      tc.setHex(tp.style === 'jacaranda' ? 0x9b72c8 : 0x4f8e56).offsetHSL(0, 0, (rTree() - 0.5) * 0.08);
      crownInst.setColorAt(i, tc);
      m4.makeScale(0, 0, 0);
      pineInst.setMatrixAt(i, m4);
    }
  });
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  pineInst.computeBoundingSphere();
  group.add(trunkInst, crownInst, pineInst);

  // Streetlamps along avenues & districts (bulbs light up automatically at dusk!)
  const lampCoords = [
    [-7, -28], [7, -28], [-7, 10], [7, 10], [-7, 46], [7, 46], [-7, 86], [7, 86],
    [-46, -15], [-46, -1], [-86, -15], [-86, -1], [46, -15], [46, -1], [86, -15], [86, -1],
    [-122, -16], [-122, 8], [116, -12], [132, -12], [-8, -110], [8, -110],
    [-6, 118], [6, 118], [-118, -116], [118, -118],
  ];
  const lampBulbMat = new THREE.MeshStandardMaterial({ color: 0xfff3d1, emissive: 0xffcc70, emissiveIntensity: 0.25, roughness: 0.2 });
  const poleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.14, 5.2, 6).translate(0, 2.6, 0), mats.darkIron, lampCoords.length);
  const bulbInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 8, 8).translate(0, 5.25, 0), lampBulbMat, lampCoords.length);
  lampCoords.forEach(([lx, lz], i) => {
    m4.makeTranslation(lx, groundHeightAt(lx, lz), lz);
    poleInst.setMatrixAt(i, m4);
    bulbInst.setMatrixAt(i, m4);
  });
  poleInst.computeBoundingSphere();
  bulbInst.computeBoundingSphere();
  group.add(poleInst, bulbInst);

  // ---- Interactive World Props: Passages, Tools, Keepsakes, NPCs, Benches, Stops, Notes --
  // 1. 2.5D Passage Portal Arches (both 'from' and 'to' entrances!)
  const portalBeacons = [];
  for (const p of PASSAGES) {
    for (const end of [p.from, p.to]) {
      const pg = new THREE.Group();
      const gy = groundHeightAt(end.x, end.z);
      pg.position.set(end.x, gy, end.z);
      const pillarL = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.6, 0.45), mats.darkIron);
      pillarL.position.set(-1.3, 1.8, 0);
      const pillarR = new THREE.Mesh(new THREE.BoxGeometry(0.45, 3.6, 0.45), mats.darkIron);
      pillarR.position.set(1.3, 1.8, 0);
      const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.45, 0.65), mats.amberSign);
      lintel.position.set(0, 3.65, 0);
      const glow = new THREE.Mesh(
        new THREE.PlaneGeometry(2.1, 3.1),
        new THREE.MeshBasicMaterial({
          color: p.theme === 'astral' ? 0x7ef2f0 : 0xffca68,
          transparent: true, opacity: 0.42, side: THREE.DoubleSide,
        }),
      );
      glow.position.set(0, 1.7, 0);
      pg.add(pillarL, pillarR, lintel, glow);
      group.add(pg);
      portalBeacons.push(glow);
    }
  }

  // 2. Tool Pickups
  const toolMeshes = new Map();
  for (const t of TOOLS) {
    if (!t.pickup) continue;
    const tg = new THREE.Group();
    tg.position.set(t.pickup.x, groundHeightAt(t.pickup.x, t.pickup.z), t.pickup.z);
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 1.1), mats.woodWall);
    crate.position.y = 0.35;
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.46, 0),
      new THREE.MeshStandardMaterial({ color: 0xffe484, emissive: 0xffa838, emissiveIntensity: 0.8, roughness: 0.2 }),
    );
    orb.position.y = 1.45;
    tg.add(crate, orb);
    group.add(tg);
    toolMeshes.set(t.id, { group: tg, orb });
  }

  // 3. 60 Overworld Keepsakes
  const ksGeo = new THREE.OctahedronGeometry(0.36, 0);
  const ksNormMat = new THREE.MeshStandardMaterial({ color: 0xffd670, emissive: 0xf09c38, emissiveIntensity: 0.55, roughness: 0.25 });
  const ksEchoMat = new THREE.MeshStandardMaterial({ color: 0x72f8ec, emissive: 0x38d8e8, emissiveIntensity: 0.95, roughness: 0.18 });
  const ksTideMat = new THREE.MeshStandardMaterial({ color: 0xa2e0ff, emissive: 0x4ca8e8, emissiveIntensity: 0.65, roughness: 0.2 });
  const keepsakeMeshes = new Map();
  for (const ks of OVERWORLD_KEEPSAKES) {
    const mat = ks.echoOnly ? ksEchoMat : (ks.lowTideOnly ? ksTideMat : ksNormMat);
    const m = new THREE.Mesh(ksGeo, mat);
    const baseY = groundHeightAt(ks.x, ks.z) + 1.05;
    m.position.set(ks.x, baseY, ks.z);
    group.add(m);
    keepsakeMeshes.set(ks.id, { mesh: m, baseY, def: ks });
  }

  // 4. 12 NPCs
  const npcRigs = NPCS.map((npc) => {
    const rig = buildNpcMesh(npc);
    rig.group.position.set(npc.x, groundHeightAt(npc.x, npc.z), npc.z);
    group.add(rig.group);
    return { ...rig, def: npc };
  });

  // 5. 9 Rest Benches & 9 Transit Bus Stops & 24 Cassette Field Notes
  for (const b of BENCHES) {
    const bg = new THREE.Group();
    bg.position.set(b.x, groundHeightAt(b.x, b.z), b.z);
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.65), mats.woodWall);
    seat.position.y = 0.52;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.45, 0.12), mats.woodWall);
    back.position.set(0, 0.85, -0.28);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.55), mats.darkIron);
    legL.position.set(-0.82, 0.26, 0);
    const legR = legL.clone();
    legR.position.x = 0.82;
    bg.add(seat, back, legL, legR);
    group.add(bg);
  }

  for (const st of TRANSIT_STOPS) {
    const sg = new THREE.Group();
    sg.position.set(st.x, groundHeightAt(st.x, st.z), st.z);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.9, 8), mats.chrome);
    post.position.set(-1.3, 1.45, 0.45);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.65, 0.14), mats.coastalBlue);
    sign.position.set(-1.3, 2.75, 0.45);
    // Grounded 4-part bus shelter canopy (2 sturdy back posts + glass back wall + roof + bench)
    const backL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.75, 0.16), mats.darkIron);
    backL.position.set(-0.9, 1.38, -0.75);
    const backR = backL.clone();
    backR.position.set(1.25, 1.38, -0.75);
    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.1, 0.08), mats.glassWall);
    backGlass.position.set(0.18, 1.45, -0.75);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.16, 1.55), mats.darkIron);
    roof.position.set(0.18, 2.76, -0.15);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.45), mats.woodWall);
    bench.position.set(0.18, 0.55, -0.45);
    sg.add(post, sign, backL, backR, backGlass, roof, bench);
    group.add(sg);
  }

  // Urban Thai/Asian street planters & overhead powerline cables across Soi Phloen
  const planterCoords = [[-9.5, 2], [9.5, 2], [-9.5, -16], [9.5, -16], [-9.5, -34], [9.5, -34], [-9.5, 20], [9.5, 20]];
  for (const [px, pz] of planterCoords) {
    const pg = new THREE.Group();
    pg.position.set(px, groundHeightAt(px, pz), pz);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.36, 0.62, 8), mats.roofTile);
    pot.position.y = 0.31;
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58, 0), new THREE.MeshStandardMaterial({ color: 0x4f9458, roughness: 0.85 }));
    bush.position.y = 0.88;
    pg.add(pot, bush);
    group.add(pg);
  }
  const wireMat = new THREE.LineBasicMaterial({ color: 0x242a34, transparent: true, opacity: 0.55 });
  for (const wz of [-28, -10, 10]) {
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const f = i / 12;
      const wx = -7 + f * 14;
      const sag = Math.sin(f * Math.PI) * 0.65;
      pts.push(new THREE.Vector3(wx, 6.2 - sag, wz));
    }
    group.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
  }

  const noteMeshes = new Map();
  const noteGeo = new THREE.BoxGeometry(0.54, 0.34, 0.16);
  const noteMat = new THREE.MeshStandardMaterial({ color: 0xf8efe0, emissive: 0x8cc8ff, emissiveIntensity: 0.45, roughness: 0.35 });
  for (const fn of FIELD_NOTES) {
    const m = new THREE.Mesh(noteGeo, noteMat);
    const baseY = groundHeightAt(fn.x, fn.z) + 0.95;
    m.position.set(fn.x, baseY, fn.z);
    group.add(m);
    noteMeshes.set(fn.id, { mesh: m, baseY });
  }

  // ---- Drifting Ambient Sky Lanterns & Fireflies (Instanced zero-GC) -------------------
  const lanternCount = 36;
  const skyLanternInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.26, 0.18, 0.52, 6),
    new THREE.MeshBasicMaterial({ color: 0xffc66e }),
    lanternCount,
  );
  const lanternSeeds = Array.from({ length: lanternCount }, (_, i) => {
    const aroundSky = i % 2 === 0;
    return {
      x: (aroundSky ? -120 : -122) + (rTree() - 0.5) * 70,
      z: (aroundSky ? -122 : -8) + (rTree() - 0.5) * 70,
      y0: 5 + rTree() * 14,
      sp: 0.4 + rTree() * 0.5,
      ph: rTree() * 10,
    };
  });
  group.add(skyLanternInst);

  // ---- Dynamic Sky, Fog, Tide, and Prop Update -----------------------------------------
  const cZenDay = new THREE.Color(0x2f7ae0);
  const cHorDay = new THREE.Color(0xd8eefc);
  const cZenGold = new THREE.Color(0x463d78);
  const cHorGold = new THREE.Color(0xf6a66c);
  const cZenNight = new THREE.Color(0x091124);
  const cHorNight = new THREE.Color(0x1b2b4e);
  const cSunDay = new THREE.Color(0xfff6dc);
  const cSunGold = new THREE.Color(0xff9c54);
  const cSunNight = new THREE.Color(0x7ca2d8);
  const cTmpA = new THREE.Color();
  const cTmpB = new THREE.Color();

  return {
    group,
    skyMesh,
    sunLight,
    hemi,
    setVisible(v) { group.visible = v; },
    update(t, dt, player, save, clock, inPassage, passageTheme) {
      skyUniforms.uTime.value = t;
      skyMesh.position.set(player.x, 0, player.z);

      // Compute sky/lighting palette from 24h clock + district surrealism
      const d = clock.daylight;
      const goldenWeight = clock.isGolden ? 1 : (clock.period === 'Dawn' || clock.period === 'Dusk' ? 0.65 : 0);

      if (inPassage && passageTheme === 'subway') {
        cTmpA.setHex(0x111820); cTmpB.setHex(0x1c2630);
        skyUniforms.uStars.value = 0; skyUniforms.uAurora.value = 0;
      } else if (inPassage && passageTheme === 'sea_cave') {
        cTmpA.setHex(0x0b1f2c); cTmpB.setHex(0x173c4d);
        skyUniforms.uStars.value = 0; skyUniforms.uAurora.value = 0;
      } else if (inPassage && passageTheme === 'astral') {
        cTmpA.setHex(0x070c22); cTmpB.setHex(0x1c2b5c);
        skyUniforms.uStars.value = 1.0; skyUniforms.uAurora.value = 1.1;
      } else {
        cTmpA.copy(cZenNight).lerp(cZenDay, d);
        cTmpB.copy(cHorNight).lerp(cHorDay, d);
        if (goldenWeight > 0) {
          cTmpA.lerp(cZenGold, goldenWeight * 0.72);
          cTmpB.lerp(cHorGold, goldenWeight * 0.85);
        }
        const nearAstral = inPassage ? 0 : Math.max(0, 1 - Math.hypot(player.x - 124, player.z + 122) / 86);
        const nightStars = Math.max(0, (0.32 - d) / 0.32);
        skyUniforms.uStars.value = Math.min(1, nightStars + nearAstral * 0.85);
        skyUniforms.uAurora.value = Math.min(1.2, nearAstral * 1.15 + (clock.isNight ? 0.22 : 0));
      }

      // Echo Lens tints the fog slightly cooler/monochrome-inspired
      if (!inPassage && save.lensActive) {
        cTmpB.lerp(new THREE.Color(0x52747a), 0.35);
      }

      skyUniforms.uZenith.value.copy(cTmpA);
      skyUniforms.uHorizon.value.copy(cTmpB);
      skyUniforms.uGround.value.copy(cTmpB).multiplyScalar(0.55);
      scene.fog.color.copy(cTmpB);
      scene.fog.density = inPassage ? 0.0028 : (0.0038 + (1 - d) * 0.0014);

      const sunY = Math.max(0.12, clock.sunElev * 0.85 + 0.15);
      skyUniforms.uSunDir.value.set(Math.cos(clock.hours * 0.26), sunY, -0.55).normalize();
      skyUniforms.uSunColor.value.copy(cSunNight).lerp(goldenWeight > 0.3 ? cSunGold : cSunDay, Math.max(0.25, d));

      // Directional key light follows player smoothly so shadow frustum stays crisp
      sunLight.position.set(player.x + 36, player.y + 58, player.z + 28);
      sunLight.target.position.set(player.x, player.y, player.z);
      sunLight.color.copy(skyUniforms.uSunColor.value);
      sunLight.intensity = inPassage ? 1.85 : (0.75 + d * 1.65);
      hemi.intensity = inPassage ? 1.05 : (0.58 + d * 0.58);

      if (inPassage) return;

      // Animate windows, streetlamps, tide level, boats, lighthouse beam, sky lanterns, collectibles
      mats.warmWindow.emissiveIntensity = 0.12 + clock.lampStrength * 0.95;
      lampBulbMat.emissiveIntensity = 0.18 + clock.lampStrength * 1.5;

      ocean.position.y = clock.tideY + Math.sin(t * 1.1) * 0.06;
      saltPool.position.y = 0.28 + clock.tideY * 0.55;

      for (const b of boats) {
        b.mesh.position.y = ocean.position.y + Math.sin(t * 1.7 + b.phase) * 0.11;
        b.mesh.rotation.z = Math.sin(t * 1.3 + b.phase) * 0.045;
      }
      for (const lb of lighthouseBeams) {
        lb.pivot.rotation.y = t * 1.05;
        lb.mat.opacity = 0.08 + clock.lampStrength * 0.28;
      }
      for (const hand of clockHands) {
        hand.rotation.z = -(clock.hours / 12) * Math.PI * 2;
      }
      for (const g of portalBeacons) {
        g.material.opacity = 0.34 + Math.sin(t * 3.0) * 0.12;
      }

      // Update Tools, Keepsakes, Notes, NPC markers
      for (const [id, obj] of toolMeshes) {
        const owned = save.tools.includes(id);
        obj.group.visible = !owned;
        if (!owned) {
          obj.orb.rotation.y = t * 2.1;
          obj.orb.position.y = 1.45 + Math.sin(t * 2.8) * 0.16;
        }
      }
      for (const [id, obj] of keepsakeMeshes) {
        const taken = save.keepsakes.includes(id);
        const hiddenEcho = obj.def.echoOnly && !save.lensActive;
        const hiddenTide = obj.def.lowTideOnly && !clock.isLowTide;
        obj.mesh.visible = !taken && !hiddenEcho && !hiddenTide;
        if (obj.mesh.visible) {
          obj.mesh.rotation.y = t * 1.8;
          obj.mesh.position.y = obj.baseY + Math.sin(t * 2.6 + obj.def.x) * 0.18;
        }
      }
      for (const [id, obj] of noteMeshes) {
        const read = save.notes.includes(id);
        obj.mesh.visible = !read;
        if (!read) {
          obj.mesh.rotation.y = t * 1.4;
          obj.mesh.position.y = obj.baseY + Math.sin(t * 2.2) * 0.12;
        }
      }
      for (const npc of npcRigs) {
        npc.marker.rotation.y = t * 2.4;
        npc.marker.position.y = 2.18 + Math.sin(t * 3.0 + npc.def.x) * 0.1;
      }

      // Drifting sky lanterns
      for (let i = 0; i < lanternCount; i++) {
        const s = lanternSeeds[i];
        const y = s.y0 + ((t * s.sp + s.ph) % 18);
        m4.makeTranslation(s.x + Math.sin(t * 0.7 + s.ph) * 1.4, y, s.z);
        skyLanternInst.setMatrixAt(i, m4);
      }
      skyLanternInst.instanceMatrix.needsUpdate = true;
    },
  };
}
