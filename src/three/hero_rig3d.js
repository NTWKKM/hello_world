// Articulated Full-3D Stylized Ghibli Protagonist Rig for Three.js.
// Preserves the iconic Realmwalker look (midnight-navy tousled hair, round glasses,
// warm expressive face, crimson scarf with 6-segment flowing 3D tail, cream/crimson/sage
// striped tee, swinging canvas tote bag, slate trousers, and sneakers) with full 360-degree
// smooth turning, 2-bone articulated limbs, secondary spring physics, and real 3D shadows.

import * as THREE from 'three';

function makeStripedShirtTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d');

  // Warm cream cotton jersey base
  g.fillStyle = '#f3efe5';
  g.fillRect(0, 0, 256, 256);

  // Signature horizontal crimson & pine-sage coastal stripes
  const stripeBands = [
    { y: 18, h: 16, col: '#c84642' },
    { y: 36, h: 6, col: '#52615a' },
    { y: 62, h: 16, col: '#c84642' },
    { y: 80, h: 6, col: '#52615a' },
    { y: 106, h: 16, col: '#c84642' },
    { y: 124, h: 6, col: '#52615a' },
    { y: 150, h: 16, col: '#c84642' },
    { y: 168, h: 6, col: '#52615a' },
    { y: 194, h: 16, col: '#c84642' },
    { y: 212, h: 6, col: '#52615a' },
    { y: 236, h: 12, col: '#c84642' },
  ];

  for (const b of stripeBands) {
    g.fillStyle = b.col;
    g.fillRect(0, b.y, 256, b.h);
    // Subtle sunlit top highlight edge on crimson bands
    if (b.col === '#c84642') {
      g.fillStyle = 'rgba(255, 240, 224, 0.16)';
      g.fillRect(0, b.y, 256, 2);
    }
  }

  // Subtle woven knit micro-grain
  for (let y = 0; y < 256; y += 4) {
    g.fillStyle = y % 8 === 0 ? 'rgba(16, 21, 36, 0.035)' : 'rgba(255, 255, 255, 0.04)';
    g.fillRect(0, y, 256, 1);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function makeCanvasToteTexture() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d');
  // Warm oat-linen canvas so the tote pops crisply against sunlit stone tiles
  g.fillStyle = '#ddd0b8';
  g.fillRect(0, 0, 128, 128);

  // Subtle woven canvas threads
  for (let i = 0; i < 128; i += 4) {
    g.fillStyle = 'rgba(72, 58, 44, 0.08)';
    g.fillRect(0, i, 128, 1);
    g.fillRect(i, 0, 1, 128);
  }

  // Dark-slate reinforced bottom trim
  g.fillStyle = '#2d3942';
  g.fillRect(0, 102, 128, 26);

  // Front stitched pocket & crimson emblem tag
  g.strokeStyle = 'rgba(56, 46, 38, 0.48)';
  g.lineWidth = 3;
  g.strokeRect(20, 38, 88, 56);
  g.fillStyle = '#c43b37';
  g.fillRect(50, 48, 28, 12);
  g.fillStyle = '#f6f2e9';
  g.fillRect(58, 51, 12, 6);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createHeroRig3D(isSoftwareGl) {
  const disposables = { geometries: [], materials: [], textures: [] };
  const trackGeo = (g) => { disposables.geometries.push(g); return g; };
  const trackMat = (m) => { disposables.materials.push(m); return m; };
  const trackTex = (t) => { disposables.textures.push(t); return t; };

  const shirtTex = trackTex(makeStripedShirtTexture());
  const toteTex = trackTex(makeCanvasToteTexture());

  // Harmonized Ghibli PBR material palette (distinct roughness/metalness contrast across parts)
  const mats = {
    skin: trackMat(new THREE.MeshStandardMaterial({
      color: 0xe6a684,
      roughness: 0.66,
      metalness: 0.02,
    })),
    blush: trackMat(new THREE.MeshStandardMaterial({
      color: 0xdf7c6c,
      roughness: 0.72,
      metalness: 0.0,
    })),
    hair: trackMat(new THREE.MeshStandardMaterial({
      color: 0x1a2338,
      roughness: 0.46,
      metalness: 0.08,
    })),
    eyeWhite: trackMat(new THREE.MeshStandardMaterial({
      color: 0xfbf8f2,
      roughness: 0.3,
      metalness: 0.0,
    })),
    eyeDark: trackMat(new THREE.MeshStandardMaterial({
      color: 0x101524,
      roughness: 0.14,
      metalness: 0.08,
    })),
    eyeHighlight: trackMat(new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
    })),
    glassesFrame: trackMat(new THREE.MeshStandardMaterial({
      color: 0x151a28,
      roughness: 0.24,
      metalness: 0.42,
    })),
    glassesLens: trackMat(new THREE.MeshStandardMaterial({
      color: 0xe5f5ff,
      roughness: 0.08,
      metalness: 0.12,
      transparent: true,
      opacity: 0.20,
      depthWrite: false,
    })),
    shirt: trackMat(new THREE.MeshStandardMaterial({
      map: shirtTex,
      roughness: 0.84,
      metalness: 0.02,
    })),
    scarf: trackMat(new THREE.MeshStandardMaterial({
      color: 0xc43b37,
      roughness: 0.76,
      metalness: 0.02,
    })),
    scarfShade: trackMat(new THREE.MeshStandardMaterial({
      color: 0xb03835,
      roughness: 0.82,
      metalness: 0.02,
    })),
    scarfTip: trackMat(new THREE.MeshStandardMaterial({
      color: 0xf3e8d6,
      roughness: 0.86,
      metalness: 0.02,
    })),
    trousers: trackMat(new THREE.MeshStandardMaterial({
      color: 0x2f3e46,
      roughness: 0.80,
      metalness: 0.04,
    })),
    trouserCuff: trackMat(new THREE.MeshStandardMaterial({
      color: 0x232f36,
      roughness: 0.76,
      metalness: 0.05,
    })),
    belt: trackMat(new THREE.MeshStandardMaterial({
      color: 0x4b3326,
      roughness: 0.54,
      metalness: 0.08,
    })),
    beltBuckle: trackMat(new THREE.MeshStandardMaterial({
      color: 0xe6bc68,
      roughness: 0.28,
      metalness: 0.82,
    })),
    shoeUpper: trackMat(new THREE.MeshStandardMaterial({
      color: 0x1a2230,
      roughness: 0.56,
      metalness: 0.06,
    })),
    shoeSole: trackMat(new THREE.MeshStandardMaterial({
      color: 0xf2ece0,
      roughness: 0.68,
      metalness: 0.02,
    })),
    tote: trackMat(new THREE.MeshStandardMaterial({
      map: toteTex,
      roughness: 0.88,
      metalness: 0.02,
    })),
    toteStrap: trackMat(new THREE.MeshStandardMaterial({
      color: 0x232d38,
      roughness: 0.74,
      metalness: 0.05,
    })),
    katanaSteel: trackMat(new THREE.MeshStandardMaterial({
      color: 0xe6edf5,
      roughness: 0.16,
      metalness: 0.92,
    })),
    katanaHilt: trackMat(new THREE.MeshStandardMaterial({
      color: 0xb82c26,
      roughness: 0.72,
      metalness: 0.06,
    })),
    slashArc: trackMat(new THREE.MeshBasicMaterial({
      color: 0xfff2cc,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })),
  };

  const castShadow = !isSoftwareGl;
  const addMesh = (parent, geo, mat, pos = null, rot = null, scale = null) => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = castShadow;
    m.receiveShadow = !isSoftwareGl;
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    if (scale) m.scale.set(scale[0], scale[1], scale[2]);
    parent.add(m);
    return m;
  };

  // === Root Hierarchy ===
  // root: world position (x, y, z)
  // yawGroup: smooth 360-degree Y facing + volume-preserving squash & stretch
  // tiltGroup: banking roll, dash pitch, and centered double-jump somersault
  const root = new THREE.Group();
  const yawGroup = new THREE.Group();
  root.add(yawGroup);

  const flipPivot = new THREE.Group();
  flipPivot.position.set(0, 1.38, 0); // Center-of-mass pivot for crisp somersaults
  yawGroup.add(flipPivot);

  const bodyOffset = new THREE.Group();
  bodyOffset.position.set(0, -1.38, 0);
  flipPivot.add(bodyOffset);

  const pelvis = new THREE.Group();
  pelvis.position.set(0, 1.24, 0);
  bodyOffset.add(pelvis);

  // === 1. Pelvis & Belt ===
  const pelvisGeo = trackGeo(new THREE.CylinderGeometry(0.255, 0.24, 0.24, 14));
  addMesh(pelvis, pelvisGeo, mats.trousers, [0, 0.04, 0], null, [1.08, 1, 0.86]);

  const beltGeo = trackGeo(new THREE.CylinderGeometry(0.265, 0.262, 0.075, 14));
  addMesh(pelvis, beltGeo, mats.belt, [0, 0.14, 0], null, [1.08, 1, 0.86]);
  const buckleGeo = trackGeo(new THREE.BoxGeometry(0.09, 0.065, 0.04));
  addMesh(pelvis, buckleGeo, mats.beltBuckle, [0, 0.14, 0.225]);

  // === 2. Sculpted Lathe Torso (Striped T-Shirt) ===
  const torso = new THREE.Group();
  torso.position.set(0, 0.16, 0);
  pelvis.add(torso);

  const torsoPts = [
    new THREE.Vector2(0.01, 0.0),
    new THREE.Vector2(0.265, 0.02),
    new THREE.Vector2(0.255, 0.18),
    new THREE.Vector2(0.285, 0.44),
    new THREE.Vector2(0.305, 0.62),
    new THREE.Vector2(0.23, 0.74),
    new THREE.Vector2(0.135, 0.78),
    new THREE.Vector2(0.01, 0.78),
  ];
  const torsoGeo = trackGeo(new THREE.LatheGeometry(torsoPts, 16));
  addMesh(torso, torsoGeo, mats.shirt, [0, 0, 0], null, [1.04, 1.0, 0.82]);

  // Diagonal Tote Strap wrapped cleanly around torso
  const strapGeo = trackGeo(new THREE.TorusGeometry(0.38, 0.028, 8, 22));
  addMesh(torso, strapGeo, mats.toteStrap, [-0.02, 0.36, 0.0], [0.14, 0.36, -0.58], [0.96, 1.24, 0.68]);

  // === 3. Swinging Canvas Tote Bag (Right Hip / -X Side) ===
  const bagPivot = new THREE.Group();
  bagPivot.position.set(-0.34, 0.24, -0.02);
  torso.add(bagPivot);

  const bagBodyGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.44, 0.38));
  addMesh(bagPivot, bagBodyGeo, mats.tote, [-0.04, -0.22, 0]);
  const bagRimGeo = trackGeo(new THREE.BoxGeometry(0.195, 0.055, 0.40));
  addMesh(bagPivot, bagRimGeo, mats.tote, [-0.04, -0.01, 0]);
  const bagBottomGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.09, 0.38, 10));
  addMesh(bagPivot, bagBottomGeo, mats.tote, [-0.04, -0.43, 0], [Math.PI * 0.5, 0, 0]);

  // === 4. Signature Crimson Scarf Collar & 6-Segment Flowing 3D Tail ===
  const collarGeo = trackGeo(new THREE.TorusGeometry(0.195, 0.072, 10, 18));
  addMesh(torso, collarGeo, mats.scarf, [0, 0.77, 0.01], [Math.PI * 0.5 + 0.08, 0, 0], [1.08, 1.0, 1.0]);
  const collarWrapGeo = trackGeo(new THREE.TorusGeometry(0.175, 0.058, 8, 16));
  addMesh(torso, collarWrapGeo, mats.scarfShade, [0, 0.82, 0.0], [Math.PI * 0.5 - 0.06, 0, 0.08]);
  // Front tucked scarf knot
  const knotGeo = trackGeo(new THREE.SphereGeometry(0.085, 10, 8));
  addMesh(torso, knotGeo, mats.scarf, [0.07, 0.73, 0.19], null, [1.1, 0.85, 0.75]);

  // 6-Segment Articulated Scarf Ribbon extending along local -Z from back of neck
  const scarfSegments = [];
  let scarfParent = torso;
  const segLen = 0.22;
  const scarfSegGeo = trackGeo(new THREE.BoxGeometry(0.17, 0.046, segLen + 0.03));
  const scarfTipGeo = trackGeo(new THREE.BoxGeometry(0.15, 0.042, 0.08));

  for (let i = 0; i < 6; i++) {
    const segGroup = new THREE.Group();
    if (i === 0) {
      segGroup.position.set(0.02, 0.76, -0.14);
    } else {
      segGroup.position.set(0, 0, -segLen);
    }
    scarfParent.add(segGroup);
    const widthScale = 1.0 - i * 0.055;
    addMesh(
      segGroup,
      scarfSegGeo,
      i % 2 === 0 ? mats.scarf : mats.scarfShade,
      [0, 0, -segLen * 0.5],
      null,
      [widthScale, 1, 1],
    );
    if (i === 5) {
      addMesh(segGroup, scarfTipGeo, mats.scarfTip, [0, 0, -segLen - 0.02], null, [widthScale * 0.92, 0.9, 1]);
    }
    scarfSegments.push(segGroup);
    scarfParent = segGroup;
  }

  // === 5. Neck, Sculpted Head, Expressive Face, 3D Round Glasses & Tousled Hair ===
  const neckGeo = trackGeo(new THREE.CylinderGeometry(0.10, 0.12, 0.16, 12));
  addMesh(torso, neckGeo, mats.skin, [0, 0.84, 0]);

  const head = new THREE.Group();
  head.position.set(0, 0.92, 0.01);
  torso.add(head);

  // Main head volume (warm, friendly Ghibli proportions)
  const headGeo = trackGeo(new THREE.SphereGeometry(0.31, 18, 14));
  addMesh(head, headGeo, mats.skin, [0, 0.265, 0], null, [0.99, 1.08, 0.96]);

  // Ears
  const earGeo = trackGeo(new THREE.SphereGeometry(0.07, 10, 8));
  addMesh(head, earGeo, mats.skin, [0.292, 0.23, -0.02], null, [0.55, 1.05, 0.8]);
  addMesh(head, earGeo, mats.skin, [-0.292, 0.23, -0.02], null, [0.55, 1.05, 0.8]);

  // Sculpted Nose
  const noseGeo = trackGeo(new THREE.SphereGeometry(0.036, 8, 8));
  addMesh(head, noseGeo, mats.skin, [0, 0.205, 0.30], null, [0.85, 0.85, 1.1]);

  // Warm Cheek Blush
  const blushGeo = trackGeo(new THREE.SphereGeometry(0.054, 10, 8));
  addMesh(head, blushGeo, mats.blush, [0.15, 0.175, 0.25], null, [1.1, 0.55, 0.35]);
  addMesh(head, blushGeo, mats.blush, [-0.15, 0.175, 0.25], null, [1.1, 0.55, 0.35]);

  // Expressive Eyes with Crisp Sclera & Catchlights (clearly visible behind glasses!)
  const scleraGeo = trackGeo(new THREE.SphereGeometry(0.052, 10, 8));
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.038, 10, 8));
  const glintGeo = trackGeo(new THREE.SphereGeometry(0.014, 8, 6));
  for (const sx of [-1, 1]) {
    addMesh(head, scleraGeo, mats.eyeWhite, [sx * 0.11, 0.258, 0.264], null, [1.05, 1.12, 0.42]);
    addMesh(head, eyeGeo, mats.eyeDark, [sx * 0.11, 0.258, 0.278], null, [0.86, 1.14, 0.48]);
    addMesh(head, glintGeo, mats.eyeHighlight, [sx * 0.11 + 0.014, 0.274, 0.294]);
  }

  // Friendly Eyebrows sitting cleanly above the glasses rims
  const browGeo = trackGeo(new THREE.BoxGeometry(0.095, 0.022, 0.025));
  addMesh(head, browGeo, mats.hair, [0.11, 0.365, 0.272], [0, 0.20, -0.06]);
  addMesh(head, browGeo, mats.hair, [-0.11, 0.365, 0.272], [0, -0.20, 0.06]);

  // Gentle Smile
  const smileGeo = trackGeo(new THREE.TorusGeometry(0.046, 0.010, 6, 12, Math.PI * 0.72));
  addMesh(head, smileGeo, mats.belt, [0, 0.15, 0.282], [0.12, 0, Math.PI * 1.14]);

  // Iconic Round Dark-Rimmed Glasses
  const rimGeo = trackGeo(new THREE.TorusGeometry(0.09, 0.013, 8, 18));
  const lensGeo = trackGeo(new THREE.CircleGeometry(0.084, 16));
  const templeGeo = trackGeo(new THREE.BoxGeometry(0.016, 0.016, 0.26));
  for (const sx of [-1, 1]) {
    addMesh(head, rimGeo, mats.glassesFrame, [sx * 0.114, 0.258, 0.305], [0, sx * 0.12, 0]);
    const lens = new THREE.Mesh(lensGeo, mats.glassesLens);
    lens.position.set(sx * 0.114, 0.258, 0.303);
    lens.rotation.y = sx * 0.12;
    head.add(lens);
    addMesh(head, templeGeo, mats.glassesFrame, [sx * 0.244, 0.264, 0.15], [0, sx * 0.14, 0]);
  }
  const bridgeGeo = trackGeo(new THREE.BoxGeometry(0.056, 0.014, 0.014));
  addMesh(head, bridgeGeo, mats.glassesFrame, [0, 0.268, 0.312]);

  // Layered Sculpted Midnight-Navy Hair (elevated above forehead so face & glasses shine clearly!)
  const hairCrownGeo = trackGeo(new THREE.SphereGeometry(0.326, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56));
  addMesh(head, hairCrownGeo, mats.hair, [0, 0.315, -0.04], [0.14, 0, 0], [1.03, 1.04, 1.04]);

  // Back hair cap covering nape smoothly without protruding over forehead
  const hairBackGeo = trackGeo(new THREE.SphereGeometry(0.31, 16, 12));
  addMesh(head, hairBackGeo, mats.hair, [0, 0.24, -0.09], null, [1.0, 0.96, 0.88]);

  // Sweeping Upper-Forehead Bangs (framed crisply above eyebrows, never blocking eyes!)
  const bangGeo = trackGeo(new THREE.ConeGeometry(0.072, 0.16, 8));
  const bangs = [
    { p: [-0.20, 0.49, 0.16], r: [0.38, -0.35, -0.52], s: [0.95, 0.92, 0.58] },
    { p: [-0.09, 0.515, 0.20], r: [0.34, -0.1, -0.22], s: [1.02, 0.92, 0.56] },
    { p: [0.05, 0.52, 0.205], r: [0.34, 0.12, 0.18], s: [1.05, 0.96, 0.56] },
    { p: [0.18, 0.495, 0.17], r: [0.38, 0.32, 0.48], s: [0.95, 0.92, 0.58] },
    { p: [0.255, 0.37, 0.08], r: [0.18, 0.72, 0.42], s: [0.72, 0.82, 0.52] },
    { p: [-0.255, 0.37, 0.08], r: [0.18, -0.72, -0.42], s: [0.72, 0.82, 0.52] },
  ];
  for (const b of bangs) {
    addMesh(head, bangGeo, mats.hair, b.p, [b.r[0] + Math.PI, b.r[1], b.r[2]], b.s);
  }

  // Tousled Crown & Back Nape Tufts (gives charming wind-swept Ghibli profile from all 360 angles)
  const tuftGeo = trackGeo(new THREE.ConeGeometry(0.068, 0.19, 7));
  addMesh(head, tuftGeo, mats.hair, [-0.05, 0.625, -0.04], [-0.45, 0.2, 0.28]);
  addMesh(head, tuftGeo, mats.hair, [0.07, 0.605, -0.10], [-0.62, -0.15, -0.24], [0.88, 0.86, 0.88]);
  addMesh(head, tuftGeo, mats.hair, [0.0, 0.12, -0.32], [-2.55, 0, 0], [1.15, 0.85, 0.7]);
  addMesh(head, tuftGeo, mats.hair, [0.14, 0.14, -0.29], [-2.45, 0.35, -0.25], [0.9, 0.8, 0.7]);
  addMesh(head, tuftGeo, mats.hair, [-0.14, 0.14, -0.29], [-2.45, -0.35, 0.25], [0.9, 0.8, 0.7]);

  // === 6. Articulated Two-Bone Arms (Left +X, Right -X) ===
  const sleeveGeo = trackGeo(new THREE.CylinderGeometry(0.114, 0.132, 0.25, 12));
  const upperArmGeo = trackGeo(new THREE.CylinderGeometry(0.084, 0.075, 0.32, 10));
  const elbowGeo = trackGeo(new THREE.SphereGeometry(0.075, 10, 8));
  const forearmGeo = trackGeo(new THREE.CylinderGeometry(0.073, 0.062, 0.34, 10));
  const handGeo = trackGeo(new THREE.SphereGeometry(0.078, 10, 8));

  function buildArm(sideSign) {
    const shoulder = new THREE.Group();
    shoulder.position.set(sideSign * 0.345, 0.65, 0.0);
    torso.add(shoulder);

    // Shoulder cap & short striped sleeve
    addMesh(shoulder, elbowGeo, mats.shirt, [0, 0.01, 0], null, [1.55, 1.45, 1.45]);
    addMesh(shoulder, sleeveGeo, mats.shirt, [0, -0.10, 0]);
    addMesh(shoulder, upperArmGeo, mats.skin, [0, -0.24, 0]);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.39, 0);
    shoulder.add(elbow);

    addMesh(elbow, elbowGeo, mats.skin, [0, 0, 0]);
    addMesh(elbow, forearmGeo, mats.skin, [0, -0.17, 0]);
    addMesh(elbow, handGeo, mats.skin, [0, -0.36, 0.01], null, [0.92, 1.08, 0.86]);

    return { shoulder, elbow };
  }

  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  // Katana in right hand (hidden while exploring peacefully, drawn cleanly during combat/strikes)
  const drawnKatana = new THREE.Group();
  drawnKatana.position.set(0, -0.36, 0.03);
  drawnKatana.rotation.set(Math.PI * 0.46, 0, 0);
  addMesh(drawnKatana, trackGeo(new THREE.CylinderGeometry(0.028, 0.028, 0.30, 8)), mats.katanaHilt, [0, -0.07, 0]);
  addMesh(drawnKatana, trackGeo(new THREE.CylinderGeometry(0.064, 0.064, 0.026, 10)), mats.beltBuckle, [0, 0.09, 0]);
  addMesh(drawnKatana, trackGeo(new THREE.BoxGeometry(0.022, 1.24, 0.054)), mats.katanaSteel, [0, 0.71, 0]);
  drawnKatana.visible = false;
  rightArm.elbow.add(drawnKatana);

  // Crescent Katana Slash Arc VFX
  const slashArcGeo = trackGeo(new THREE.RingGeometry(1.15, 2.85, 20, 1, -Math.PI * 0.42, Math.PI * 0.88));
  slashArcGeo.rotateX(-Math.PI / 2);
  const slashArc = new THREE.Mesh(slashArcGeo, mats.slashArc);
  slashArc.position.set(0, 1.52, 0.52);
  slashArc.visible = false;
  yawGroup.add(slashArc);

  // === 7. Articulated Two-Bone Legs & Sneakers (Left +X, Right -X) ===
  const thighGeo = trackGeo(new THREE.CylinderGeometry(0.118, 0.098, 0.54, 12));
  const kneeGeo = trackGeo(new THREE.SphereGeometry(0.096, 10, 8));
  const shinGeo = trackGeo(new THREE.CylinderGeometry(0.095, 0.082, 0.54, 12));
  const cuffGeo = trackGeo(new THREE.CylinderGeometry(0.092, 0.094, 0.075, 12));
  const shoeUpperGeo = trackGeo(new THREE.BoxGeometry(0.175, 0.115, 0.31));
  const shoeToeGeo = trackGeo(new THREE.SphereGeometry(0.088, 10, 8));
  const shoeSoleGeo = trackGeo(new THREE.BoxGeometry(0.185, 0.048, 0.34));

  function buildLeg(sideSign) {
    const hip = new THREE.Group();
    hip.position.set(sideSign * 0.145, -0.02, 0);
    pelvis.add(hip);

    addMesh(hip, thighGeo, mats.trousers, [0, -0.27, 0]);

    const knee = new THREE.Group();
    knee.position.set(0, -0.54, 0);
    hip.add(knee);

    addMesh(knee, kneeGeo, mats.trousers, [0, 0, 0]);
    addMesh(knee, shinGeo, mats.trousers, [0, -0.27, 0]);
    addMesh(knee, cuffGeo, mats.trouserCuff, [0, -0.51, 0]);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.56, 0);
    knee.add(ankle);

    // Sculpted sneaker resting flush at y = -0.12 (total leg reach: 1.24 - 0.02 - 0.54 - 0.56 - 0.12 = 0.00!)
    addMesh(ankle, shoeUpperGeo, mats.shoeUpper, [0, -0.045, 0.055]);
    addMesh(ankle, shoeToeGeo, mats.shoeUpper, [0, -0.055, 0.195], null, [0.96, 0.62, 1.05]);
    addMesh(ankle, shoeSoleGeo, mats.shoeSole, [0, -0.10, 0.068]);

    return { hip, knee, ankle };
  }

  const leftLeg = buildLeg(1);
  const rightLeg = buildLeg(-1);

  // Reusable scratch tint color (zero per-frame allocations)
  const _tint = new THREE.Color();

  function applyPose(pose, darkZone) {
    // 1. 360-degree facing yaw & volume-preserving 3D squash/stretch
    yawGroup.rotation.y = pose.yaw;
    yawGroup.scale.set(pose.squashX, pose.squashY, pose.squashZ);

    // 2. Center-of-mass banking roll, dash lean & double-jump forward somersault
    flipPivot.rotation.set(pose.bodyPitch + pose.flipPitch, 0, pose.bodyRoll);

    // 3. Pelvis & Torso posture
    pelvis.position.y = 1.24 + pose.hipY;
    pelvis.rotation.y = pose.hipYaw;
    torso.rotation.set(pose.torsoPitch, pose.torsoTwist, 0);

    // 4. Expressive Head Tracking
    head.rotation.set(pose.headPitch, pose.headYaw, 0);

    // 5. Two-bone Articulated Legs
    leftLeg.hip.rotation.set(pose.leftLeg.hipX, 0, pose.leftLeg.hipZ);
    leftLeg.knee.rotation.x = pose.leftLeg.kneeX;
    leftLeg.ankle.rotation.x = pose.leftLeg.ankleX;

    rightLeg.hip.rotation.set(pose.rightLeg.hipX, 0, pose.rightLeg.hipZ);
    rightLeg.knee.rotation.x = pose.rightLeg.kneeX;
    rightLeg.ankle.rotation.x = pose.rightLeg.ankleX;

    // 6. Two-bone Articulated Arms
    leftArm.shoulder.rotation.set(pose.leftArm.shoulderX, 0, pose.leftArm.shoulderZ);
    leftArm.elbow.rotation.x = pose.leftArm.elbowX;

    rightArm.shoulder.rotation.set(pose.rightArm.shoulderX, 0, pose.rightArm.shoulderZ);
    rightArm.elbow.rotation.x = pose.rightArm.elbowX;

    // 7. Swinging Canvas Tote Bag
    bagPivot.rotation.set(pose.bag.swingX, 0, pose.bag.swingZ);

    // 8. 6-Segment Flowing 3D Crimson Scarf Tail
    for (let i = 0; i < scarfSegments.length; i++) {
      const s = pose.scarf[i];
      if (s) {
        scarfSegments[i].rotation.set(s.pitch, s.yaw, 0);
      }
    }

    // 9. Subtle warm self-lit rim lift in night/dark chapters so hero stays vivid and readable
    const emissiveStrength = darkZone ? 0.14 : 0.03;
    _tint.setHex(darkZone ? 0x3a2d24 : 0x161210);
    mats.shirt.emissive.copy(_tint);
    mats.shirt.emissiveIntensity = emissiveStrength;
    mats.scarf.emissive.setHex(0xc84642);
    mats.scarf.emissiveIntensity = darkZone ? 0.22 : 0.05;
    mats.skin.emissive.copy(_tint);
    mats.skin.emissiveIntensity = emissiveStrength;
  }

  function update(player, world, dt, time, darkZone = false) {
    root.position.set(player.x, player.y, player.z);
    root.scale.setScalar(0.74);

    const speed = Math.hypot(player.vx, player.vz);
    const runBlend = Math.min(1, speed / 7.5);
    const sprintBlend = player.sprinting ? 1 : 0;

    // 1. 360-degree facing yaw & subtle volume-preserving squash/stretch
    yawGroup.rotation.y = player.yaw;
    yawGroup.scale.set(player.squashX || 1, player.squashY || 1, player.squashX || 1);

    // 2. Dodge roll somersault / running lean
    let flipPitch = 0;
    let bodyPitch = runBlend * (0.08 + sprintBlend * 0.08);
    if (player.dodgeTimer > 0) {
      const u = 1 - Math.max(0, Math.min(1, player.dodgeTimer / 0.34));
      flipPitch = u * Math.PI * 2;
      bodyPitch = 0;
    }
    flipPivot.rotation.set(bodyPitch + flipPitch, 0, 0);

    // 3. Legs & hip stride
    const stride = player.stridePhase || 0;
    const sinL = Math.sin(stride);
    const sinR = Math.sin(stride + Math.PI);
    const legAmp = (0.58 + sprintBlend * 0.24) * runBlend;

    let hipY = Math.sin(time * 2.5) * 0.025 * (1 - runBlend) + Math.abs(Math.cos(stride)) * 0.075 * runBlend;
    let torsoPitch = runBlend * (0.10 + sprintBlend * 0.08);
    let torsoTwist = Math.sin(stride) * 0.12 * runBlend;

    if (!player.grounded) {
      hipY = 0.04;
      leftLeg.hip.rotation.set(-0.42, 0, 0.06);
      leftLeg.knee.rotation.x = 0.72;
      leftLeg.ankle.rotation.x = -0.18;
      rightLeg.hip.rotation.set(0.28, 0, -0.06);
      rightLeg.knee.rotation.x = 0.45;
      rightLeg.ankle.rotation.x = -0.1;
    } else {
      leftLeg.hip.rotation.set(sinL * legAmp, 0, 0.03);
      leftLeg.knee.rotation.x = Math.max(0, -Math.cos(stride) * 0.78 * runBlend);
      leftLeg.ankle.rotation.x = -leftLeg.knee.rotation.x * 0.25;

      rightLeg.hip.rotation.set(sinR * legAmp, 0, -0.03);
      rightLeg.knee.rotation.x = Math.max(0, -Math.cos(stride + Math.PI) * 0.78 * runBlend);
      rightLeg.ankle.rotation.x = -rightLeg.knee.rotation.x * 0.25;
    }

    // Respectful Shrine Bow
    if (player.bowTimer > 0) {
      const b = Math.sin((player.bowTimer / 0.85) * Math.PI);
      torsoPitch = b * 0.58;
      head.rotation.set(b * 0.28, 0, 0);
    } else {
      head.rotation.set(-torsoPitch * 0.45 + Math.sin(time * 1.9) * 0.03, 0, 0);
    }

    // 4. Arms, Katana visibility & Slash VFX
    const swordOut = player.swordDrawnTimer > 0 || player.attackPhase !== 'none' || player.parryTimer > 0;
    drawnKatana.visible = swordOut;

    if (player.attackPhase !== 'none') {
      const combo = player.attackCombo || 1;
      const sideSign = combo === 2 ? -1 : 1;
      if (player.attackPhase === 'windup') {
        torsoTwist = -0.52 * sideSign;
        rightArm.shoulder.rotation.set(-1.35, 0, -0.85 * sideSign);
        rightArm.elbow.rotation.x = -0.55;
        leftArm.shoulder.rotation.set(-0.55, 0, 0.35);
        leftArm.elbow.rotation.x = -0.65;
        slashArc.visible = false;
      } else if (player.attackPhase === 'active') {
        const u = 1 - Math.max(0, Math.min(1, player.attackTimer / 0.14));
        torsoTwist = (-0.52 + u * 1.25) * sideSign;
        rightArm.shoulder.rotation.set(-0.85 + u * 0.45, 0, (-0.85 + u * 1.75) * sideSign);
        rightArm.elbow.rotation.x = -0.25;
        leftArm.shoulder.rotation.set(-0.25, 0, 0.45);
        leftArm.elbow.rotation.x = -0.45;
        slashArc.visible = true;
        slashArc.rotation.y = (-0.65 + u * 1.3) * sideSign;
        slashArc.rotation.z = combo === 3 ? 0.32 : (combo === 2 ? -0.18 : 0.14);
        mats.slashArc.opacity = Math.sin(u * Math.PI) * 0.88;
      } else {
        torsoTwist = 0.55 * sideSign;
        rightArm.shoulder.rotation.set(-0.35, 0, 0.65 * sideSign);
        rightArm.elbow.rotation.x = -0.35;
        slashArc.visible = false;
      }
    } else if (player.parryTimer > 0) {
      torsoTwist = -0.25;
      rightArm.shoulder.rotation.set(-1.25, 0, 0.38);
      rightArm.elbow.rotation.x = -0.85;
      leftArm.shoulder.rotation.set(-1.1, 0, -0.25);
      leftArm.elbow.rotation.x = -0.9;
      slashArc.visible = false;
    } else {
      slashArc.visible = false;
      const armAmp = (0.48 + sprintBlend * 0.30) * runBlend;
      leftArm.shoulder.rotation.set(sinR * armAmp, 0, 0.08);
      leftArm.elbow.rotation.x = -0.20 - 0.38 * runBlend;
      rightArm.shoulder.rotation.set(swordOut ? -0.35 + sinL * armAmp * 0.45 : sinL * armAmp, 0, -0.08);
      rightArm.elbow.rotation.x = swordOut ? -0.42 : -0.20 - 0.38 * runBlend;
    }

    pelvis.position.y = 1.24 + hipY;
    pelvis.rotation.y = -torsoTwist * 0.22;
    torso.rotation.set(torsoPitch, torsoTwist, 0);

    // 5. Swinging Canvas Tote Bag secondary physics
    bagPivot.rotation.set(
      Math.sin(stride) * 0.24 * runBlend - (player.grounded ? 0 : Math.max(-0.35, Math.min(0.35, player.vy * 0.03))),
      0,
      -0.06 - runBlend * 0.12 - Math.abs(Math.sin(stride)) * 0.08 * runBlend,
    );

    // 6. 6-Segment Wind-Reactive Flowing Crimson Scarf (reacts to Guiding Wind & running!)
    const windPower = (world.windGustTimer > 0 ? 1.15 : 0.35) + runBlend * 0.85 + sprintBlend * 0.45;
    const relWindYaw = Math.sin(world.windAngle - player.yaw) * (world.windGustTimer > 0 ? 0.18 : 0.06);
    for (let i = 0; i < scarfSegments.length; i++) {
      const f = i / 5;
      const wave = Math.sin(time * (4.4 + windPower * 3.4) - i * 0.78);
      const basePitch = i === 0
        ? -1.18 + Math.min(0.75, windPower * 0.36)
        : 0.02 + Math.min(0.06, windPower * 0.024);
      scarfSegments[i].rotation.set(
        basePitch + wave * (0.055 + windPower * 0.08) * (0.3 + f),
        relWindYaw * (0.28 + f * 0.45) + Math.cos(time * 3.0 - i * 0.6) * 0.04,
        0,
      );
    }

    // 7. Damage flash / Resolve heal glow / Nighttime rim lift
    if (player.hitFlash > 0) {
      mats.shirt.emissive.setHex(0xd93829);
      mats.shirt.emissiveIntensity = 0.85;
      mats.skin.emissive.setHex(0xd93829);
      mats.skin.emissiveIntensity = 0.55;
    } else if (player.healGlowTimer > 0) {
      mats.shirt.emissive.setHex(0xf0c46c);
      mats.shirt.emissiveIntensity = player.healGlowTimer * 0.55;
      mats.skin.emissive.setHex(0xf0c46c);
      mats.skin.emissiveIntensity = player.healGlowTimer * 0.32;
    } else {
      const emissiveStrength = darkZone ? 0.14 : 0.03;
      _tint.setHex(darkZone ? 0x3a2d24 : 0x161210);
      mats.shirt.emissive.copy(_tint);
      mats.shirt.emissiveIntensity = emissiveStrength;
      mats.scarf.emissive.setHex(0xc84642);
      mats.scarf.emissiveIntensity = darkZone ? 0.22 : 0.05;
      mats.skin.emissive.copy(_tint);
      mats.skin.emissiveIntensity = emissiveStrength;
    }
  }

  function dispose() {
    for (const g of disposables.geometries) g.dispose();
    for (const m of disposables.materials) m.dispose();
    for (const t of disposables.textures) t.dispose();
  }

  return {
    root,
    applyPose,
    update,
    dispose,
  };
}

// Lightweight stylized 3D translucent dash afterimage figure aligned with hero's exact 3D heading
export function createHeroDashGhost3D() {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    color: 0xf7a674,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    toneMapped: false,
  });

  const bodyGeo = new THREE.CapsuleGeometry(0.27, 0.85, 6, 10);
  const headGeo = new THREE.SphereGeometry(0.28, 10, 8);
  const scarfGeo = new THREE.BoxGeometry(0.18, 0.08, 0.95);

  const body = new THREE.Mesh(bodyGeo, mat);
  body.position.set(0, 1.15, 0);
  body.rotation.x = 0.42;

  const head = new THREE.Mesh(headGeo, mat);
  head.position.set(0, 2.02, 0.34);

  const scarf = new THREE.Mesh(scarfGeo, mat);
  scarf.position.set(0, 1.88, -0.34);

  group.add(body, head, scarf);
  group.visible = false;

  return {
    group,
    material: mat,
    dispose() {
      bodyGeo.dispose();
      headGeo.dispose();
      scarfGeo.dispose();
      mat.dispose();
    },
  };
}
