// 100% Procedural 3D World & Landmark Builder across all 9 Chapters of Realmwalker.
// Builds chunked chapter geometry (ground promenades, bridges, distant mountain ridges,
// instanced multi-part procedural trees, chapter-unique composite landmarks, and all
// interactive 3D gameplay props: platforms, moving ferries, crumblers, springs, crates,
// switches, bridges, wind updrafts, hazards, checkpoints, shrines, relics, and chimes).

import * as THREE from 'three';
import {
  ZONES,
  ZONE_WIDTH,
  WORLD_SCALE as S,
  CHASMS,
  groundYAt,
  deckHalfWidthAt,
} from '../game/level.js';

function toX(x) { return x * S; }
function toY(y) { return -y * S; }
function toZ(z) { return (z || 0) * S; }

function seeded(n) {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return v - Math.floor(v);
}

// Compute contiguous ground spans within [xStart, xEnd] skipping CHASMS
function getSolidSpans(xStart, xEnd) {
  let spans = [[xStart, xEnd]];
  for (const ch of CHASMS) {
    if (ch.x1 <= xStart || ch.x0 >= xEnd) continue;
    const next = [];
    for (const [a, b] of spans) {
      if (ch.x1 <= a || ch.x0 >= b) {
        next.push([a, b]);
      } else {
        if (ch.x0 > a + 8) next.push([a, Math.max(a, ch.x0)]);
        if (ch.x1 < b - 8) next.push([Math.min(b, ch.x1), b]);
      }
    }
    spans = next;
  }
  return spans;
}

// Build a sculpted ground promenade slab following groundYAt(x) with beveled stone apron & deep piers
function buildGroundSpanMesh(x0, x1, halfZUnits, zone, mats, enableShadows) {
  const group = new THREE.Group();
  const step = 120;
  const count = Math.max(1, Math.ceil((x1 - x0) / step));
  const segW = (x1 - x0) / count;
  const deckW = halfZUnits * 2 * S;
  const topMat = mats.makeStoneDeckMaterial(zone.groundTop, Math.max(1, Math.round(segW * S / 2.2)), 2);
  const sideMat = mats.getStandard(`gmid_${zone.id}`, {
    color: new THREE.Color(zone.groundMid),
    roughness: 0.88,
    metalness: 0.05,
  });
  const baseMat = mats.getStandard(`gbase_${zone.id}`, {
    color: new THREE.Color(zone.ground),
    roughness: 0.92,
    metalness: 0.04,
  });
  const trimMat = mats.getStandard(`gacc_${zone.id}`, {
    color: new THREE.Color(zone.accent),
    roughness: 0.45,
    metalness: 0.18,
  });

  // Top walkable stone segments + lower stone substructure
  for (let i = 0; i < count; i++) {
    const sx0 = x0 + i * segW;
    const sx1 = sx0 + segW;
    const midX = (sx0 + sx1) * 0.5;
    const y0 = toY(groundYAt(sx0));
    const y1 = toY(groundYAt(sx1));
    const midY = (y0 + y1) * 0.5;
    const dx = (sx1 - sx0) * S;
    const dy = y1 - y0;
    const slopeLen = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);

    const slabGeo = new THREE.BoxGeometry(slopeLen + 0.06, 0.42, deckW);
    const slab = new THREE.Mesh(slabGeo, [sideMat, sideMat, topMat, baseMat, sideMat, sideMat]);
    slab.position.set(toX(midX), midY - 0.21, 0);
    slab.rotation.z = angle;
    slab.receiveShadow = enableShadows;
    group.add(slab);

    // Sculpted side curb stones (north & south promenade edges)
    const curbGeo = new THREE.BoxGeometry(slopeLen + 0.04, 0.26, 0.34);
    for (const side of [-1, 1]) {
      const curb = new THREE.Mesh(curbGeo, sideMat);
      curb.position.set(toX(midX), midY + 0.06, side * (deckW * 0.5 - 0.16));
      curb.rotation.z = angle;
      curb.receiveShadow = enableShadows;
      group.add(curb);
    }

    // Accent center runner inlay strip (disjoint Y +0.025 to prevent Z-fighting)
    const stripGeo = new THREE.BoxGeometry(slopeLen, 0.03, 0.44);
    const strip = new THREE.Mesh(stripGeo, trimMat);
    strip.position.set(toX(midX), midY + 0.015, 0);
    strip.rotation.z = angle;
    group.add(strip);

    // Masonry foundation pier plunging into the sea/cloudsea below every ~2 segments
    if (i % 2 === 0) {
      const pierH = midY + 4.4;
      const pierGeo = new THREE.BoxGeometry(Math.min(2.6, dx * 0.72), pierH, deckW * 0.88);
      const pier = new THREE.Mesh(pierGeo, baseMat);
      pier.position.set(toX(midX), midY - 0.42 - pierH * 0.5, 0);
      group.add(pier);
    }
  }

  // Carved stone balustrade posts along Chapter I safe courtyard edges
  if (zone.guardRails) {
    const postGeo = new THREE.BoxGeometry(0.28, 0.82, 0.28);
    const railGeo = new THREE.BoxGeometry(3.8, 0.14, 0.2);
    const postMat = mats.shared.stoneBase;
    for (let px = x0 + 70; px < x1 - 50; px += 110) {
      const py = toY(groundYAt(px));
      for (const side of [-1, 1]) {
        const pz = side * (deckW * 0.5 - 0.18);
        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(toX(px), py + 0.41, pz);
        group.add(post);
        if (px + 110 < x1 - 50) {
          const rail = new THREE.Mesh(railGeo, postMat);
          rail.position.set(toX(px + 55), py + 0.74, pz);
          group.add(rail);
        }
      }
    }
  }

  return group;
}

// Composite 3-12 part Landmark Builders (ZERO single primitives!)
function createWindmillLandmark(mats, scale = 1) {
  const g = new THREE.Group();
  // 1. Stepped masonry foundation
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.7 * scale, 2.2 * scale, 1.4 * scale, 8), mats.shared.stoneBase);
  plinth.position.y = 0.7 * scale;
  g.add(plinth);
  // 2. Tapered timber & stucco tower body
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.05 * scale, 1.65 * scale, 5.8 * scale, 8), mats.shared.marble);
  tower.position.y = 4.2 * scale;
  g.add(tower);
  // 3. Timber collar ring
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(1.22 * scale, 1.22 * scale, 0.35 * scale, 8), mats.shared.darkTimber);
  collar.position.y = 7.0 * scale;
  g.add(collar);
  // 4. Conical terracotta roof cap
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.45 * scale, 1.9 * scale, 8), mats.shared.crimsonLacquer);
  roof.position.y = 8.1 * scale;
  g.add(roof);
  // 5. Rotating 4-sail rotor hub
  const rotor = new THREE.Group();
  rotor.position.set(0, 6.4 * scale, 1.25 * scale);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28 * scale, 0.28 * scale, 0.5 * scale, 8), mats.shared.darkIron);
  hub.rotation.x = Math.PI / 2;
  rotor.add(hub);
  for (let i = 0; i < 4; i++) {
    const armGroup = new THREE.Group();
    armGroup.rotation.z = (i * Math.PI) / 2;
    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.14 * scale, 4.0 * scale, 0.12 * scale), mats.shared.darkTimber);
    spar.position.y = 2.0 * scale;
    armGroup.add(spar);
    const sail = new THREE.Mesh(new THREE.BoxGeometry(0.92 * scale, 3.1 * scale, 0.04 * scale), mats.shared.clothCream);
    sail.position.set(0.46 * scale, 2.25 * scale, 0.04 * scale);
    armGroup.add(sail);
    rotor.add(armGroup);
  }
  g.add(rotor);
  return { group: g, rotor };
}

function createToriiGateLandmark(mats, scale = 1) {
  const g = new THREE.Group();
  const halfSpan = 3.2 * scale;
  const h = 6.2 * scale;
  for (const side of [-1, 1]) {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.46 * scale, 0.56 * scale, 0.8 * scale, 8), mats.shared.darkIron);
    plinth.position.set(0, 0.4 * scale, side * halfSpan);
    g.add(plinth);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * scale, 0.38 * scale, h, 10), mats.shared.crimsonLacquer);
    pillar.position.set(0, h * 0.5 + 0.4 * scale, side * halfSpan);
    g.add(pillar);
  }
  // Nuki lower crossbeam
  const nuki = new THREE.Mesh(new THREE.BoxGeometry(0.34 * scale, 0.42 * scale, halfSpan * 2.55), mats.shared.crimsonLacquer);
  nuki.position.y = h - 0.85 * scale;
  g.add(nuki);
  // Kasagi upper curved lintel + dark cap
  const kasagi = new THREE.Mesh(new THREE.BoxGeometry(0.64 * scale, 0.55 * scale, halfSpan * 2.95), mats.shared.crimsonLacquer);
  kasagi.position.y = h + 0.35 * scale;
  g.add(kasagi);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.76 * scale, 0.24 * scale, halfSpan * 3.12), mats.shared.darkIron);
  cap.position.y = h + 0.72 * scale;
  g.add(cap);
  // Central golden crest plaque
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.44 * scale, 0.95 * scale, 0.72 * scale), mats.shared.brassGold);
  plaque.position.y = h - 0.25 * scale;
  g.add(plaque);
  return g;
}

function createAqueductArchLandmark(mats, scale = 1) {
  const g = new THREE.Group();
  const stone = mats.shared.stoneBase;
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x62d4c8,
    emissive: 0x2a8f85,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.72,
    roughness: 0.15,
  });
  for (let i = -1; i <= 1; i++) {
    const col = new THREE.Mesh(new THREE.BoxGeometry(1.2 * scale, 8.5 * scale, 1.3 * scale), stone);
    col.position.set(i * 4.4 * scale, 4.25 * scale, 0);
    g.add(col);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.55 * scale, 0.45 * scale, 1.65 * scale), mats.shared.marble);
    cap.position.set(i * 4.4 * scale, 8.5 * scale, 0);
    g.add(cap);
  }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(11.6 * scale, 1.1 * scale, 1.6 * scale), stone);
  deck.position.y = 9.1 * scale;
  g.add(deck);
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(11.8 * scale, 0.36 * scale, 1.85 * scale), mats.shared.marble);
  parapet.position.y = 9.8 * scale;
  g.add(parapet);
  // Animated-look jade waterfall ribbons pouring from top arches
  for (const wx of [-2.2, 2.2]) {
    const fall = new THREE.Mesh(new THREE.BoxGeometry(1.35 * scale, 9.2 * scale, 0.22 * scale), waterMat);
    fall.position.set(wx * scale, 4.3 * scale, 0.55 * scale);
    g.add(fall);
  }
  return g;
}

function createPagodaLanternHouse(mats, scale = 1) {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(4.2 * scale, 1.0 * scale, 4.2 * scale), mats.shared.stoneBase);
  base.position.y = 0.5 * scale;
  g.add(base);
  for (let tier = 0; tier < 3; tier++) {
    const s = 1 - tier * 0.2;
    const y0 = (1.0 + tier * 2.5) * scale;
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.2 * s * scale, 2.1 * scale, 3.2 * s * scale), mats.shared.darkTimber);
    body.position.y = y0 + 1.05 * scale;
    g.add(body);
    // Warm glowing shoji window band
    const win = new THREE.Mesh(new THREE.BoxGeometry(3.32 * s * scale, 0.85 * scale, 2.2 * s * scale), mats.shared.amberGlow);
    win.position.y = y0 + 1.1 * scale;
    g.add(win);
    // Swept eave roof
    const eave = new THREE.Mesh(new THREE.ConeGeometry(3.15 * s * scale, 1.05 * scale, 4), mats.shared.darkIron);
    eave.rotation.y = Math.PI / 4;
    eave.position.y = y0 + 2.45 * scale;
    g.add(eave);
  }
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08 * scale, 0.16 * scale, 1.6 * scale, 6), mats.shared.brassGold);
  spire.position.y = 9.5 * scale;
  g.add(spire);
  return g;
}

function createCrystalClusterLandmark(mats, scale = 1, isIce = false) {
  const g = new THREE.Group();
  const crystalMat = isIce ? mats.shared.iceCrystal : mats.shared.cyanCrystal;
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.7 * scale, 0), mats.shared.darkIron);
  rock.scale.set(1.3, 0.65, 1.2);
  rock.position.y = 0.5 * scale;
  g.add(rock);

  const shards = [
    { x: 0, z: 0, h: 6.4, r: 0.72, rx: 0.08, rz: -0.05 },
    { x: 1.0, z: 0.5, h: 4.5, r: 0.54, rx: 0.22, rz: -0.28 },
    { x: -1.1, z: -0.4, h: 4.8, r: 0.58, rx: -0.18, rz: 0.24 },
    { x: 0.3, z: -1.0, h: 3.6, r: 0.46, rx: -0.30, rz: -0.10 },
    { x: -0.5, z: 0.9, h: 3.2, r: 0.42, rx: 0.26, rz: 0.18 },
  ];
  for (const s of shards) {
    const shard = new THREE.Mesh(new THREE.ConeGeometry(s.r * scale, s.h * scale, 5), crystalMat);
    shard.position.set(s.x * scale, s.h * 0.48 * scale, s.z * scale);
    shard.rotation.set(s.rx, 0.4, s.rz);
    g.add(shard);
  }
  return g;
}

function createMarbleColonnadeLandmark(mats, scale = 1) {
  const g = new THREE.Group();
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(8.2 * scale, 0.7 * scale, 2.4 * scale), mats.shared.marble);
  plinth.position.y = 0.35 * scale;
  g.add(plinth);
  for (let i = -1.5; i <= 1.5; i += 1) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * scale, 0.38 * scale, 5.4 * scale, 10), mats.shared.marble);
    col.position.set(i * 2.2 * scale, 3.4 * scale, 0);
    g.add(col);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.46 * scale, 0.44 * scale, 0.24 * scale, 10), mats.shared.brassGold);
    ring.position.set(i * 2.2 * scale, 6.0 * scale, 0);
    g.add(ring);
  }
  const architrave = new THREE.Mesh(new THREE.BoxGeometry(8.4 * scale, 0.72 * scale, 2.2 * scale), mats.shared.marble);
  architrave.position.y = 6.5 * scale;
  g.add(architrave);
  const goldTrim = new THREE.Mesh(new THREE.BoxGeometry(8.55 * scale, 0.22 * scale, 2.35 * scale), mats.shared.brassGold);
  goldTrim.position.y = 6.96 * scale;
  g.add(goldTrim);
  return g;
}

function createCelestialAstrolabeLandmark(mats, scale = 1) {
  const g = new THREE.Group();
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.5 * scale, 2.1 * scale, 2.2 * scale, 8), mats.shared.marble);
  pedestal.position.y = 1.1 * scale;
  g.add(pedestal);
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(3.4 * scale, 0.16 * scale, 8, 28), mats.shared.brassGold);
  outerRing.position.y = 5.8 * scale;
  g.add(outerRing);
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(2.3 * scale, 0.12 * scale, 8, 24), mats.shared.cyanCrystal);
  innerRing.position.y = 5.8 * scale;
  innerRing.rotation.x = Math.PI * 0.35;
  g.add(innerRing);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.85 * scale, 0), mats.shared.amberGlow);
  core.position.y = 5.8 * scale;
  g.add(core);
  return { group: g, outerRing, innerRing, core };
}

// Build instanced multi-part procedural tree grove for a chapter (trunk + 2 layered canopy crowns)
function buildTreeGrove(zone, mats, positions) {
  const group = new THREE.Group();
  const count = positions.length;
  if (count === 0) return group;

  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.34, 2.7, 7);
  trunkGeo.translate(0, 1.35, 0);
  const crownLowGeo = new THREE.IcosahedronGeometry(1.48, 1);
  crownLowGeo.scale(1.08, 0.88, 1.05);
  crownLowGeo.translate(-0.12, 3.05, 0.06);
  const crownTopGeo = new THREE.IcosahedronGeometry(1.06, 1);
  crownTopGeo.scale(1.04, 0.92, 1.04);
  crownTopGeo.translate(0.36, 3.92, -0.22);

  const isBlossom = zone.index === 0;
  const isCrimson = zone.index === 6;
  const isFrost = zone.index === 7;
  const isGrotto = zone.index === 5;
  const baseCrownHex = isBlossom
    ? '#f7b8c4'
    : isCrimson
      ? '#d84f3c'
      : isFrost
        ? '#5b8a9e'
        : isGrotto
          ? '#2c7e8c'
          : zone.dark
            ? '#2a4659'
            : '#4d8a68';

  const trunkMesh = new THREE.InstancedMesh(trunkGeo, mats.shared.darkTimber, count);
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.78,
    metalness: 0.04,
  });
  const crownLow = new THREE.InstancedMesh(crownLowGeo, crownMat, count);
  const crownTop = new THREE.InstancedMesh(crownTopGeo, crownMat, count);

  const dummy = new THREE.Object3D();
  const baseCol = new THREE.Color(baseCrownHex);
  const tintCol = new THREE.Color();

  for (let i = 0; i < count; i++) {
    const p = positions[i];
    const sc = (0.85 + seeded(p.x * 0.7 + i) * 0.34) * (p.scale || 1);
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(0, seeded(i * 11.3 + p.x) * Math.PI * 2, 0);
    dummy.scale.set(sc, sc * (0.92 + seeded(i * 5.1) * 0.2), sc);
    dummy.updateMatrix();
    trunkMesh.setMatrixAt(i, dummy.matrix);
    crownLow.setMatrixAt(i, dummy.matrix);
    crownTop.setMatrixAt(i, dummy.matrix);

    const hShift = (seeded(i * 7.7) - 0.5) * 0.05;
    const lShift = (seeded(i * 3.3) - 0.5) * 0.14;
    tintCol.copy(baseCol).offsetHSL(hShift, 0, lShift);
    crownLow.setColorAt(i, tintCol);
    tintCol.offsetHSL(0, 0, 0.08);
    crownTop.setColorAt(i, tintCol);
  }

  trunkMesh.instanceMatrix.needsUpdate = true;
  crownLow.instanceMatrix.needsUpdate = true;
  crownTop.instanceMatrix.needsUpdate = true;
  if (crownLow.instanceColor) crownLow.instanceColor.needsUpdate = true;
  if (crownTop.instanceColor) crownTop.instanceColor.needsUpdate = true;
  trunkMesh.computeBoundingSphere();
  crownLow.computeBoundingSphere();
  crownTop.computeBoundingSphere();

  group.add(trunkMesh, crownLow, crownTop);
  return group;
}

// Build interactive composite 3D Shrine (dais + 4 pillars + pagoda roof + lantern core + beacon beam)
function createShrineObject(sh, mats) {
  const g = new THREE.Group();
  g.position.set(toX(sh.x), toY(sh.y), toZ(sh.z));

  const dais1 = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.32, 2.6), mats.shared.stoneBase);
  dais1.position.y = 0.16;
  g.add(dais1);
  const dais2 = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.24, 2.0), mats.shared.marble);
  dais2.position.y = 0.44;
  g.add(dais2);

  for (const sx of [-0.75, 0.75]) {
    for (const sz of [-0.75, 0.75]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 2.5, 8), mats.shared.crimsonLacquer);
      col.position.set(sx, 1.8, sz);
      g.add(col);
    }
  }

  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.05, 0.95, 4), mats.shared.darkIron);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 3.55;
  g.add(roof);
  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), mats.shared.brassGold);
  finial.position.y = 4.25;
  g.add(finial);

  const coreMat = new THREE.MeshStandardMaterial({
    color: 0xd8d2c5,
    emissive: 0xffa644,
    emissiveIntensity: 0.08,
    roughness: 0.25,
    metalness: 0.1,
  });
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.46, 0), coreMat);
  core.position.y = 1.95;
  g.add(core);

  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xffd278,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const halo = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.05, 6, 24), haloMat);
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 1.95;
  g.add(halo);

  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffe49e,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.65, 22, 10, 1, true), beamMat);
  beam.position.y = 13.5;
  beam.visible = false;
  g.add(beam);

  return { data: sh, group: g, core, coreMat, halo, haloMat, beam, beamMat };
}

function createCheckpointObject(cp, mats) {
  const g = new THREE.Group();
  g.position.set(toX(cp.x), toY(cp.y), toZ(cp.z) - 2.6);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.36, 6), mats.shared.stoneBase);
  base.position.y = 0.18;
  g.add(base);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 2.3, 6), mats.shared.darkTimber);
  pole.position.y = 1.4;
  g.add(pole);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.72), mats.shared.darkTimber);
  arm.position.set(0, 2.48, 0.32);
  g.add(arm);

  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xe6decb,
    emissive: 0xffb347,
    emissiveIntensity: 0.05,
    roughness: 0.4,
  });
  const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), lanternMat);
  lantern.position.set(0, 2.15, 0.62);
  g.add(lantern);

  return { data: cp, group: g, lantern, lanternMat };
}

function createSpringObject(sp, mats) {
  const g = new THREE.Group();
  const baseY = toY(groundYAt(sp.x) + sp.y);
  g.position.set(toX(sp.x), baseY, toZ(sp.z));

  const ring = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.48, 0.28, 12), mats.shared.darkTimber);
  ring.position.y = 0.14;
  g.add(ring);
  const coil = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.12, 6, 16), mats.shared.brassGold);
  coil.rotation.x = Math.PI / 2;
  coil.position.y = 0.42;
  g.add(coil);

  const capGroup = new THREE.Group();
  capGroup.position.y = 0.72;
  const cushion = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.32, 0.26, 12), mats.shared.crimsonLacquer);
  capGroup.add(cushion);
  const topTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.86, 0.86, 0.30, 12), mats.shared.clothCream);
  capGroup.add(topTrim);
  g.add(capGroup);

  return { data: sp, group: g, capGroup };
}

function createChimeObject(ch, mats) {
  const g = new THREE.Group();
  g.position.set(toX(ch.x), toY(ch.y), toZ(ch.z));

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 6, 12), mats.shared.brassGold);
  ring.position.y = 0.48;
  g.add(ring);

  const swingPivot = new THREE.Group();
  swingPivot.position.y = 0.38;
  const bellMat = new THREE.MeshStandardMaterial({
    color: 0xf0c46c,
    emissive: 0xff9b4a,
    emissiveIntensity: 0.42,
    roughness: 0.24,
    metalness: 0.82,
  });
  const bell = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.48, 8), bellMat);
  bell.position.y = -0.24;
  swingPivot.add(bell);

  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.56, 0.03), mats.shared.crimsonLacquer);
  ribbon.position.y = -0.76;
  swingPivot.add(ribbon);
  g.add(swingPivot);

  return { data: ch, group: g, swingPivot, bellMat };
}

function createRelicObject(rl, mats) {
  const g = new THREE.Group();
  g.position.set(toX(rl.x), toY(rl.y), toZ(rl.z));

  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.54, 0), mats.shared.cyanCrystal);
  g.add(gem);
  const orbit1 = new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.045, 6, 20), mats.shared.brassGold);
  g.add(orbit1);
  const orbit2 = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.035, 6, 18), mats.shared.amberGlow);
  orbit2.rotation.x = Math.PI / 2;
  g.add(orbit2);

  return { data: rl, group: g, gem, orbit1, orbit2 };
}

function createPlatformMesh(pl, mats, enableShadows) {
  const g = new THREE.Group();
  const w = (pl.x1 - pl.x0) * S;
  const d = (pl.depth || 130) * S;
  const cx = toX((pl.x0 + pl.x1) * 0.5);
  const cy = toY(pl.y);
  const cz = toZ(pl.z);
  g.position.set(cx, cy, cz);

  const topMat =
    pl.style === 'eave'
      ? mats.shared.crimsonLacquer
      : pl.style === 'marble'
        ? mats.shared.marble
        : pl.style === 'crystal'
          ? mats.shared.cyanCrystal
          : mats.shared.stoneBase;
  const bodyMat =
    pl.style === 'eave'
      ? mats.shared.darkTimber
      : pl.style === 'marble'
        ? mats.shared.stoneBase
        : pl.style === 'crystal'
          ? mats.shared.darkIron
          : mats.shared.warmTimber;

  const topSlab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.34, d), topMat);
  topSlab.position.y = -0.17;
  topSlab.receiveShadow = enableShadows;
  topSlab.castShadow = enableShadows;
  g.add(topSlab);

  const under = new THREE.Mesh(new THREE.BoxGeometry(w * 0.92, 0.38, d * 0.9), bodyMat);
  under.position.y = -0.52;
  g.add(under);

  // Decorative architectural support brackets / arch pillars
  if (pl.style === 'arch') {
    const legH = Math.max(1.2, cy + 1.4);
    for (const sx of [-w * 0.38, w * 0.38]) {
      for (const sz of [-d * 0.36, d * 0.36]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.45, legH, 0.45), mats.shared.stoneBase);
        leg.position.set(sx, -0.52 - legH * 0.5, sz);
        g.add(leg);
      }
    }
  } else {
    // Tapered floating underside corbel trim
    const trim = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.24, d * 0.72), mats.shared.brassGold);
    trim.position.y = -0.82;
    g.add(trim);
  }

  return g;
}

function createMovingFerryObject(mp, mats, enableShadows) {
  const g = new THREE.Group();
  const w = mp.w * S;
  const d = (mp.depth || 116) * S;

  const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.32, d), mats.shared.warmTimber);
  deck.position.y = -0.16;
  deck.receiveShadow = enableShadows;
  g.add(deck);
  const hull = new THREE.Mesh(new THREE.BoxGeometry(w * 0.86, 0.38, d * 0.84), mats.shared.crimsonLacquer);
  hull.position.y = -0.5;
  g.add(hull);
  for (const sx of [-w * 0.44, w * 0.44]) {
    const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), mats.shared.amberGlow);
    lamp.position.set(sx, 0.42, -d * 0.42);
    g.add(lamp);
  }
  g.position.set(toX(mp.x), toY(mp.y), toZ(mp.z));
  return { data: mp, group: g };
}

function createCrumblerObject(cm, mats, enableShadows) {
  const g = new THREE.Group();
  const w = (cm.x1 - cm.x0) * S;
  const d = (cm.depth || 116) * S;
  const mat = new THREE.MeshStandardMaterial({
    color: 0xc9bfb0,
    roughness: 0.88,
    metalness: 0.06,
    transparent: true,
    opacity: 1,
  });
  const slab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.36, d), mat);
  slab.position.y = -0.18;
  slab.receiveShadow = enableShadows;
  g.add(slab);
  const seam = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.4, 0.14), mats.shared.darkIron);
  seam.position.y = -0.18;
  g.add(seam);
  const baseX = toX((cm.x0 + cm.x1) * 0.5);
  const baseY = toY(cm.y);
  const baseZ = toZ(cm.z);
  g.position.set(baseX, baseY, baseZ);
  return { data: cm, group: g, mat, baseX, baseY, baseZ };
}

function createCrateObject(cr, mats, enableShadows) {
  const g = new THREE.Group();
  const s = cr.w * S;
  const body = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), mats.shared.stoneBase);
  body.position.y = s * 0.5;
  body.castShadow = enableShadows;
  body.receiveShadow = enableShadows;
  g.add(body);
  const frame = new THREE.Mesh(new THREE.BoxGeometry(s * 1.04, s * 0.24, s * 1.04), mats.shared.brassGold);
  frame.position.y = s * 0.5;
  g.add(frame);
  const rune = new THREE.Mesh(new THREE.OctahedronGeometry(s * 0.26, 0), mats.shared.seafoamRune);
  rune.position.y = s * 0.5;
  g.add(rune);
  g.position.set(toX(cr.x), toY(cr.y), toZ(cr.z));
  return { data: cr, group: g };
}

function createSwitchObject(sw, mats) {
  const g = new THREE.Group();
  g.position.set(toX(sw.x), toY(sw.y), toZ(sw.z));
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.28, 0.16, 12), mats.shared.stoneBase);
  rim.position.y = 0.08;
  g.add(rim);
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x6eb5a8,
    emissive: 0x3b8f82,
    emissiveIntensity: 0.25,
    roughness: 0.35,
  });
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.16, 12), padMat);
  pad.position.y = 0.18;
  g.add(pad);
  return { data: sw, group: g, pad, padMat };
}

function createBridgeObject(br, mats, enableShadows) {
  const g = new THREE.Group();
  const w = (br.x1 - br.x0) * S;
  const d = (br.depth || 128) * S;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(w, 0.36, d), mats.shared.stoneBase);
  deck.position.y = -0.18;
  deck.receiveShadow = enableShadows;
  g.add(deck);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.16, d + 0.18), mats.shared.seafoamRune);
  trim.position.y = -0.22;
  g.add(trim);
  g.position.set(toX((br.x0 + br.x1) * 0.5), toY(br.y), toZ(br.z));
  return { data: br, group: g };
}

function createWindObject(wd, mats) {
  const g = new THREE.Group();
  const baseY = toY(groundYAt((wd.x0 + wd.x1) * 0.5));
  const h = Math.abs(wd.topY) * S;
  const r = Math.min(2.1, (wd.x1 - wd.x0) * 0.5 * S);
  g.position.set(toX((wd.x0 + wd.x1) * 0.5), baseY, toZ(wd.z));

  const vent = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.82, r * 0.96, 0.24, 12), mats.shared.stoneBase);
  vent.position.y = 0.12;
  g.add(vent);

  // Graceful rising translucent air-current rings (never creates a vertical screen-splitting seam!)
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xe6fbff,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const rings = [];
  for (let i = 0; i < 4; i++) {
    const ringGeo = new THREE.TorusGeometry(r * (0.58 + (i % 2) * 0.16), 0.045, 6, 20);
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = (i / 4) * h;
    g.add(ring);
    rings.push(ring);
  }

  // Floating kite / wind vane inside updraft
  const kite = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), mats.shared.clothCream);
  kite.scale.set(1.4, 0.22, 1.0);
  kite.position.y = h * 0.5;
  g.add(kite);

  return { data: wd, group: g, rings, ringMat, height: h, kite, baseY };
}

function createHazardObject(hz, mats) {
  const g = new THREE.Group();
  const baseY = toY(groundYAt(hz.x) + hz.y);
  g.position.set(toX(hz.x), baseY, toZ(hz.z));
  const mat = hz.kind === 'ember'
    ? mats.shared.emberHazard
    : hz.kind === 'brine'
      ? mats.shared.brineHazard
      : mats.shared.cyanCrystal;
  const base = new THREE.Mesh(new THREE.BoxGeometry(hz.w * S, 0.18, (hz.d || 84) * S), mats.shared.darkIron);
  base.position.y = 0.09;
  g.add(base);

  const spikes = 7;
  for (let i = 0; i < spikes; i++) {
    const sx = ((i / (spikes - 1)) - 0.5) * hz.w * S * 0.82;
    const sz = (i % 2 === 0 ? -0.35 : 0.35) * ((hz.d || 84) * S * 0.5);
    const spH = (0.72 + (i % 3) * 0.24);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.24, spH, 5), mat);
    cone.position.set(sx, spH * 0.5 + 0.1, sz);
    g.add(cone);
  }
  return g;
}

export function buildProceduralWorld(scene, world, mats, enableShadows) {
  const chapterGroups = [];
  const animated = {
    windmills: [],
    astrolabes: [],
    shrines: [],
    checkpoints: [],
    springs: [],
    chimes: [],
    relics: [],
    movingPlatforms: [],
    crumblers: [],
    crates: [],
    switches: [],
    bridges: [],
    winds: [],
  };

  for (let zi = 0; zi < ZONES.length; zi++) {
    const zone = ZONES[zi];
    const cg = new THREE.Group();
    cg.name = `chapter_${zi}`;
    scene.add(cg);
    chapterGroups.push(cg);

    // 1. Continuous Ground Promenade Spans (split around chasms)
    const spans = getSolidSpans(zone.x0, zone.x1);
    for (const [a, b] of spans) {
      cg.add(buildGroundSpanMesh(a, b, zone.halfZ, zone, mats, enableShadows));
    }

    // 2. Natural Outdoor Perimeter: Flanking 3D Mountain Ridges, Coastal Cliffs & Islands
    const farHillMat = mats.getStandard(`hillFar_${zone.id}`, {
      color: new THREE.Color(zone.hillFar),
      roughness: 0.94,
      metalness: 0.02,
      flatShading: true,
    });
    const nearHillMat = mats.getStandard(`hillNear_${zone.id}`, {
      color: new THREE.Color(zone.hillNear),
      roughness: 0.90,
      metalness: 0.04,
      flatShading: true,
    });

    for (let m = 0; m < 10; m++) {
      const mx = toX(zone.x0 + 120 + m * 195 + seeded(zi * 41 + m) * 70);
      const side = m % 2 === 0 ? -1 : 1;
      const distZ = side * (22 + seeded(zi * 19 + m * 3) * 28);
      const peakH = 11 + seeded(zi * 7 + m * 13) * 18;
      const peakR = 8 + seeded(zi * 11 + m * 5) * 9;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(peakR, peakH, 6), farHillMat);
      peak.position.set(mx, peakH * 0.42 - 4.0, distZ);
      peak.rotation.y = seeded(m * 9) * Math.PI;
      cg.add(peak);

      // Secondary nearer rocky outcrop / island ledge
      const ledgeR = 3.2 + seeded(zi * 23 + m) * 2.8;
      const ledgeH = 3.5 + seeded(zi * 17 + m * 7) * 4.5;
      const ledge = new THREE.Mesh(new THREE.CylinderGeometry(ledgeR * 0.72, ledgeR * 1.15, ledgeH, 7), nearHillMat);
      ledge.position.set(mx + 2.4, ledgeH * 0.35 - 3.6, side * (11.5 + seeded(m * 15) * 7.5));
      cg.add(ledge);
    }

    // 3. Instanced Multi-Part Procedural Trees flanking the promenade
    const treePositions = [];
    for (let tx = zone.x0 + 90; tx < zone.x1 - 70; tx += 155) {
      const isBridgeChasm = CHASMS.some((c) => tx > c.x0 - 40 && tx < c.x1 + 40);
      if (isBridgeChasm) continue;
      const gy = toY(groundYAt(tx));
      const hzM = deckHalfWidthAt(tx) * S;
      for (const side of [-1, 1]) {
        if (seeded(tx * 0.13 + side * 7) < 0.72) {
          treePositions.push({
            x: toX(tx + (seeded(tx + side) - 0.5) * 30),
            y: gy - 0.15,
            z: side * (hzM + 2.4 + seeded(tx * 0.31 + side) * 5.2),
            scale: 0.9 + seeded(tx * 0.17) * 0.55,
          });
        }
      }
    }
    cg.add(buildTreeGrove(zone, mats, treePositions));

    // 4. Signature Monumental 3D Landmarks per Chapter
    if (zi === 0) {
      // Ch I: Sunlit Sakura Stone Archways framing the opening vista
      for (const lx of [390, 980, 1540]) {
        const arch = createToriiGateLandmark(mats, 1.05);
        arch.position.set(toX(lx), toY(groundYAt(lx)), 0);
        cg.add(arch);
      }
    } else if (zi === 1) {
      // Ch II: Sunken Aqueduct Giant Multi-Arch Viaducts with Jade Waterfalls
      for (const lx of [2360, 3050, 3660]) {
        const aq = createAqueductArchLandmark(mats, 1.25);
        aq.position.set(toX(lx), -3.2, -13.5);
        cg.add(aq);
      }
    } else if (zi === 2) {
      // Ch III: Giant Spinning Canvas Windmills on Emerald Bluffs
      for (const [lx, side, sc] of [[4420, -1, 1.35], [5080, 1, 1.15], [5620, -1, 1.45]]) {
        const wm = createWindmillLandmark(mats, sc);
        wm.group.position.set(toX(lx), toY(groundYAt(lx)) - 0.6, side * 12.5);
        wm.group.rotation.y = side < 0 ? 0.3 : Math.PI - 0.3;
        cg.add(wm.group);
        animated.windmills.push(wm);
      }
    } else if (zi === 3) {
      // Ch IV: Indigo Twilight Pagodas & Glowing Lantern Market Eaves
      for (const [lx, side] of [[6320, -1], [6920, 1], [7520, -1]]) {
        const pag = createPagodaLanternHouse(mats, 1.15);
        pag.position.set(toX(lx), toY(groundYAt(lx)) - 0.4, side * 11.5);
        cg.add(pag);
      }
    } else if (zi === 4) {
      // Ch V: Cloudsea Golden Marble Colonnades
      for (const [lx, side] of [[8300, -1], [9020, 1], [9640, -1]]) {
        const col = createMarbleColonnadeLandmark(mats, 1.25);
        col.position.set(toX(lx), toY(groundYAt(lx)) - 0.4, side * 10.5);
        cg.add(col);
      }
    } else if (zi === 5) {
      // Ch VI: Bioluminescent Crystal Cathedral Clusters
      for (const [lx, side, sc] of [[10360, -1, 1.4], [10950, 1, 1.25], [11540, -1, 1.55]]) {
        const crys = createCrystalClusterLandmark(mats, sc, false);
        crys.position.set(toX(lx), -2.4, side * 11.5);
        cg.add(crys);
      }
    } else if (zi === 6) {
      // Ch VII: Grand Crimson Torii Gate Avenue across the Sunset Ridge
      for (const lx of [12220, 12680, 13120, 13620]) {
        const gate = createToriiGateLandmark(mats, 1.22);
        gate.position.set(toX(lx), toY(groundYAt(lx)), 0);
        cg.add(gate);
      }
    } else if (zi === 7) {
      // Ch VIII: Aurora Fjord Ice Crystal Spires
      for (const [lx, side, sc] of [[14380, -1, 1.45], [15040, 1, 1.3], [15620, -1, 1.5]]) {
        const ice = createCrystalClusterLandmark(mats, sc, true);
        ice.position.set(toX(lx), -2.6, side * 11.8);
        cg.add(ice);
      }
    } else if (zi === 8) {
      // Ch IX: Celestial Horizon Golden Astrolabe Monuments
      for (const [lx, side] of [[16380, -1], [17040, 1], [17650, -1]]) {
        const astro = createCelestialAstrolabeLandmark(mats, 1.35);
        astro.group.position.set(toX(lx), toY(groundYAt(lx)) - 0.5, side * 12.2);
        cg.add(astro.group);
        animated.astrolabes.push(astro);
      }
    }

    // 5. Mirror Water Pools embedded flush (+0.03m above deck to prevent Z-fighting)
    for (const pool of world.pools) {
      const midX = (pool.x0 + pool.x1) * 0.5;
      if (Math.floor(midX / ZONE_WIDTH) !== zi) continue;
      const pw = (pool.x1 - pool.x0) * S;
      const pd = (pool.depth || 180) * S;
      const poolMat = new THREE.MeshStandardMaterial({
        color: pool.mirror ? 0x7bc9e0 : new THREE.Color(zone.waterColor),
        roughness: 0.08,
        metalness: 0.72,
        transparent: true,
        opacity: 0.78,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const poolMesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), poolMat);
      poolMesh.rotation.x = -Math.PI / 2;
      poolMesh.position.set(toX(midX), toY(groundYAt(midX)) + 0.035, toZ(pool.z));
      cg.add(poolMesh);
    }
  }

  // 6. Mount all Interactive 3D Gameplay Props into their owning Chapter Group
  const groupForX = (x) => {
    const idx = Math.max(0, Math.min(ZONES.length - 1, Math.floor(x / ZONE_WIDTH)));
    return chapterGroups[idx];
  };

  for (const pl of world.platforms) {
    groupForX((pl.x0 + pl.x1) * 0.5).add(createPlatformMesh(pl, mats, enableShadows));
  }
  for (const mp of world.movingPlatforms) {
    const obj = createMovingFerryObject(mp, mats, enableShadows);
    groupForX(mp.x0).add(obj.group);
    animated.movingPlatforms.push(obj);
  }
  for (const cm of world.crumblers) {
    const obj = createCrumblerObject(cm, mats, enableShadows);
    groupForX((cm.x0 + cm.x1) * 0.5).add(obj.group);
    animated.crumblers.push(obj);
  }
  for (const sp of world.springs) {
    const obj = createSpringObject(sp, mats);
    groupForX(sp.x).add(obj.group);
    animated.springs.push(obj);
  }
  for (const cr of world.crates) {
    const obj = createCrateObject(cr, mats, enableShadows);
    groupForX(cr.x).add(obj.group);
    animated.crates.push(obj);
  }
  for (const sw of world.switches) {
    const obj = createSwitchObject(sw, mats);
    groupForX(sw.x).add(obj.group);
    animated.switches.push(obj);
  }
  for (const br of world.bridges) {
    const obj = createBridgeObject(br, mats, enableShadows);
    groupForX((br.x0 + br.x1) * 0.5).add(obj.group);
    animated.bridges.push(obj);
  }
  for (const wd of world.winds) {
    const obj = createWindObject(wd, mats);
    groupForX((wd.x0 + wd.x1) * 0.5).add(obj.group);
    animated.winds.push(obj);
  }
  for (const hz of world.hazards) {
    groupForX(hz.x).add(createHazardObject(hz, mats));
  }
  for (const cp of world.checkpoints) {
    const obj = createCheckpointObject(cp, mats);
    groupForX(cp.x).add(obj.group);
    animated.checkpoints.push(obj);
  }
  for (const sh of world.shrines) {
    const obj = createShrineObject(sh, mats);
    groupForX(sh.x).add(obj.group);
    animated.shrines.push(obj);
  }
  for (const rl of world.relics) {
    const obj = createRelicObject(rl, mats);
    groupForX(rl.x).add(obj.group);
    animated.relics.push(obj);
  }
  for (const ch of world.chimes) {
    const obj = createChimeObject(ch, mats);
    groupForX(ch.x).add(obj.group);
    animated.chimes.push(obj);
  }

  function update(worldState, time) {
    // Spatial chapter culling: show active chapter +/- 1 neighbor
    const activeFloat = worldState.player.x / ZONE_WIDTH;
    for (let i = 0; i < chapterGroups.length; i++) {
      chapterGroups[i].visible = Math.abs(i - activeFloat) <= 1.75;
    }

    // Windmill sails
    for (let i = 0; i < animated.windmills.length; i++) {
      animated.windmills[i].rotor.rotation.z = -time * (0.55 + (i % 3) * 0.12);
    }

    // Celestial astrolabe rings
    for (let i = 0; i < animated.astrolabes.length; i++) {
      const a = animated.astrolabes[i];
      a.outerRing.rotation.y = time * 0.4;
      a.innerRing.rotation.z = -time * 0.7;
      a.core.rotation.y = time * 1.1;
    }

    // Moving ferries
    for (let i = 0; i < animated.movingPlatforms.length; i++) {
      const mp = animated.movingPlatforms[i];
      const d = worldState.movingPlatforms[i];
      if (d) mp.group.position.set(toX(d.x), toY(d.y), toZ(d.z));
    }

    // Crumbling slabs
    for (let i = 0; i < animated.crumblers.length; i++) {
      const cm = animated.crumblers[i];
      const d = worldState.crumblers[i];
      if (!d) continue;
      if (d.state === 'broken') {
        cm.group.visible = false;
      } else {
        cm.group.visible = true;
        if (d.state === 'shaking') {
          cm.group.position.set(
            cm.baseX + Math.sin(time * 62) * 0.14,
            cm.baseY + Math.cos(time * 54) * 0.06,
            cm.baseZ + Math.sin(time * 48) * 0.1,
          );
          cm.mat.color.setHex(0xe8a894);
        } else {
          cm.group.position.set(cm.baseX, cm.baseY, cm.baseZ);
          cm.mat.color.setHex(0xc9bfb0);
        }
      }
    }

    // Springs compression animation
    for (let i = 0; i < animated.springs.length; i++) {
      const sp = animated.springs[i];
      const d = worldState.springs[i];
      if (!d) continue;
      const c = d.compress || 0;
      sp.capGroup.position.y = 0.72 - c * 0.34;
      sp.capGroup.scale.set(1 + c * 0.16, 1 - c * 0.28, 1 + c * 0.16);
    }

    // Pushable crates
    for (let i = 0; i < animated.crates.length; i++) {
      const cr = animated.crates[i];
      const d = worldState.crates[i];
      if (d) cr.group.position.set(toX(d.x), toY(d.y), toZ(d.z));
    }

    // Pressure switches
    for (let i = 0; i < animated.switches.length; i++) {
      const sw = animated.switches[i];
      const d = worldState.switches[i];
      if (!d) continue;
      sw.pad.position.y = 0.18 - d.pressAnim * 0.08;
      sw.padMat.emissiveIntensity = 0.25 + d.pressAnim * 1.1;
    }

    // Rising bridges
    for (let i = 0; i < animated.bridges.length; i++) {
      const br = animated.bridges[i];
      const d = worldState.bridges[i];
      if (!d) continue;
      br.group.position.y = toY(d.y);
      br.group.visible = d.progress > 0.02;
    }

    // Wind updrafts
    for (let i = 0; i < animated.winds.length; i++) {
      const wd = animated.winds[i];
      const d = worldState.winds[i];
      if (!d) continue;
      const active = d.active;
      const telegraph = d.telegraph;
      wd.ringMat.opacity = active ? 0.52 : telegraph ? 0.24 : 0.08;
      const speed = active ? 0.65 : 0.15;
      for (let rIdx = 0; rIdx < wd.rings.length; rIdx++) {
        const ring = wd.rings[rIdx];
        const phase = (time * speed + rIdx / wd.rings.length) % 1;
        ring.position.y = 0.35 + phase * (wd.height - 0.5);
        const s = 0.72 + Math.sin(phase * Math.PI) * 0.38;
        ring.scale.set(s, s, 1);
        ring.rotation.z = time * (active ? 2.4 : 0.5) + rIdx;
      }
      wd.kite.position.y = Math.max(0.6, toY(d.kiteY) - wd.baseY);
      wd.kite.rotation.y = time * 2.2;
      wd.kite.rotation.z = Math.sin(time * 3.4) * 0.25;
    }

    // Checkpoints
    for (let i = 0; i < animated.checkpoints.length; i++) {
      const cp = animated.checkpoints[i];
      const d = worldState.checkpoints[i];
      if (!d) continue;
      if (d.lit) {
        cp.lanternMat.emissiveIntensity = 1.2 + Math.sin(time * 4.0) * 0.25;
        cp.lantern.rotation.y = time * 1.4;
      } else {
        cp.lanternMat.emissiveIntensity = 0.06;
      }
    }

    // Shrines
    for (let i = 0; i < animated.shrines.length; i++) {
      const sh = animated.shrines[i];
      const d = worldState.shrines[i];
      if (!d) continue;
      sh.core.rotation.y = time * (d.lit ? 1.8 : 0.45);
      sh.core.position.y = 1.95 + Math.sin(time * 2.4) * 0.14;
      if (d.lit) {
        sh.coreMat.color.setHex(0xffe7a8);
        sh.coreMat.emissiveIntensity = 1.55 + Math.sin(time * 3.8) * 0.3;
        sh.haloMat.opacity = 0.72;
        sh.halo.rotation.z = time * 1.2;
        sh.beam.visible = true;
        sh.beamMat.opacity = 0.24 + Math.sin(time * 2.6) * 0.06;
      } else {
        sh.coreMat.color.setHex(0xd8d2c5);
        sh.coreMat.emissiveIntensity = 0.12;
        sh.haloMat.opacity = 0;
        sh.beam.visible = false;
      }
    }

    // Hidden Sky Relics
    for (let i = 0; i < animated.relics.length; i++) {
      const rl = animated.relics[i];
      const d = worldState.relics[i];
      if (!d) continue;
      rl.group.visible = !d.collected;
      if (!d.collected) {
        rl.group.position.y = toY(d.y) + Math.sin(d.bobPhase) * 0.26;
        rl.gem.rotation.y = time * 1.9;
        rl.orbit1.rotation.y = time * 1.4;
        rl.orbit1.rotation.x = time * 0.9;
        rl.orbit2.rotation.z = -time * 1.6;
      }
    }

    // Musical Wind Chimes
    for (let i = 0; i < animated.chimes.length; i++) {
      const ch = animated.chimes[i];
      const d = worldState.chimes[i];
      if (!d) continue;
      ch.swingPivot.rotation.z = d.swing;
      if (d.collected) {
        ch.bellMat.emissiveIntensity = 0.1 + (d.ringAge > 0 ? d.ringAge * 1.6 : 0);
        ch.group.scale.setScalar(0.82);
      } else {
        ch.bellMat.emissiveIntensity = 0.55 + Math.sin(time * 4.2 + d.x * 0.02) * 0.2;
        ch.group.scale.setScalar(1.0);
      }
    }
  }

  return { chapterGroups, animated, update };
}
