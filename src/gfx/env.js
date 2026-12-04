// Sky, ocean surface, distant islands and clouds, the deep-water backdrop and the lights.
import * as THREE from 'three';
import { WAVES } from '../level.js';
import { U, GLSL_FOG, GLSL_SKY, GLSL_CAUSTIC, sea, rng, fbm, canvasTex } from './sea.js';

const waveUniforms = () => ({
  uW: { value: WAVES.map((w) => new THREE.Vector4(w.dx, w.dz, w.k, w.a)) },
  uWS: { value: WAVES.map((w) => new THREE.Vector2(w.w, w.p)) },
});

export function buildEnv(scene) {
  const env = {};

  // ---- sky dome -------------------------------------------------------------
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(900, 32, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: U,
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*p; gl_Position.z = gl_Position.w; }',
      fragmentShader: `uniform float uTime; varying vec3 vD; ${GLSL_SKY} void main(){ gl_FragColor = vec4(skyColor(normalize(vD)), 1.0); }`,
    }),
  );
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);
  env.sky = sky;

  // ---- ocean surface ----------------------------------------------------------
  // A wide grid whose rows get sparser toward the horizon. It follows the camera in x.
  const SX = 220, SZ = 150;
  const g = new THREE.PlaneGeometry(1, 1, SX, SZ);
  g.rotateX(-Math.PI / 2);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const u = pos.getX(i) + 0.5, v = pos.getZ(i) + 0.5;       // v = 0 far, 1 near
    pos.setX(i, (u - 0.5) * 520);
    pos.setZ(i, 40 - 1100 * Math.pow(1 - v, 2.4));
  }
  g.computeBoundingSphere();
  const oceanMat = new THREE.ShaderMaterial({
    transparent: true, side: THREE.DoubleSide, depthWrite: false,
    uniforms: { ...U, ...waveUniforms() },
    vertexShader: /* glsl */`
      uniform float uTime; uniform vec4 uW[4]; uniform vec2 uWS[4];
      varying vec3 vWPos; varying vec3 vN; varying float vH;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        float h = 0.0; vec2 g = vec2(0.0);
        float fade = exp(-max(0.0, -wp.z - 60.0) * 0.004);
        for (int i = 0; i < 4; i++) {
          float ph = uW[i].z * (uW[i].x * wp.x + uW[i].y * wp.z) - uWS[i].x * uTime + uWS[i].y;
          h += uW[i].w * sin(ph);
          g += uW[i].w * uW[i].z * cos(ph) * uW[i].xy;
        }
        wp.y += h * fade;
        vH = h;
        vN = normalize(vec3(-g.x * fade, 1.0, -g.y * fade));
        vWPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */`
      uniform float uTime; varying vec3 vWPos; varying vec3 vN; varying float vH;
      ${GLSL_FOG}
      ${GLSL_SKY}
      ${GLSL_CAUSTIC}
      void main() {
        vec3 V = normalize(cameraPosition - vWPos);
        vec2 q = vWPos.xz;
        vec3 N = normalize(vN + vec3(
          sin(q.x * 2.3 + uTime * 2.1) * 0.04 + sin(q.y * 3.1 - uTime * 1.7 + q.x) * 0.03, 0.0,
          cos(q.y * 2.7 + uTime * 1.9) * 0.04 + sin(q.x * 3.7 + q.y * 1.3 - uTime * 2.4) * 0.03));
        vec3 col; float a;
        if (gl_FrontFacing) {
          float fres = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
          vec3 R = reflect(-V, N);
          vec3 skyc = skyColor(R);
          vec3 body = mix(vec3(0.02, 0.16, 0.22), vec3(0.05, 0.33, 0.38), clamp(vH * 1.5 + 0.5, 0.0, 1.0));
          float spec = pow(max(dot(R, uSunDir), 0.0), 600.0) * 3.0;
          float foam = smoothstep(0.26, 0.42, vH + 0.06 * sin(q.x * 4.0 + q.y * 3.0 + uTime));
          col = mix(body, skyc, fres * 0.8) + spec * vec3(1.0, 0.85, 0.6) + foam * 0.35;
          a = mix(0.82, 0.98, fres);
          col = seaFog(col, vec3(vWPos.x, max(vWPos.y, 0.001), vWPos.z));
        } else {
          N = -N;
          float cosI = max(dot(N, V), 0.0);
          float win = smoothstep(0.62, 0.9, cosI);
          float c = caustic(q * 0.5, uTime * 0.7);
          col = mix(uShallow * 0.75, vec3(0.7, 0.95, 1.0) * 1.7, win) + c * 0.35 * win;
          col += pow(max(dot(-V, uSunDir), 0.0), 40.0) * vec3(1.0, 0.95, 0.8) * 2.0 * win;
          a = 0.96;
          col = seaFog(col, vec3(vWPos.x, min(vWPos.y, -0.001), vWPos.z));
        }
        gl_FragColor = vec4(clamp(col, 0.0, 64.0), a);
      }`,
  });
  const ocean = new THREE.Mesh(g, oceanMat);
  ocean.frustumCulled = false;
  ocean.renderOrder = 2;
  scene.add(ocean);
  env.ocean = ocean;

  // ---- deep-water backdrop and floor (always fully fogged) -------------------
  const back = new THREE.Mesh(new THREE.PlaneGeometry(900, 200), sea(new THREE.MeshBasicMaterial({ color: 0x000000 }), { absorb: 0 }));
  back.position.set(0, -100.2, -90);
  env.back = back;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(900, 200).rotateX(-Math.PI / 2), sea(new THREE.MeshBasicMaterial({ color: 0x000000 }), { absorb: 0 }));
  floor.position.set(0, -90, -40);
  env.floor = floor;
  scene.add(back, floor);

  // ---- distant islands and sea stacks ----------------------------------------
  const r = rng(7);
  const islandMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 });
  sea(islandMat, { caustics: false });
  const islands = new THREE.Group();
  const spots = [[-120, -260, 60, 34], [60, -340, 110, 46], [240, -300, 70, 28], [420, -380, 140, 52], [600, -280, 60, 24], [-20, -170, 26, 14], [170, -190, 22, 18], [330, -150, 18, 24]];
  for (const [x, z, rad, h] of spots) {
    const ig = new THREE.ConeGeometry(rad, h * 2, 14, 6, true);
    ig.translate(0, h - 4, 0);
    const p = ig.attributes.position;
    const col = [];
    const green = new THREE.Color(0x4f7a46), cliff = new THREE.Color(0x8a8276), sand = new THREE.Color(0xd8c9a0);
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      const n = fbm(vx * 0.05 + x, vy * 0.05, vz * 0.05 + z);
      const s = 1 + n * 0.35;
      p.setXYZ(i, vx * s, Math.max(-6, vy + n * h * 0.3), vz * s);
      const c = vy < 1 ? sand : (n > -0.05 && vy > h * 0.3 ? green : cliff);
      col.push(c.r, c.g, c.b);
    }
    ig.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    ig.computeVertexNormals();
    const m = new THREE.Mesh(ig, islandMat);
    m.position.set(x, 0, z);
    m.rotation.y = r() * 6;
    islands.add(m);
  }
  scene.add(islands);
  env.islands = islands;

  // ---- clouds -------------------------------------------------------------------
  const cloudTex = canvasTex(256, 128, (c, w, h) => {
    for (let i = 0; i < 26; i++) {
      const x = w * (0.15 + 0.7 * Math.random()), y = h * (0.45 + 0.25 * Math.random()), rr = 18 + Math.random() * 34;
      const gr = c.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, 'rgba(255,250,244,0.55)'); gr.addColorStop(1, 'rgba(255,250,244,0)');
      c.fillStyle = gr; c.beginPath(); c.arc(x, y, rr, 0, 7); c.fill();
    }
  });
  const cloudMat = new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, depthWrite: false, fog: false });
  env.clouds = [];
  for (let i = 0; i < 14; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 0.5), cloudMat);
    const s = 90 + r() * 110;
    m.scale.set(s, s, 1);
    m.position.set(-200 + i * 60 + r() * 30, 70 + r() * 90, -520 - r() * 120);
    m.userData.speed = 0.6 + r() * 0.8;
    scene.add(m);
    env.clouds.push(m);
  }

  // ---- lights -------------------------------------------------------------------
  const hemi = new THREE.HemisphereLight(0xd8ecff, 0x3b4a4f, 1.25);
  const sun = new THREE.DirectionalLight(0xffe0bc, 2.6);
  env.light = { hemi: 1.25, sun: 2.6 };            // base intensities; realms.js retunes them
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 20, bottom: -20, near: 1, far: 140 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(hemi, sun, sun.target);
  const lamp = new THREE.PointLight(0x9fe9ff, 0, 20, 1.2);
  scene.add(lamp);
  Object.assign(env, { hemi, sun, lamp });

  env.update = (t, cam, focus) => {
    sky.position.copy(cam.position);
    // High in the realms the sea and its scenery are far below and out of frame.
    const low = cam.position.y < 60;
    ocean.visible = back.visible = floor.visible = islands.visible = low;
    for (const c of env.clouds) c.visible = low;
    ocean.position.x = Math.round(cam.position.x / 4) * 4;
    back.position.x = floor.position.x = cam.position.x;
    for (const c of env.clouds) {
      c.position.x += c.userData.speed * 0.016;
      if (c.position.x > cam.position.x + 520) c.position.x -= 1000;
    }
    // The visible sun sits behind the scene for the glitter path; the key light comes from the
    // front-left so the play-plane faces are lit.
    sun.position.set(focus.x - 28, focus.y + 52, 40);
    sun.target.position.set(focus.x, focus.y, 0);
    const depth = Math.max(0, -focus.y);
    const cave = focus.x > 170 && focus.y < -3 ? 0.4 : 1;
    sun.intensity = env.light.sun * Math.exp(-depth * 0.03) * cave;
    hemi.intensity = env.light.hemi * (0.35 + 0.65 * Math.exp(-depth * 0.04));
    lamp.position.set(focus.x, focus.y + 1.3, 2.2);
    lamp.intensity = Math.min(1, depth / 14) * 55;
  };
  return env;
}
