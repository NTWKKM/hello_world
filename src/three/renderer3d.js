// Full 3D Three.js WebGL Renderer for Realmwalker: City of Tides.
// Orchestrates ACESFilmic tone mapping, RoomEnvironment IBL, warm/cool 3-point lighting,
// horizon-matched FogExp2, 100% procedural sky & ocean shaders, 9-chapter procedural 3D world,
// HD-2D billboarded actors, smooth damped Third-Person Chase Camera (with yaw orbit + scenic
// Title orbit), and Software-WebGL fenceSync frame pacing.

import * as THREE from 'three';
import { ZONES, ZONE_WIDTH, WORLD_SCALE as S } from '../game/level.js';
import { createEnvironmentMap, createMaterialLibrary } from './materials.js';
import { createProceduralSky, createProceduralSea } from './sky_and_sea.js';
import { buildProceduralWorld } from './world_builder.js';
import { createHD2DActors } from './hd2d_actors.js';

function toX(x) { return x * S; }
function toY(y) { return -y * S; }
function toZ(z) { return (z || 0) * S; }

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
  scene.background = new THREE.Color(ZONES[0].fogColor);
  scene.fog = new THREE.FogExp2(ZONES[0].fogColor, 0.0085);

  // Mandatory procedural Studio IBL on every device so metallic brass/crystal/water never go black
  const envTex = createEnvironmentMap(renderer);
  scene.environment = envTex;

  const camera = new THREE.PerspectiveCamera(50, window.innerWidth / Math.max(1, window.innerHeight), 0.15, 360);

  // Warm/Cool 3-Point Lighting Rig (1 shadow-casting directional key + hemisphere fill + rim + dynamic lantern point light)
  const keyLight = new THREE.DirectionalLight(0xfff0d4, 2.05);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 1024;
  keyLight.shadow.mapSize.height = 1024;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 70;
  const sd = 20;
  keyLight.shadow.camera.left = -sd;
  keyLight.shadow.camera.right = sd;
  keyLight.shadow.camera.top = sd;
  keyLight.shadow.camera.bottom = -sd;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);
  scene.add(keyLight.target);

  const hemiLight = new THREE.HemisphereLight(0xa8d8f0, 0x756352, 0.95);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight(0xa8d8ff, 0.45);
  scene.add(rimLight);

  const heroLanternLight = new THREE.PointLight(0xffcf80, 1.4, 16, 1.8);
  scene.add(heroLanternLight);

  const mats = createMaterialLibrary(renderer);
  const sky = createProceduralSky();
  const sea = createProceduralSea();
  scene.add(sky.mesh);
  scene.add(sea.mesh);

  const worldScene = buildProceduralWorld(scene, world, mats, !isSoftwareGl);
  const actors = createHD2DActors(scene, world, mats, isSoftwareGl);

  // Pre-warm shaders once on GPU (skip on software WebGL)
  if (!isSoftwareGl) {
    renderer.compile(scene, camera);
  }

  // Handle WebGL context loss gracefully
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
  });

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

  // Reusable interpolated chapter palette (zero allocations per frame)
  const pal = {
    skyTop: new THREE.Color(),
    skyBot: new THREE.Color(),
    fogColor: new THREE.Color(),
    sunColor: new THREE.Color(),
    waterColor: new THREE.Color(),
    keyColor: new THREE.Color(),
    hemiSky: new THREE.Color(),
    hemiGround: new THREE.Color(),
    darkFactor: 0,
    cloudseaWeight: 0,
    auroraWeight: 0,
    celestialWeight: 0,
  };
  const _cA = new THREE.Color();
  const _cB = new THREE.Color();
  const _desiredPos = new THREE.Vector3();
  const _desiredLook = new THREE.Vector3();
  const _smoothPos = new THREE.Vector3(toX(130) - 10, 5.2, 6.2);
  const _smoothLook = new THREE.Vector3(toX(130) + 6, 1.9, 0);

  // Third-person camera state
  // Default yaw = -0.46 rad (~-26 deg) gives an unobstructed scenic 3/4 platformer angle showing X depth, Z width, and vertical jump arcs cleanly!
  const DEFAULT_CAM_YAW = -0.46;
  let camYaw = DEFAULT_CAM_YAW;
  let targetCamYaw = DEFAULT_CAM_YAW;
  let camPitch = 0.30;
  let camDistance = 13.0;
  let camMode = 0; // 0 = Third-Person Chase, 1 = Wide Scenic 3/4

  // Lightweight camera-to-hero platform occlusion check: if an elevated platform slab sits directly
  // along the camera-to-hero line of sight, gently elevate or step the camera clear so the hero is always visible.
  function clearPlatformOcclusion(worldState, hx, hy, hz, camVec) {
    const plats = worldState.platforms;
    if (!plats) return;
    const minX = Math.min(hx, camVec.x) - 0.6;
    const maxX = Math.max(hx, camVec.x) + 0.6;
    const minZ = Math.min(hz, camVec.z) - 0.6;
    const maxZ = Math.max(hz, camVec.z) + 0.6;

    for (let i = 0; i < plats.length; i++) {
      const pl = plats[i];
      const px0 = toX(pl.x0);
      const px1 = toX(pl.x1);
      if (px1 < minX || px0 > maxX) continue;
      const halfD = ((pl.d || 150) * 0.5) * S;
      const pz = toZ(pl.z);
      if (pz + halfD < minZ || pz - halfD > maxZ) continue;
      const platTopY = toY(pl.y);
      const platBotY = platTopY - 0.85;
      // Sample camera-to-hero ray at platform's X center (clamped to [0.15, 0.92])
      const dx = hx - camVec.x;
      const t = Math.abs(dx) > 0.01
        ? Math.max(0.15, Math.min(0.92, ((px0 + px1) * 0.5 - camVec.x) / dx))
        : 0.5;
      const rayY = camVec.y + (hy + 1.6 - camVec.y) * t;
      const rayZ = camVec.z + (hz - camVec.z) * t;
      if (rayZ >= pz - halfD - 0.45 && rayZ <= pz + halfD + 0.45 && rayY >= platBotY - 0.75 && rayY <= platTopY + 0.95) {
        // Pull camera slightly higher & further outward along +Z to look cleanly past the slab
        camVec.y = Math.max(camVec.y, platTopY + 2.8);
        camVec.z += 2.6;
      }
    }
  }

  function blendColor(out, hexA, hexB, t) {
    _cA.set(hexA);
    _cB.set(hexB);
    out.copy(_cA).lerp(_cB, t);
  }

  function sampleChapterPalette(playerX) {
    const f = Math.max(0, Math.min(ZONES.length - 1, (playerX - ZONE_WIDTH * 0.5) / ZONE_WIDTH));
    const i0 = Math.floor(f);
    const i1 = Math.min(ZONES.length - 1, i0 + 1);
    const t = f - i0;
    const s = t * t * (3 - 2 * t);
    const a = ZONES[i0];
    const b = ZONES[i1];

    blendColor(pal.skyTop, a.skyTop, b.skyTop, s);
    blendColor(pal.skyBot, a.skyBot, b.skyBot, s);
    blendColor(pal.fogColor, a.fogColor, b.fogColor, s);
    blendColor(pal.sunColor, a.sunColor, b.sunColor, s);
    blendColor(pal.waterColor, a.waterColor, b.waterColor, s);
    blendColor(pal.keyColor, a.keyColor, b.keyColor, s);
    blendColor(pal.hemiSky, a.hemiSky, b.hemiSky, s);
    blendColor(pal.hemiGround, a.hemiGround, b.hemiGround, s);

    pal.darkFactor = (a.dark ? 1 : 0) * (1 - s) + (b.dark ? 1 : 0) * s;
    const zWeight = (idx) => (i0 === idx ? 1 - s : 0) + (i1 === idx ? s : 0);
    pal.cloudseaWeight = zWeight(4);
    pal.auroraWeight = zWeight(7);
    pal.celestialWeight = zWeight(8);
  }

  function orbitYaw(deltaRad) {
    targetCamYaw += deltaRad;
  }

  function resetCameraBehind() {
    targetCamYaw = DEFAULT_CAM_YAW;
  }

  function toggleCameraMode() {
    camMode = (camMode + 1) % 2;
    return camMode;
  }

  function snapCamera(worldState) {
    const px = toX(worldState.player.x);
    const py = toY(worldState.player.y);
    const pz = toZ(worldState.player.z);
    camYaw = targetCamYaw;
    const cosY = Math.cos(camYaw);
    const sinY = Math.sin(camYaw);
    const horizD = Math.cos(camPitch) * camDistance;
    const vertH = Math.sin(camPitch) * camDistance + 1.5;
    _smoothPos.set(px - cosY * horizD, Math.max(1.2, py + vertH), pz - sinY * horizD);
    clearPlatformOcclusion(worldState, px, py, pz, _smoothPos);
    _smoothLook.set(px + cosY * 4.4, py + 1.85, pz + sinY * 4.4);
    camera.position.copy(_smoothPos);
    camera.lookAt(_smoothLook);
  }

  function render(worldState, gameState, dt) {
    const time = worldState.time;
    const p = worldState.player;
    const px = toX(p.x);
    const py = toY(p.y);
    const pz = toZ(p.z);

    sampleChapterPalette(p.x);

    // Sync scene fog, background, and lighting with live chapter atmosphere
    scene.background.copy(pal.fogColor);
    scene.fog.color.copy(pal.fogColor);
    scene.fog.density = 0.0068 + pal.darkFactor * 0.0018;

    keyLight.color.copy(pal.keyColor);
    keyLight.intensity = 2.15 - pal.darkFactor * 0.72;
    keyLight.position.set(px + 14, py + 24, pz - 16);
    keyLight.target.position.set(px, py, pz);

    hemiLight.color.copy(pal.hemiSky);
    hemiLight.groundColor.copy(pal.hemiGround);
    hemiLight.intensity = 1.0 - pal.darkFactor * 0.22;

    rimLight.position.set(px - 12, py + 10, pz + 16);
    heroLanternLight.position.set(px, py + 2.2, pz + 0.6);
    heroLanternLight.intensity = 0.75 + pal.darkFactor * 2.2 + (p.dashTimer > 0 ? 1.5 : 0);

    // Smooth camera yaw & mode damping
    const yawK = 1 - Math.exp(-10 * dt);
    camYaw += (targetCamYaw - camYaw) * yawK;

    const targetDist = camMode === 1 ? 17.0 : 12.8;
    const targetPitch = camMode === 1 ? 0.36 : 0.30;
    camDistance += (targetDist - camDistance) * (1 - Math.exp(-6 * dt));
    camPitch += (targetPitch - camPitch) * (1 - Math.exp(-6 * dt));

    if (gameState === 'title') {
      // Live World Camera Tour / Diegetic Awakening framing the protagonist & Blossom Promenade vista
      const sway = Math.sin(time * 0.35) * 0.12;
      const titleYaw = -0.40 + sway;
      const d = 10.8;
      _desiredPos.set(px - Math.cos(titleYaw) * d, py + 4.0 + Math.sin(time * 0.5) * 0.16, pz - Math.sin(titleYaw) * d + 1.2);
      // Shift look point slightly left/up so Title Emblem sits cleanly over calm sky negative space
      _desiredLook.set(px + 4.4, py + 2.55, pz - 0.7);
    } else {
      const cosY = Math.cos(camYaw);
      const sinY = Math.sin(camYaw);
      const horizD = Math.cos(camPitch) * camDistance;
      const vertH = Math.sin(camPitch) * camDistance + 1.5;
      _desiredPos.set(px - cosY * horizD, Math.max(1.2, py + vertH), pz - sinY * horizD);
      clearPlatformOcclusion(worldState, px, py, pz, _desiredPos);
      _desiredLook.set(px + cosY * 4.4, py + 1.80, pz + sinY * 4.4);
    }

    const camK = 1 - Math.exp(-7.5 * dt);
    _smoothPos.lerp(_desiredPos, camK);
    _smoothLook.lerp(_desiredLook, camK);

    // Decaying trauma^2 camera shake + subtle dash FOV kick
    const trauma = worldState.shake * worldState.shake;
    const shakeX = trauma > 0.001 ? Math.sin(time * 74) * trauma * 0.42 : 0;
    const shakeY = trauma > 0.001 ? Math.cos(time * 63) * trauma * 0.36 : 0;

    camera.position.set(_smoothPos.x + shakeX, _smoothPos.y + shakeY, _smoothPos.z);
    camera.lookAt(_smoothLook);

    const targetFov = p.dashTimer > 0 ? 55 : 50;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-12 * dt));
      camera.updateProjectionMatrix();
    }

    sky.update(camera.position, pal, time);
    sea.update(camera.position, pal, time);
    worldScene.update(worldState, time);
    actors.update(worldState, camera, camYaw, dt, time);

    renderer.render(scene, camera);
  }

  // Software WebGL fenceSync frame pacer (never starves CPU/Chromium screenshots)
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
    actors.dispose();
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
    getSize: () => ({ width, height }),
  };
}
