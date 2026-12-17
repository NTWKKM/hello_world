// Full-3D Zelda (BotW/TotK) x Honkai: Star Rail Open-World Renderer Orchestrator.
// Manages ACESFilmic tone mapping, RoomEnvironment IBL, vibrant anime 3-point lighting,
// cerulean horizon-matched FogExp2, continuous cel-shaded island terrain, floating sky islands,
// articulated 3D Anime Hero (with Paraglider) / Voidranger Enemy / Starlight Fox rigs,
// pooled 3D starlight particles & plasma bolts, damped third-person camera with terrain guard,
// and Software-WebGL fenceSync pacing.

import * as THREE from 'three';
import { ATMOSPHERES, terrainHeightAt } from '../world/terrain.js';
import { createEnvironmentMap, createMaterialLibrary } from './materials.js';
import { createProceduralSky, createProceduralSea } from './sky_and_sea.js';
import { buildTsushimaWorld } from './tsushima_world.js';
import { createHD2DHero } from './hd2d_hero.js';
import { createFoxRig } from './samurai_rig.js';

export function detectSoftwareWebGL() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2') ||
      document.createElement('canvas').getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export function createThreeRenderer(canvas, world, isSoftwareGl) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const initAtmo = ATMOSPHERES[0];
  scene.background = new THREE.Color(initAtmo.fogColor);
  scene.fog = new THREE.FogExp2(initAtmo.fogColor, initAtmo.fogDensity);

  // Mandatory Studio IBL so champagne-gold trims, armillary rings, and crystal cores gleam
  const envTex = createEnvironmentMap(renderer);
  scene.environment = envTex;

  const camera = new THREE.PerspectiveCamera(48, window.innerWidth / Math.max(1, window.innerHeight), 0.15, 440);

  // Vibrant Anime 3-Point Lighting Rig (Warm Sun Key + Luminous Sky Fill + Crisp Rim)
  const keyLight = new THREE.DirectionalLight(initAtmo.keyColor, initAtmo.keyIntensity);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 1024;
  keyLight.shadow.mapSize.height = 1024;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 90;
  const sd = 26;
  keyLight.shadow.camera.left = -sd;
  keyLight.shadow.camera.right = sd;
  keyLight.shadow.camera.top = sd;
  keyLight.shadow.camera.bottom = -sd;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);
  scene.add(keyLight.target);

  const hemiLight = new THREE.HemisphereLight(initAtmo.hemiSky, initAtmo.hemiGround, initAtmo.hemiIntensity);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight(0xa8e8ff, 0.72);
  scene.add(rimLight);

  const mats = createMaterialLibrary(renderer);
  const sky = createProceduralSky();
  const sea = createProceduralSea();
  scene.add(sky.mesh);
  scene.add(sea.mesh);

  const worldScene = buildTsushimaWorld(scene, world, mats, isSoftwareGl);

  // Upgraded Original Illustrated HD-2D Protagonist (with Companion Lantern & Astral Paraglider!)
  const maxAniso = renderer.capabilities.getMaxAnisotropy ? renderer.capabilities.getMaxAnisotropy() : 4;
  const hero = createHD2DHero(isSoftwareGl, maxAniso);
  scene.add(hero.root);

  const shadowGeo = new THREE.CircleGeometry(0.95, 20);
  shadowGeo.rotateX(-Math.PI / 2);
  const heroShadow = new THREE.Mesh(shadowGeo, mats.shared.contactShadowMat);
  scene.add(heroShadow);

  // Friendly 3D Starlight Spirit Fox Guides
  const foxRigs = world.foxes.map(() => {
    const rig = createFoxRig(isSoftwareGl);
    scene.add(rig.root);
    return rig;
  });

  // Pooled 3D Starlight & Sparkle Particles (InstancedMesh)
  const partCount = world.particles.items.length;
  const partGeo = new THREE.OctahedronGeometry(0.14, 0);
  const partMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const partMesh = new THREE.InstancedMesh(partGeo, partMat, partCount);
  partMesh.frustumCulled = false;
  scene.add(partMesh);

  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());

  let width = window.innerWidth;
  let height = window.innerHeight;
  function resize() {
    width = window.innerWidth;
    height = Math.max(1, window.innerHeight);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  }
  resize();

  // Reusable scratch state (zero per-frame allocations)
  const atmoColors = {
    skyTop: new THREE.Color(initAtmo.skyTop),
    skyMid: new THREE.Color(initAtmo.skyMid),
    skyBot: new THREE.Color(initAtmo.skyBot),
    fogColor: new THREE.Color(initAtmo.fogColor),
    sunColor: new THREE.Color(initAtmo.sunColor),
    waterColor: new THREE.Color(initAtmo.waterColor),
    sunDir: new THREE.Vector3(...initAtmo.sunDir).normalize(),
    darkFactor: 0,
    astralStrength: initAtmo.astralStrength ?? 0.34,
  };
  const _keyCol = new THREE.Color();
  const _hemiSky = new THREE.Color();
  const _hemiGnd = new THREE.Color();
  const _desiredPos = new THREE.Vector3();
  const _desiredLook = new THREE.Vector3();
  const _smoothPos = new THREE.Vector3(0, terrainHeightAt(0, 32) + 4.2, 41);
  const _smoothLook = new THREE.Vector3(0, terrainHeightAt(0, 32) + 2.0, 12);
  const _dummy = new THREE.Object3D();
  const _color = new THREE.Color();

  // Third-person camera state: camYaw = PI looks straight along -Z toward Astral Spire & Sky Islands!
  const DEFAULT_CAM_YAW = Math.PI;
  let camYaw = DEFAULT_CAM_YAW;
  let targetCamYaw = DEFAULT_CAM_YAW;
  let camPitch = 0.22;
  let camDistance = 8.4;
  let camMode = 0; // 0 = Over-Shoulder Adventure Chase, 1 = Wide Panoramic Open-World Vista

  function orbitYaw(deltaRad) {
    targetCamYaw += deltaRad;
  }

  function resetCameraBehind(playerYaw = DEFAULT_CAM_YAW) {
    targetCamYaw = playerYaw;
  }

  function toggleCameraMode() {
    camMode = (camMode + 1) % 2;
    return camMode;
  }

  function computeSafeCamera(worldState, fx, fz, baseHDist, baseVDist) {
    const p = worldState.player;
    let hDist = baseHDist;
    let vDist = baseVDist;
    let lookY = 1.75;

    // 1. If inside or entering a vaulted Secret Tunnel, lower camera under the stone roof
    const tunnels = worldState.alleyDistricts?.tunnels || [];
    for (let i = 0; i < tunnels.length; i++) {
      const t = tunnels[i];
      const dx = p.x - t.x;
      const dz = p.z - t.z;
      const cos = Math.cos(t.rotY || 0);
      const sin = Math.sin(t.rotY || 0);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      if (Math.abs(lx) < t.width * 0.5 + 1.4 && Math.abs(lz) < t.length * 0.5 + 2.2) {
        hDist = Math.min(hDist, 4.6);
        vDist = Math.min(vDist, 1.32);
        lookY = 1.45;
        break;
      }
    }

    // 2. Raymarch OUTWARD from player toward camera so walls between player & camera ALWAYS pull camera forward
    const walls = worldState.wallColliders || [];
    const margin = 0.52;
    for (let d = 0.6; d <= hDist; d += 0.26) {
      const tx = p.x - fx * d;
      const tz = p.z - fz * d;
      let hit = false;
      for (let i = 0; i < walls.length; i++) {
        const w = walls[i];
        const dx = tx - w.x;
        const dz = tz - w.z;
        const cos = Math.cos(w.rotY || 0);
        const sin = Math.sin(w.rotY || 0);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        if (Math.abs(lx) < w.hx + margin && Math.abs(lz) < w.hz + margin) {
          hit = true;
          break;
        }
      }
      if (hit) {
        hDist = Math.max(1.95, d - 0.55);
        break;
      }
    }

    // Gently lower camera pitch when pulled close in narrow alleys so protagonist stays framed cleanly
    if (hDist < baseHDist * 0.85) {
      const ratio = Math.max(0.25, hDist / Math.max(1, baseHDist));
      vDist = Math.min(vDist, 1.18 + ratio * (baseVDist - 1.18));
      lookY = Math.min(lookY, 1.48 + ratio * 0.27);
    }

    return { hDist, vDist, lookY };
  }

  function snapCamera(worldState) {
    const p = worldState.player;
    camYaw = targetCamYaw;
    const fx = Math.sin(camYaw);
    const fz = Math.cos(camYaw);
    const baseHDist = Math.cos(camPitch) * camDistance;
    const baseVDist = Math.sin(camPitch) * camDistance + 1.65;
    const safe = computeSafeCamera(worldState, fx, fz, baseHDist, baseVDist);
    const cx = p.x - fx * safe.hDist;
    const cz = p.z - fz * safe.hDist;
    const cy = Math.max(terrainHeightAt(cx, cz) + 1.15, p.y + safe.vDist);
    _smoothPos.set(cx, cy, cz);
    _smoothLook.set(p.x + fx * 4.8, p.y + safe.lookY, p.z + fz * 4.8);
    camera.position.copy(_smoothPos);
    camera.lookAt(_smoothLook);
  }

  function render(worldState, gameState, dt) {
    const time = worldState.time;
    const p = worldState.player;
    const atmo = ATMOSPHERES[worldState.atmosphereIndex] || ATMOSPHERES[0];

    canvas.style.filter = 'none';

    // Smoothly transition atmosphere colors & lighting
    atmoColors.skyTop.set(atmo.skyTop);
    atmoColors.skyMid.set(atmo.skyMid || atmo.skyTop);
    atmoColors.skyBot.set(atmo.skyBot);
    atmoColors.fogColor.set(atmo.fogColor);
    atmoColors.sunColor.set(atmo.sunColor);
    atmoColors.waterColor.set(atmo.waterColor);
    atmoColors.sunDir.set(...atmo.sunDir).normalize();
    atmoColors.darkFactor = atmo.dark ? 1 : 0;
    atmoColors.astralStrength = atmo.astralStrength ?? 0.4;

    const atmoLerp = 1 - Math.exp(-3.8 * dt);
    scene.background.lerp(atmoColors.fogColor, atmoLerp);
    scene.fog.color.lerp(atmoColors.fogColor, atmoLerp);
    scene.fog.density += (atmo.fogDensity - scene.fog.density) * atmoLerp;

    _keyCol.set(atmo.keyColor);
    keyLight.color.lerp(_keyCol, atmoLerp);
    keyLight.intensity += (atmo.keyIntensity - keyLight.intensity) * atmoLerp;
    keyLight.position.set(
      p.x + atmoColors.sunDir.x * 32,
      p.y + Math.max(12, atmoColors.sunDir.y * 42),
      p.z + atmoColors.sunDir.z * 32,
    );
    keyLight.target.position.set(p.x, p.y, p.z);

    _hemiSky.set(atmo.hemiSky);
    _hemiGnd.set(atmo.hemiGround);
    hemiLight.color.lerp(_hemiSky, atmoLerp);
    hemiLight.groundColor.lerp(_hemiGnd, atmoLerp);
    hemiLight.intensity += (atmo.hemiIntensity - hemiLight.intensity) * atmoLerp;

    rimLight.position.set(p.x - atmoColors.sunDir.x * 16, p.y + 12, p.z - atmoColors.sunDir.z * 16);

    // Smooth camera yaw & distance damping
    camYaw += (targetCamYaw - camYaw) * (1 - Math.exp(-10 * dt));
    const targetDist = p.gliding ? 10.6 : (camMode === 1 ? 14.5 : 8.2);
    const targetPitch = p.gliding ? 0.16 : (camMode === 1 ? 0.28 : 0.21);
    camDistance += (targetDist - camDistance) * (1 - Math.exp(-6 * dt));
    camPitch += (targetPitch - camPitch) * (1 - Math.exp(-6 * dt));

    let pulledCloser = false;
    if (gameState === 'title') {
      // Diegetic In-World Awakening: frames Hero on right-third overlook gazing across Emerald Plains
      // toward the Astral Spire Sanctuary & Floating Sky Islands, keeping calm cerulean sky on the left for Title Lockup!
      const sway = Math.sin(time * 0.30) * 0.11;
      const titleYaw = Math.PI - 0.18 + sway;
      const fx = Math.sin(titleYaw);
      const fz = Math.cos(titleYaw);
      const cx = p.x - fx * 6.2 - 1.35;
      const cz = p.z - fz * 6.2;
      const cy = Math.max(terrainHeightAt(cx, cz) + 1.4, p.y + 2.35 + Math.sin(time * 0.42) * 0.10);
      _desiredPos.set(cx, cy, cz);
      _desiredLook.set(p.x - 1.6 + fx * 14.0, p.y + 2.95, p.z + fz * 14.0);
    } else {
      const fx = Math.sin(camYaw);
      const fz = Math.cos(camYaw);
      const baseHDist = Math.cos(camPitch) * camDistance;
      const baseVDist = Math.sin(camPitch) * camDistance + 1.65;
      const safe = computeSafeCamera(worldState, fx, fz, baseHDist, baseVDist);
      pulledCloser = safe.hDist < baseHDist - 0.35;
      const cx = p.x - fx * safe.hDist;
      const cz = p.z - fz * safe.hDist;
      const minCamY = terrainHeightAt(cx, cz) + 1.15;
      _desiredPos.set(cx, Math.max(minCamY, p.y + safe.vDist), cz);
      _desiredLook.set(p.x + fx * 4.8, p.y + safe.lookY, p.z + fz * 4.8);
    }

    const camK = 1 - Math.exp(-(pulledCloser ? 22 : 9.0) * dt);
    _smoothPos.lerp(_desiredPos, camK);
    _smoothLook.lerp(_desiredLook, camK);

    // Trauma^2 camera shake + sprint/glide/burst FOV punch
    const trauma = worldState.shake * worldState.shake;
    const sx = trauma > 0.001 ? Math.sin(time * 72) * trauma * 0.38 : 0;
    const sy = trauma > 0.001 ? Math.cos(time * 61) * trauma * 0.32 : 0;
    camera.position.set(_smoothPos.x + sx, _smoothPos.y + sy, _smoothPos.z);
    camera.lookAt(_smoothLook);

    const targetFov = p.ultimateAnimTimer > 0.25 ? 56 : (p.gliding || p.sprinting || p.dodgeTimer > 0 || worldState.windGustTimer > 1.8 ? 53 : 48);
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-8 * dt));
      camera.updateProjectionMatrix();
    }

    // Update sky, sea, world, hero, enemies, foxes, particles & plasma bolts
    sky.update(camera.position, atmoColors, time);
    sea.update(camera.position, atmoColors, time);
    worldScene.update(worldState, time);

    hero.update(p, worldState, camera, dt, time, Boolean(atmo.dark));
    const groundY = terrainHeightAt(p.x, p.z);
    heroShadow.position.set(p.x, groundY + 0.04, p.z);
    heroShadow.scale.setScalar(Math.max(0.35, 1.0 - (p.y - groundY) * 0.12));

    for (let i = 0; i < foxRigs.length; i++) {
      foxRigs[i].update(worldState.foxes[i], time);
    }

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
      const sc = pt.size * 5.4 * life;
      _dummy.position.set(pt.x, pt.y, pt.z);
      _dummy.rotation.set(time * 4 + i, time * 3, i);
      _dummy.scale.set(sc, pt.kind === 'bamboo' ? sc * 2.2 : sc, sc);
      _dummy.updateMatrix();
      partMesh.setMatrixAt(i, _dummy.matrix);
      _color.set(pt.color);
      partMesh.setColorAt(i, _color);
    }
    partMesh.instanceMatrix.needsUpdate = true;
    if (partMesh.instanceColor) partMesh.instanceColor.needsUpdate = true;

    renderer.render(scene, camera);
  }

  function scheduleNextFrame(cb) {
    if (!isSoftwareGl) {
      return requestAnimationFrame(cb);
    }
    const gl = renderer.getContext();
    if (gl && typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (st === gl.UNSIGNALED) {
          window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          window.setTimeout(() => cb(performance.now()), 80);
        }
      };
      return window.setTimeout(poll, 6);
    }
    return window.setTimeout(() => cb(performance.now()), 90);
  }

  function dispose() {
    sky.dispose();
    sea.dispose();
    worldScene.dispose();
    hero.dispose();
    foxRigs.forEach((f) => f.dispose());
    shadowGeo.dispose();
    partGeo.dispose();
    partMat.dispose();
    mats.dispose();
    envTex.dispose();
    renderer.dispose();
  }

  return {
    render,
    resize,
    orbitYaw,
    resetCameraBehind,
    toggleCameraMode,
    snapCamera,
    scheduleNextFrame,
    dispose,
    getCameraYaw: () => camYaw,
    getHeroAnimState: () => hero.getAnimState(),
  };
}
