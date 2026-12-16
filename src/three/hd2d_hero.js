// Upgraded Original Hand-Drawn 2D HD-2D Sprite Protagonist for Peaceful Open-World Exploration.
// Preserves the beloved original bespectacled red-scarf traveler (assets/sprites/hd/side.png & hero_dirs.png)
// while elevating visual detail:
// - Crisp max-anisotropy UV sampling + custom sunlight rim-highlight & atmosphere-adaptive cel tint shader
// - Warm floating Brass & Starlight Companion Lantern that glows gently in alleys, tunnels, and twilight/night
// - Deployable Zelda BotW/TotK Astral Paraglider wings above the hero when gliding mid-air
// - Expanding Astral Resonance Sense scan ring (pure exploration, zero combat VFX)

import * as THREE from 'three';
import { resolveHeroViewDirection } from '../game/hero_direction.js';
import { createToonGradientMap } from './materials.js';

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

function makeGliderWingTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 256, 128);
  grad.addColorStop(0, '#1f6dc4');
  grad.addColorStop(0.5, '#3cb5e8');
  grad.addColorStop(1, '#1f6dc4');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 128);

  // Warm parchment-gold border & geometric wing ribs
  g.strokeStyle = '#f5d47a';
  g.lineWidth = 8;
  g.strokeRect(6, 6, 244, 116);

  g.strokeStyle = 'rgba(255,250,235,0.32)';
  g.lineWidth = 2;
  for (let x = 32; x < 256; x += 32) {
    g.beginPath();
    g.moveTo(x, 8);
    g.lineTo(x, 120);
    g.stroke();
  }

  // Central Starlight Compass Emblem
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

function configureHeroTex(tex, maxAnisotropy = 4) {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function applyUvRect(tex, texW, texH, rect, inset = 0.75) {
  tex.repeat.set((rect.w - inset * 2) / texW, (rect.h - inset * 2) / texH);
  tex.offset.set((rect.x + inset) / texW, 1 - (rect.y + rect.h - inset) / texH);
}

// Select the matching clip in side.json or hero_dirs.json from exploration player state
function selectOpenWorldHeroClip(player, dir, hasDirSheet) {
  const speed = Math.hypot(player.vx || 0, player.vz || 0);
  const isBack = dir === 'back' || dir === 'diag_back';
  const useSide = !hasDirSheet || dir === 'side';

  // Airborne jump, gliding, or fall
  if (!player.grounded) {
    if (player.gliding) {
      if (useSide) return { sheet: 'side', clip: 'jump_side', speed: 0.55, group: 'glide' };
      return { sheet: 'dirs', clip: isBack ? 'jump_back' : 'jump_front', speed: 0.55, group: 'glide' };
    }
    if ((player.vy || 0) > 1.2) {
      if (useSide) return { sheet: 'side', clip: 'jump_side', speed: 1.0, group: 'jump' };
      return { sheet: 'dirs', clip: isBack ? 'jump_back' : 'jump_front', speed: 1.0, group: 'jump' };
    }
    if (useSide) return { sheet: 'side', clip: 'fall_side', speed: 1.0, group: 'fall' };
    return { sheet: 'dirs', clip: isBack ? 'fall_back' : 'fall_front', speed: 1.0, group: 'fall' };
  }

  // Inspecting keepsakes, attuning anchors, or resting at Fairy Springs uses grounded crouch/kneel pose
  if (player.bowTimer > 0) {
    if (useSide) return { sheet: 'side', clip: 'land_side', speed: 0.7, group: 'inspect' };
    return { sheet: 'dirs', clip: isBack ? 'land_back' : 'land_front', speed: 0.7, group: 'inspect' };
  }

  // Walking / Running / Sprinting
  if (speed > 0.55) {
    const runSpd = player.sprinting ? 1.22 : Math.max(0.75, Math.min(1.12, speed / 6.5));
    if (useSide) {
      return {
        sheet: 'side',
        clip: player.sprinting ? 'run_reach_side' : 'run_side',
        speed: runSpd,
        group: 'run',
      };
    }
    return {
      sheet: 'dirs',
      clip: isBack ? 'run_diag_back' : 'run_diag_front',
      speed: runSpd,
      group: 'run',
    };
  }

  // Grounded Idle across all 5 directional buckets
  if (useSide) return { sheet: 'side', clip: 'idle_side', speed: 1.0, group: 'idle' };
  const idleClip =
    dir === 'front' ? 'idle_front'
      : dir === 'back' ? 'idle_back'
        : dir === 'diag_front' ? 'idle_diag_front'
          : 'idle_diag_back';
  return { sheet: 'dirs', clip: idleClip, speed: 1.0, group: 'idle' };
}

export function createHD2DHero(isSoftwareGl, maxAnisotropy = 4) {
  const disposables = { geos: [], mats: [], texs: [] };
  const tG = (g) => { disposables.geos.push(g); return g; };
  const tM = (m) => { disposables.mats.push(m); return m; };
  const tT = (t) => { disposables.texs.push(t); return t; };

  const root = new THREE.Group();

  // 1. Grounded High-Detail HD-2D Billboard Quad with Subtle Sun Rim & Contrast Enhancement
  const heroGeo = tG(new THREE.PlaneGeometry(2.86, 2.86));
  heroGeo.translate(0, 1.38, 0);

  const fallbackTex = tT(makeFallbackHeroTex());
  const heroUniforms = {
    uRimColor: { value: new THREE.Color('#fff1c7') },
    uRimStrength: { value: 0.24 },
    uLanternGlow: { value: 0.14 },
  };

  const heroMat = tM(new THREE.MeshBasicMaterial({
    map: fallbackTex,
    color: new THREE.Color(0xffffff),
    alphaTest: 0.42,
    transparent: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
  }));

  // Inject crisp anime sunlight edge tint + gentle contrast punch so original art looks sharper in 3D space
  heroMat.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = heroUniforms.uRimColor;
    shader.uniforms.uRimStrength = heroUniforms.uRimStrength;
    shader.uniforms.uLanternGlow = heroUniforms.uLanternGlow;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vLocalUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLocalUv = uv;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uRimColor;
        uniform float uRimStrength;
        uniform float uLanternGlow;
        varying vec2 vLocalUv;`,
      )
      .replace(
        '#include <dithering_fragment>',
        `// Subtle crisp contrast & warm sunlight crown/shoulder bounce
        gl_FragColor.rgb = mix(vec3(0.5), gl_FragColor.rgb, 1.07);
        float topSun = smoothstep(0.45, 0.92, vLocalUv.y) * uRimStrength;
        float sideWarm = smoothstep(0.55, 0.92, vLocalUv.x) * uLanternGlow;
        gl_FragColor.rgb += uRimColor * (topSun * 0.42 + sideWarm * 0.36);
        #include <dithering_fragment>`,
      );
  };

  const heroMesh = new THREE.Mesh(heroGeo, heroMat);
  heroMesh.rotation.order = 'YXZ';
  heroMesh.castShadow = !isSoftwareGl;
  root.add(heroMesh);

  // 2. Floating Ornate Companion Brass-Starlight Lantern (illuminates alleys, tunnels & twilight!)
  const toonGrad = tT(createToonGradientMap());
  const goldMat = tM(new THREE.MeshStandardMaterial({
    color: 0xf4cf76,
    emissive: 0x614410,
    emissiveIntensity: 0.35,
    roughness: 0.24,
    metalness: 0.85,
  }));
  const lanternCoreMat = tM(new THREE.MeshStandardMaterial({
    color: 0xfff3c8,
    emissive: 0xffc66e,
    emissiveIntensity: 1.8,
    roughness: 0.15,
    metalness: 0.1,
  }));
  const lanternHaloMat = tM(new THREE.MeshBasicMaterial({
    color: 0xffe49e,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  }));

  const lanternGroup = new THREE.Group();
  lanternGroup.position.set(0.76, 1.72, 0.18);
  root.add(lanternGroup);

  const lanternCore = new THREE.Mesh(tG(new THREE.OctahedronGeometry(0.11, 0)), lanternCoreMat);
  lanternGroup.add(lanternCore);
  const lanternCap = new THREE.Mesh(tG(new THREE.ConeGeometry(0.15, 0.12, 6)), goldMat);
  lanternCap.position.y = 0.13;
  lanternGroup.add(lanternCap);
  const lanternBase = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.08, 0.05, 0.08, 6)), goldMat);
  lanternBase.position.y = -0.12;
  lanternGroup.add(lanternBase);
  const lanternRing = new THREE.Mesh(tG(new THREE.TorusGeometry(0.19, 0.014, 6, 18)), goldMat);
  lanternRing.rotation.x = Math.PI * 0.45;
  lanternGroup.add(lanternRing);
  const lanternHalo = new THREE.Mesh(tG(new THREE.SphereGeometry(0.32, 10, 8)), lanternHaloMat);
  lanternGroup.add(lanternHalo);

  let lanternLight = null;
  if (!isSoftwareGl) {
    lanternLight = new THREE.PointLight(0xffd280, 1.4, 9.5, 1.6);
    lanternGroup.add(lanternLight);
  }

  // 3. Deployable Zelda BotW/TotK Astral Paraglider (mounted gracefully above hero when gliding!)
  const yawGroup = new THREE.Group();
  root.add(yawGroup);

  const gliderTex = tT(makeGliderWingTexture());
  const gliderWingMat = tM(new THREE.MeshToonMaterial({
    map: gliderTex,
    color: 0xffffff,
    gradientMap: toonGrad,
    side: THREE.DoubleSide,
  }));
  const cyanRailMat = tM(new THREE.MeshStandardMaterial({
    color: 0xaef9ff,
    emissive: 0x45e2ff,
    emissiveIntensity: 1.45,
    roughness: 0.15,
    metalness: 0.3,
  }));

  const paraglider = new THREE.Group();
  paraglider.position.set(0, 2.86, 0.04);
  yawGroup.add(paraglider);

  const gripBar = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.028, 0.028, 0.96, 8)), goldMat);
  gripBar.position.set(0, -0.44, 0.06);
  gripBar.rotation.z = Math.PI / 2;
  paraglider.add(gripBar);

  // Central spine spar
  const spine = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.032, 0.028, 1.32, 8)), goldMat);
  spine.position.set(0, 0.16, -0.02);
  spine.rotation.x = Math.PI / 2 - 0.24;
  paraglider.add(spine);

  for (const s of [-1, 1]) {
    const strut = new THREE.Mesh(tG(new THREE.CylinderGeometry(0.024, 0.024, 0.72, 6)), goldMat);
    strut.position.set(s * 0.36, -0.14, 0.04);
    strut.rotation.set(0.18, 0, -s * 0.42);
    paraglider.add(strut);

    const wing = new THREE.Mesh(tG(new THREE.BoxGeometry(1.52, 0.06, 1.12)), gliderWingMat);
    wing.position.set(s * 0.72, 0.14, -0.04);
    wing.rotation.set(-0.24, -s * 0.12, -s * 0.16);
    paraglider.add(wing);

    const rail = new THREE.Mesh(tG(new THREE.BoxGeometry(1.56, 0.045, 0.07)), cyanRailMat);
    rail.position.set(0, 0.02, -0.55);
    wing.add(rail);
  }
  paraglider.visible = false;
  paraglider.scale.setScalar(0.01);

  // 4. Serene Astral Resonance Sense Expanding Pulse Ring (illuminates hidden nooks & passages!)
  const senseOuterMat = tM(new THREE.MeshBasicMaterial({
    color: 0xffe494,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  }));
  const senseInnerMat = tM(new THREE.MeshBasicMaterial({
    color: 0x64f0ff,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  }));

  const senseGroup = new THREE.Group();
  senseGroup.position.set(0, 0.34, 0);
  senseGroup.visible = false;
  yawGroup.add(senseGroup);

  const senseOuterGeo = tG(new THREE.RingGeometry(1.25, 1.42, 40));
  senseOuterGeo.rotateX(-Math.PI / 2);
  senseGroup.add(new THREE.Mesh(senseOuterGeo, senseOuterMat));

  const senseInnerGeo = tG(new THREE.RingGeometry(0.75, 0.88, 8));
  senseInnerGeo.rotateX(-Math.PI / 2);
  const senseInner = new THREE.Mesh(senseInnerGeo, senseInnerMat);
  senseInner.position.y = 0.06;
  senseGroup.add(senseInner);

  // Load original dual HD illustrated 2D sprite atlases
  const sheets = {
    side: { ready: false, meta: null, tex: null, texW: 1536, texH: 768 },
    dirs: { ready: false, meta: null, tex: null, texW: 1536, texH: 768 },
  };

  function loadAtlas(jsonUrl, key, fallbackImg) {
    fetch(jsonUrl)
      .then((r) => (r.ok ? r.json() : null))
      .then((meta) => {
        if (!meta || !meta.frames || !meta.clips) return;
        const loader = new THREE.TextureLoader();
        loader.load(`assets/sprites/hd/${meta.image || fallbackImg}`, (tex) => {
          configureHeroTex(tex, maxAnisotropy);
          sheets[key].meta = meta;
          sheets[key].tex = tex;
          sheets[key].texW = tex.image.width || 1536;
          sheets[key].texH = tex.image.height || 768;
          sheets[key].ready = true;
          if (heroMat.map === fallbackTex) {
            heroMat.map = tex;
            heroMat.needsUpdate = true;
          }
        });
      })
      .catch(() => { /* keep fallback */ });
  }

  loadAtlas('assets/sprites/hd/side.json', 'side', 'side.png');
  loadAtlas('assets/sprites/hd/hero_dirs.json', 'dirs', 'hero_dirs.png');

  const anim = {
    dir: 'back',
    flip: 1,
    actionGroup: 'idle',
    clipTime: 0,
    turnScaleX: 1,
    tilt: 0,
    gliderScale: 0.01,
  };

  function update(player, world, camera, dt, time, darkZone = false) {
    // Cylindrical billboard facing camera
    const camDx = player.x - camera.position.x;
    const camDz = player.z - camera.position.z;
    const billYaw = Math.atan2(-camDx, -camDz);
    const actualViewYaw = Math.hypot(camDx, camDz) > 0.05 ? Math.atan2(camDz, camDx) : -Math.PI / 2;

    const viewDir = resolveHeroViewDirection(
      player.faceX || 0,
      player.faceZ || -1,
      actualViewYaw,
      anim.dir,
      anim.flip,
    );

    if (viewDir.flip !== anim.flip) {
      anim.turnScaleX = 0.74;
    } else if (viewDir.dir !== anim.dir) {
      anim.turnScaleX = Math.min(anim.turnScaleX, 0.91);
    }
    anim.dir = viewDir.dir;
    anim.flip = viewDir.flip;
    anim.turnScaleX += (1 - anim.turnScaleX) * (1 - Math.exp(-22 * dt));

    const sel = selectOpenWorldHeroClip(player, anim.dir, sheets.dirs.ready);
    const useDirs = sel.sheet === 'dirs' && sheets.dirs.ready;
    const sheetObj = useDirs ? sheets.dirs : sheets.side;

    if (sel.group !== anim.actionGroup) {
      anim.actionGroup = sel.group;
      anim.clipTime = 0;
    } else {
      anim.clipTime += dt * sel.speed;
    }

    if (sheetObj.ready && sheetObj.meta) {
      const clipDef =
        sheetObj.meta.clips[sel.clip] ||
        sheetObj.meta.clips.idle_side ||
        sheetObj.meta.clips.idle_front;
      if (clipDef) {
        const fps = clipDef.fps || 8;
        const frames = clipDef.frames || [0];
        const rawIdx = Math.floor(anim.clipTime * fps);
        const idx = clipDef.loop
          ? frames[rawIdx % frames.length]
          : frames[Math.min(frames.length - 1, rawIdx)];
        const rect = sheetObj.meta.frames[idx] || sheetObj.meta.frames[0];
        if (heroMat.map !== sheetObj.tex) {
          heroMat.map = sheetObj.tex;
          heroMat.needsUpdate = true;
        }
        applyUvRect(sheetObj.tex, sheetObj.texW, sheetObj.texH, rect, 0.75);
      }
    }

    // Smooth banking tilt, calm breathing & soft run stride lift
    const rightX = -Math.sin(actualViewYaw);
    const rightZ = Math.cos(actualViewYaw);
    const latVel = (player.vx || 0) * rightX + (player.vz || 0) * rightZ;
    const targetTilt = Math.max(-1, Math.min(1, -latVel / 10.5)) * 0.062;
    anim.tilt += (targetTilt - anim.tilt) * (1 - Math.exp(-14 * dt));

    const horizSpeed = Math.hypot(player.vx || 0, player.vz || 0);
    const isIdle = player.grounded && horizSpeed < 0.45;
    const breath = isIdle ? Math.sin(time * 2.5) : 0;
    const breathX = 1 - breath * 0.010;
    const breathY = 1 + breath * 0.014;
    const runFactor = player.grounded && horizSpeed > 0.55 ? Math.min(1, horizSpeed / 7.5) : 0;
    const runLift = runFactor > 0 ? Math.abs(Math.sin(anim.clipTime * Math.PI * 3.4)) * 0.052 * runFactor : 0;

    // Atmosphere-adaptive sprite lighting & warm lantern glow
    if (player.healGlowTimer > 0) {
      heroMat.color.setRGB(1.0, 0.98, 0.84);
      heroUniforms.uRimColor.value.set('#ffe59e');
      heroUniforms.uRimStrength.value = 0.48;
    } else if (darkZone) {
      heroMat.color.setRGB(0.88, 0.92, 1.0);
      heroUniforms.uRimColor.value.set('#9fe8ff');
      heroUniforms.uRimStrength.value = 0.34;
    } else {
      heroMat.color.setRGB(1.0, 0.99, 0.97);
      heroUniforms.uRimColor.value.set('#fff3cc');
      heroUniforms.uRimStrength.value = 0.22;
    }
    heroUniforms.uLanternGlow.value = darkZone ? 0.34 : 0.12;

    root.position.set(player.x, player.y + runLift, player.z);
    heroMesh.rotation.set(0, billYaw, anim.tilt);
    heroMesh.scale.set(
      (player.squashX || 1) * anim.turnScaleX * breathX * anim.flip,
      (player.squashY || 1) * breathY,
      1,
    );

    // Companion Lantern gently orbits right shoulder in camera-facing space
    const lx = Math.cos(billYaw) * 0.82;
    const lz = -Math.sin(billYaw) * 0.82;
    lanternGroup.position.set(
      lx + Math.sin(time * 1.9) * 0.08,
      1.78 + Math.sin(time * 2.8) * 0.11,
      lz + Math.cos(time * 1.9) * 0.08,
    );
    lanternRing.rotation.z = time * 1.6;
    lanternCore.rotation.y = time * 2.0;
    lanternHaloMat.opacity = (darkZone ? 0.38 : 0.18) + Math.sin(time * 4.2) * 0.04;
    if (lanternLight) {
      lanternLight.intensity = darkZone ? 2.4 : 0.9;
    }

    // Paraglider deployment above original protagonist
    yawGroup.rotation.y = player.yaw;
    const targetGlider = player.gliding ? 1.0 : 0.01;
    anim.gliderScale += (targetGlider - anim.gliderScale) * (1 - Math.exp(-15 * dt));
    paraglider.visible = anim.gliderScale > 0.04;
    paraglider.scale.setScalar(anim.gliderScale);
    if (paraglider.visible) {
      paraglider.rotation.z = Math.sin(time * 2.6) * 0.05;
      paraglider.rotation.x = 0.05 + Math.cos(time * 2.1) * 0.03;
    }

    // Serene Astral Resonance Sense Pulse Ring
    if (player.ultimateAnimTimer > 0) {
      const prog = 1 - player.ultimateAnimTimer / 0.85;
      senseGroup.visible = true;
      const sc = 0.8 + prog * 11.5;
      senseGroup.scale.set(sc, 1, sc);
      senseGroup.rotation.y = time * 2.2;
      senseInner.rotation.y = -time * 4.5;
      const fade = Math.max(0, Math.sin((1 - prog) * Math.PI * 0.5));
      senseOuterMat.opacity = fade * 0.82;
      senseInnerMat.opacity = fade * 0.68;
    } else {
      senseGroup.visible = false;
    }
  }

  function dispose() {
    for (const g of disposables.geos) g.dispose();
    for (const m of disposables.mats) m.dispose();
    for (const t of disposables.texs) t.dispose();
    if (sheets.side.tex) sheets.side.tex.dispose();
    if (sheets.dirs.tex) sheets.dirs.tex.dispose();
  }

  return { root, update, dispose };
}
