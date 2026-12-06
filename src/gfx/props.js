// Set pieces: lighthouse, pier, buoys, galleon, kelp, coral, jellyfish, turtle,
// and the interactive pearls, checkpoint shells and the Pearl Shrine.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PEARLS, SHELLS, SHRINE } from '../level.js';
import { sea, rng, canvasTex } from './sea.js';

const lit = (o, opts) => sea(new THREE.MeshStandardMaterial({ roughness: 0.85, ...o }), opts);
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), V = new THREE.Vector3(), C = new THREE.Color();

const woodTex = canvasTex(128, 128, (c, w, h) => {
  c.fillStyle = '#8a6440'; c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) {
    c.fillStyle = `rgba(${60 + Math.random() * 40},${36 + Math.random() * 24},${18 + Math.random() * 12},${0.25 + Math.random() * 0.3})`;
    c.fillRect(0, y, w, 1 + Math.random() * 2);
  }
  c.fillStyle = 'rgba(30,18,10,.55)';
  for (let y = 0; y < h; y += 32) c.fillRect(0, y, w, 2);
}, { repeat: true });

function instanced(geo, mat, items, scene, { shadow = true } = {}) {
  const im = new THREE.InstancedMesh(geo, mat, items.length);
  items.forEach((it, i) => {
    E.set(it.rx || 0, it.ry || 0, it.rz || 0);
    S.set(it.sx ?? it.s ?? 1, it.sy ?? it.s ?? 1, it.sz ?? it.s ?? 1);
    im.setMatrixAt(i, M4.compose(V.set(it.x, it.y, it.z || 0), Q.setFromEuler(E), S));
    if (it.c !== undefined) im.setColorAt(i, C.set(it.c));
  });
  im.castShadow = shadow; im.receiveShadow = true;
  scene.add(im);
  return im;
}

export function buildProps(scene, level, bedAt, env) {
  const r = rng(11);
  const out = { anim: [], seaAnim: [] };
  const wood = lit({ map: woodTex, color: 0xffffff, roughness: 0.9 });

  // ---- Journey Sandstone Beacon Obelisk & Sanctuary Ruins (replaces literal lighthouse/cottage) ----
  {
    const stone = lit({ color: 0xd8b48e, roughness: 0.82 }, { caustics: false, rim: 0.36 });
    const darkStone = lit({ color: 0x5c4a52, roughness: 0.86 }, { caustics: false, rim: 0.3 });
    const runeGold = new THREE.MeshStandardMaterial({ color: 0xfff0c4, emissive: 0xffc668, emissiveIntensity: 2.2, roughness: 0.2 });
    const clothMat = lit({ color: 0xc83a2e, emissive: 0x5a120a, emissiveIntensity: 0.25, roughness: 0.7, side: THREE.DoubleSide }, { sway: 0.85, caustics: false, rim: 0.45 });

    const lh = new THREE.Group();
    // Sleek monolithic tapered sandstone obelisk
    const obelisk = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 2.0, 15.6, 6).translate(0, 7.8, 0), stone);
    obelisk.castShadow = obelisk.receiveShadow = true;
    const band1 = new THREE.Mesh(new THREE.CylinderGeometry(1.42, 1.48, 0.32, 6), runeGold);
    band1.position.y = 6.2;
    const band2 = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.24, 0.28, 6), runeGold);
    band2.position.y = 10.6;
    const crownRing = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.09, 10, 36), runeGold);
    crownRing.position.y = 16.4;
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), runeGold);
    orb.position.y = 16.4;
    const beamGeo = new THREE.ConeGeometry(4.5, 68, 24, 1, true).rotateZ(Math.PI / 2).translate(34, 0, 0);
    const beamMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: 'varying vec3 vP; void main(){ float f = 1.0 - clamp(vP.x/68.0, 0.0, 1.0); gl_FragColor = vec4(vec3(1.0,0.84,0.52)*0.22*f*f, 1.0); }',
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 16.4;
    lh.add(obelisk, band1, band2, crownRing, orb, beam);
    lh.position.set(-2, 6, -3.6);
    scene.add(lh);
    out.seaAnim.push((t) => {
      beam.rotation.y = t * 0.45;
      crownRing.rotation.set(Math.sin(t * 0.5) * 0.35, t * 0.6, 0);
      orb.rotation.y = -t * 0.8;
    });

    // Abstract Ruined Sanctuary Arch & fluttering red Journey cloth ribbons (replaces cottage)
    const arch = new THREE.Group();
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 4.6, 1.1).translate(0, 2.3, 0), stone);
    p1.position.set(-2.2, 0, 0);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.85, 3.8, 1.1).translate(0, 1.9, 0), stone);
    p2.position.set(2.2, 0, 0);
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.65, 1.25), darkStone);
    topBar.position.set(0, 4.5, 0);
    topBar.rotation.z = -0.06;
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 3.4, 1, 10).translate(0, -1.7, 0), clothMat);
    banner.position.set(-0.9, 4.2, 0.1);
    const banner2 = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 2.6, 1, 8).translate(0, -1.3, 0), clothMat);
    banner2.position.set(0.8, 4.0, -0.1);
    arch.add(p1, p2, topBar, banner, banner2);
    arch.position.set(-10, 6, -3.6);
    arch.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    scene.add(arch);
  }

  // ---- pier: planks, posts, crates ------------------------------------------
  {
    const planks = [], posts = [];
    for (const p of level.oneways.filter((o) => o.kind === 'pier')) {
      for (let x = p.x0 + 0.25; x < p.x1; x += 0.52) planks.push({ x, y: p.y - 0.1, z: -0.6, ry: (r() - 0.5) * 0.04, rz: (r() - 0.5) * 0.04, c: C.setHSL(0.08, 0.35, 0.4 + r() * 0.15).getHex() });
      for (let x = p.x0 + 0.3; x < p.x1; x += 3.2) {
        const bot = bedAt(x);
        for (const z of [-2.9, 1.6]) posts.push({ x, y: (p.y + bot) / 2, z, sy: p.y - bot + 0.4 });
      }
    }
    instanced(new THREE.BoxGeometry(0.48, 0.2, 4.6), lit({ map: woodTex, roughness: 0.9 }), planks, scene);
    instanced(new THREE.CylinderGeometry(0.18, 0.22, 1, 8), wood, posts, scene);
    // Crates
    for (const s of level.solids.filter((o) => o.kind === 'crate')) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(s.x1 - s.x0, s.y1 - s.y0, 1.8), lit({ map: woodTex, color: 0xd8b48a }));
      m.position.set((s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2, 0);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
    }
    // Mast and crow's nest at the end of the second pier.
    const nest = level.oneways.find((o) => o.kind === 'nest');
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 10, 8), wood);
    mast.position.set((nest.x0 + nest.x1) / 2, 2.4 + 5, -0.7);
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.1, 0.7, 12, 1, true), lit({ map: woodTex, side: THREE.DoubleSide }));
    basket.position.set(mast.position.x, nest.y - 0.25, -0.4);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9, 8, 1).translate(0.8, 0, 0), lit({ color: 0xd94b3d, side: THREE.DoubleSide }, { sway: 0 }));
    flag.position.set(mast.position.x, 12.1, -0.7);
    mast.castShadow = basket.castShadow = true;
    scene.add(mast, basket, flag);
    out.seaAnim.push((t) => { flag.rotation.y = Math.sin(t * 3) * 0.3; flag.scale.y = 1 + Math.sin(t * 6) * 0.05; });
    // A moored sailboat beside the pier.
    const boat = new THREE.Group();
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-3, 0.6); hullShape.lineTo(3.4, 0.7); hullShape.quadraticCurveTo(2.6, -0.8, 0, -0.8); hullShape.quadraticCurveTo(-2.6, -0.7, -3, 0.6);
    const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(hullShape, { depth: 2, bevelEnabled: false }).translate(0, 0, -1), lit({ color: 0xf0ebe0 }, { caustics: false }));
    const mast2 = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 7, 6), wood);
    mast2.position.y = 4;
    const sailShape = new THREE.Shape(); sailShape.moveTo(0, 0.9); sailShape.lineTo(0, 7); sailShape.lineTo(2.8, 0.9);
    const sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape), lit({ color: 0xfaf3e3, side: THREE.DoubleSide }, { caustics: false }));
    sail.position.x = 0.1;
    boat.add(hull, mast2, sail);
    boat.traverse((o) => { o.castShadow = true; });
    boat.position.set(71, 0, -7.5);
    scene.add(boat);
    out.boat = boat;
  }

  // ---- buoys, turtle, jellyfish (movers) --------------------------------------
  out.movers = level.movers.map((m) => {
    const g = new THREE.Group();
    if (m.kind === 'buoy') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(m.w / 2, m.w / 2 * 0.8, 1.1, 16), lit({ color: 0xe04a36 }, { caustics: false }));
      body.position.y = -0.55;
      const band = new THREE.Mesh(new THREE.CylinderGeometry(m.w / 2 + 0.02, m.w / 2 + 0.02, 0.25, 16), lit({ color: 0xf6f1e6 }));
      band.position.y = -0.4;
      const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.8, 6), lit({ color: 0x333 }));
      cage.position.set(0, 0.9, -0.6);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffe08a }));
      lamp.position.set(0, 1.85, -0.6);
      g.add(body, band, cage, lamp);
      out.seaAnim.push((t) => { lamp.visible = Math.sin(t * 3 + m.id) > -0.2; g.rotation.z = Math.sin(t * 1.3 + m.id) * 0.08; });
    } else if (m.kind === 'turtle') {
      const shell = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), lit({ color: 0x5b7a3c, flatShading: true }));
      shell.scale.set(m.w / 2 + 0.1, 0.75, 1.3);
      shell.position.y = -0.72;
      const belly = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 6), lit({ color: 0xc9b98a }));
      belly.scale.set(m.w / 2, 0.25, 1.2);
      belly.position.y = -0.75;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), lit({ color: 0x8aa06a }));
      head.position.set(m.w / 2 + 0.35, -0.6, 0);
      const flips = [];
      for (const [fx, fz] of [[0.7, 1], [0.7, -1], [-0.9, 1], [-0.9, -1]]) {
        const f = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), lit({ color: 0x8aa06a }));
        f.scale.set(0.55, 0.1, 0.32);
        f.position.set(fx, -0.8, fz * 1.25);
        flips.push(f); g.add(f);
      }
      g.add(shell, belly, head);
      out.seaAnim.push((t) => {
        flips.forEach((f, i) => { f.rotation.x = Math.sin(t * 3 + i * 1.6) * 0.5; });
        const dir = Math.sign(Math.sin((t / m.period) * Math.PI * 2)) || 1;
        g.scale.x = dir;
      });
    } else if (m.kind === 'jelly') {
      const mat = new THREE.MeshStandardMaterial({ color: m.hue, emissive: m.hue, emissiveIntensity: 1.5, transparent: true, opacity: 0.78, roughness: 0.22, metalness: 0.1, side: THREE.DoubleSide });
      sea(mat, { caustics: false, absorb: 0.2, rim: 0.65 });
      const bell = new THREE.Mesh(new THREE.SphereGeometry(1.05, 22, 10, 0, Math.PI * 2, 0, Math.PI / 2), mat);
      bell.position.y = -0.55;
      bell.scale.y = 0.75;
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(m.hue).multiplyScalar(2.0), toneMapped: false }));
      core.position.y = -0.35;
      // Glowing 3D tapered tendrils instead of 1px lines
      const tent = [];
      const tmat = new THREE.MeshBasicMaterial({ color: m.hue, transparent: true, opacity: 0.68, blending: THREE.AdditiveBlending, depthWrite: false });
      const tGeo = new THREE.CylinderGeometry(0.042, 0.008, 3.1, 5, 1).translate(0, -1.55, 0);
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const tMesh = new THREE.Mesh(tGeo, tmat);
        tMesh.position.set(Math.cos(a) * 0.68, -0.6, Math.sin(a) * 0.68);
        tMesh.userData = { ph: a * 2 + m.phase };
        tent.push(tMesh); g.add(tMesh);
      }
      if (env) env.addLightAnchor({ x: m.x, y: m.y - 0.5, z: 1.2, color: m.hue, intensity: 14, distance: 12, pulse: 2.2, pulseAmp: 3 });
      g.add(bell, core);
      m.squash = 0;
      out.seaAnim.push((t, dt) => {
        m.squash = Math.max(0, (m.squash || 0) - dt * 2.5);
        const pulse = Math.sin(t * 2.2 + m.phase) * 0.06 - m.squash * 0.3;
        bell.scale.set(1 - pulse, 0.75 + pulse * 1.5, 1 - pulse);
        for (const tm of tent) {
          tm.rotation.z = Math.sin(t * 2.1 + tm.userData.ph) * 0.16;
          tm.rotation.x = Math.cos(t * 1.7 + tm.userData.ph) * 0.12;
        }
      });
    }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = m.kind !== 'jelly'; o.receiveShadow = true; } });
    scene.add(g);
    return { m, g };
  });

  // ---- galleon -------------------------------------------------------------
  {
    const hullSolid = level.solids.find((s) => s.kind === 'hull' && s.x1 - s.x0 > 20);
    const { x0, x1, y0, y1 } = hullSolid;
    const sh = new THREE.Shape();
    sh.moveTo(x0 - 3, y1 + 1.4);
    sh.lineTo(x0 - 0.4, y1);
    sh.lineTo(x1, y1);
    sh.lineTo(x1 + 1.6, y1 + 2.2);
    sh.lineTo(x1 + 1.2, y0 + 2.5);
    sh.quadraticCurveTo(x1 - 4, y0 - 0.6, (x0 + x1) / 2, y0 - 0.5);
    sh.quadraticCurveTo(x0 + 2, y0 - 0.2, x0 - 3, y1 + 1.4);
    const hullGeo = new THREE.ExtrudeGeometry(sh, { depth: 7, bevelEnabled: true, bevelSize: 0.4, bevelThickness: 0.6, bevelSegments: 2, steps: 1 });
    hullGeo.translate(0, 0, -4.6);
    const tex = woodTex.clone(); tex.repeat.set(0.25, 0.5); tex.needsUpdate = true;
    const hull = new THREE.Mesh(hullGeo, lit({ map: tex, color: 0xffd9b0, roughness: 1 }));
    hull.castShadow = hull.receiveShadow = true;
    scene.add(hull);
    // Hole in the side with a soft glow inside.
    const hole = new THREE.Mesh(new THREE.CircleGeometry(1.5, 9), new THREE.MeshBasicMaterial({ color: 0x050a10 }));
    hole.position.set(x0 + 9, y0 + 3, 2.45);
    scene.add(hole);
    const cab = level.solids.find((s) => s.kind === 'hull' && s.x1 - s.x0 < 20);
    const cabin = new THREE.Mesh(new THREE.BoxGeometry(cab.x1 - cab.x0, cab.y1 - cab.y0, 4), lit({ map: tex, color: 0x9a7a5a }));
    cabin.position.set((cab.x0 + cab.x1) / 2, (cab.y0 + cab.y1) / 2, -0.6);
    cabin.castShadow = cabin.receiveShadow = true;
    scene.add(cabin);
    // Pooled warm lantern light in the cabin
    if (env) env.addLightAnchor({ x: (cab.x0 + cab.x1) / 2, y: cab.y1 + 1, z: 2, color: 0xffb060, intensity: 40, distance: 26, pulse: 7, pulseAmp: 4 });
    for (let i = 0; i < 3; i++) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.9), new THREE.MeshBasicMaterial({ color: 0xffc070 }));
      win.position.set(cab.x0 + 1 + i * 2, cab.y0 + 2, 1.42);
      scene.add(win);
    }
    // Masts, yards and torn sails.
    const yards = level.oneways.filter((o) => o.kind === 'yard');
    const mastsX = [(yards[0].x0 + yards[0].x1) / 2, (yards[1].x0 + yards[1].x1) / 2];
    mastsX.forEach((mx, i) => {
      const hgt = i ? 13 : 9.5;
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, hgt, 8), wood);
      mast.position.set(mx, y1 + hgt / 2, -0.9);
      mast.castShadow = true;
      scene.add(mast);
      const yd = yards[i];
      const yardM = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, yd.x1 - yd.x0, 6).rotateZ(Math.PI / 2), wood);
      yardM.position.set(mx, yd.y - 0.16, -0.4);
      scene.add(yardM);
      const sail = new THREE.Mesh(new THREE.PlaneGeometry(yd.x1 - yd.x0 - 0.4, 3.6, 8, 8).translate(0, -1.8, 0),
        lit({ color: 0xc8bba0, side: THREE.DoubleSide, transparent: true, opacity: 0.8 }, { sway: 0.0 }));
      sail.position.set(mx, yd.y - 0.3, -1.4);
      const p = sail.geometry.attributes.position;
      for (let k = 0; k < p.count; k++) if (p.getY(k) < -2.2 && r() < 0.5) p.setY(k, p.getY(k) + 1.2 * r());
      scene.add(sail);
      out.seaAnim.push((t) => { sail.rotation.x = Math.sin(t * 0.7 + i) * 0.12; });
    });
    // Hanging lanterns in front of the masts (using pooled light anchors)
    mastsX.forEach((mx, i) => {
      const glass = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.7), toneMapped: false }));
      const y = yards[i].y - 0.9;
      glass.position.set(mx + 0.9, y, 0.9);
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.75, 4), wood);
      rope.position.set(mx + 0.9, y + 0.48, 0.9);
      scene.add(glass, rope);
      if (env) env.addLightAnchor({ x: mx + 0.9, y: y - 0.2, z: 2.2, color: 0xffb468, intensity: 30, distance: 24, pulse: 9, pulseAmp: 3 });
      out.seaAnim.push((t) => { glass.position.x = mx + 0.9 + Math.sin(t * 0.9 + i) * 0.1; });
    });
    // A broken third mast lying across the sand.
    const broken = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 12, 8), wood);
    broken.position.set(x1 + 9, y0 + 1.4, -3);
    broken.rotation.z = 1.3;
    broken.castShadow = true;
    scene.add(broken);
    // Treasure chest on deck.
    const chest = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.8, 0.8), lit({ map: woodTex, color: 0xb07a3a }));
    chest.position.set(294, y1 + 0.4, -1.3);
    scene.add(chest);
    const gold = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 6), new THREE.MeshStandardMaterial({ color: 0xffd36b, emissive: 0xffb02e, emissiveIntensity: 1.2 }));
    gold.scale.set(1, 0.4, 0.7);
    gold.position.set(294, y1 + 0.85, -1.3);
    scene.add(gold);
    // Barrel by the hull.
    const bs = level.solids.find((s) => s.kind === 'crate' && s.y1 < -10);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, bs.y1 - bs.y0, 14), lit({ map: woodTex, color: 0xc09060 }));
    barrel.position.set((bs.x0 + bs.x1) / 2, (bs.y0 + bs.y1) / 2, 0);
    barrel.castShadow = true;
    scene.add(barrel);
  }

  // ---- kelp -------------------------------------------------------------------
  {
    const strand = new THREE.PlaneGeometry(0.32, 1, 1, 18).translate(0, 0.5, 0);
    const kelpMat = lit({ color: 0xffffff, side: THREE.DoubleSide, roughness: 0.7 }, { sway: 1.1 });
    const items = [];
    const add = (x, z) => {
      const bed = bedAt(x);
      if (bed < -40 || bed > -2) return;
      const top = Math.min(x > 170 ? -3.6 : -0.6, bed + 5 + r() * 14);
      items.push({ x, y: bed - 0.2, z, sx: 0.8 + r() * 0.9, sy: top - bed, ry: r() * 3, c: C.setHSL(0.2 + r() * 0.08, 0.55, 0.28 + r() * 0.12).getHex() });
    };
    for (let x = 176; x < 232; x += 0.8) { add(x + r(), -2.5 - r() * 9); if (r() < 0.06) add(x, 2.6 + r() * 0.6); }
    for (let x = 100; x < 176; x += 3.2) add(x + r() * 2, -3 - r() * 6);
    for (let x = 232; x < 334; x += 4.5) add(x + r() * 2, -3 - r() * 7);
    instanced(strand, kelpMat, items, scene, { shadow: false });
    // Kelp-top platforms: a thick stalk with a cap of broad leaves.
    const stalks = [], caps = [];
    for (const k of level.oneways.filter((o) => o.kind === 'kelp')) {
      const bed = bedAt((k.x0 + k.x1) / 2);
      const cx = (k.x0 + k.x1) / 2;
      stalks.push({ x: cx, y: (k.y + bed) / 2, z: -0.4, sy: k.y - bed, c: 0x4b6a2a });
      for (let i = 0; i < 7; i++) caps.push({ x: cx + (r() - 0.5) * (k.x1 - k.x0) * 0.7, y: k.y - 0.12 - r() * 0.1, z: (r() - 0.5) * 2.4, s: 0.7 + r() * 0.5, sy: 0.12, ry: r() * 3, c: C.setHSL(0.18 + r() * 0.05, 0.6, 0.35).getHex() });
    }
    instanced(new THREE.CylinderGeometry(0.22, 0.32, 1, 6), lit({ color: 0xffffff }), stalks, scene);
    instanced(new THREE.SphereGeometry(0.9, 10, 6), lit({ color: 0xffffff, flatShading: true }), caps, scene);
  }

  // ---- coral, anemones, rocks ---------------------------------------------------
  {
    const branch = [];
    for (let i = 0; i < 6; i++) {
      const c = new THREE.CylinderGeometry(0.05, 0.12, 1.2, 5).translate(0, 0.6, 0);
      c.rotateZ((i / 6 - 0.5) * 1.3); c.rotateY(i * 1.1);
      branch.push(c);
    }
    const branchGeo = mergeGeometries(branch);
    const brain = new THREE.IcosahedronGeometry(0.7, 1).scale(1, 0.6, 1);
    const fan = new THREE.CircleGeometry(1, 12, 0, Math.PI);
    const tube = mergeGeometries([0, 1, 2, 3, 4].map((i) => new THREE.CylinderGeometry(0.12, 0.14, 0.6 + (i % 3) * 0.35, 7, 1, true).translate(Math.cos(i * 1.3) * 0.25, 0.3 + (i % 3) * 0.17, Math.sin(i * 1.3) * 0.25)));
    const lists = { branch: [], brain: [], fan: [], tube: [], glow: [], stone: [] };
    const palette = [0xff7f6b, 0xffb05c, 0xc76cff, 0xff5fa8, 0xffd75e, 0x6ad3ff, 0xff8f8f];
    const tops = level.solids.filter((s) => s.y1 < -1 && s.y1 > -40 && s.kind !== 'hull' && s.kind !== 'crate');
    for (const s of tops) {
      const deep = s.y1 < -30;
      const n = Math.ceil((s.x1 - s.x0) * (s.kind === 'coral' ? 2 : 0.9));
      for (let i = 0; i < n; i++) {
        const x = s.x0 + 0.3 + r() * (s.x1 - s.x0 - 0.6);
        const front = r() < 0.18;
        const z = front ? 1.4 + r() * 1.0 : -0.9 - r() * 4.6;
        const y = s.y1 - 0.05;
        const k = r();
        const c = palette[Math.floor(r() * palette.length)];
        const sc = (front ? 0.5 : 0.8) + r() * 0.8;
        if (deep) {
          if (k < 0.6) lists.glow.push({ x, y, z, s: sc * 0.8, ry: r() * 6, c: [0x52ffe0, 0xb06bff, 0x4fa8ff, 0xff6bd0][Math.floor(r() * 4)] });
          else lists.stone.push({ x, y, z, s: sc, ry: r() * 6, c: 0x30344a });
        } else if (k < 0.3) lists.branch.push({ x, y, z, s: sc, ry: r() * 6, c });
        else if (k < 0.5) lists.brain.push({ x, y: y + 0.1, z, s: sc, ry: r() * 6, c });
        else if (k < 0.65 && !front) lists.fan.push({ x, y, z, s: sc * 1.2, ry: (r() - 0.5) * 0.8, c });
        else if (k < 0.85) lists.tube.push({ x, y, z, s: sc, ry: r() * 6, c });
        else lists.stone.push({ x, y, z, s: sc * 0.9, ry: r() * 6, rx: r(), c: 0x6f7a7c });
      }
    }
    instanced(branchGeo, lit({ color: 0xffffff, roughness: 0.6 }), lists.branch, scene);
    instanced(brain, lit({ color: 0xffffff, flatShading: true }), lists.brain, scene);
    instanced(fan, lit({ color: 0xffffff, side: THREE.DoubleSide }, { sway: 0.35 }), lists.fan, scene, { shadow: false });
    instanced(tube, lit({ color: 0xffffff, side: THREE.DoubleSide }), lists.tube, scene);
    instanced(new THREE.DodecahedronGeometry(0.6, 0), lit({ color: 0xffffff, flatShading: true }), lists.stone, scene);
    // Glowing deep-sea tubes: unlit, so each instance shows its own colour at full strength.
    const glowMat = sea(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.7, 1.7), side: THREE.DoubleSide }), { absorb: 0.15 });
    instanced(tube, glowMat, lists.glow, scene, { shadow: false });
  }

  // ---- pearls (instanced nacre spheres + single instanced glow halo mesh) -------------
  {
    const geo = new THREE.SphereGeometry(0.28, 16, 12);
    const mat = new THREE.MeshStandardMaterial({ color: 0xfff8f4, emissive: 0xffe0f0, emissiveIntensity: 1.5, roughness: 0.12, metalness: 0.45 });
    sea(mat, { caustics: false, absorb: 0.1, rim: 0.6 });
    const im = new THREE.InstancedMesh(geo, mat, PEARLS.length);
    im.frustumCulled = false;
    scene.add(im);

    const haloGeo = new THREE.SphereGeometry(0.62, 12, 8);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xffd8ec, transparent: true, opacity: 0.24, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const haloIM = new THREE.InstancedMesh(haloGeo, haloMat, PEARLS.length);
    haloIM.frustumCulled = false;
    scene.add(haloIM);

    out.pearls = { im, haloIM, taken: new Set(), pop: new Map() };
    out.anim.push((t, dt) => {
      PEARLS.forEach(([x, y], i) => {
        let s = out.pearls.taken.has(i) ? 0 : 1;
        if (out.pearls.pop.has(i)) {
          const k = out.pearls.pop.get(i) + dt * 3;
          out.pearls.pop.set(i, k);
          s = k < 1 ? 1 + k * 0.8 : 0;
          if (k >= 1) out.pearls.pop.delete(i);
        }
        const yy = y + Math.sin(t * 2 + i) * 0.12;
        im.setMatrixAt(i, M4.compose(V.set(x, yy, 0), Q.setFromEuler(E.set(0, t + i, 0)), S.setScalar(s)));
        const hs = s > 0 ? s * (1.0 + Math.sin(t * 3 + i) * 0.14) : 0;
        haloIM.setMatrixAt(i, M4.compose(V.set(x, yy, 0), Q.identity(), S.setScalar(hs)));
      });
      im.instanceMatrix.needsUpdate = true;
      haloIM.instanceMatrix.needsUpdate = true;
    });
  }

  // ---- checkpoint shells ---------------------------------------------------------
  {
    const shellGeo = new THREE.SphereGeometry(0.75, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    shellGeo.scale(1, 0.45, 1);
    // Ribs: bend the rim so it looks scalloped.
    const p = shellGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const a = Math.atan2(p.getZ(i), p.getX(i));
      const k = 1 + Math.cos(a * 9) * 0.06;
      p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k);
    }
    shellGeo.computeVertexNormals();
    const shellMat = lit({ color: 0xf3c9b4, roughness: 0.5, side: THREE.DoubleSide, flatShading: true });
    out.shells = SHELLS.map(([x, y]) => {
      const g = new THREE.Group();
      const bottom = new THREE.Mesh(shellGeo, shellMat);
      bottom.rotation.x = Math.PI;
      bottom.position.y = 0.36;
      const lid = new THREE.Mesh(shellGeo, shellMat);
      lid.position.set(0, 0.36, 0.75);
      const pivot = new THREE.Group();
      pivot.position.set(0, 0.36, -0.75);
      lid.position.set(0, 0, 0.75);
      pivot.add(lid);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 8), new THREE.MeshStandardMaterial({ color: 0xbff7ff, emissive: 0x7ae8ff, emissiveIntensity: 0 }));
      orb.position.y = 0.45;
      g.add(bottom, pivot, orb);
      g.position.set(x, y, -0.9);
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      scene.add(g);
      return { g, pivot, orb, open: 0, on: false };
    });
    out.anim.push((t, dt) => {
      for (const s of out.shells) {
        s.open += ((s.on ? 1 : 0) - s.open) * Math.min(1, dt * 4);
        s.pivot.rotation.x = -s.open * 1.1;
        s.orb.material.emissiveIntensity = s.open * (2 + Math.sin(t * 4) * 0.5);
      }
    });
  }

  // ---- Pearl Shrine -------------------------------------------------------------
  {
    const g = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.25, 12, 48), new THREE.MeshStandardMaterial({ color: 0xbfe8ff, emissive: 0x6ad6ff, emissiveIntensity: 1.2 }));
    ring.position.y = 4.4;
    const pearl = new THREE.Mesh(new THREE.SphereGeometry(1.2, 32, 24), new THREE.MeshStandardMaterial({ color: 0xfff4fa, emissive: 0xffe0f0, emissiveIntensity: 1.3, roughness: 0.1 }));
    pearl.position.y = 4.4;
    const pillars = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 5 + (i % 2) * 2, 8), lit({ color: 0x8ea0c8, flatShading: true }, { absorb: 0.5 }));
      pl.position.set(Math.cos(a) * 6.5, 2.5 + (i % 2), Math.sin(a) * 3 - 2.5);
      pillars.push(pl);
    }
    if (env) env.addLightAnchor({ x: SHRINE.x, y: SHRINE.y + 4.4, z: 1.5, color: 0xffd8f0, intensity: 36, distance: 32, pulse: 2.0, pulseAmp: 5 });
    g.add(ring, pearl, ...pillars);
    g.position.set(SHRINE.x, SHRINE.y, -0.5);
    scene.add(g);
    out.shrine = { g, ring, pearl };
    out.seaAnim.push((t) => { ring.rotation.y = t * 0.6; ring.rotation.x = Math.sin(t * 0.4) * 0.3; pearl.position.y = 4.4 + Math.sin(t * 1.3) * 0.25; });
  }

  // ---- Journey Rune Stele Monoliths (abstract glowing directional glyphs, no English text) ----
  const runeStele = (x, y, dir) => {
    const tex = canvasTex(128, 256, (c, w, h) => {
      c.fillStyle = '#4c3e44'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#ffdf9a'; c.lineWidth = 5; c.lineCap = 'round'; c.lineJoin = 'round';
      // Sacred circle + geometric chevron pointing right or down
      c.beginPath(); c.arc(w / 2, h * 0.34, 26, 0, Math.PI * 2); c.stroke();
      c.beginPath();
      if (dir === 'right') {
        c.moveTo(w * 0.34, h * 0.56); c.lineTo(w * 0.66, h * 0.68); c.lineTo(w * 0.34, h * 0.80);
      } else {
        c.moveTo(w * 0.30, h * 0.56); c.lineTo(w * 0.50, h * 0.78); c.lineTo(w * 0.70, h * 0.56);
      }
      c.stroke();
    });
    const mat = lit({ map: tex, emissive: 0xffc870, emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.82 }, { caustics: false, rim: 0.35 });
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.2, 0.36), mat);
    slab.position.set(x, y + 1.05, -1.3);
    slab.castShadow = slab.receiveShadow = true;
    scene.add(slab);
  };
  runeStele(10.5, 6, 'right');
  runeStele(96.5, 2.4, 'down');
  runeStele(258, -8, 'down');

  out.update = (t, dt, cam) => {
    for (const fn of out.anim) fn(t, dt);
    if (!cam || cam.position.y < 58) {
      for (const fn of out.seaAnim) fn(t, dt);
    }
  };

  return out;
}
