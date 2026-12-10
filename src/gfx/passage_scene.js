// 2.5D Side-View Exploration Passage Renderer (built on-demand per passage inside a dedicated Group).
// Renders urban rooftops, old subway tunnels, coastal lighthouse cliffs, tidal sea caves,
// banyan canopy skywalks, and the astral viaduct with clean silhouette depth & moving platforms.
import * as THREE from 'three';

const PALETTES = {
  urban_roof: { solid: 0xb85842, side: 0xe3cfba, oneway: 0x3b868e, hazard: 0x262933, mover: 0xe09f4c, bg: 0x62738c },
  subway: { solid: 0x456b5e, side: 0xdce0d6, oneway: 0xb88a46, hazard: 0xc94238, mover: 0x3d8299, bg: 0x222c34 },
  coastal_cliff: { solid: 0x6b7068, side: 0x8f8878, oneway: 0xa67c52, hazard: 0x226b8a, mover: 0xd9483b, bg: 0x5c8da6 },
  sea_cave: { solid: 0x385866, side: 0x243b47, oneway: 0x6ee0d8, hazard: 0x10384c, mover: 0xe08b4f, bg: 0x163140 },
  park_canopy: { solid: 0x6e4e34, side: 0x4f8a52, oneway: 0x5da458, hazard: 0x3e2838, mover: 0xd9a85a, bg: 0x4f785c },
  astral: { solid: 0x2a345c, side: 0x7a96f0, oneway: 0x7ef2f0, hazard: 0x120f28, mover: 0xffe08a, bg: 0x1a2248 },
};

export function createPassageRenderer(scene) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);

  let currentId = null;
  let moverMeshes = [];
  let keepsakeMeshes = [];
  let portalGlows = [];
  let ventStrips = [];

  function clear() {
    while (root.children.length > 0) {
      const ch = root.children[0];
      root.remove(ch);
      ch.traverse((o) => {
        if (o.geometry) o.geometry.dispose();
        if (o.material && !Array.isArray(o.material)) o.material.dispose();
      });
    }
    moverMeshes = [];
    keepsakeMeshes = [];
    portalGlows = [];
    ventStrips = [];
  }

  function buildPortal(x, y, colorHex) {
    const g = new THREE.Group();
    g.position.set(x, y, 0);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x2a303a, roughness: 0.45, metalness: 0.22 });
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.6, 0.5), frameMat);
    l.position.set(-1.15, 1.8, 0);
    const r = l.clone();
    r.position.x = 1.15;
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.4, 0.6), frameMat);
    top.position.set(0, 3.65, 0);
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 3.2),
      new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    );
    glow.position.set(0, 1.75, 0);
    g.add(l, r, top, glow);
    portalGlows.push(glow);
    return g;
  }

  return {
    root,
    load(level, save) {
      clear();
      currentId = level.def.id;
      const pal = PALETTES[level.def.theme] || PALETTES.urban_roof;

      // Procedural facade & tile texture so 2.5D side-view blocks read as rich shophouses/tunnels/cliffs
      const facCanvas = document.createElement('canvas');
      facCanvas.width = 128; facCanvas.height = 128;
      const fctx = facCanvas.getContext('2d');
      fctx.fillStyle = `#${pal.side.toString(16).padStart(6, '0')}`;
      fctx.fillRect(0, 0, 128, 128);
      if (level.def.theme === 'urban_roof' || level.def.theme === 'subway') {
        fctx.fillStyle = 'rgba(30, 38, 52, 0.22)';
        for (let y = 0; y < 128; y += 32) fctx.fillRect(0, y, 128, 2);
        fctx.fillStyle = level.def.theme === 'subway' ? 'rgba(255,244,210,0.45)' : 'rgba(54, 72, 92, 0.58)';
        for (let y = 8; y < 120; y += 32) {
          for (let x = 10; x < 120; x += 30) fctx.fillRect(x, y, 16, 18);
        }
      } else {
        fctx.fillStyle = 'rgba(0,0,0,0.14)';
        for (let y = 0; y < 128; y += 22) fctx.fillRect(0, y, 128, 3);
      }
      const facTex = new THREE.CanvasTexture(facCanvas);
      facTex.colorSpace = THREE.SRGBColorSpace;
      facTex.wrapS = facTex.wrapT = THREE.RepeatWrapping;
      facTex.repeat.set(3, 2);

      const topMat = new THREE.MeshStandardMaterial({ color: pal.solid, roughness: 0.78, metalness: 0.06 });
      const sideMat = new THREE.MeshStandardMaterial({ map: facTex, color: 0xffffff, roughness: 0.84, metalness: 0.04 });
      const hazMat = new THREE.MeshStandardMaterial({
        color: pal.hazard, emissive: pal.hazard, emissiveIntensity: 0.35, roughness: 0.4,
      });
      const oneMat = new THREE.MeshStandardMaterial({ color: pal.oneway, roughness: 0.72, metalness: 0.08 });
      const movMat = new THREE.MeshStandardMaterial({ color: pal.mover, roughness: 0.5, metalness: 0.16 });
      const bgMat = new THREE.MeshStandardMaterial({ color: pal.bg, roughness: 0.88, metalness: 0.04 });
      const bgWinMat = new THREE.MeshBasicMaterial({ color: 0xf4e3ba, transparent: true, opacity: 0.42 });

      // 1. Solid blocks with crisp top cap & rooftop parapet/AC details
      for (const s of level.solids) {
        const w = s.x1 - s.x0;
        const h = s.y1 - s.y0;
        const cx = (s.x0 + s.x1) * 0.5;
        const cy = (s.y0 + s.y1) * 0.5;
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 4.4), s.hazard ? hazMat : sideMat);
        mesh.position.set(cx, cy, 0);
        mesh.receiveShadow = true;
        root.add(mesh);

        if (!s.hazard && s.kind !== 'wall' && !s.kind.endsWith('_roof')) {
          const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, 0.52, 4.7), topMat);
          cap.position.set(cx, s.y1 - 0.22, 0);
          root.add(cap);
          if (level.def.theme === 'urban_roof' && w >= 8) {
            const ac = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 1.0), new THREE.MeshStandardMaterial({ color: 0xd0d8de, roughness: 0.4 }));
            ac.position.set(cx, s.y1 + 0.45, -1.6);
            root.add(ac);
          }
        }
      }

      // 2. One-way platforms (branches, awnings, catwalks, scaffolds, star beams)
      for (const p of level.oneways) {
        const w = p.x1 - p.x0;
        const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.36, 2.8), oneMat);
        bar.position.set((p.x0 + p.x1) * 0.5, p.y - 0.18, 0);
        root.add(bar);
      }

      // 3. Moving / Bouncing platforms (subway cars, awnings, marine buoys, lifts)
      for (const m of level.movers) {
        const g = new THREE.Group();
        const isTrain = m.kind === 'train' || m.kind === 'astral_train';
        const deck = new THREE.Mesh(new THREE.BoxGeometry(m.w, isTrain ? 1.8 : 0.65, 3.2), movMat);
        deck.position.y = isTrain ? -0.9 : -0.32;
        g.add(deck);
        if (isTrain) {
          const win = new THREE.Mesh(
            new THREE.BoxGeometry(m.w * 0.72, 0.62, 3.3),
            new THREE.MeshBasicMaterial({ color: 0xffe8a6 }),
          );
          win.position.y = -0.68;
          g.add(win);
        } else if (m.bounce) {
          const ring = new THREE.Mesh(
            new THREE.CylinderGeometry(m.w * 0.42, m.w * 0.48, 0.45, 12),
            new THREE.MeshStandardMaterial({ color: 0xf4eee0, roughness: 0.4 }),
          );
          ring.position.y = -0.22;
          g.add(ring);
        }
        g.position.set(m.cx, m.top, 0);
        root.add(g);
        moverMeshes.push({ mesh: g, mover: m });
      }

      // 4. Updraft wind columns (visual vertical air streaks)
      for (const v of level.vents) {
        const w = v.x1 - v.x0;
        const h = v.y1 - v.y0;
        const strip = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshBasicMaterial({ color: 0xc8f4ff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
        );
        strip.position.set((v.x0 + v.x1) * 0.5, (v.y0 + v.y1) * 0.5, -0.4);
        root.add(strip);
        ventStrips.push(strip);
      }

      // 5. Parallax background architectural silhouettes with rooftop tanks & window strips
      for (let bx = -12; bx <= 185; bx += 16) {
        const bh = 20 + ((Math.abs(bx) * 37) % 22);
        const bz = -12 - (Math.abs(bx) % 3) * 3;
        const bgBlock = new THREE.Mesh(new THREE.BoxGeometry(11.5, bh, 3.2), bgMat);
        bgBlock.position.set(bx, bh * 0.5 - 2, bz);
        root.add(bgBlock);
        const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 1.8, 8), topMat);
        tank.position.set(bx - 2.6, bh - 1.1, bz);
        root.add(tank);
        for (let wy = 8; wy < bh - 4; wy += 4.2) {
          const wRow = new THREE.Mesh(new THREE.PlaneGeometry(7.8, 1.2), bgWinMat);
          wRow.position.set(bx, wy, bz + 1.66);
          root.add(wRow);
        }
      }

      // 6. Keepsakes inside passage
      const ksGeo = new THREE.OctahedronGeometry(0.42, 0);
      const ksMat = new THREE.MeshStandardMaterial({ color: 0xffde7a, emissive: 0xffa838, emissiveIntensity: 0.85, roughness: 0.2 });
      for (const ks of level.def.keepsakes) {
        const m = new THREE.Mesh(ksGeo, ksMat);
        m.position.set(ks.x, ks.y, 0.35);
        m.visible = !save.keepsakes.includes(ks.id);
        root.add(m);
        keepsakeMeshes.push({ mesh: m, def: ks });
      }

      // 7. Return Entrance Portal (at spawn) & Completion Exit Portal (at exit)
      root.add(buildPortal(level.def.spawn.x - 1.5, level.def.spawn.y, 0x7ed4ff));
      root.add(buildPortal(level.def.exit.x, level.def.exit.y, 0xffd268));

      root.visible = true;
    },
    hide() {
      root.visible = false;
      currentId = null;
    },
    get currentId() { return currentId; },
    update(t, save) {
      if (!root.visible) return;
      for (const item of moverMeshes) {
        const m = item.mover;
        item.mesh.position.set(m.cx, m.top, 0);
        if (m.squash > 0) {
          m.squash = Math.max(0, m.squash - 0.08);
          item.mesh.scale.set(1 + m.squash * 0.16, 1 - m.squash * 0.22, 1);
        } else {
          item.mesh.scale.set(1, 1, 1);
        }
      }
      for (const ks of keepsakeMeshes) {
        ks.mesh.visible = !save.keepsakes.includes(ks.def.id);
        if (ks.mesh.visible) {
          ks.mesh.rotation.y = t * 2.2;
          ks.mesh.position.y = ks.def.y + Math.sin(t * 3 + ks.def.x) * 0.18;
        }
      }
      for (const g of portalGlows) {
        g.material.opacity = 0.42 + Math.sin(t * 3.2) * 0.14;
      }
      for (const s of ventStrips) {
        s.material.opacity = 0.14 + Math.sin(t * 5) * 0.07;
      }
    },
  };
}
