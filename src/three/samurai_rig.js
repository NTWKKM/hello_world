// Articulated Full-3D Cel-Shaded Anime Hero Rig (Zelda Champion x Honkai: Star Rail Trailblazer),
// with Deployable Astral Paraglider, Starlight Master Blade, Layered Cyan-Gold Slash & Burst VFX,
// 3 Distinct Voidranger / Ruin Construct Enemy Rigs, and Luminous Starlight Spirit Fox Guides.
// 100% procedural composite meshes, zero external assets.

import * as THREE from 'three';
import { createToonGradientMap } from './materials.js';

function makeGliderWingTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  // Deep Astral Cerulean canopy with champagne-gold starlight crest
  const grad = g.createLinearGradient(0, 0, 256, 128);
  grad.addColorStop(0, '#1e6ec7');
  grad.addColorStop(0.5, '#35a9e0');
  grad.addColorStop(1, '#1e6ec7');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 128);

  // Crisp gold border trim
  g.strokeStyle = '#f5d47a';
  g.lineWidth = 8;
  g.strokeRect(6, 6, 244, 116);

  // Subtle geometric wing ribs
  g.strokeStyle = 'rgba(255,250,230,0.28)';
  g.lineWidth = 2;
  for (let x = 32; x < 256; x += 32) {
    g.beginPath();
    g.moveTo(x, 8);
    g.lineTo(x, 120);
    g.stroke();
  }

  // Central Zelda-Wing x HSR 4-point Astral Star emblem
  g.fillStyle = '#fff5cc';
  g.beginPath();
  g.moveTo(128, 22);
  g.lineTo(142, 54);
  g.lineTo(176, 64);
  g.lineTo(142, 74);
  g.lineTo(128, 106);
  g.lineTo(114, 74);
  g.lineTo(80, 64);
  g.lineTo(114, 54);
  g.closePath();
  g.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeCoatTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#1b2b4a';
  g.fillRect(0, 0, 128, 128);
  // Subtle HSR champagne-gold vertical pinstripe & hem band
  g.fillStyle = 'rgba(244, 210, 122, 0.16)';
  for (let x = 8; x < 128; x += 16) {
    g.fillRect(x, 0, 2, 128);
  }
  g.fillStyle = '#f0cc72';
  g.fillRect(0, 112, 128, 6);
  g.fillStyle = '#5ce6f2';
  g.fillRect(0, 104, 128, 3);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createSamuraiRig(isSoftwareGl) {
  const disposables = { geos: [], mats: [], texs: [] };
  const tG = (g) => { disposables.geos.push(g); return g; };
  const tM = (m) => { disposables.mats.push(m); return m; };
  const tT = (t) => { disposables.texs.push(t); return t; };

  const toonGrad = tT(createToonGradientMap());
  const coatTex = tT(makeCoatTexture());
  const gliderTex = tT(makeGliderWingTexture());

  const mat = {
    // BotW Champion Cerulean Tunic
    tunic: tM(new THREE.MeshToonMaterial({ color: 0x268cd6, gradientMap: toonGrad })),
    // HSR Trailblazer Deep Astral Navy Coat
    coat: tM(new THREE.MeshToonMaterial({ map: coatTex, color: 0xffffff, gradientMap: toonGrad, side: THREE.DoubleSide })),
    // Crisp Starlight White inner shirt & scarf trim
    ivory: tM(new THREE.MeshToonMaterial({ color: 0xf7f5ee, gradientMap: toonGrad })),
    // Dark slate trousers & boots
    trousers: tM(new THREE.MeshToonMaterial({ color: 0x1c2233, gradientMap: toonGrad })),
    boots: tM(new THREE.MeshToonMaterial({ color: 0x4f3a2e, gradientMap: toonGrad })),
    // Stylized anime silver-gold hair (Trailblazer x Link hybrid!)
    hair: tM(new THREE.MeshToonMaterial({ color: 0xe6dec8, gradientMap: toonGrad })),
    hairShade: tM(new THREE.MeshToonMaterial({ color: 0xc9bfa4, gradientMap: toonGrad })),
    // Warm anime skin tone
    skin: tM(new THREE.MeshToonMaterial({ color: 0xf6d3bc, gradientMap: toonGrad })),
    // Gleaming Champagne-Gold metallic trim (HSR + Zonai signature)
    gold: tM(new THREE.MeshStandardMaterial({ color: 0xf5d47a, emissive: 0x5c4212, emissiveIntensity: 0.25, roughness: 0.22, metalness: 0.88 })),
    // Glowing Starlight Master Blade energy core
    bladeCore: tM(new THREE.MeshStandardMaterial({ color: 0xaef9ff, emissive: 0x45e2ff, emissiveIntensity: 1.5, roughness: 0.12, metalness: 0.35 })),
    bladeGuard: tM(new THREE.MeshStandardMaterial({ color: 0x254b8a, emissive: 0x12264d, emissiveIntensity: 0.25, roughness: 0.26, metalness: 0.72 })),
    // Cerulean-Gold flowing cape/scarf
    scarf: tM(new THREE.MeshToonMaterial({ color: 0x38b6eb, gradientMap: toonGrad, side: THREE.DoubleSide })),
    // Paraglider canopy
    gliderWing: tM(new THREE.MeshToonMaterial({ map: gliderTex, color: 0xffffff, gradientMap: toonGrad, side: THREE.DoubleSide })),
    // Multi-layer Starlight Slash Arc VFX (Cyan + Gold)
    slashArcOuter: tM(new THREE.MeshBasicMaterial({
      color: 0x62f2ff,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })),
    slashArcInner: tM(new THREE.MeshBasicMaterial({
      color: 0xffe89e,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })),
    // Parry Starlight Shield Ring
    parryRing: tM(new THREE.MeshBasicMaterial({
      color: 0x7ef5ff,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })),
    // Astral Burst Layered Celestial Shockwave Materials (Gold + Cyan)
    burstRing: tM(new THREE.MeshBasicMaterial({
      color: 0xffdf80,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })),
    burstCyan: tM(new THREE.MeshBasicMaterial({
      color: 0x5ef2ff,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })),
  };

  const castShadow = !isSoftwareGl;
  const addM = (parent, geo, m, pos, rot, sc) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = !isSoftwareGl;
    if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
    if (sc) mesh.scale.set(sc[0], sc[1], sc[2]);
    parent.add(mesh);
    return mesh;
  };

  const root = new THREE.Group();
  const yawGroup = new THREE.Group();
  root.add(yawGroup);

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 0.96, 0);
  yawGroup.add(pelvis);

  // 1. Waist Belt, Gold Buckle & HSR Asymmetric Coat Hip Skirts
  addM(pelvis, tG(new THREE.CylinderGeometry(0.20, 0.23, 0.24, 10)), mat.trousers, [0, -0.02, 0]);
  addM(pelvis, tG(new THREE.CylinderGeometry(0.215, 0.22, 0.09, 12)), mat.boots, [0, 0.11, 0]);
  addM(pelvis, tG(new THREE.BoxGeometry(0.10, 0.09, 0.06)), mat.gold, [0, 0.11, 0.21]);
  // Luminous cyan Zonai / Astral hip pouch gem
  addM(pelvis, tG(new THREE.OctahedronGeometry(0.055, 0)), mat.bladeCore, [-0.21, 0.07, 0.08]);

  // 2. Torso (Champion Cerulean Tunic + HSR Trailblazer Open Jacket & Gold Shoulder Pauldron)
  const torso = new THREE.Group();
  torso.position.set(0, 0.16, 0);
  pelvis.add(torso);

  // Inner cerulean tunic + crisp ivory collar
  addM(torso, tG(new THREE.CylinderGeometry(0.23, 0.19, 0.56, 12)), mat.tunic, [0, 0.28, 0], null, [1.06, 1.0, 0.84]);
  addM(torso, tG(new THREE.CylinderGeometry(0.14, 0.17, 0.14, 10)), mat.ivory, [0, 0.54, 0.02]);
  // HSR Trailblazer navy-gold lapel jacket sides
  addM(torso, tG(new THREE.BoxGeometry(0.14, 0.54, 0.34)), mat.coat, [0.16, 0.28, -0.01]);
  addM(torso, tG(new THREE.BoxGeometry(0.14, 0.54, 0.34)), mat.coat, [-0.16, 0.28, -0.01]);
  // Gold Astral shoulder crest + diagonal chest sash
  addM(torso, tG(new THREE.BoxGeometry(0.56, 0.09, 0.32)), mat.coat, [0, 0.52, -0.01]);
  addM(torso, tG(new THREE.BoxGeometry(0.22, 0.06, 0.34)), mat.gold, [0.22, 0.56, -0.01], [0, 0, -0.14]);
  addM(torso, tG(new THREE.BoxGeometry(0.06, 0.52, 0.05)), mat.gold, [0.02, 0.30, 0.18], [0, 0, -0.45]);
  // Glowing cyan Star-Diamond chest brooch
  addM(torso, tG(new THREE.OctahedronGeometry(0.065, 0)), mat.bladeCore, [0, 0.44, 0.21]);

  // 3. 6-Segment Tapered Wind-Reactive HSR Coat-Tail + Asymmetric Cerulean Scarf Ribbon
  const capeSegments = [];
  let capeParent = torso;
  const segLen = 0.18;
  const coatTailGeo = tG(new THREE.BoxGeometry(0.14, 0.026, segLen + 0.02));
  const scarfGeo = tG(new THREE.BoxGeometry(0.11, 0.022, segLen + 0.02));
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Group();
    if (i === 0) g.position.set(0, 0.46, -0.17);
    else g.position.set(0, 0, -segLen);
    capeParent.add(g);
    const taper = 1.0 - i * 0.06;
    // Sleek split navy coat-tails with champagne-gold tips
    const tailMat = i === 5 ? mat.gold : mat.coat;
    addM(g, coatTailGeo, tailMat, [-0.11 - i * 0.012, 0, -segLen * 0.5], null, [taper, 1, 1]);
    addM(g, coatTailGeo, tailMat, [0.11 + i * 0.012, 0, -segLen * 0.5], null, [taper, 1, 1]);
    // Flowing BotW cerulean-cyan scarf fluttering down the center-left
    if (i < 5) {
      addM(g, scarfGeo, mat.scarf, [-0.02 + Math.sin(i * 0.6) * 0.02, 0.025, -segLen * 0.5], null, [0.95 - i * 0.1, 1, 1]);
    }
    capeSegments.push(g);
    capeParent = g;
  }

  // 4. Stylized Anime Head & Multi-Lock Swept Silver-Gold Hair (Link x Trailblazer!)
  const head = new THREE.Group();
  head.position.set(0, 0.62, 0.01);
  torso.add(head);

  // Face & neck
  addM(head, tG(new THREE.CylinderGeometry(0.065, 0.075, 0.12, 8)), mat.skin, [0, 0.03, 0]);
  addM(head, tG(new THREE.SphereGeometry(0.16, 14, 12)), mat.skin, [0, 0.17, 0]);
  // Crown hair cap
  addM(head, tG(new THREE.SphereGeometry(0.178, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62)), mat.hair, [0, 0.19, -0.015]);
  // Layered spiky anime hair tufts (distinctive silhouette from behind and side!)
  const spikeGeo = tG(new THREE.ConeGeometry(0.072, 0.28, 6));
  addM(head, spikeGeo, mat.hair, [0, 0.26, -0.16], [-0.95, 0, 0]);
  addM(head, spikeGeo, mat.hair, [-0.11, 0.22, -0.13], [-0.72, 0.25, 0.35]);
  addM(head, spikeGeo, mat.hair, [0.11, 0.22, -0.13], [-0.72, -0.25, -0.35]);
  addM(head, spikeGeo, mat.hairShade, [-0.15, 0.16, -0.02], [-0.2, 0, 0.52], [0.85, 0.85, 0.85]);
  addM(head, spikeGeo, mat.hairShade, [0.15, 0.16, -0.02], [-0.2, 0, -0.52], [0.85, 0.85, 0.85]);
  // Side swept bangs & ponytail tail
  addM(head, spikeGeo, mat.hair, [-0.07, 0.22, 0.14], [0.65, 0.2, 0.22], [0.75, 0.72, 0.75]);
  addM(head, spikeGeo, mat.hair, [0.08, 0.21, 0.13], [0.68, -0.2, -0.22], [0.75, 0.68, 0.75]);
  // Flowing back ponytail (Zelda BotW / HSR signature!)
  const ponytail = new THREE.Group();
  ponytail.position.set(0, 0.14, -0.17);
  head.add(ponytail);
  addM(ponytail, tG(new THREE.TorusGeometry(0.042, 0.012, 6, 10)), mat.gold, [0, 0, 0]);
  addM(ponytail, tG(new THREE.ConeGeometry(0.068, 0.38, 7)), mat.hair, [0, -0.16, -0.08], [-0.42, 0, 0]);
  // Golden Starlight Hair Circlet Accent
  addM(head, tG(new THREE.TorusGeometry(0.162, 0.014, 6, 16)), mat.gold, [0, 0.23, 0], [Math.PI * 0.48, 0, 0]);

  // 5. Starlight Master Sword Builder (used both sheathed on back & drawn in right hand!)
  function buildStarlightSword() {
    const sw = new THREE.Group();
    // Hilt & pommel gem
    addM(sw, tG(new THREE.CylinderGeometry(0.022, 0.024, 0.24, 8)), mat.bladeGuard, [0, -0.06, 0]);
    addM(sw, tG(new THREE.OctahedronGeometry(0.036, 0)), mat.gold, [0, -0.20, 0]);
    // Winged Zelda Master Sword x HSR Astral crossguard
    addM(sw, tG(new THREE.BoxGeometry(0.28, 0.055, 0.055)), mat.gold, [0, 0.08, 0]);
    addM(sw, tG(new THREE.ConeGeometry(0.055, 0.14, 4)), mat.bladeGuard, [-0.15, 0.12, 0], [0, 0, 0.55]);
    addM(sw, tG(new THREE.ConeGeometry(0.055, 0.14, 4)), mat.bladeGuard, [0.15, 0.12, 0], [0, 0, -0.55]);
    addM(sw, tG(new THREE.OctahedronGeometry(0.042, 0)), mat.bladeCore, [0, 0.09, 0.025]);
    // Luminous Starlight Blade
    addM(sw, tG(new THREE.BoxGeometry(0.065, 1.02, 0.022)), mat.bladeCore, [0, 0.60, 0]);
    addM(sw, tG(new THREE.ConeGeometry(0.046, 0.22, 4)), mat.bladeCore, [0, 1.22, 0], [0, Math.PI / 4, 0]);
    return sw;
  }

  // Sheathed Sword diagonally across the back (iconic Zelda BotW hero read!)
  const backSword = buildStarlightSword();
  backSword.position.set(0.08, 0.30, -0.23);
  backSword.rotation.set(0.08, 0, -0.58);
  backSword.scale.setScalar(0.88);
  torso.add(backSword);

  // 6. Articulated Arms + Drawn Starlight Master Blade
  const upperArmGeo = tG(new THREE.CylinderGeometry(0.070, 0.060, 0.34, 8));
  const forearmGeo = tG(new THREE.CylinderGeometry(0.058, 0.048, 0.32, 8));

  function makeArm(sign) {
    const sh = new THREE.Group();
    sh.position.set(sign * 0.28, 0.48, 0);
    torso.add(sh);
    addM(sh, upperArmGeo, mat.coat, [0, -0.15, 0]);
    const el = new THREE.Group();
    el.position.set(0, -0.32, 0);
    sh.add(el);
    addM(el, forearmGeo, mat.tunic, [0, -0.15, 0]);
    addM(el, tG(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 8)), mat.gold, [0, -0.26, 0]);
    addM(el, tG(new THREE.SphereGeometry(0.052, 8, 6)), mat.skin, [0, -0.32, 0]);
    return { shoulder: sh, elbow: el };
  }

  const leftArm = makeArm(1);
  const rightArm = makeArm(-1);

  const drawnSword = buildStarlightSword();
  drawnSword.position.set(0, -0.32, 0.02);
  drawnSword.rotation.set(Math.PI * 0.46, 0, 0);
  drawnSword.visible = false;
  rightArm.elbow.add(drawnSword);

  // 7. Deployable Zelda BotW/TotK Astral Paraglider (mounted above hero shoulders!)
  const paraglider = new THREE.Group();
  paraglider.position.set(0, 2.28, -0.08);
  yawGroup.add(paraglider);
  // Central golden grip handle & twin V-struts
  addM(paraglider, tG(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 8)), mat.gold, [0, -0.35, 0.14], [0, 0, Math.PI / 2]);
  addM(paraglider, tG(new THREE.CylinderGeometry(0.02, 0.02, 0.56, 6)), mat.gold, [-0.28, -0.10, 0.06], [0.22, 0, 0.36]);
  addM(paraglider, tG(new THREE.CylinderGeometry(0.02, 0.02, 0.56, 6)), mat.gold, [0.28, -0.10, 0.06], [0.22, 0, -0.36]);
  // Swept twin-panel cerulean-gold canopy wings
  const leftWing = addM(paraglider, tG(new THREE.BoxGeometry(1.18, 0.04, 0.86)), mat.gliderWing, [-0.56, 0.12, -0.05], [-0.08, 0.12, 0.14]);
  const rightWing = addM(paraglider, tG(new THREE.BoxGeometry(1.18, 0.04, 0.86)), mat.gliderWing, [0.56, 0.12, -0.05], [-0.08, -0.12, -0.14]);
  // Glowing cyan Astral energy wingtip rails
  addM(leftWing, tG(new THREE.BoxGeometry(1.22, 0.03, 0.05)), mat.bladeCore, [0, 0.02, -0.42]);
  addM(rightWing, tG(new THREE.BoxGeometry(1.22, 0.03, 0.05)), mat.bladeCore, [0, 0.02, -0.42]);
  paraglider.visible = false;
  paraglider.scale.setScalar(0.01);

  // 8. Layered Cyan-Gold Starlight Slash Arcs, Parry Shield & Astral Burst Ring
  const slashOuterGeo = tG(new THREE.RingGeometry(0.95, 2.55, 22, 1, -Math.PI * 0.44, Math.PI * 0.92));
  slashOuterGeo.rotateX(-Math.PI / 2);
  const slashOuter = new THREE.Mesh(slashOuterGeo, mat.slashArcOuter);
  slashOuter.position.set(0, 1.24, 0.42);
  slashOuter.visible = false;
  yawGroup.add(slashOuter);

  const slashInnerGeo = tG(new THREE.RingGeometry(1.32, 2.15, 22, 1, -Math.PI * 0.38, Math.PI * 0.82));
  slashInnerGeo.rotateX(-Math.PI / 2);
  const slashInner = new THREE.Mesh(slashInnerGeo, mat.slashArcInner);
  slashInner.position.set(0, 1.26, 0.42);
  slashInner.visible = false;
  yawGroup.add(slashInner);

  const parryGeo = tG(new THREE.RingGeometry(0.55, 0.72, 6));
  const parryShield = new THREE.Mesh(parryGeo, mat.parryRing);
  parryShield.position.set(0, 1.28, 0.72);
  parryShield.visible = false;
  yawGroup.add(parryShield);

  // Layered Honkai: Star Rail Astral Burst Sigil Group (Gold Outer Ring + Cyan Star + Rising Light Pillars)
  const burstGroup = new THREE.Group();
  burstGroup.position.set(0, 0.34, 0);
  burstGroup.visible = false;
  yawGroup.add(burstGroup);

  const burstOuterGeo = tG(new THREE.RingGeometry(1.18, 1.38, 36));
  burstOuterGeo.rotateX(-Math.PI / 2);
  burstGroup.add(new THREE.Mesh(burstOuterGeo, mat.burstRing));

  const burstInnerGeo = tG(new THREE.RingGeometry(0.68, 0.84, 8));
  burstInnerGeo.rotateX(-Math.PI / 2);
  const burstInner = new THREE.Mesh(burstInnerGeo, mat.burstCyan);
  burstInner.position.y = 0.06;
  burstGroup.add(burstInner);

  const burstPillarGeo = tG(new THREE.CylinderGeometry(0.06, 0.18, 3.6, 6, 1, true));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const pil = new THREE.Mesh(burstPillarGeo, i % 2 === 0 ? mat.burstCyan : mat.burstRing);
    pil.position.set(Math.cos(a) * 1.15, 1.7, Math.sin(a) * 1.15);
    burstGroup.add(pil);
  }

  // 9. Articulated Legs (Sleek Adventurer Trousers & Gold-Trimmed Leather Boots)
  const thighGeo = tG(new THREE.CylinderGeometry(0.105, 0.09, 0.44, 8));
  const shinGeo = tG(new THREE.CylinderGeometry(0.078, 0.062, 0.44, 8));
  const footGeo = tG(new THREE.BoxGeometry(0.12, 0.07, 0.24));

  function makeLeg(sign) {
    const hip = new THREE.Group();
    hip.position.set(sign * 0.125, -0.06, 0);
    pelvis.add(hip);
    addM(hip, thighGeo, mat.trousers, [0, -0.22, 0]);
    const knee = new THREE.Group();
    knee.position.set(0, -0.44, 0);
    hip.add(knee);
    addM(knee, shinGeo, mat.boots, [0, -0.22, 0]);
    addM(knee, tG(new THREE.CylinderGeometry(0.084, 0.082, 0.05, 8)), mat.gold, [0, -0.04, 0]);
    addM(knee, footGeo, mat.boots, [0, -0.43, 0.04]);
    return { hip, knee };
  }
  const leftLeg = makeLeg(1);
  const rightLeg = makeLeg(-1);

  let gliderScale = 0.01;

  function update(player, world, dt, time) {
    root.position.set(player.x, player.y, player.z);
    yawGroup.rotation.y = player.yaw;
    yawGroup.scale.set(player.squashX, player.squashY, player.squashX);

    const speed = Math.hypot(player.vx, player.vz);
    const runBlend = Math.min(1, speed / 7.5);
    const sprintBlend = Math.max(0, Math.min(1, (speed - 7.5) / 4.5));
    const ph = player.stridePhase;
    const sinL = Math.sin(ph);
    const sinR = Math.sin(ph + Math.PI);

    // Legs stride or airy dangle while paragliding
    if (player.gliding) {
      leftLeg.hip.rotation.x = 0.28 + Math.sin(time * 3.4) * 0.08;
      rightLeg.hip.rotation.x = 0.16 + Math.cos(time * 3.4) * 0.08;
      leftLeg.knee.rotation.x = 0.42;
      rightLeg.knee.rotation.x = 0.32;
    } else {
      const strideAmp = (0.54 + sprintBlend * 0.36) * runBlend;
      leftLeg.hip.rotation.x = -sinL * strideAmp;
      rightLeg.hip.rotation.x = -sinR * strideAmp;
      leftLeg.knee.rotation.x = Math.max(0, -Math.cos(ph)) * 0.82 * runBlend + 0.06;
      rightLeg.knee.rotation.x = Math.max(0, -Math.cos(ph + Math.PI)) * 0.82 * runBlend + 0.06;
    }

    // Torso lean & bounce / dodge / bow / gliding
    let torsoPitch = 0.08 * runBlend + 0.16 * sprintBlend;
    let torsoTwist = sinL * 0.18 * runBlend;
    let hipY = 0.96 + Math.abs(sinL) * 0.06 * runBlend;

    if (player.gliding) {
      torsoPitch = 0.22;
      torsoTwist = 0;
      hipY = 0.94 + Math.sin(time * 3.2) * 0.04;
    } else if (player.dodgeTimer > 0) {
      const u = 1 - player.dodgeTimer / 0.30;
      torsoPitch = 0.72 + Math.sin(u * Math.PI) * 0.45;
      hipY = 0.68;
    } else if (player.bowTimer > 0) {
      const b = Math.sin(Math.min(1, player.bowTimer / 0.85) * Math.PI);
      torsoPitch = b * 0.45;
    }

    // Smooth Paraglider deployment scale
    const targetGlider = player.gliding ? 1.0 : 0.01;
    gliderScale += (targetGlider - gliderScale) * (1 - Math.exp(-16 * dt));
    paraglider.visible = gliderScale > 0.04;
    paraglider.scale.setScalar(gliderScale);
    if (paraglider.visible) {
      paraglider.rotation.z = Math.sin(time * 2.6) * 0.05;
      paraglider.rotation.x = 0.06 + Math.cos(time * 2.2) * 0.03;
    }

    // Sword drawn state
    const swordOut = !player.gliding && (player.swordDrawnTimer > 0 || player.attackPhase !== 'none' || player.parryTimer > 0);
    drawnSword.visible = swordOut;
    backSword.visible = !swordOut;

    // Arms, Paraglider grip & Starlight Blade animation
    if (player.gliding) {
      // Arms raised overhead gripping the Paraglider crossbar!
      leftArm.shoulder.rotation.set(-2.75, 0, -0.25);
      leftArm.elbow.rotation.x = -0.22;
      rightArm.shoulder.rotation.set(-2.75, 0, 0.25);
      rightArm.elbow.rotation.x = -0.22;
      slashOuter.visible = false;
      slashInner.visible = false;
    } else if (player.attackPhase !== 'none') {
      const combo = player.attackCombo;
      const sideSign = combo === 2 ? -1 : 1;
      if (player.attackPhase === 'windup') {
        torsoTwist = -0.58 * sideSign;
        rightArm.shoulder.rotation.set(-1.35, 0, -0.55 * sideSign);
        rightArm.elbow.rotation.x = -0.65;
        leftArm.shoulder.rotation.set(-0.85, 0, 0.35);
        leftArm.elbow.rotation.x = -0.8;
        slashOuter.visible = false;
        slashInner.visible = false;
      } else if (player.attackPhase === 'active') {
        const u = 1 - player.attackTimer / 0.14;
        torsoTwist = (-0.58 + u * 1.45) * sideSign;
        torsoPitch = 0.24;
        rightArm.shoulder.rotation.set(-0.65 - (1 - u) * 0.5, 0, (-0.75 + u * 1.65) * sideSign);
        rightArm.elbow.rotation.x = -0.25;
        leftArm.shoulder.rotation.set(-0.5, 0, 0.25);
        leftArm.elbow.rotation.x = -0.55;
        slashOuter.visible = true;
        slashInner.visible = true;
        const rotX = combo === 3 ? 0.38 : -0.14 * sideSign;
        const rotY = (-0.5 + u * 1.15) * sideSign;
        const rotZ = combo === 2 ? Math.PI : 0;
        slashOuter.rotation.set(rotX, rotY, rotZ);
        slashInner.rotation.set(rotX, rotY, rotZ);
        const alpha = Math.sin(u * Math.PI);
        mat.slashArcOuter.opacity = alpha * 0.92;
        mat.slashArcInner.opacity = alpha * 0.85;
      } else {
        torsoTwist = 0.55 * sideSign;
        rightArm.shoulder.rotation.set(-0.35, 0, 0.65 * sideSign);
        rightArm.elbow.rotation.x = -0.35;
        slashOuter.visible = false;
        slashInner.visible = false;
      }
    } else if (player.parryTimer > 0) {
      torsoTwist = -0.25;
      rightArm.shoulder.rotation.set(-1.25, 0, 0.38);
      rightArm.elbow.rotation.x = -0.85;
      leftArm.shoulder.rotation.set(-1.1, 0, -0.25);
      leftArm.elbow.rotation.x = -0.9;
      slashOuter.visible = false;
      slashInner.visible = false;
    } else {
      slashOuter.visible = false;
      slashInner.visible = false;
      const armAmp = (0.42 + sprintBlend * 0.32) * runBlend;
      leftArm.shoulder.rotation.set(sinL * armAmp, 0, 0.12);
      leftArm.elbow.rotation.x = -0.25 - 0.35 * runBlend;
      rightArm.shoulder.rotation.set(swordOut ? -0.35 + sinR * armAmp * 0.45 : sinR * armAmp, 0, -0.14);
      rightArm.elbow.rotation.x = swordOut ? -0.42 : -0.25 - 0.35 * runBlend;
    }

    // Parry Hex Shield VFX
    if (player.parryTimer > 0) {
      parryShield.visible = true;
      parryShield.rotation.z = time * 2.5;
      parryShield.scale.setScalar(0.92 + Math.sin(time * 24) * 0.08);
      mat.parryRing.opacity = Math.min(0.88, player.parryTimer * 3.8);
    } else {
      parryShield.visible = false;
    }

    // Honkai: Star Rail Astral Burst Celestial Shockwave VFX
    if (player.ultimateAnimTimer > 0) {
      const prog = 1 - player.ultimateAnimTimer / 0.72;
      burstGroup.visible = true;
      const sc = 0.9 + prog * 5.2;
      burstGroup.scale.set(sc, 1.0 + (1 - prog) * 0.8, sc);
      burstGroup.rotation.y = time * 3.8;
      burstInner.rotation.y = -time * 6.4;
      const fade = Math.max(0, Math.sin((1 - prog) * Math.PI * 0.5));
      mat.burstRing.opacity = fade * 0.88;
      mat.burstCyan.opacity = fade * 0.76;
    } else {
      burstGroup.visible = false;
    }

    pelvis.position.y = hipY;
    torso.rotation.set(torsoPitch, torsoTwist, 0);

    // Flowing anime ponytail & 6-segment Trailblazer cape flutter in wind!
    const windPower = (world.windGustTimer > 0 ? 1.25 : 0.42) + runBlend * 0.82 + sprintBlend * 0.48 + (player.gliding ? 1.15 : 0);
    ponytail.rotation.x = 0.25 + windPower * 0.28 + Math.sin(time * 5.2) * 0.12;
    const relWindYaw = Math.sin(world.windAngle - player.yaw) * (world.windGustTimer > 0 ? 0.14 : 0.05);
    for (let i = 0; i < capeSegments.length; i++) {
      const f = i / 5;
      const wave = Math.sin(time * (4.4 + windPower * 3.2) - i * 0.78);
      const basePitch = i === 0
        ? -1.30 + Math.min(0.68, windPower * 0.30)
        : 0.015 + Math.min(0.058, windPower * 0.024);
      capeSegments[i].rotation.set(
        basePitch + wave * (0.045 + windPower * 0.068) * (0.3 + f),
        relWindYaw * (0.25 + f * 0.45) + Math.cos(time * 2.8 - i * 0.55) * 0.03,
        0,
      );
    }

    // Brief emissive flash on damage or heal
    if (player.hitFlash > 0) {
      mat.tunic.emissive.setHex(0xff3b5c);
      mat.tunic.emissiveIntensity = 0.9;
    } else if (player.healGlowTimer > 0) {
      mat.tunic.emissive.setHex(0x64f5a8);
      mat.tunic.emissiveIntensity = player.healGlowTimer * 0.6;
    } else if (player.ultimateAnimTimer > 0) {
      mat.tunic.emissive.setHex(0xffe082);
      mat.tunic.emissiveIntensity = 0.85;
    } else {
      mat.tunic.emissive.setHex(0x000000);
      mat.tunic.emissiveIntensity = 0;
    }
  }

  function dispose() {
    for (const g of disposables.geos) g.dispose();
    for (const m of disposables.mats) m.dispose();
    for (const t of disposables.texs) t.dispose();
  }

  return { root, update, dispose };
}

// 3 Distinct Cel-Shaded Sci-Fantasy Enemy Archetype Rigs (Voidranger Striker, Ruin Lancer, Astral Ranger)
export function createEnemyRig(role, isSoftwareGl) {
  const disposables = { geos: [], mats: [], texs: [] };
  const tG = (g) => { disposables.geos.push(g); return g; };
  const tM = (m) => { disposables.mats.push(m); return m; };
  const tT = (t) => { disposables.texs.push(t); return t; };

  const toonGrad = tT(createToonGradientMap());

  const armorHex = role === 'spearman' ? 0xe8e2d5 : role === 'archer' ? 0x263559 : 0x231d38;
  const trimHex = role === 'spearman' ? 0xeab954 : role === 'archer' ? 0x62d9f2 : 0xb85cff;
  const energyHex = role === 'spearman' ? 0xff9b3d : role === 'archer' ? 0x5ce6ff : 0xd06bff;

  const armorMat = tM(new THREE.MeshToonMaterial({ color: armorHex, gradientMap: toonGrad }));
  const clothMat = tM(new THREE.MeshToonMaterial({ color: 0x161926, gradientMap: toonGrad }));
  const trimMat = tM(new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.28, metalness: 0.72 }));
  const energyMat = tM(new THREE.MeshStandardMaterial({ color: energyHex, emissive: energyHex, emissiveIntensity: 1.35, roughness: 0.16, metalness: 0.25 }));
  const glintMat = tM(new THREE.MeshBasicMaterial({
    color: role === 'spearman' ? 0xff6442 : 0xffe066,
    transparent: true,
    opacity: 0,
    toneMapped: false,
  }));

  const castShadow = !isSoftwareGl;
  const addM = (parent, geo, m, pos, rot, sc) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = !isSoftwareGl;
    if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
    if (sc) mesh.scale.set(sc[0], sc[1], sc[2]);
    parent.add(mesh);
    return mesh;
  };

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Legs
  const leftLeg = new THREE.Group();
  leftLeg.position.set(0.13, 0.86, 0);
  bodyPivot.add(leftLeg);
  addM(leftLeg, tG(new THREE.CylinderGeometry(0.095, 0.075, 0.82, 8)), clothMat, [0, -0.41, 0]);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(-0.13, 0.86, 0);
  bodyPivot.add(rightLeg);
  addM(rightLeg, tG(new THREE.CylinderGeometry(0.095, 0.075, 0.82, 8)), clothMat, [0, -0.41, 0]);

  // Sculpted Sci-Fantasy Torso + Glowing Energy Core
  const torso = new THREE.Group();
  torso.position.set(0, 0.88, 0);
  bodyPivot.add(torso);
  addM(torso, tG(new THREE.CylinderGeometry(0.28, 0.21, 0.64, 10)), armorMat, [0, 0.32, 0]);
  addM(torso, tG(new THREE.BoxGeometry(0.68, 0.13, 0.34)), trimMat, [0, 0.56, 0]);
  addM(torso, tG(new THREE.OctahedronGeometry(0.10, 0)), energyMat, [0, 0.36, 0.24]);

  // Distinct Headgear Silhouette per Archetype
  const head = new THREE.Group();
  head.position.set(0, 0.68, 0);
  torso.add(head);
  addM(head, tG(new THREE.SphereGeometry(0.155, 10, 8)), clothMat, [0, 0.14, 0]);
  addM(head, tG(new THREE.BoxGeometry(0.20, 0.05, 0.14)), energyMat, [0, 0.16, 0.11]);

  if (role === 'spearman') {
    // Zonai / Ruin Construct golden halo ring + horned crest
    addM(head, tG(new THREE.ConeGeometry(0.32, 0.26, 6)), armorMat, [0, 0.30, 0]);
    addM(head, tG(new THREE.TorusGeometry(0.28, 0.026, 6, 14)), trimMat, [0, 0.28, -0.14]);
  } else if (role === 'archer') {
    // Sleek Antimatter Ranger hood + twin floating shoulder wing-vanes
    addM(head, tG(new THREE.ConeGeometry(0.38, 0.22, 8)), armorMat, [0, 0.29, 0]);
    addM(torso, tG(new THREE.BoxGeometry(0.08, 0.48, 0.14)), energyMat, [0.36, 0.54, -0.18], [0, 0, -0.32]);
    addM(torso, tG(new THREE.BoxGeometry(0.08, 0.48, 0.14)), energyMat, [-0.36, 0.54, -0.18], [0, 0, 0.32]);
  } else {
    // Voidranger Striker twin-horned obsidian-violet helm
    addM(head, tG(new THREE.SphereGeometry(0.20, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62)), armorMat, [0, 0.19, 0]);
    addM(head, tG(new THREE.ConeGeometry(0.045, 0.28, 6)), trimMat, [-0.14, 0.34, 0.06], [0.2, 0, 0.45]);
    addM(head, tG(new THREE.ConeGeometry(0.045, 0.28, 6)), trimMat, [0.14, 0.34, 0.06], [0.2, 0, -0.45]);
  }

  // Weapon Arm + Luminous Sci-Fantasy Weapon
  const weaponArm = new THREE.Group();
  weaponArm.position.set(-0.30, 0.52, 0);
  torso.add(weaponArm);
  addM(weaponArm, tG(new THREE.CylinderGeometry(0.07, 0.055, 0.54, 8)), armorMat, [0, -0.25, 0]);

  const weaponPivot = new THREE.Group();
  weaponPivot.position.set(0, -0.50, 0.06);
  weaponArm.add(weaponPivot);

  if (role === 'spearman') {
    // Long Ruin Energy Lance
    addM(weaponPivot, tG(new THREE.CylinderGeometry(0.026, 0.026, 2.55, 8)), trimMat, [0, 0.6, 0.35], [Math.PI * 0.42, 0, 0]);
    addM(weaponPivot, tG(new THREE.ConeGeometry(0.075, 0.48, 6)), energyMat, [0, 0.96, 1.72], [Math.PI * 0.42, 0, 0]);
  } else if (role === 'archer') {
    // Luminous Astral Arc Bow
    addM(weaponPivot, tG(new THREE.TorusGeometry(0.56, 0.028, 6, 14, Math.PI * 1.15)), energyMat, [0, 0.18, 0.26], [0, Math.PI / 2, -Math.PI * 0.58]);
  } else {
    // Void Energy Saber
    addM(weaponPivot, tG(new THREE.BoxGeometry(0.036, 1.02, 0.05)), energyMat, [0, 0.45, 0.25], [Math.PI * 0.38, 0, 0]);
  }

  // Bright Attack Telegraph Diamond Star
  const glint = new THREE.Mesh(tG(new THREE.OctahedronGeometry(0.28, 0)), glintMat);
  glint.position.set(0, 1.78, 0.35);
  glint.visible = false;
  bodyPivot.add(glint);

  // Clean world-space HP bar above engaged enemy
  const hpBgMat = tM(new THREE.MeshBasicMaterial({ color: 0x10182b, side: THREE.DoubleSide }));
  const hpFillMat = tM(new THREE.MeshBasicMaterial({ color: 0xf05672, side: THREE.DoubleSide }));
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, 2.38, 0);
  const hpBg = new THREE.Mesh(tG(new THREE.PlaneGeometry(0.98, 0.10)), hpBgMat);
  const hpFill = new THREE.Mesh(tG(new THREE.PlaneGeometry(0.92, 0.068)), hpFillMat);
  hpFill.position.z = 0.005;
  hpBarGroup.add(hpBg, hpFill);
  hpBarGroup.visible = false;
  root.add(hpBarGroup);

  function update(enemy, camera, time) {
    root.position.set(enemy.x, enemy.y, enemy.z);

    if (enemy.state === 'ko') {
      const k = enemy.koProgress;
      root.visible = k < 0.98;
      bodyPivot.rotation.set(-k * Math.PI * 0.48, enemy.yaw, 0);
      bodyPivot.position.y = -k * 0.25;
      glint.visible = false;
      hpBarGroup.visible = false;
      return;
    }

    root.visible = true;
    bodyPivot.position.y = 0;
    bodyPivot.rotation.set(0, enemy.yaw, 0);

    const speed = Math.hypot(enemy.vx, enemy.vz);
    const walk = Math.min(1, speed / 4.5);
    leftLeg.rotation.x = -Math.sin(enemy.stridePhase) * 0.55 * walk;
    rightLeg.rotation.x = Math.sin(enemy.stridePhase) * 0.55 * walk;

    if (enemy.state === 'windup') {
      weaponArm.rotation.set(-1.95, 0, -0.35);
      torso.rotation.x = -0.14;
      glint.visible = true;
      const pulse = 0.8 + Math.sin(time * 28) * 0.35;
      glint.scale.setScalar(pulse);
      glint.rotation.y = time * 8;
      glintMat.opacity = 0.95;
    } else if (enemy.state === 'attack') {
      weaponArm.rotation.set(-0.35, 0, 0.42);
      torso.rotation.x = 0.28;
      glint.visible = false;
    } else if (enemy.state === 'stagger') {
      weaponArm.rotation.set(-0.6, 0, -0.6);
      torso.rotation.x = -0.32;
      glint.visible = false;
    } else {
      weaponArm.rotation.set(-0.45 + Math.sin(enemy.stridePhase) * 0.25 * walk, 0, -0.1);
      torso.rotation.x = 0.08 * walk;
      glint.visible = false;
    }

    if (enemy.hitFlash > 0) {
      armorMat.emissive.setHex(0xffffff);
      armorMat.emissiveIntensity = 1.4;
    } else {
      armorMat.emissive.setHex(0x000000);
      armorMat.emissiveIntensity = 0;
    }

    const showHp = enemy.hp < enemy.maxHp || enemy.state !== 'idle';
    hpBarGroup.visible = showHp;
    if (showHp) {
      hpBarGroup.lookAt(camera.position);
      const frac = Math.max(0.02, enemy.hp / enemy.maxHp);
      hpFill.scale.x = frac;
      hpFill.position.x = -(1 - frac) * 0.46;
    }
  }

  function dispose() {
    for (const g of disposables.geos) g.dispose();
    for (const m of disposables.mats) m.dispose();
    for (const t of disposables.texs) t.dispose();
  }

  return { root, update, dispose };
}

// Luminous Starlight Spirit Fox / Blupee-Seelie Guide Rig (Zelda Blupee x HSR Astral Spirit!)
export function createFoxRig(isSoftwareGl) {
  const disposables = { geos: [], mats: [], texs: [] };
  const tG = (g) => { disposables.geos.push(g); return g; };
  const tM = (m) => { disposables.mats.push(m); return m; };
  const tT = (t) => { disposables.texs.push(t); return t; };

  const toonGrad = tT(createToonGradientMap());
  const furMat = tM(new THREE.MeshToonMaterial({ color: 0x7ef2ff, emissive: 0x1fb8d4, emissiveIntensity: 0.45, gradientMap: toonGrad }));
  const creamMat = tM(new THREE.MeshToonMaterial({ color: 0xf7fbff, emissive: 0x8beeff, emissiveIntensity: 0.35, gradientMap: toonGrad }));
  const goldMat = tM(new THREE.MeshStandardMaterial({ color: 0xffe082, emissive: 0xffb840, emissiveIntensity: 0.8, roughness: 0.22, metalness: 0.75 }));

  const castShadow = !isSoftwareGl;
  const addM = (p, geo, m, pos, rot, sc) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.castShadow = castShadow;
    if (pos) mesh.position.set(pos[0], pos[1], pos[2]);
    if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
    if (sc) mesh.scale.set(sc[0], sc[1], sc[2]);
    p.add(mesh);
    return mesh;
  };

  const root = new THREE.Group();
  const body = new THREE.Group();
  body.position.y = 0.46;
  root.add(body);

  addM(body, tG(new THREE.CylinderGeometry(0.15, 0.14, 0.64, 10)), furMat, [0, 0, 0], [Math.PI / 2, 0, 0]);
  addM(body, tG(new THREE.SphereGeometry(0.15, 10, 8)), creamMat, [0, -0.02, 0.28], null, [0.9, 0.9, 0.8]);

  const head = new THREE.Group();
  head.position.set(0, 0.14, 0.36);
  body.add(head);
  addM(head, tG(new THREE.SphereGeometry(0.135, 10, 8)), furMat, [0, 0, 0]);
  addM(head, tG(new THREE.ConeGeometry(0.075, 0.22, 8)), creamMat, [0, -0.02, 0.16], [Math.PI / 2, 0, 0]);
  for (const sx of [-1, 1]) {
    addM(head, tG(new THREE.ConeGeometry(0.048, 0.18, 6)), furMat, [sx * 0.085, 0.14, -0.02], [0, 0, -sx * 0.18]);
    addM(head, tG(new THREE.ConeGeometry(0.028, 0.08, 6)), goldMat, [sx * 0.098, 0.21, -0.02], [0, 0, -sx * 0.18]);
  }

  const tail = new THREE.Group();
  tail.position.set(0, 0.02, -0.32);
  body.add(tail);
  addM(tail, tG(new THREE.ConeGeometry(0.12, 0.48, 8)), furMat, [0, 0.08, -0.20], [-Math.PI * 0.42, 0, 0]);
  addM(tail, tG(new THREE.SphereGeometry(0.105, 8, 6)), goldMat, [0, 0.16, -0.40]);

  // Orbiting Starlight Halo Ring above Spirit Guide
  const halo = addM(body, tG(new THREE.TorusGeometry(0.24, 0.018, 6, 16)), goldMat, [0, 0.54, 0.08], [Math.PI / 2, 0, 0]);

  const upperLegGeo = tG(new THREE.CylinderGeometry(0.038, 0.030, 0.22, 6));
  const lowerLegGeo = tG(new THREE.CylinderGeometry(0.028, 0.024, 0.21, 6));
  const pawGeo = tG(new THREE.SphereGeometry(0.032, 6, 5));
  const legs = [];
  // Order: FL (0), FR (1), BL (2), BR (3) -> diagonal trot pairs (0,3) and (1,2)
  const legSpecs = [
    { x: -0.09, z: 0.22, isFront: true, diagPhase: 0 },
    { x: 0.09, z: 0.22, isFront: true, diagPhase: Math.PI },
    { x: -0.09, z: -0.22, isFront: false, diagPhase: Math.PI },
    { x: 0.09, z: -0.22, isFront: false, diagPhase: 0 },
  ];
  for (const spec of legSpecs) {
    const hip = new THREE.Group();
    hip.position.set(spec.x, -0.02, spec.z);
    addM(hip, upperLegGeo, creamMat, [0, -0.10, 0]);
    const knee = new THREE.Group();
    knee.position.set(0, -0.20, 0);
    addM(knee, lowerLegGeo, creamMat, [0, -0.10, 0]);
    addM(knee, pawGeo, goldMat, [0, -0.20, 0.02], null, [0.9, 0.65, 1.15]);
    hip.add(knee);
    body.add(hip);
    legs.push({ hip, knee, isFront: spec.isFront, diagPhase: spec.diagPhase });
  }

  function update(fox, time) {
    root.position.set(fox.x, fox.y, fox.z);
    root.rotation.y = fox.yaw;
    const trotting = fox.state === 'guide';
    const trotPhase = fox.bobPhase * 2.2;
    const hop = trotting ? Math.abs(Math.sin(trotPhase)) * 0.10 : Math.sin(time * 2.4 + fox.bobPhase) * 0.022;
    body.position.y = 0.45 + hop;
    body.rotation.x = trotting ? Math.cos(trotPhase * 2) * 0.075 : Math.sin(time * 2.4 + fox.bobPhase) * 0.015;
    halo.rotation.z = time * 1.6;
    tail.rotation.y = Math.sin(time * (trotting ? 9.5 : 3.6) + fox.bobPhase) * (trotting ? 0.32 : 0.24);
    tail.rotation.x = trotting ? 0.14 + Math.sin(trotPhase * 2) * 0.10 : Math.sin(time * 2.1 + fox.bobPhase) * 0.06;
    head.rotation.x = fox.barkTimer > 0
      ? -0.32 + Math.sin(time * 18) * 0.06
      : (trotting ? -0.06 : Math.sin(time * 2.1 + fox.bobPhase) * 0.045);
    head.rotation.z = trotting ? 0 : Math.sin(time * 1.3 + fox.bobPhase) * 0.09;

    for (let i = 0; i < legs.length; i++) {
      const leg = legs[i];
      if (trotting) {
        const p = trotPhase + leg.diagPhase;
        const swing = Math.sin(p);
        const lift = Math.max(0, Math.cos(p));
        leg.hip.rotation.x = swing * 0.56 + (leg.isFront ? 0.06 : -0.08);
        leg.knee.rotation.x = leg.isFront ? -lift * 0.62 : lift * 0.58;
      } else {
        // Relaxed natural standing stance with slight anatomical joint bend
        leg.hip.rotation.x = leg.isFront ? 0.04 : -0.08;
        leg.knee.rotation.x = leg.isFront ? -0.06 : 0.14;
      }
    }
  }

  function dispose() {
    for (const g of disposables.geos) g.dispose();
    for (const m of disposables.mats) m.dispose();
    for (const t of disposables.texs) t.dispose();
  }

  return { root, update, dispose };
}
