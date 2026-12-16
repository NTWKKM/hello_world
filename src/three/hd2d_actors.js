// HD-2D Hybrid Actors (Hero & 6 Alley Cats as crisp billboarded illustrated sprites
// inside the 3D PBR world), 8-direction smooth hero sprite system with continuous stride
// phase preservation, live 3D landing contact shadows, directional frozen-frame dash
// afterimages, pooled 3D gameplay particles, and chapter-adaptive 3D weather motes.

import * as THREE from 'three';
import { WORLD_SCALE as S, ZONES } from '../game/level.js';
import { getSupportYBelow } from '../game/simulation.js';
import { resolveHeroViewDirection, selectDirectionalHeroClip } from '../game/hero_direction.js';

function toX(x) { return x * S; }
function toY(y) { return -y * S; }
function toZ(z) { return (z || 0) * S; }

// Synchronous fallback hero texture so frame 0 is never invisible while HD sheets load
function makeFallbackHeroTex() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#c84642';
  g.beginPath();
  g.moveTo(32, 18);
  g.lineTo(48, 56);
  g.lineTo(16, 56);
  g.closePath();
  g.fill();
  g.fillStyle = '#f6f2e9';
  g.fillRect(24, 22, 16, 20);
  g.fillStyle = '#f0b79b';
  g.beginPath();
  g.arc(32, 16, 8, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#101524';
  g.fillRect(26, 54, 4, 9);
  g.fillRect(34, 54, 4, 9);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

function makeFallbackCatTex() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#e69b5c';
  g.beginPath();
  g.ellipse(32, 46, 16, 12, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(40, 32, 10, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.moveTo(32, 24); g.lineTo(35, 16); g.lineTo(39, 24);
  g.moveTo(41, 24); g.lineTo(45, 16); g.lineTo(48, 24);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

function configureHeroTex(tex) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

export function createHD2DActors(scene, world, mats, isSoftwareGl) {
  // === 1. HD-2D Protagonist Billboard (Multi-Directional Illustrated Sprites) ===
  const heroGeo = new THREE.PlaneGeometry(3.55, 3.55);
  heroGeo.translate(0, 1.72, 0); // bottom-center grounded pivot

  const fallbackHeroTex = makeFallbackHeroTex();
  // Crisp HD-2D illustrated sprite material (toneMapped:false preserves exact ink outlines & scarf vibrancy)
  const heroMat = new THREE.MeshBasicMaterial({
    map: fallbackHeroTex,
    color: new THREE.Color(0xffffff),
    alphaTest: 0.35,
    transparent: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  });

  const heroGroup = new THREE.Group();
  const heroMesh = new THREE.Mesh(heroGeo, heroMat);
  heroMesh.rotation.order = 'YXZ';
  heroMesh.castShadow = !isSoftwareGl;
  heroGroup.add(heroMesh);
  scene.add(heroGroup);

  // Live 3D ground contact shadow disc beneath hero (crucial for 3D jump landing clarity!)
  const shadowGeo = new THREE.CircleGeometry(1.06, 22);
  shadowGeo.rotateX(-Math.PI / 2);
  const heroShadow = new THREE.Mesh(shadowGeo, mats.shared.contactShadowMat);
  scene.add(heroShadow);

  // Subtle glowing aura ring under hero when dash is active
  const dashRingGeo = new THREE.RingGeometry(0.68, 0.84, 24);
  dashRingGeo.rotateX(-Math.PI / 2);
  const dashRingMat = new THREE.MeshBasicMaterial({
    color: 0xf7a674,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const dashRing = new THREE.Mesh(dashRingGeo, dashRingMat);
  scene.add(dashRing);

  // === 2. 3D Dash Afterimage Billboards (each slot freezes its spawn directional pose) ===
  const baseGhostMat = new THREE.MeshBasicMaterial({
    color: 0xf7a674,
    map: fallbackHeroTex,
    transparent: true,
    opacity: 0.45,
    alphaTest: 0.35,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const ghostSlots = [];
  for (let i = 0; i < world.ghosts.items.length; i++) {
    const mat = baseGhostMat.clone();
    const mesh = new THREE.Mesh(heroGeo, mat);
    mesh.rotation.order = 'YXZ';
    mesh.visible = false;
    scene.add(mesh);
    ghostSlots.push({
      mesh,
      mat,
      sideTex: null,
      dirsTex: null,
      prevAge: Infinity,
      lockedFlip: 1,
      lockedTilt: 0,
    });
  }

  // Dual HD sprite atlases: side.json/side.png (profile) + hero_dirs.json/hero_dirs.png (front, back, 3/4 diagonals)
  const heroSheets = {
    side: { ready: false, meta: null, tex: null, texW: 1536, texH: 768 },
    dirs: { ready: false, meta: null, tex: null, texW: 1536, texH: 768 },
  };

  const heroAnim = {
    dir: 'side',
    flip: 1,
    actionGroup: 'idle',
    clipName: 'idle_side',
    clipTime: 0,
    turnScaleX: 1,
    tilt: 0,
    lastSheetKey: 'side',
    lastRect: null,
  };

  function loadHeroAtlas(jsonUrl, sheetKey, fallbackImg) {
    fetch(jsonUrl)
      .then((r) => (r.ok ? r.json() : null))
      .then((meta) => {
        if (!meta || !meta.frames || !meta.clips) return;
        const loader = new THREE.TextureLoader();
        loader.load(`assets/sprites/hd/${meta.image || fallbackImg}`, (tex) => {
          configureHeroTex(tex);
          const slot = heroSheets[sheetKey];
          slot.meta = meta;
          slot.tex = tex;
          slot.texW = tex.image.width || 1536;
          slot.texH = tex.image.height || 768;
          slot.ready = true;

          // Share underlying GPU texture source with per-ghost UV-independent wrappers
          for (let i = 0; i < ghostSlots.length; i++) {
            const cloneTex = configureHeroTex(tex.clone());
            cloneTex.needsUpdate = true;
            if (sheetKey === 'side') ghostSlots[i].sideTex = cloneTex;
            else ghostSlots[i].dirsTex = cloneTex;
          }

          if (sheetKey === 'side' && heroMat.map === fallbackHeroTex) {
            heroMat.map = tex;
            heroMat.needsUpdate = true;
          }
        });
      })
      .catch(() => { /* fallback remains active */ });
  }

  loadHeroAtlas('assets/sprites/hd/side.json', 'side', 'side.png');
  loadHeroAtlas('assets/sprites/hd/hero_dirs.json', 'dirs', 'hero_dirs.png');

  // === 3. 6 HD-2D Alley Cat Companions ===
  const catGeo = new THREE.PlaneGeometry(1.75, 1.75);
  catGeo.translate(0, 0.85, 0);
  const fallbackCatTex = makeFallbackCatTex();
  const catSheet = { ready: false, meta: null, tex: null, texW: 1024, texH: 512 };

  const catActors = world.cats.map((cat) => {
    const baseTint = new THREE.Color(cat.coat).lerp(new THREE.Color(0xffffff), 0.72);
    const mat = new THREE.MeshBasicMaterial({
      map: fallbackCatTex.clone(),
      color: baseTint.clone(),
      alphaTest: 0.25,
      side: THREE.DoubleSide,
      toneMapped: false,
      fog: false,
    });
    const mesh = new THREE.Mesh(catGeo, mat);
    const sh = new THREE.Mesh(shadowGeo, mats.shared.contactShadowMat);
    sh.scale.setScalar(0.58);
    scene.add(mesh);
    scene.add(sh);
    return { data: cat, baseTint, mesh, mat, shadow: sh };
  });

  fetch('assets/sprites/hd/props.json')
    .then((r) => (r.ok ? r.json() : null))
    .then((meta) => {
      if (!meta || !meta.sprites) return;
      const loader = new THREE.TextureLoader();
      loader.load(`assets/sprites/hd/${meta.image || 'props.png'}`, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;
        tex.generateMipmaps = false;
        catSheet.meta = meta;
        catSheet.tex = tex;
        catSheet.texW = tex.image.width || 1024;
        catSheet.texH = tex.image.height || 512;
        catSheet.ready = true;
        for (const ca of catActors) {
          const cloneTex = tex.clone();
          cloneTex.needsUpdate = true;
          ca.mat.map = cloneTex;
          ca.mat.needsUpdate = true;
        }
      });
    })
    .catch(() => { /* fallback cat remains active */ });

  // === 4. Zero-GC Pooled 3D Gameplay Particles (InstancedMesh) ===
  const partCount = world.particles.items.length;
  const partGeo = new THREE.OctahedronGeometry(0.16, 0);
  const partMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const partMesh = new THREE.InstancedMesh(partGeo, partMat, partCount);
  partMesh.frustumCulled = false;
  scene.add(partMesh);

  // === 5. Chapter-Adaptive 3D Weather Motes (Petals, Rain, Spores, Snow, Sky Lanterns) ===
  const weatherCount = isSoftwareGl ? 48 : 96;
  const weatherGeo = new THREE.OctahedronGeometry(0.13, 0);
  const weatherMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.78,
  });
  const weatherMesh = new THREE.InstancedMesh(weatherGeo, weatherMat, weatherCount);
  weatherMesh.frustumCulled = false;
  scene.add(weatherMesh);

  const weatherSeeds = [];
  for (let i = 0; i < weatherCount; i++) {
    weatherSeeds.push({
      ox: ((i * 73) % 100) / 100 - 0.5,
      oy: ((i * 41) % 100) / 100,
      oz: ((i * 89) % 100) / 100 - 0.5,
      phase: i * 1.17,
      spd: 0.65 + (i % 5) * 0.22,
    });
  }

  // Reusable scratch objects (ZERO per-frame allocations!)
  const _dummy = new THREE.Object3D();
  const _color = new THREE.Color();

  function applyUvRect(tex, texW, texH, rect, inset = 0) {
    tex.repeat.set((rect.w - inset * 2) / texW, (rect.h - inset * 2) / texH);
    tex.offset.set((rect.x + inset) / texW, 1 - (rect.y + rect.h - inset) / texH);
  }

  function update(worldState, camera, camYaw, dt, time) {
    const p = worldState.player;
    const hx = toX(p.x);
    const hy = toY(p.y);
    const hz = toZ(p.z);

    // Cylindrical Y-axis billboard facing camera
    const camDx = hx - camera.position.x;
    const camDz = hz - camera.position.z;
    const billYaw = Math.atan2(-camDx, -camDz);
    const actualViewYaw = Math.hypot(camDx, camDz) > 0.05 ? Math.atan2(camDz, camDx) : camYaw;

    // Resolve smooth 8-direction camera-relative sprite orientation with angular hysteresis
    const viewDir = resolveHeroViewDirection(
      p.faceX || 1,
      p.faceZ || 0,
      actualViewYaw,
      heroAnim.dir,
      heroAnim.flip,
    );

    // Tactile HD-2D paper-turn micro-squash when flipping left/right or pivoting angles
    if (viewDir.flip !== heroAnim.flip) {
      heroAnim.turnScaleX = 0.72;
    } else if (viewDir.dir !== heroAnim.dir) {
      heroAnim.turnScaleX = Math.min(heroAnim.turnScaleX, 0.90);
    }
    heroAnim.dir = viewDir.dir;
    heroAnim.flip = viewDir.flip;
    heroAnim.turnScaleX += (1 - heroAnim.turnScaleX) * (1 - Math.exp(-22 * dt));

    // Advance directional HD sprite clip while preserving stride phase across turns
    const sel = selectDirectionalHeroClip(p, heroAnim.dir, heroSheets.dirs.ready);
    const useDirs = sel.sheet === 'dirs' && heroSheets.dirs.ready;
    const activeSheetKey = useDirs ? 'dirs' : 'side';
    const sheetObj = useDirs ? heroSheets.dirs : heroSheets.side;

    if (sel.actionGroup !== heroAnim.actionGroup) {
      heroAnim.actionGroup = sel.actionGroup;
      heroAnim.clipTime = 0;
    } else {
      heroAnim.clipTime += dt * sel.speed;
    }
    heroAnim.clipName = sel.clip;

    if (sheetObj.ready && sheetObj.meta) {
      const clipDef =
        sheetObj.meta.clips[sel.clip] ||
        sheetObj.meta.clips.idle_side ||
        sheetObj.meta.clips.idle_front;
      if (clipDef) {
        const fps = clipDef.fps || 8;
        const frames = clipDef.frames || [0];
        const rawIdx = Math.floor(heroAnim.clipTime * fps);
        const idx = clipDef.loop
          ? frames[rawIdx % frames.length]
          : frames[Math.min(frames.length - 1, rawIdx)];
        const rect = sheetObj.meta.frames[idx] || sheetObj.meta.frames[0];
        if (heroMat.map !== sheetObj.tex) {
          heroMat.map = sheetObj.tex;
          heroMat.needsUpdate = true;
        }
        applyUvRect(sheetObj.tex, sheetObj.texW, sheetObj.texH, rect, 0.5);
        heroAnim.lastSheetKey = activeSheetKey;
        heroAnim.lastRect = rect;
      }
    }

    // Subtle velocity banking tilt + idle breathing + ground stride micro-lift
    const rightX = -Math.sin(actualViewYaw);
    const rightZ = Math.cos(actualViewYaw);
    const latVel = (p.vx || 0) * rightX + (p.vz || 0) * rightZ;
    const maxTilt = (p.dashTimer || 0) > 0 ? 0.105 : 0.055;
    const targetTilt = Math.max(-1, Math.min(1, -latVel / 310)) * maxTilt;
    heroAnim.tilt += (targetTilt - heroAnim.tilt) * (1 - Math.exp(-14 * dt));

    const horizSpeed = Math.hypot(p.vx || 0, p.vz || 0);
    const isGroundedIdle = p.grounded && horizSpeed <= 14 && (p.dashTimer || 0) <= 0;
    const breath = isGroundedIdle ? Math.sin(time * 2.6) : 0;
    const breathX = 1 - breath * 0.009;
    const breathY = 1 + breath * 0.013;
    const runFactor = p.grounded && horizSpeed > 18 ? Math.min(1, horizSpeed / 260) : 0;
    const runLift = runFactor > 0 ? Math.abs(Math.sin(heroAnim.clipTime * Math.PI * 3.4)) * 0.042 * runFactor : 0;

    // Subtle chapter-aware ambient tint so hero sits naturally inside twilight/night chapters without washing out ink
    const zoneNow = ZONES[worldState.activeZoneIndex] || ZONES[0];
    if (zoneNow.dark) {
      heroMat.color.setRGB(0.88, 0.92, 0.99);
    } else {
      heroMat.color.setRGB(1.0, 0.99, 0.97);
    }

    // Hero visibility (dissolve blink during respawn), banking lean & squash-and-stretch
    heroGroup.visible = worldState.respawnTimer <= 0;
    heroGroup.position.set(hx, hy + runLift, hz);
    heroMesh.rotation.set(0, billYaw, heroAnim.tilt);
    heroMesh.scale.set(
      p.squashX * heroAnim.turnScaleX * breathX * heroAnim.flip,
      p.squashY * breathY,
      1,
    );

    // Live 3D Ground Contact Shadow Disc
    const supportY = getSupportYBelow(worldState, p.x, p.y, p.z);
    if (supportY !== null && worldState.respawnTimer <= 0) {
      const dropDist = Math.max(0, supportY - p.y) * S;
      const shadowScale = Math.max(0.42, 1.0 - dropDist * 0.11);
      heroShadow.visible = true;
      heroShadow.position.set(hx, toY(supportY) + 0.035, hz);
      heroShadow.scale.setScalar(shadowScale);
    } else {
      heroShadow.visible = false;
    }

    // Subtle dash burst ring
    if (p.dashTimer > 0) {
      dashRing.visible = true;
      dashRing.position.set(hx, hy + 0.35, hz);
      dashRing.scale.setScalar(1.25 + (0.145 - p.dashTimer) * 4.5);
      dashRingMat.opacity = Math.min(0.65, p.dashTimer * 5.0);
    } else {
      dashRing.visible = false;
    }

    // Frozen-frame directional dash afterimage ghosts
    for (let i = 0; i < worldState.ghosts.items.length; i++) {
      const g = worldState.ghosts.items[i];
      const slot = ghostSlots[i];
      if (!g.active) {
        slot.mesh.visible = false;
        slot.prevAge = Infinity;
        continue;
      }

      if (!slot.mesh.visible || g.age < slot.prevAge) {
        slot.lockedFlip = heroAnim.flip;
        slot.lockedTilt = heroAnim.tilt;
        const useGhostDirs = heroAnim.lastSheetKey === 'dirs' && slot.dirsTex && heroSheets.dirs.ready;
        const gTex = useGhostDirs ? slot.dirsTex : slot.sideTex;
        const gSheet = useGhostDirs ? heroSheets.dirs : heroSheets.side;
        if (gTex && heroAnim.lastRect) {
          applyUvRect(gTex, gSheet.texW, gSheet.texH, heroAnim.lastRect, 0.5);
          if (slot.mat.map !== gTex) {
            slot.mat.map = gTex;
            slot.mat.needsUpdate = true;
          }
        }
      }
      slot.prevAge = g.age;

      slot.mesh.visible = true;
      const life = Math.max(0, 1 - g.age / g.maxAge);
      slot.mesh.position.set(toX(g.x), toY(g.y), toZ(g.z));
      slot.mesh.rotation.set(0, billYaw, slot.lockedTilt);
      slot.mesh.scale.set(slot.lockedFlip, 1, 1);
      slot.mat.opacity = life * 0.42;
    }

    // Update 6 HD-2D Alley Cat Companions
    for (let i = 0; i < catActors.length; i++) {
      const ca = catActors[i];
      const c = worldState.cats[i];
      if (!c) continue;
      const cx = toX(c.x);
      const cy = toY(c.y);
      const cz = toZ(c.z);
      const catBillYaw = Math.atan2(camera.position.x - cx, camera.position.z - cz);
      const catSpeed = Math.hypot(c.vx || 0, c.vz || 0);

      if (catSheet.ready && catSheet.meta) {
        const spriteKey = catSpeed > 18 && Math.floor(time * 7 + c.bobPhase) % 2 === 0 ? 'cat_walk' : 'cat_idle';
        const rect = catSheet.meta.sprites[spriteKey] || catSheet.meta.sprites.cat_idle;
        applyUvRect(ca.mat.map, catSheet.texW, catSheet.texH, rect);
      }

      const hop = c.state === 'follow' && catSpeed > 20 ? Math.abs(Math.sin(c.bobPhase * 2)) * 0.14 : 0;
      const flip = c.facing >= 0 ? 1 : -1;
      ca.mesh.position.set(cx, cy + hop, cz);
      ca.mesh.rotation.y = catBillYaw;
      ca.mesh.scale.set(flip * (c.state === 'sleep' ? 0.92 : 1.0), c.state === 'sleep' ? 0.78 : 1.0, 1);

      ca.shadow.position.set(cx, cy + 0.03, cz);
    }

    // Update Pooled 3D Gameplay Particles
    for (let i = 0; i < partCount; i++) {
      const pt = worldState.particles.items[i];
      if (!pt.active) {
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        partMesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      const life = Math.max(0.01, 1 - pt.age / pt.maxAge);
      const sc = (pt.kind === 'ring' ? (1 - life) * pt.size * 0.075 : pt.size * 0.16 * life);
      _dummy.position.set(toX(pt.x), toY(pt.y), toZ(pt.z));
      _dummy.rotation.set(time * 3 + i, time * 2.5, 0);
      _dummy.scale.set(sc, pt.kind === 'ring' ? sc * 0.25 : sc, sc);
      _dummy.updateMatrix();
      partMesh.setMatrixAt(i, _dummy.matrix);
      _color.set(pt.color || '#f6f2e9');
      partMesh.setColorAt(i, _color);
    }
    partMesh.instanceMatrix.needsUpdate = true;
    if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;

    // Update Chapter-Adaptive 3D Weather Motes around the hero
    const activeZone = ZONES[worldState.activeZoneIndex] || ZONES[0];
    const wType = activeZone.weather;
    const wCol =
      wType === 'petal' ? 0xffcbd6
        : wType === 'rain' ? 0x9fc2eb
          : wType === 'spore' ? 0x5ce6d6
            : wType === 'leaf' ? 0xe85a3c
              : wType === 'snow' ? 0xeaf6ff
                : wType === 'lanterns' ? 0xffd278
                  : 0xf7efe0;
    _color.setHex(wCol);

    for (let i = 0; i < weatherCount; i++) {
      const s = weatherSeeds[i];
      const spanX = 34;
      const spanZ = 26;
      const spanY = 14;
      const wx = hx + (((s.ox * spanX + time * (wType === 'breeze' ? 3.2 : wType === 'rain' ? -1.4 : 0.8) * s.spd) % spanX + spanX * 1.5) % spanX - spanX * 0.5);
      let wy;
      if (wType === 'lanterns' || wType === 'spore') {
        wy = ((s.oy * spanY + time * 1.1 * s.spd) % spanY) - 0.5;
      } else if (wType === 'rain') {
        wy = spanY - ((s.oy * spanY + time * 11.5 * s.spd) % spanY);
      } else {
        wy = spanY - ((s.oy * spanY + time * 1.65 * s.spd) % spanY);
      }
      const wz = hz + s.oz * spanZ + Math.sin(time * 1.4 + s.phase) * 0.9;

      _dummy.position.set(wx, wy, wz);
      if (wType === 'rain') {
        _dummy.rotation.set(0, 0, 0.14);
        _dummy.scale.set(0.14, 2.8, 0.14);
      } else if (wType === 'lanterns') {
        _dummy.rotation.set(0, time * 0.6 + s.phase, 0);
        _dummy.scale.set(1.2, 1.65, 1.2);
      } else {
        _dummy.rotation.set(time * 2.2 + s.phase, time * 1.7, s.phase);
        _dummy.scale.set(1.1, 0.45, 1.1);
      }
      _dummy.updateMatrix();
      weatherMesh.setMatrixAt(i, _dummy.matrix);
      weatherMesh.setColorAt(i, _color);
    }
    weatherMesh.instanceMatrix.needsUpdate = true;
    if (weatherMesh.instanceColor) weatherMesh.instanceColor.needsUpdate = true;
  }

  function dispose() {
    heroGeo.dispose();
    catGeo.dispose();
    shadowGeo.dispose();
    dashRingGeo.dispose();
    partGeo.dispose();
    weatherGeo.dispose();
    heroMat.dispose();
    baseGhostMat.dispose();
    dashRingMat.dispose();
    partMat.dispose();
    weatherMat.dispose();
    fallbackHeroTex.dispose();
    fallbackCatTex.dispose();
    if (heroSheets.side.tex) heroSheets.side.tex.dispose();
    if (heroSheets.dirs.tex) heroSheets.dirs.tex.dispose();
    if (catSheet.tex) catSheet.tex.dispose();
    for (const slot of ghostSlots) {
      if (slot.sideTex) slot.sideTex.dispose();
      if (slot.dirsTex) slot.dirsTex.dispose();
      slot.mat.dispose();
    }
    for (const ca of catActors) {
      if (ca.mat.map) ca.mat.map.dispose();
      ca.mat.dispose();
    }
  }

  return { update, dispose };
}
