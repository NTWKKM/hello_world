// 100% Procedural Zelda (BotW/TotK) x Honkai: Star Rail 3D Open World Builder.
// Builds cel-shaded emerald terrain with cliff-slope rock stratification, swaying wind-reactive
// Hyrule grass & Silent Princess wildflowers, floating TotK Sky Islands with cascading aether waterfalls,
// the monumental Astral Spire Sanctuary with rotating golden armillary rings, Space Anchors,
// Aether Crystal Resonators, Celestial Fairy Springs, Skyview Towers, Voidranger Outposts,
// Guiding Wind luminous ribbons, and drifting starlight petals.

import * as THREE from 'three';
import {
  ISLAND_RADIUS,
  SEA_LEVEL,
  BIOMES,
  terrainHeightAt,
  terrainNormalAt,
  distanceToTrail,
  biomeAt,
  biomeWeightsAt,
} from '../world/terrain.js';

function seeded(n) {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return v - Math.floor(v);
}

// Painterly cel-shaded island heightfield mesh with cliff-rock slope stratification & alabaster trails
function buildIslandTerrain(mats, enableShadows) {
  const size = 260;
  const segs = 96;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const biomeCols = BIOMES.map((b) => new THREE.Color(b.groundColor));
  const trailCol = new THREE.Color('#e2d8be');   // Sunlit alabaster-sand Hyrule road
  const sandCol = new THREE.Color('#eedca8');    // Bright golden Wind Waker shoreline sand
  const cliffCol = new THREE.Color('#9c8e78');   // BotW warm ochre-limestone cliff rock
  const deepRockCol = new THREE.Color('#6a737d');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = terrainHeightAt(x, z);
    pos.setY(i, y);

    const w = biomeWeightsAt(x, z);
    tmp.setRGB(0, 0, 0);
    for (let b = 0; b < BIOMES.length; b++) {
      tmp.r += biomeCols[b].r * w[b];
      tmp.g += biomeCols[b].g * w[b];
      tmp.b += biomeCols[b].b * w[b];
    }

    // Painterly gentle grass mottling (low frequency so it looks clean & Ghibli-like, never noisy)
    const patch = Math.sin(x * 0.14) * Math.cos(z * 0.14) * 0.045;
    tmp.offsetHSL(0.01 * patch, 0.04, patch);

    // BotW cliff stratification: steeper hill slopes automatically expose limestone rock!
    const norm = terrainNormalAt(x, z);
    if (norm.y < 0.945 && y > SEA_LEVEL + 0.5) {
      const rockMix = THREE.MathUtils.smoothstep(0.945 - norm.y, 0.0, 0.11);
      tmp.lerp(cliffCol, rockMix * 0.92);
    }

    // Paint sunlit alabaster-ochre paths seamlessly into the terrain
    const td = distanceToTrail(x, z);
    if (td < 3.6 && y > SEA_LEVEL + 0.35) {
      const tf = 1 - THREE.MathUtils.smoothstep(td, 1.3, 3.6);
      tmp.lerp(trailCol, tf * 0.88);
    }

    // Bright coastal sand & submerged reef rock
    if (y < SEA_LEVEL + 1.4) {
      const sf = 1 - THREE.MathUtils.smoothstep(y, SEA_LEVEL - 0.3, SEA_LEVEL + 1.4);
      tmp.lerp(y < SEA_LEVEL + 0.08 ? deepRockCol : sandCol, sf * 0.88);
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshToonMaterial({
    vertexColors: true,
    gradientMap: mats.toonGradient,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = enableShadows;
  return { mesh, dispose: () => { geo.dispose(); mat.dispose(); } };
}

// Build crossed tapered 4-blade Hyrule meadow grass cluster BufferGeometry (origin at base y=0)
function createGrassTuftGeometry() {
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let vOffset = 0;

  const blades = [
    { angle: 0, tilt: 0.14, h: 0.76, w: 0.14, ox: 0, oz: 0 },
    { angle: 1.05, tilt: 0.18, h: 0.68, w: 0.13, ox: 0.11, oz: 0.08 },
    { angle: 2.15, tilt: 0.15, h: 0.84, w: 0.13, ox: -0.10, oz: 0.09 },
    { angle: 3.3, tilt: 0.19, h: 0.64, w: 0.13, ox: 0.05, oz: -0.11 },
  ];

  for (const b of blades) {
    const c = Math.cos(b.angle);
    const s = Math.sin(b.angle);
    const hw = b.w * 0.5;
    const midH = b.h * 0.55;
    const leanX = -s * b.tilt;
    const leanZ = c * b.tilt;

    const pts = [
      [b.ox - c * hw, 0, b.oz - s * hw, 0, 0],
      [b.ox + c * hw, 0, b.oz + s * hw, 1, 0],
      [b.ox - c * hw * 0.65 + leanX * 0.4, midH, b.oz - s * hw * 0.65 + leanZ * 0.4, 0, 0.55],
      [b.ox + c * hw * 0.65 + leanX * 0.4, midH, b.oz + s * hw * 0.65 + leanZ * 0.4, 1, 0.55],
      [b.ox + leanX * 1.15, b.h, b.oz + leanZ * 1.15, 0.5, 1],
    ];
    for (const p of pts) {
      positions.push(p[0], p[1], p[2]);
      normals.push(0, 1, 0);
      uvs.push(p[3], p[4]);
    }
    indices.push(
      vOffset + 0, vOffset + 1, vOffset + 2,
      vOffset + 1, vOffset + 3, vOffset + 2,
      vOffset + 2, vOffset + 3, vOffset + 4,
    );
    vOffset += 5;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

// Build lush BotW emerald meadow grass & scattered glowing Silent Princess wildflowers
function buildPampasGrassField(world, mats, isSoftwareGl) {
  const geo = createGrassTuftGeometry();
  const uniforms = {
    uTime: { value: 0 },
    uWindDir: { value: new THREE.Vector2(0, -1) },
    uWindStrength: { value: 1.0 },
    uPlayerPos: { value: new THREE.Vector3(0, 0, 32) },
  };

  const mat = new THREE.MeshToonMaterial({
    color: 0xffffff,
    gradientMap: mats.toonGradient,
    side: THREE.DoubleSide,
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWindDir = uniforms.uWindDir;
    shader.uniforms.uWindStrength = uniforms.uWindStrength;
    shader.uniforms.uPlayerPos = uniforms.uPlayerPos;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTime;
        uniform vec2 uWindDir;
        uniform float uWindStrength;
        uniform vec3 uPlayerPos;
        varying float vBladeH;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vBladeH = uv.y;
        vec4 instWorld = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float tip = uv.y * uv.y;
        float wave = sin(uTime * 2.5 + dot(instWorld.xz, uWindDir) * 0.20 + instWorld.x * 0.12);
        float gust = (0.30 + wave * 0.28) * uWindStrength * tip;
        transformed.x += uWindDir.x * gust;
        transformed.z += uWindDir.y * gust;
        vec2 toGrass = instWorld.xz - uPlayerPos.xz;
        float distP = length(toGrass);
        if (distP < 2.1 && distP > 0.01) {
          float push = (1.0 - distP / 2.1) * 0.65 * tip;
          transformed.xz += (toGrass / distP) * push;
          transformed.y -= push * 0.28;
        }`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying float vBladeH;`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        // Sunlit Zelda lime-gold blade tips over rich shaded emerald stems
        diffuseColor.rgb *= mix(0.68, 1.28, smoothstep(0.0, 1.0, vBladeH));`,
      );
  };

  const targetCount = isSoftwareGl ? 3200 : 4600;
  const placements = [];
  for (let i = 0; i < targetCount * 2.4 && placements.length < targetCount; i++) {
    const r = Math.sqrt(seeded(i * 1.91 + 7.3)) * (ISLAND_RADIUS - 14);
    const a = seeded(i * 2.73 + 19.1) * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = terrainHeightAt(x, z);
    if (y < SEA_LEVEL + 0.65) continue;
    if (distanceToTrail(x, z) < 2.6) continue;

    let blocked = false;
    for (const st of world.structures) {
      if (Math.hypot(x - st.x, z - st.z) < st.radius + 2.4) { blocked = true; break; }
    }
    if (blocked) continue;
    for (const sp of world.hotSprings) {
      if (Math.hypot(x - sp.x, z - sp.z) < sp.radius + 1.8) { blocked = true; break; }
    }
    if (blocked) continue;
    for (const sh of world.shrines) {
      if (Math.hypot(x - sh.x, z - sh.z) < 4.2) { blocked = true; break; }
    }
    if (blocked) continue;
    // Keep Lantern Market Old Quarter cobble alleys & Secret Tunnels clear of tall meadow grass
    if (x > -39 && x < -4 && z > 27 && z < 63) continue;
    for (const w of (world.wallColliders || [])) {
      if (Math.hypot(x - w.x, z - w.z) < Math.max(w.hx, w.hz) + 1.8) { blocked = true; break; }
    }
    if (blocked) continue;

    placements.push({ x, y, z, s: 0.78 + seeded(i * 7.1) * 0.62, ry: seeded(i * 13.3) * Math.PI * 2 });
  }

  const mesh = new THREE.InstancedMesh(geo, mat, placements.length);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  const silentPrincessCol = new THREE.Color('#80f0ff');
  const starFlowerCol = new THREE.Color('#ffe88a');

  for (let i = 0; i < placements.length; i++) {
    const p = placements[i];
    const b = biomeAt(p.x, p.z);
    dummy.position.set(p.x, p.y - 0.05, p.z);
    dummy.rotation.set(0, p.ry, 0);
    dummy.scale.set(p.s, p.s * (b.id === 'golden_forest' ? 1.15 : 0.95), p.s);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);

    const flRoll = seeded(i * 4.7);
    if (flRoll > 0.93) {
      col.copy(silentPrincessCol);
    } else if (flRoll > 0.87) {
      col.copy(starFlowerCol);
    } else {
      col.set(b.grassColor);
      col.offsetHSL((seeded(i * 3.1) - 0.5) * 0.035, 0.04, (seeded(i * 6.3) - 0.5) * 0.12);
    }
    mesh.setColorAt(i, col);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();

  return {
    mesh,
    uniforms,
    dispose: () => { geo.dispose(); mat.dispose(); },
  };
}

// === Floating Tears of the Kingdom x Honkai: Star Rail Sky Islands ===
function buildFloatingSkyIslands(mats) {
  const group = new THREE.Group();
  const disposables = [];
  const rockMat = new THREE.MeshToonMaterial({ color: 0xc2b294, gradientMap: mats.toonGradient });
  const grassMat = new THREE.MeshToonMaterial({ color: 0x62cc62, gradientMap: mats.toonGradient });
  const goldLeafMat = new THREE.MeshToonMaterial({ color: 0xf4c752, gradientMap: mats.toonGradient });
  const rockDarkMat = new THREE.MeshToonMaterial({ color: 0x8e867a, gradientMap: mats.toonGradient });
  const fallMat = new THREE.MeshBasicMaterial({
    color: 0x8ef7ff,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  disposables.push(rockMat, rockDarkMat, grassMat, goldLeafMat, fallMat);

  // Positioned to frame the Astral Spire Sanctuary majestically without colliding with its silhouette
  const islandDefs = [
    { x: -34, y: 34, z: -58, sc: 1.18, hasFall: true },   // Left-upper vista framing Astral Spire
    { x: 35, y: 37, z: -62, sc: 1.28, hasFall: true },    // Right-upper majestic Sky Island
    { x: -68, y: 38, z: -14, sc: 1.15, hasFall: false },
    { x: 70, y: 34, z: 16, sc: 1.22, hasFall: true },
    { x: 2, y: 50, z: -98, sc: 1.55, hasFall: false },    // High distant Citadel Sky Island
  ];

  const islands = [];
  for (let i = 0; i < islandDefs.length; i++) {
    const def = islandDefs[i];
    const g = new THREE.Group();
    g.position.set(def.x, def.y, def.z);
    g.scale.setScalar(def.sc);

    // Sculpted multi-tiered TotK cliff underbelly (layered limestone & deep slate spurs instead of a single cone)
    const upperCliff = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 4.9, 2.8, 9), rockMat);
    upperCliff.position.y = -1.2;
    g.add(upperCliff);
    const midCliff = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 2.6, 3.0, 7), rockDarkMat);
    midCliff.position.set(0.4, -3.9, -0.3);
    g.add(midCliff);
    const spireTip = new THREE.Mesh(new THREE.ConeGeometry(2.4, 3.6, 6), rockDarkMat);
    spireTip.rotation.x = Math.PI;
    spireTip.position.set(0.3, -7.0, -0.2);
    g.add(spireTip);

    // Asymmetric cantilevered side boulders
    const spur1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6, 0), rockMat);
    spur1.scale.set(1.2, 0.72, 1.0);
    spur1.position.set(-4.6, -1.6, 1.4);
    g.add(spur1);
    const spur2 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.2, 0), rockDarkMat);
    spur2.scale.set(1.1, 0.85, 0.95);
    spur2.position.set(4.5, -2.0, -1.2);
    g.add(spur2);

    // Dual-tier lush emerald turf plateau
    const cap1 = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 6.8, 1.0, 9), grassMat);
    cap1.position.y = 0.65;
    g.add(cap1);
    const cap2 = new THREE.Mesh(new THREE.CylinderGeometry(4.2, 4.6, 0.9, 8), grassMat);
    cap2.position.set(-1.4, 1.45, -0.6);
    g.add(cap2);

    // Golden-leaved Zonai Sky Tree
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.40, 3.6, 6), mats.shared.warmTimber);
    trunk.position.set(-2.0, 3.3, 0.4);
    g.add(trunk);
    const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(2.1, 1), goldLeafMat);
    canopy.scale.set(1.25, 0.72, 1.15);
    canopy.position.set(-2.0, 5.5, 0.4);
    g.add(canopy);
    const canopy2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4, 1), goldLeafMat);
    canopy2.scale.set(1.2, 0.75, 1.1);
    canopy2.position.set(-0.6, 4.9, 1.1);
    g.add(canopy2);

    // Ancient white-gold ruined colonnade + floating Zonai ring
    for (const sx of [-1.6, 1.6]) {
      const colMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.30, 4.2, 8), mats.shared.marble);
      colMesh.position.set(2.0 + sx * 0.7, 3.0, -0.6);
      g.add(colMesh);
    }
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.38, 0.68), mats.shared.brassGold);
    lintel.position.set(2.0, 5.2, -0.6);
    g.add(lintel);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.11, 6, 28), mats.shared.brassGold);
    halo.rotation.x = Math.PI * 0.48;
    halo.position.y = -3.4;
    g.add(halo);

    if (def.hasFall) {
      const fall = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.95, 24, 8, 1, true), fallMat);
      fall.position.set(2.4, -11.5, 3.4);
      g.add(fall);
    }

    group.add(g);
    islands.push({ group: g, baseY: def.y, phase: i * 1.4, halo });
  }

  return {
    group,
    update: (time) => {
      for (const isl of islands) {
        isl.group.position.y = isl.baseY + Math.sin(time * 0.65 + isl.phase) * 0.9;
        isl.halo.rotation.z = time * 0.25 + isl.phase;
      }
    },
    dispose: () => disposables.forEach((d) => d.dispose()),
  };
}

// === Monumental Focal Landmark: Astral Spire Sanctuary (Zelda Temple of Time x HSR Space Anchor Cathedral) ===
function createAstralSpireSanctuary(mats, enableShadows) {
  const g = new THREE.Group();

  // Stepped radiant alabaster marble sanctuary dais
  const base1 = new THREE.Mesh(new THREE.CylinderGeometry(6.8, 7.6, 1.2, 8), mats.shared.marble);
  base1.position.y = 0.6;
  base1.receiveShadow = enableShadows;
  g.add(base1);
  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(5.6, 6.2, 0.85, 8), mats.shared.marble);
  base2.position.y = 1.55;
  g.add(base2);
  // Gold inlay terrace trim ring
  const baseTrim = new THREE.Mesh(new THREE.TorusGeometry(6.1, 0.14, 6, 24), mats.shared.brassGold);
  baseTrim.rotation.x = Math.PI / 2;
  baseTrim.position.y = 1.98;
  g.add(baseTrim);

  // 8 Fluted Alabaster Columns forming an open celestial rotunda
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 6.8, 10), mats.shared.marble);
    col.position.set(Math.cos(a) * 4.4, 5.3, Math.sin(a) * 4.4);
    col.castShadow = enableShadows;
    g.add(col);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.28, 0.86), mats.shared.brassGold);
    cap.position.set(Math.cos(a) * 4.4, 8.75, Math.sin(a) * 4.4);
    g.add(cap);
  }

  // Upper Sanctuary Crown & Sweeping Royal Sapphire-Gold Spire Roof
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(4.8, 5.1, 1.1, 8), mats.shared.marble);
  crown.position.y = 9.35;
  g.add(crown);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(5.6, 5.2, 8), mats.shared.darkIron);
  roof.position.y = 12.5;
  roof.castShadow = enableShadows;
  g.add(roof);

  const roofTrim = new THREE.Mesh(new THREE.TorusGeometry(5.55, 0.16, 6, 24), mats.shared.brassGold);
  roofTrim.rotation.x = Math.PI / 2;
  roofTrim.position.y = 9.95;
  g.add(roofTrim);

  // Towering Golden Finial Needle
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.24, 4.4, 8), mats.shared.brassGold);
  spire.position.y = 16.8;
  g.add(spire);

  // Hovering Glowing Cyan-Gold Starlight Core + 3 Counter-Rotating Golden Armillary Astrolabe Rings!
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), mats.shared.cyanCrystal);
  core.position.y = 5.4;
  g.add(core);

  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.11, 8, 28), mats.shared.brassGold);
  ring1.position.y = 5.4;
  g.add(ring1);

  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.09, 8, 28), mats.shared.brassGold);
  ring2.position.y = 5.4;
  ring2.rotation.x = Math.PI * 0.35;
  g.add(ring2);

  const topRing = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.12, 8, 28), mats.shared.brassGold);
  topRing.position.y = 16.4;
  topRing.rotation.x = Math.PI * 0.28;
  g.add(topRing);

  return {
    group: g,
    update: (time) => {
      core.rotation.y = time * 1.1;
      core.position.y = 5.4 + Math.sin(time * 2.0) * 0.28;
      ring1.rotation.set(time * 0.55, time * 0.82, 0);
      ring2.rotation.set(-time * 0.42, time * 0.65, Math.PI * 0.25);
      topRing.rotation.y = -time * 0.7;
    },
  };
}

// Ancient Zonai / Astral Alabaster & Gold Portal Archway
function createAstralArchGate(mats, scale = 1, enableShadows = false) {
  const g = new THREE.Group();
  const halfW = 2.6 * scale;
  const h = 5.2 * scale;
  for (const s of [-1, 1]) {
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.95 * scale, 0.75 * scale, 0.95 * scale), mats.shared.marble);
    plinth.position.set(s * halfW, 0.36 * scale, 0);
    g.add(plinth);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.26 * scale, 0.32 * scale, h, 8), mats.shared.marble);
    pillar.position.set(s * halfW, h * 0.5 + 0.35 * scale, 0);
    pillar.castShadow = enableShadows;
    g.add(pillar);
    // Glowing cyan rune strip inlaid on pillar
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.10 * scale, h * 0.68, 0.36 * scale), mats.shared.cyanCrystal);
    rune.position.set(s * halfW, h * 0.52 + 0.35 * scale, 0);
    g.add(rune);
  }
  // Sculpted White-Gold Arch Lintel
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2.75, 0.52 * scale, 0.64 * scale), mats.shared.marble);
  lintel.position.y = h + 0.42 * scale;
  lintel.castShadow = enableShadows;
  g.add(lintel);
  const goldCap = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2.95, 0.22 * scale, 0.74 * scale), mats.shared.brassGold);
  goldCap.position.y = h + 0.76 * scale;
  g.add(goldCap);
  // Hovering Starlight Diamond Keystone in the arch center
  const keystone = new THREE.Mesh(new THREE.OctahedronGeometry(0.42 * scale, 0), mats.shared.cyanCrystal);
  keystone.position.y = h - 0.22 * scale;
  g.add(keystone);
  const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.68 * scale, 0.06 * scale, 6, 16), mats.shared.brassGold);
  keyRing.position.y = h - 0.22 * scale;
  g.add(keyRing);
  return g;
}

// Honkai: Star Rail Space Anchor x Zelda Zonai Shrine Monolith
function createSpaceAnchor(sh, mats, enableShadows) {
  const g = new THREE.Group();
  g.position.set(sh.x, sh.y, sh.z);

  // Circular gold-trimmed teleport pad
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.8, 0.36, 12), mats.shared.marble);
  pad.position.y = 0.18;
  pad.receiveShadow = enableShadows;
  g.add(pad);
  const padRing = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.07, 6, 24), mats.shared.brassGold);
  padRing.rotation.x = Math.PI / 2;
  padRing.position.y = 0.38;
  g.add(padRing);

  // Sleek tapered indigo-ivory Space Anchor obelisk
  const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.65, 3.6, 6), mats.shared.crimsonLacquer);
  obelisk.position.set(0, 2.05, -0.2);
  obelisk.castShadow = enableShadows;
  g.add(obelisk);
  const goldFrame = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.72, 0.35, 6), mats.shared.brassGold);
  goldFrame.position.set(0, 0.65, -0.2);
  g.add(goldFrame);

  // Tilted Golden Astral Halo Ring orbiting the Space Anchor!
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.075, 8, 24), mats.shared.brassGold);
  halo.position.set(0, 2.55, -0.2);
  halo.rotation.set(Math.PI * 0.34, 0, 0.25);
  g.add(halo);

  // Floating Prism Core (glows radiant cyan when activated, warm amber when unvisited!)
  const orbMat = new THREE.MeshStandardMaterial({
    color: 0xffd27a,
    emissive: 0xff9e44,
    emissiveIntensity: 0.75,
    roughness: 0.18,
    metalness: 0.25,
  });
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), orbMat);
  orb.position.set(0, 4.35, -0.2);
  g.add(orb);

  // Tall shimmering cyan-gold sky beacon beam
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x76f4ff,
    transparent: true,
    opacity: 0.08,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.62, 22, 10, 1, true), beamMat);
  beam.position.set(0, 11.5, -0.2);
  beam.visible = true;
  g.add(beam);

  return { data: sh, group: g, orb, orbMat, beam, beamMat, halo };
}

// Faceted Aether Crystal Resonator Cluster (replaces wooden bamboo stand — sliceable!)
function createAetherCrystalStand(bs, mats) {
  const g = new THREE.Group();
  g.position.set(bs.x, bs.y, bs.z);

  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0x5ef2c8,
    emissive: 0x1fc49c,
    emissiveIntensity: 0.85,
    roughness: 0.15,
    metalness: 0.22,
  });

  // Ornate Zonai-gold ring pedestal
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.32, 0.32, 8), mats.shared.marble);
  base.position.y = 0.16;
  g.add(base);
  const trim = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.07, 6, 16), mats.shared.brassGold);
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 0.34;
  g.add(trim);

  const lowerGroup = new THREE.Group();
  const upperGroup = new THREE.Group();
  upperGroup.position.set(0, 1.48, 0);

  const offsets = [
    [0, 0, 1.15],
    [-0.46, 0.22, 0.85],
    [0.46, 0.18, 0.88],
    [-0.28, -0.36, 0.78],
    [0.32, -0.34, 0.82],
  ];
  for (const [ox, oz, sc] of offsets) {
    const low = new THREE.Mesh(new THREE.CylinderGeometry(0.15 * sc, 0.20 * sc, 0.95, 6), crystalMat);
    low.position.set(ox, 0.82, oz);
    lowerGroup.add(low);

    const hi = new THREE.Mesh(new THREE.ConeGeometry(0.17 * sc, 1.25 * sc, 6), crystalMat);
    hi.position.set(ox, 0.48 * sc, oz);
    upperGroup.add(hi);
  }
  g.add(lowerGroup, upperGroup);

  return { data: bs, group: g, upperGroup, bambooMat: crystalMat };
}

// Celestial Great Fairy / Starlight Spring
function createFairySpringLandmark(sp, mats) {
  const g = new THREE.Group();
  g.position.set(sp.x, sp.y, sp.z);

  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x62f2ff,
    emissive: 0x26b5d4,
    emissiveIntensity: 0.65,
    roughness: 0.10,
    metalness: 0.28,
    transparent: true,
    opacity: 0.88,
  });
  const pool = new THREE.Mesh(new THREE.CircleGeometry(sp.radius, 24), waterMat);
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.08;
  g.add(pool);

  // Carved alabaster moon-arch framing the Fairy Spring
  const arch = new THREE.Mesh(new THREE.TorusGeometry(sp.radius * 0.75, 0.26, 8, 22, Math.PI), mats.shared.marble);
  arch.position.set(0, 0.4, -sp.radius * 0.55);
  g.add(arch);
  const archGold = new THREE.Mesh(new THREE.TorusGeometry(sp.radius * 0.75, 0.09, 6, 22, Math.PI), mats.shared.brassGold);
  archGold.position.set(0, 0.55, -sp.radius * 0.55);
  g.add(archGold);

  // Mossy sunlit boulders around basin
  const rockMat = new THREE.MeshToonMaterial({ color: 0x89999c, gradientMap: mats.toonGradient });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const r = sp.radius + 0.15 + seeded(i * 9.3) * 0.42;
    const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.65 + seeded(i * 4.1) * 0.42, 0), rockMat);
    boulder.position.set(Math.cos(a) * r, 0.28, Math.sin(a) * r);
    boulder.scale.set(1.2, 0.72, 1.0);
    g.add(boulder);
  }

  // Rising iridescent starlight mist rings
  const steamMat = new THREE.MeshBasicMaterial({
    color: 0xf7d6ff,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const steamWisps = [];
  for (let i = 0; i < 5; i++) {
    const wisp = new THREE.Mesh(new THREE.TorusGeometry(0.95 + i * 0.34, 0.16, 6, 16), steamMat);
    wisp.rotation.x = Math.PI / 2;
    wisp.position.y = 0.4 + i * 0.55;
    g.add(wisp);
    steamWisps.push(wisp);
  }

  return { data: sp, group: g, steamWisps, waterMat, steamMat, rockMat };
}

// Azure Harbor White-Marble & Sapphire-Tile Pavilion
function createHarborPavilion(mats, enableShadows) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.72, 5.4), mats.shared.marble);
  base.position.y = 0.36;
  g.add(base);
  const walls = new THREE.Mesh(new THREE.BoxGeometry(5.9, 2.7, 4.7), mats.shared.clothCream);
  walls.position.y = 2.0;
  walls.castShadow = enableShadows;
  g.add(walls);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.26, 5.0), mats.shared.brassGold);
  trim.position.y = 3.32;
  g.add(trim);
  const win = new THREE.Mesh(new THREE.BoxGeometry(3.1, 1.25, 4.82), mats.shared.cyanCrystal);
  win.position.y = 1.95;
  g.add(win);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(5.3, 2.25, 4), mats.shared.darkIron);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 4.52;
  roof.castShadow = enableShadows;
  g.add(roof);
  return g;
}

// Zelda TotK Skyview Tower
function createSkyviewTower(mats, enableShadows) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.15, 1.4, 8), mats.shared.marble);
  base.position.y = 0.7;
  g.add(base);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.45, 7.6, 8), mats.shared.crimsonLacquer);
  shaft.position.y = 4.6;
  shaft.castShadow = enableShadows;
  g.add(shaft);
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 1.7, 0.65, 8), mats.shared.brassGold);
  deck.position.y = 8.4;
  g.add(deck);
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.68, 0), mats.shared.cyanCrystal);
  beacon.position.y = 9.75;
  g.add(beacon);
  return g;
}

// Honkai: Star Rail Antimatter / Voidranger Outpost Camp
function createOutpostCamp(camp, mats) {
  const g = new THREE.Group();
  g.position.set(camp.x, camp.y, camp.z);

  // Obsidian-gold Void Pylon Obelisk
  const pylon = new THREE.Mesh(new THREE.ConeGeometry(1.8, 3.6, 6), mats.shared.brineHazard);
  pylon.position.set(0, 1.8, -3.5);
  g.add(pylon);
  const pylonRing = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.11, 6, 16), mats.shared.brassGold);
  pylonRing.rotation.x = Math.PI / 2;
  pylonRing.position.set(0, 1.25, -3.5);
  g.add(pylonRing);

  // Floating Antimatter Core (extinguishes when camp is cleared!)
  const fireBase = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.14, 6, 12), mats.shared.marble);
  fireBase.rotation.x = Math.PI / 2;
  fireBase.position.y = 0.14;
  g.add(fireBase);
  const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.54, 0), mats.shared.emberHazard);
  flame.position.y = 0.92;
  g.add(flame);

  // Twin Astral War Banners
  const banners = [];
  for (const sx of [-4.2, 4.2]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 4.8, 6), mats.shared.brassGold);
    pole.position.set(sx, 2.4, 1.2);
    g.add(pole);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(0.82, 2.5, 0.04), mats.shared.coralBanner);
    cloth.position.set(sx + 0.44, 3.3, 1.2);
    g.add(cloth);
    banners.push(cloth);
  }
  return { data: camp, group: g, flame, banners };
}

// Alabaster & Starlight Roadway Lamp Post
function createStarlightLamp(mats) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.42, 0.35, 6), mats.shared.marble);
  base.position.y = 0.17;
  g.add(base);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 1.35, 6), mats.shared.marble);
  post.position.y = 0.95;
  g.add(post);
  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), mats.shared.amberGlow);
  orb.position.y = 1.82;
  g.add(orb);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.30, 6), mats.shared.brassGold);
  cap.position.y = 2.18;
  g.add(cap);
  return g;
}

// Stylized Cel-Shaded BotW Trees + Glowing Jade Crystal Spires
function buildForestAndCrystals(world, mats) {
  const group = new THREE.Group();
  const disposables = [];

  // 1. Painterly Cel-Shaded Broadleaf Trees across all 5 Biomes
  const treeSpots = [];
  for (let i = 0; i < 360 && treeSpots.length < 135; i++) {
    const r = 10 + Math.sqrt(seeded(i * 3.17 + 11.4)) * (ISLAND_RADIUS - 24);
    const a = seeded(i * 5.91 + 23.7) * Math.PI * 2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = terrainHeightAt(x, z);
    if (y < SEA_LEVEL + 1.0) continue;
    if (distanceToTrail(x, z) < 4.5) continue;
    const b = biomeAt(x, z);
    if (b.id === 'bamboo_hollow' && seeded(i * 2.1) < 0.68) continue;

    // Keep clean open Spawn Sightline corridor to Astral Spire Sanctuary!
    if (Math.abs(x) < 11.5 && z > -26 && z < 38) continue;

    let tooClose = false;
    for (const st of world.structures) {
      if (Math.hypot(x - st.x, z - st.z) < st.radius + 4.8) { tooClose = true; break; }
    }
    if (tooClose) continue;
    for (const sh of world.shrines) {
      if (Math.hypot(x - sh.x, z - sh.z) < 6.2) { tooClose = true; break; }
    }
    if (tooClose) continue;
    // Keep Lantern Market Old Quarter & Secret Tunnel / Ruin Labyrinth alleys clear of overlapping trees
    if (x > -40 && x < -4 && z > 26 && z < 64) continue;
    if (x > 38 && x < 58 && z > -29 && z < -12) continue;
    if (x > -33 && x < -12 && z > -19 && z < -2) continue;
    for (const sec of (world.secrets || [])) {
      if (Math.hypot(x - sec.x, z - sec.z) < 5.0) { tooClose = true; break; }
    }
    if (tooClose) continue;

    treeSpots.push({ x, y, z, biome: b, sc: 0.94 + seeded(i * 8.9) * 0.56, ry: seeded(i * 4.3) * Math.PI * 2 });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.36, 3.6, 7);
  trunkGeo.translate(0, 1.8, 0);
  const crown1Geo = new THREE.IcosahedronGeometry(2.15, 1);
  crown1Geo.scale(1.24, 0.80, 1.18);
  crown1Geo.translate(-0.25, 4.15, 0.12);
  const crown2Geo = new THREE.IcosahedronGeometry(1.56, 1);
  crown2Geo.scale(1.18, 0.76, 1.12);
  crown2Geo.translate(0.75, 5.15, -0.35);

  const crownMat = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: mats.toonGradient });
  const trunks = new THREE.InstancedMesh(trunkGeo, mats.shared.warmTimber, treeSpots.length);
  const crowns1 = new THREE.InstancedMesh(crown1Geo, crownMat, treeSpots.length);
  const crowns2 = new THREE.InstancedMesh(crown2Geo, crownMat, treeSpots.length);

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < treeSpots.length; i++) {
    const t = treeSpots[i];
    dummy.position.set(t.x, t.y - 0.15, t.z);
    dummy.rotation.set(0, t.ry, 0);
    dummy.scale.set(t.sc, t.sc * (0.9 + seeded(i * 6.1) * 0.25), t.sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    crowns1.setMatrixAt(i, dummy.matrix);
    crowns2.setMatrixAt(i, dummy.matrix);

    const baseHex =
      t.biome.id === 'golden_forest' ? (seeded(i * 2.7) > 0.76 ? '#f2cc59' : '#4ec45a')
        : t.biome.id === 'crimson_ridge' ? '#eb6c46'
          : t.biome.id === 'sakura_onsen' ? '#f7b2cf'
            : t.biome.id === 'bamboo_hollow' ? '#3ac295'
              : '#4db876';
    col.set(baseHex).offsetHSL((seeded(i * 7.7) - 0.5) * 0.04, 0.04, (seeded(i * 3.9) - 0.5) * 0.10);
    crowns1.setColorAt(i, col);
    col.offsetHSL(0, 0, 0.08);
    crowns2.setColorAt(i, col);
  }
  trunks.instanceMatrix.needsUpdate = true;
  crowns1.instanceMatrix.needsUpdate = true;
  crowns2.instanceMatrix.needsUpdate = true;
  if (crowns1.instanceColor) crowns1.instanceColor.needsUpdate = true;
  if (crowns2.instanceColor) crowns2.instanceColor.needsUpdate = true;
  trunks.computeBoundingSphere();
  crowns1.computeBoundingSphere();
  crowns2.computeBoundingSphere();
  group.add(trunks, crowns1, crowns2);
  disposables.push(trunkGeo, crown1Geo, crown2Geo, crownMat);

  // 2. Towering Faceted Jade Crystal Spires in the Eastern Jade Hollow (Zonai x HSR Xianzhou!)
  const crystalSpots = [];
  for (let i = 0; i < 320 && crystalSpots.length < 110; i++) {
    const x = 30 + seeded(i * 4.13) * 56;
    const z = -46 + seeded(i * 7.31) * 74;
    const y = terrainHeightAt(x, z);
    if (y < SEA_LEVEL + 0.9) continue;
    if (distanceToTrail(x, z) < 3.6) continue;
    let blocked = false;
    for (const cp of world.camps) {
      if (Math.hypot(x - cp.x, z - cp.z) < 8.5) { blocked = true; break; }
    }
    if (blocked) continue;
    crystalSpots.push({ x, y, z, h: 0.75 + seeded(i * 2.9) * 0.9, tiltX: (seeded(i * 5.3) - 0.5) * 0.22, tiltZ: (seeded(i * 9.7) - 0.5) * 0.22 });
  }

  const spireGeo = new THREE.ConeGeometry(0.45, 5.6, 6);
  spireGeo.translate(0, 2.8, 0);
  const spireMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x1aa89a,
    emissiveIntensity: 0.35,
    roughness: 0.22,
    metalness: 0.18,
  });

  const spires = new THREE.InstancedMesh(spireGeo, spireMat, crystalSpots.length);
  for (let i = 0; i < crystalSpots.length; i++) {
    const c = crystalSpots[i];
    dummy.position.set(c.x, c.y - 0.15, c.z);
    dummy.rotation.set(c.tiltX, seeded(i) * Math.PI * 2, c.tiltZ);
    dummy.scale.set(0.8 + (i % 3) * 0.22, c.h, 0.8 + (i % 3) * 0.22);
    dummy.updateMatrix();
    spires.setMatrixAt(i, dummy.matrix);
    col.set(i % 4 === 0 ? '#6ef2ff' : '#42d9a8').offsetHSL((seeded(i * 3.3) - 0.5) * 0.04, 0, (seeded(i * 8.1) - 0.5) * 0.10);
    spires.setColorAt(i, col);
  }
  spires.instanceMatrix.needsUpdate = true;
  if (spires.instanceColor) spires.instanceColor.needsUpdate = true;
  spires.computeBoundingSphere();
  group.add(spires);
  disposables.push(spireGeo, spireMat);

  return { group, dispose: () => disposables.forEach((d) => d.dispose()) };
}

// Distant Painterly Cerulean Mountain Peaks Ringing the Horizon
function buildDistantMountainRing(mats) {
  const g = new THREE.Group();
  const mat = new THREE.MeshToonMaterial({
    color: 0x6296bd,
    gradientMap: mats.toonGradient,
  });
  const geos = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2 + seeded(i * 4.1) * 0.2;
    const dist = 168 + seeded(i * 7.3) * 44;
    const h = 30 + seeded(i * 11.7) * 40;
    const r = 24 + seeded(i * 13.1) * 24;
    const geo = new THREE.ConeGeometry(r, h, 7);
    geos.push(geo);
    const peak = new THREE.Mesh(geo, mat);
    peak.position.set(Math.cos(a) * dist, h * 0.36 - 4, Math.sin(a) * dist);
    peak.rotation.y = seeded(i * 3.3) * Math.PI;
    g.add(peak);
  }
  return { group: g, mat, dispose: () => { geos.forEach((x) => x.dispose()); mat.dispose(); } };
}

// Guiding Wind Luminous Cyan-Gold Aether Streams + Floating Starlight Motes & Petals
function buildWindAndLeavesSystem(isSoftwareGl) {
  const group = new THREE.Group();

  const ribbonCount = 14;
  const ribbonGeo = new THREE.PlaneGeometry(0.055, 3.6, 1, 6);
  ribbonGeo.rotateX(-Math.PI / 2);
  const ribbonMat = new THREE.MeshBasicMaterial({
    color: 0x9cf7ff,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const ribbons = [];
  for (let i = 0; i < ribbonCount; i++) {
    const mesh = new THREE.Mesh(ribbonGeo, ribbonMat);
    group.add(mesh);
    ribbons.push({
      mesh,
      phase: i / ribbonCount,
      lateral: ((i % 7) - 3) * 2.2 + (seeded(i * 9.1) - 0.5) * 1.6,
      height: 0.75 + (i % 5) * 0.65,
      speed: 0.45 + (i % 4) * 0.14,
    });
  }

  const leafCount = isSoftwareGl ? 68 : 128;
  const leafGeo = new THREE.OctahedronGeometry(0.11, 0);
  const leafMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.88,
  });
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
  leafMesh.frustumCulled = false;
  group.add(leafMesh);

  const leafSeeds = [];
  for (let i = 0; i < leafCount; i++) {
    leafSeeds.push({
      ox: (seeded(i * 3.1) - 0.5) * 34,
      oy: seeded(i * 5.7) * 12,
      oz: (seeded(i * 7.9) - 0.5) * 34,
      phase: i * 1.37,
      spd: 0.7 + (i % 5) * 0.22,
    });
  }

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  function update(world, time) {
    const p = world.player;
    const gustBoost = world.windGustTimer > 0 ? Math.min(1, world.windGustTimer / 0.8) : 0;
    const windDirX = Math.sin(world.windAngle);
    const windDirZ = Math.cos(world.windAngle);
    const perpX = -windDirZ;
    const perpZ = windDirX;

    ribbonMat.opacity = 0.09 + gustBoost * 0.34;
    for (let i = 0; i < ribbons.length; i++) {
      const r = ribbons[i];
      const prog = (time * (r.speed + gustBoost * 0.75) + r.phase) % 1;
      const along = -8 + prog * 26;
      const sway = Math.sin(time * 3.2 + r.phase * 12) * 0.55;
      const rx = p.x + windDirX * along + perpX * (r.lateral + sway);
      const rz = p.z + windDirZ * along + perpZ * (r.lateral + sway);
      const ry = terrainHeightAt(rx, rz) + r.height + Math.sin(prog * Math.PI) * 0.7;

      r.mesh.position.set(rx, ry, rz);
      r.mesh.rotation.y = world.windAngle;
      const fadeScale = Math.sin(prog * Math.PI);
      r.mesh.scale.set(0.8 + gustBoost * 0.9, 1, (0.65 + gustBoost * 1.15) * Math.max(0.05, fadeScale));
    }

    const b = biomeAt(p.x, p.z);
    for (let i = 0; i < leafCount; i++) {
      const s = leafSeeds[i];
      const flow = time * (2.2 + gustBoost * 6.2) * s.spd;
      const span = 34;
      const lx = p.x + (((s.ox + windDirX * flow) % span + span * 1.5) % span - span * 0.5);
      const lz = p.z + (((s.oz + windDirZ * flow) % span + span * 1.5) % span - span * 0.5);
      const ly = p.y + 0.5 + (((s.oy + Math.sin(time + s.phase) * 0.6 - time * 0.65 * s.spd) % 12 + 12) % 12);

      dummy.position.set(lx, ly, lz);
      dummy.rotation.set(time * 2.1 + s.phase, time * 1.7 + s.phase, time * 2.8);
      dummy.scale.setScalar(0.75 + (i % 3) * 0.25);
      dummy.updateMatrix();
      leafMesh.setMatrixAt(i, dummy.matrix);
      col.set(i % 3 === 0 ? '#ffe89e' : b.leafColor);
      leafMesh.setColorAt(i, col);
    }
    leafMesh.instanceMatrix.needsUpdate = true;
    if (leafMesh.instanceColor) leafMesh.instanceColor.needsUpdate = true;
  }

  return {
    group,
    update,
    dispose: () => {
      ribbonGeo.dispose();
      ribbonMat.dispose();
      leafGeo.dispose();
      leafMat.dispose();
    },
  };
}

// === Navigable Cozy Lantern Market Townhouses, Secret Tunnels, Ruin Crevices & Keepsakes ===
function createAlleyTownhouse(th, mats, enableShadows) {
  const g = new THREE.Group();
  const baseY = terrainHeightAt(th.x, th.z);
  g.position.set(th.x, baseY - 0.18, th.z);

  // Stone masonry foundation plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(th.w + 0.25, 0.7, th.d + 0.25), mats.shared.marble);
  plinth.position.y = 0.35;
  plinth.receiveShadow = enableShadows;
  g.add(plinth);

  // Main alabaster-cream plaster body
  const body = new THREE.Mesh(new THREE.BoxGeometry(th.w - 0.12, th.h, th.d - 0.12), mats.shared.clothCream);
  body.position.y = 0.65 + th.h * 0.5;
  body.castShadow = enableShadows;
  body.receiveShadow = enableShadows;
  g.add(body);

  // Dark warm timber corner pilasters & mid-floor cornice band
  const postGeo = new THREE.BoxGeometry(0.26, th.h + 0.1, 0.26);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, mats.shared.warmTimber);
      post.position.set(sx * (th.w * 0.5 - 0.12), 0.65 + th.h * 0.5, sz * (th.d * 0.5 - 0.12));
      g.add(post);
    }
  }
  const midTrim = new THREE.Mesh(new THREE.BoxGeometry(th.w + 0.36, 0.24, th.d + 0.36), mats.shared.warmTimber);
  midTrim.position.y = 3.05;
  g.add(midTrim);

  // Glowing warm shoji/astral windows on upper and ground floors
  const winMat = mats.shared.amberGlow;
  const winW = Math.min(1.7, th.w * 0.42);
  const winFront = new THREE.Mesh(new THREE.BoxGeometry(winW, 1.05, th.d + 0.04), winMat);
  winFront.position.y = 2.05;
  g.add(winFront);
  if (th.floors >= 2) {
    const winUpper = new THREE.Mesh(new THREE.BoxGeometry(winW * 1.1, 0.95, th.d + 0.04), mats.shared.cyanCrystal);
    winUpper.position.y = 4.15;
    g.add(winUpper);
  }
  const sideWin = new THREE.Mesh(new THREE.BoxGeometry(th.w + 0.04, 0.92, Math.min(1.5, th.d * 0.38)), winMat);
  sideWin.position.y = 2.05;
  g.add(sideWin);

  // Cozy fabric shop awning & alley bracket lantern
  if (th.hasAwning) {
    const awning = new THREE.Mesh(new THREE.BoxGeometry(th.w * 0.72, 0.12, 0.95), mats.shared.coralBanner);
    awning.position.set(0, 2.75, th.d * 0.5 + 0.40);
    awning.rotation.x = 0.28;
    g.add(awning);
  }
  // Wall-mounted glowing alley lantern sticking out gently
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.55), mats.shared.warmTimber);
  bracket.position.set(th.w * 0.36, 2.9, th.d * 0.5 + 0.24);
  g.add(bracket);
  const lanOrb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), mats.shared.amberGlow);
  lanOrb.position.set(th.w * 0.36, 2.68, th.d * 0.5 + 0.46);
  g.add(lanOrb);

  // Tiered Sapphire-Blue Cel-Shaded Roof + Champagne-Gold Ridge Trim
  const roofMat = new THREE.MeshToonMaterial({ color: th.roofColor || '#244b85', gradientMap: mats.toonGradient });
  const roofH = th.floors >= 3 ? 2.15 : 1.75;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(th.w, th.d) * 0.80, roofH, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(th.w / Math.max(th.w, th.d) * 1.06, 1, th.d / Math.max(th.w, th.d) * 1.06);
  roof.position.y = 0.65 + th.h + roofH * 0.5 - 0.1;
  roof.castShadow = enableShadows;
  g.add(roof);

  const eavesGold = new THREE.Mesh(new THREE.BoxGeometry(th.w + 0.55, 0.16, th.d + 0.55), mats.shared.brassGold);
  eavesGold.position.y = 0.65 + th.h;
  g.add(eavesGold);

  return { group: g, dispose: () => roofMat.dispose() };
}

function createSecretTunnel(tun, mats, enableShadows) {
  const g = new THREE.Group();
  const baseY = terrainHeightAt(tun.x, tun.z);
  g.position.set(tun.x, baseY - 0.25, tun.z);
  g.rotation.y = tun.rotY || 0;

  const halfW = tun.width * 0.5;
  const wallThick = 1.05;
  const mossMat = new THREE.MeshToonMaterial({ color: 0x4ca864, gradientMap: mats.toonGradient });

  // Left and Right solid stone tunnel walls
  for (const side of [-1, 1]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, tun.height, tun.length), mats.shared.marble);
    wall.position.set(side * (halfW + wallThick * 0.5), tun.height * 0.5, 0);
    wall.castShadow = enableShadows;
    wall.receiveShadow = enableShadows;
    g.add(wall);

    // Interior glowing lantern sconces along the tunnel passage
    const sconceCount = Math.max(1, Math.floor(tun.length / 4.5));
    for (let s = 0; s < sconceCount; s++) {
      const sz = -tun.length * 0.34 + (sconceCount > 1 ? (s / (sconceCount - 1)) * tun.length * 0.68 : 0);
      const glow = new THREE.Mesh(new THREE.OctahedronGeometry(0.20, 0), mats.shared.amberGlow);
      glow.position.set(side * (halfW - 0.14), tun.height * 0.62, sz);
      g.add(glow);
    }
  }

  // Vaulted stone roof slab + mossy turf overhang (so it blends organically like a secret cliff/courtyard passage!)
  const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(tun.width + wallThick * 2.2, 0.72, tun.length + 0.4), mats.shared.marble);
  roofSlab.position.y = tun.height + 0.32;
  roofSlab.castShadow = enableShadows;
  g.add(roofSlab);

  const mossCap = new THREE.Mesh(new THREE.BoxGeometry(tun.width + wallThick * 1.9, 0.42, tun.length + 0.2), mossMat);
  mossCap.position.y = tun.height + 0.80;
  g.add(mossCap);

  // Carved golden-cyan secret arch keystones at both entrances
  for (const endSign of [-1, 1]) {
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(tun.width + 1.4, 0.32, 0.45), mats.shared.brassGold);
    lintel.position.set(0, tun.height - 0.1, endSign * (tun.length * 0.5 + 0.1));
    g.add(lintel);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), mats.shared.cyanCrystal);
    gem.position.set(0, tun.height - 0.1, endSign * (tun.length * 0.5 + 0.32));
    g.add(gem);
  }

  return { group: g, dispose: () => mossMat.dispose() };
}

function createRuinCreviceWall(rw, mats, enableShadows) {
  const g = new THREE.Group();
  const baseY = terrainHeightAt(rw.x, rw.z);
  g.position.set(rw.x, baseY - 0.2, rw.z);
  g.rotation.y = rw.rotY || 0;

  const main = new THREE.Mesh(new THREE.BoxGeometry(rw.w, rw.h, rw.d), mats.shared.marble);
  main.position.y = rw.h * 0.5;
  main.castShadow = enableShadows;
  main.receiveShadow = enableShadows;
  g.add(main);

  // Golden Zonai horizontal band + weathered top cornice
  const band = new THREE.Mesh(new THREE.BoxGeometry(rw.w + 0.12, 0.18, rw.d + 0.12), mats.shared.brassGold);
  band.position.y = rw.h * 0.72;
  g.add(band);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(rw.w + 0.24, 0.32, rw.d + 0.24), mats.shared.marble);
  cap.position.y = rw.h + 0.12;
  g.add(cap);

  return g;
}

function createAlleyLanternString(ls, mats) {
  const g = new THREE.Group();
  const ya = terrainHeightAt(ls.ax, ls.az) + ls.yOff;
  const yb = terrainHeightAt(ls.bx, ls.bz) + ls.yOff;
  const dx = ls.bx - ls.ax;
  const dz = ls.bz - ls.az;
  const dist = Math.hypot(dx, dz);

  // Slender overhead rope bar
  const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, dist, 5), mats.shared.darkIron);
  rope.position.set((ls.ax + ls.bx) * 0.5, (ya + yb) * 0.5, (ls.az + ls.bz) * 0.5);
  rope.rotation.z = Math.PI / 2;
  rope.rotation.y = -Math.atan2(dz, dx);
  g.add(rope);

  // 4 hanging warm festive paper/astral lanterns along the alley wire
  const count = 4;
  for (let i = 1; i <= count; i++) {
    const t = i / (count + 1);
    const sag = Math.sin(t * Math.PI) * 0.42;
    const lx = ls.ax + dx * t;
    const lz = ls.az + dz * t;
    const ly = ya + (yb - ya) * t - sag;
    const lan = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 8, 6),
      i % 2 === 0 ? mats.shared.amberGlow : mats.shared.coralBanner,
    );
    lan.scale.set(0.88, 1.25, 0.88);
    lan.position.set(lx, ly - 0.22, lz);
    g.add(lan);
  }
  return g;
}

function createSecretKeepsake(sec, mats) {
  const g = new THREE.Group();
  g.position.set(sec.x, sec.y, sec.z);

  // Small ornate alabaster & gold reliquary plinth tucked inside the nook
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 0.45, 8), mats.shared.marble);
  base.position.y = 0.22;
  g.add(base);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.05, 6, 18), mats.shared.brassGold);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.46;
  g.add(ring);

  // Floating luminous Starlight Keepsake Orb
  const gemMat = new THREE.MeshStandardMaterial({
    color: 0xffe89e,
    emissive: 0xffbf4d,
    emissiveIntensity: 1.5,
    roughness: 0.16,
    metalness: 0.4,
  });
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.36, 0), gemMat);
  gem.position.y = 1.25;
  g.add(gem);

  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.032, 6, 20), mats.shared.brassGold);
  halo.position.y = 1.25;
  g.add(halo);

  // Subtle beacon pillar — flares bright tall cyan-gold when Astral Resonance Sense pulses!
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe594,
    transparent: true,
    opacity: 0.12,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.48, 22, 10, 1, true), beamMat);
  beam.position.y = 11.2;
  g.add(beam);

  return { data: sec, group: g, gem, halo, gemMat, beam, beamMat };
}

export function buildTsushimaWorld(scene, world, mats, isSoftwareGl) {
  const enableShadows = !isSoftwareGl;
  const root = new THREE.Group();
  scene.add(root);

  const terrain = buildIslandTerrain(mats, enableShadows);
  root.add(terrain.mesh);

  const grass = buildPampasGrassField(world, mats, isSoftwareGl);
  root.add(grass.mesh);

  const flora = buildForestAndCrystals(world, mats);
  root.add(flora.group);

  const skyIslands = buildFloatingSkyIslands(mats);
  root.add(skyIslands.group);

  const mountains = buildDistantMountainRing(mats);
  root.add(mountains.group);

  const windLeaves = buildWindAndLeavesSystem(isSoftwareGl);
  root.add(windLeaves.group);

  // Monumental Astral Spire Sanctuary directly ahead of spawn vista!
  const spireSanctuary = createAstralSpireSanctuary(mats, enableShadows);
  spireSanctuary.group.position.set(0, terrainHeightAt(0, -23) - 0.2, -23);
  root.add(spireSanctuary.group);

  // Ancient Alabaster & Gold Astral Archways framing trails and Alley Entrances!
  const archDefs = [
    { x: 0, z: 18, ry: 0, sc: 1.18 },          // Spawn framing Astral Archway
    { x: -9.5, z: 34.5, ry: 1.12, sc: 0.92 },  // Inviting Lantern Market Alley Entrance Arch visible from Spawn!
    { x: 0, z: -2, ry: 0, sc: 1.06 },          // Sanctuary Approach Arch
    { x: -38, z: -16, ry: -0.95, sc: 0.98 },   // Luofu Ridge Arch
    { x: -48, z: -24, ry: -0.95, sc: 1.02 },   // Luofu Summit Arch
    { x: 30, z: -6, ry: Math.PI / 2, sc: 0.95 }, // Jade Labyrinth Arch
    { x: -46, z: 72, ry: 0.45, sc: 1.55 },     // Giant Sea Astral Arch standing in Sapphire Bay
  ];
  for (const t of archDefs) {
    const gate = createAstralArchGate(mats, t.sc, enableShadows);
    const ty = Math.max(SEA_LEVEL - 0.4, terrainHeightAt(t.x, t.z));
    gate.position.set(t.x, ty - 0.15, t.z);
    gate.rotation.y = t.ry;
    root.add(gate);
  }

  // Alabaster Starlight Roadway & Alley Lamps
  const lanternCoords = [
    [-4.2, 26], [4.2, 26], [-4.2, 8], [4.2, 8],
    [-6.5, -12], [6.5, -12], [-18, 41], [-27, 49],
    [-14, 49], [-24, 37], [16, -56], [44, -12],
  ];
  for (const [lx, lz] of lanternCoords) {
    const lan = createStarlightLamp(mats);
    lan.position.set(lx, terrainHeightAt(lx, lz) - 0.06, lz);
    root.add(lan);
  }

  // Build Navigable Lantern Market Townhouses, Vaulted Secret Tunnels, Ruin Crevice Walls & Overhead Lantern Strings!
  const districtDisposables = [];
  if (world.alleyDistricts) {
    for (const th of world.alleyDistricts.townhouses) {
      const built = createAlleyTownhouse(th, mats, enableShadows);
      root.add(built.group);
      districtDisposables.push(built);
    }
    for (const tun of world.alleyDistricts.secretTunnels) {
      const built = createSecretTunnel(tun, mats, enableShadows);
      root.add(built.group);
      districtDisposables.push(built);
    }
    for (const rw of world.alleyDistricts.ruinWalls) {
      root.add(createRuinCreviceWall(rw, mats, enableShadows));
    }
    for (const ls of world.alleyDistricts.lanternStrings) {
      root.add(createAlleyLanternString(ls, mats));
    }
  }

  // Skyview Towers
  for (const st of world.structures) {
    if (st.kind === 'watchtower') {
      const wt = createSkyviewTower(mats, enableShadows);
      wt.position.set(st.x, st.y - 0.15, st.z);
      root.add(wt);
    }
  }

  // Interactive Open-World Exploration Landmarks
  const shrines = world.shrines.map((sh) => {
    const obj = createSpaceAnchor(sh, mats, enableShadows);
    root.add(obj.group);
    return obj;
  });

  const secrets = (world.secrets || []).map((sec) => {
    const obj = createSecretKeepsake(sec, mats);
    root.add(obj.group);
    return obj;
  });

  const bambooStands = world.bambooStrikes.map((bs) => {
    const obj = createAetherCrystalStand(bs, mats);
    root.add(obj.group);
    return obj;
  });

  const hotSprings = world.hotSprings.map((sp) => {
    const obj = createFairySpringLandmark(sp, mats);
    root.add(obj.group);
    return obj;
  });

  function update(worldState, time) {
    const gustStrength = worldState.windGustTimer > 0 ? 1.0 + Math.min(1.5, worldState.windGustTimer * 0.7) : 0.85;
    grass.uniforms.uTime.value = time;
    grass.uniforms.uWindDir.value.set(Math.sin(worldState.windAngle), Math.cos(worldState.windAngle));
    grass.uniforms.uWindStrength.value = gustStrength;
    grass.uniforms.uPlayerPos.value.set(worldState.player.x, worldState.player.y, worldState.player.z);

    skyIslands.update(time);
    spireSanctuary.update(time);
    windLeaves.update(worldState, time);

    // Space Anchors
    for (let i = 0; i < shrines.length; i++) {
      const sObj = shrines[i];
      const d = worldState.shrines[i];
      sObj.orb.rotation.y = time * (d.honored ? 2.4 : 0.8);
      sObj.orb.position.y = 4.35 + Math.sin(time * 2.5 + i) * 0.12;
      sObj.halo.rotation.z = time * (d.honored ? 1.4 : 0.45);
      if (d.honored) {
        sObj.orbMat.color.setHex(0x88f8ff);
        sObj.orbMat.emissive.setHex(0x38e5ff);
        sObj.orbMat.emissiveIntensity = 1.85 + Math.sin(time * 4) * 0.25;
        sObj.beamMat.color.setHex(0x76f4ff);
        sObj.beamMat.opacity = 0.24 + Math.sin(time * 2.4) * 0.05;
      } else {
        sObj.orbMat.color.setHex(0xffe094);
        sObj.orbMat.emissive.setHex(0xffa83b);
        sObj.orbMat.emissiveIntensity = 0.85;
        sObj.beamMat.color.setHex(0xffcf70);
        sObj.beamMat.opacity = 0.09 + Math.sin(time * 2.0) * 0.03;
      }
    }

    // Hidden Secret Keepsakes — flare tall golden-cyan beacons during Astral Resonance Sense!
    const senseBoost = worldState.sensePulseTimer > 0 ? Math.min(1, worldState.sensePulseTimer / 1.5) : 0;
    for (let i = 0; i < secrets.length; i++) {
      const kObj = secrets[i];
      const d = worldState.secrets[i];
      kObj.gem.rotation.y = time * (d.found ? 0.6 : 2.1);
      kObj.gem.position.y = 1.25 + Math.sin(time * 2.6 + i) * 0.12;
      kObj.halo.rotation.x = time * 1.2 + i;
      kObj.halo.rotation.y = time * 1.5;
      if (d.found) {
        kObj.gemMat.color.setHex(0x7cf5ff);
        kObj.gemMat.emissive.setHex(0x28c7d9);
        kObj.gemMat.emissiveIntensity = 0.65;
        kObj.beam.visible = false;
      } else {
        kObj.gemMat.color.setHex(0xffe89e);
        kObj.gemMat.emissive.setHex(0xffb845);
        kObj.gemMat.emissiveIntensity = 1.45 + senseBoost * 1.2;
        kObj.beam.visible = true;
        kObj.beamMat.opacity = 0.06 + senseBoost * 0.34;
        kObj.beam.scale.set(1 + senseBoost * 0.6, 0.35 + senseBoost * 0.95, 1 + senseBoost * 0.6);
      }
    }

    // Harmonic Aether Wind Chimes (resonate smoothly when rung!)
    for (let i = 0; i < bambooStands.length; i++) {
      const bObj = bambooStands[i];
      const d = worldState.bambooStrikes[i];
      if (d.sliced) {
        bObj.upperGroup.position.set(0, 1.75 + Math.sin(time * 3.4 + i) * 0.14, 0);
        bObj.upperGroup.rotation.set(0, time * 1.8, 0);
      } else {
        bObj.upperGroup.position.set(0, 1.48 + Math.sin(time * 2.2 + i) * 0.06, 0);
        bObj.upperGroup.rotation.set(0, time * 0.35, 0);
      }
    }

    // Celestial Fairy Spring rising mist rings
    for (let i = 0; i < hotSprings.length; i++) {
      const hObj = hotSprings[i];
      for (let w = 0; w < hObj.steamWisps.length; w++) {
        const phase = (time * 0.28 + w / hObj.steamWisps.length) % 1;
        const wisp = hObj.steamWisps[w];
        wisp.position.y = 0.2 + phase * 3.1;
        const sc = 0.65 + phase * 0.95;
        wisp.scale.set(sc, sc, 1);
      }
    }
  }

  function dispose() {
    terrain.dispose();
    grass.dispose();
    flora.dispose();
    skyIslands.dispose();
    mountains.dispose();
    windLeaves.dispose();
    for (const d of districtDisposables) d.dispose();
    for (const s of shrines) { s.orbMat.dispose(); s.beamMat.dispose(); }
    for (const sec of secrets) { sec.gemMat.dispose(); sec.beamMat.dispose(); }
    for (const b of bambooStands) b.bambooMat.dispose();
    for (const h of hotSprings) { h.waterMat.dispose(); h.steamMat.dispose(); h.rockMat.dispose(); }
  }

  return { root, update, dispose };
}
