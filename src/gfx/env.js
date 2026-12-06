// Sky, ocean surface, distant islands and clouds, the deep-water backdrop and the lights.
import * as THREE from 'three';
import { WAVES } from '../level.js';
import { U, GLSL_FOG, GLSL_SKY, GLSL_CAUSTIC, sea, rng, fbm, canvasTex } from './sea.js';

const waveUniforms = () => ({
  uW: { value: WAVES.map((w) => new THREE.Vector4(w.dx, w.dz, w.k, w.a)) },
  uWS: { value: WAVES.map((w) => new THREE.Vector2(w.w, w.p)) },
});

export function buildEnv(scene, renderer) {
  const env = {};

  // ---- procedural PMREM IBL so metals, pearls, ice & water reflect rich gradients ----
  if (renderer) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(20, 24, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: /* glsl */`
          varying vec3 vP;
          void main() {
            float y = vP.y;
            vec3 sky = mix(vec3(0.90, 0.70, 0.52), vec3(0.22, 0.34, 0.58), clamp(y, 0.0, 1.0));
            vec3 ground = mix(vec3(0.44, 0.30, 0.24), vec3(0.14, 0.14, 0.24), clamp(-y, 0.0, 1.0));
            vec3 c = y >= 0.0 ? sky : ground;
            c += vec3(1.5, 1.15, 0.75) * pow(max(dot(vP, normalize(vec3(0.4, 0.65, 0.6))), 0.0), 8.0);
            c += vec3(0.5, 0.85, 1.0) * pow(max(dot(vP, normalize(vec3(-0.6, 0.25, -0.5))), 0.0), 8.0);
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    );
    envScene.add(dome);
    scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    scene.environmentIntensity = 0.48;
    pmrem.dispose();
  }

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
          vec3 body = mix(vec3(0.015, 0.14, 0.22), vec3(0.04, 0.36, 0.44), clamp(vH * 1.5 + 0.5, 0.0, 1.0));
          float sss = pow(max(dot(V, -uSunDir + N * 0.45), 0.0), 4.0) * (0.45 + 0.55 * clamp(vH * 2.0 + 0.4, 0.0, 1.0));
          body += vec3(0.05, 0.42, 0.48) * sss;
          float spec = pow(max(dot(R, uSunDir), 0.0), 520.0) * 3.4;
          float foam = smoothstep(0.24, 0.40, vH + 0.06 * sin(q.x * 4.0 + q.y * 3.0 + uTime));
          col = mix(body, skyc, fres * 0.82) + spec * uSunCol * 1.2 + foam * vec3(0.88, 0.96, 1.0) * 0.4;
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

  // ---- Journey-style distant monolithic dunes, spires & the Sacred Split Peak ---
  const r = rng(7);
  const islandMat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: false, roughness: 0.92, metalness: 0.02 });
  sea(islandMat, { caustics: false, rim: 0.38 });
  const islands = new THREE.Group();
  const spots = [[-130, -270, 78, 36], [55, -350, 130, 48], [235, -310, 90, 32], [415, -390, 150, 56], [590, -290, 75, 28], [-25, -175, 34, 16], [175, -195, 30, 20], [335, -160, 26, 26]];
  for (const [x, z, rad, h] of spots) {
    const ig = new THREE.ConeGeometry(rad, h * 2, 24, 8, true);
    ig.translate(0, h - 4, 0);
    const p = ig.attributes.position;
    const col = [];
    const warmTop = new THREE.Color(0xe6ba88), mid = new THREE.Color(0xc28a68), base = new THREE.Color(0x6e5668);
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i), vy = p.getY(i), vz = p.getZ(i);
      const n = fbm(vx * 0.03 + x, vy * 0.03, vz * 0.03 + z);
      const s = 1 + n * 0.22;
      p.setXYZ(i, vx * s, Math.max(-6, vy + n * h * 0.16), vz * s);
      const k = Math.max(0, Math.min(1, (vy + 4) / (h * 1.4)));
      const c = new THREE.Color().copy(base).lerp(mid, Math.min(1, k * 1.6)).lerp(warmTop, Math.max(0, k * 1.4 - 0.4));
      col.push(c.r, c.g, c.b);
    }
    ig.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    ig.computeVertexNormals();
    const m = new THREE.Mesh(ig, islandMat);
    m.position.set(x, 0, z);
    m.rotation.y = r() * 6;
    islands.add(m);
  }
  // Iconic Journey-inspired distant Sacred Peak with a luminous cleft beacon on the far horizon
  {
    const peak = new THREE.Group();
    const peakMat = sea(new THREE.MeshStandardMaterial({ color: 0x7a5c6c, roughness: 0.95 }), { caustics: false, rim: 0.5 });
    const leftH = new THREE.Mesh(new THREE.ConeGeometry(62, 130, 5).scale(0.85, 1, 0.5), peakMat);
    leftH.position.set(-22, 54, 0); leftH.rotation.z = 0.09;
    const rightH = new THREE.Mesh(new THREE.ConeGeometry(58, 122, 5).scale(0.85, 1, 0.5), peakMat);
    rightH.position.set(20, 50, -6); rightH.rotation.z = -0.1;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(3.2, 7.5, 220, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xfff0cc, transparent: true, opacity: 0.34, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }),
    );
    beam.position.set(-1, 145, -3);
    peak.add(leftH, rightH, beam);
    peak.position.set(220, 0, -560);
    islands.add(peak);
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

  // ---- lights (pooled to keep fragment shader light count lean) -----------------
  const hemi = new THREE.HemisphereLight(0xd8ecff, 0x3b4a4f, 1.25);
  const sun = new THREE.DirectionalLight(0xffe0bc, 2.6);
  env.light = { hemi: 1.25, sun: 2.6 };            // base intensities; realms.js retunes them
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 20, bottom: -20, near: 1, far: 140 });
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.028;
  scene.add(hemi, sun, sun.target);
  const lamp = new THREE.PointLight(0x9fe9ff, 0, 22, 1.25);
  const accentA = new THREE.PointLight(0xffb468, 0, 28, 1.3);
  const accentB = new THREE.PointLight(0x7ae8ff, 0, 28, 1.3);
  scene.add(lamp, accentA, accentB);
  const lightAnchors = [];
  env.addLightAnchor = (anchor) => { lightAnchors.push(anchor); return anchor; };
  Object.assign(env, { hemi, sun, lamp, accents: [accentA, accentB] });

  const TEXEL = 52 / 2048;
  env.update = (t, dt, cam, focus) => {
    sky.position.copy(cam.position);
    // High in the realms the sea and its scenery are far below and out of frame.
    const low = cam.position.y < 60;
    ocean.visible = back.visible = floor.visible = islands.visible = low;
    for (const c of env.clouds) c.visible = low;
    if (low) {
      ocean.position.x = Math.round(cam.position.x / 4) * 4;
      back.position.x = floor.position.x = cam.position.x;
      for (const c of env.clouds) {
        c.position.x += c.userData.speed * dt;
        if (c.position.x > cam.position.x + 520) c.position.x -= 1000;
      }
    }
    // Snap sun to shadow-map texel grid to eliminate shadow-edge shimmer during movement.
    const sx = Math.round(focus.x / TEXEL) * TEXEL;
    const sy = Math.round(focus.y / TEXEL) * TEXEL;
    sun.position.set(sx - 28, sy + 52, 40);
    sun.target.position.set(sx, sy, 0);
    const depth = Math.max(0, -focus.y);
    const cave = focus.x > 170 && focus.y < -3 ? 0.42 : 1;
    sun.intensity = env.light.sun * Math.exp(-depth * 0.03) * cave;
    hemi.intensity = env.light.hemi * (0.38 + 0.62 * Math.exp(-depth * 0.04));
    lamp.position.set(focus.x, focus.y + 1.3, 2.2);
    lamp.intensity = Math.min(1, depth / 14) * 52;

    // Assign the 2 closest active light anchors to the pooled accent lights.
    let best0 = null, d0 = Infinity, best1 = null, d1 = Infinity;
    for (let i = 0; i < lightAnchors.length; i++) {
      const a = lightAnchors[i];
      if (a.intensity <= 0.05) continue;
      const dx = a.x - focus.x, dy = a.y - focus.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > (a.distance + 32) * (a.distance + 32)) continue;
      if (d2 < d0) { best1 = best0; d1 = d0; best0 = a; d0 = d2; }
      else if (d2 < d1) { best1 = a; d1 = d2; }
    }
    const chosen = [best0, best1];
    for (let k = 0; k < 2; k++) {
      const L = env.accents[k], a = chosen[k];
      if (a) {
        L.position.set(a.x, a.y, a.z);
        L.color.set(a.color);
        L.distance = a.distance;
        L.intensity = Math.max(0, a.intensity + (a.pulse ? Math.sin(t * a.pulse + k * 2) * a.pulseAmp : 0));
      } else {
        L.intensity = 0;
      }
    }
  };
  return env;
}
