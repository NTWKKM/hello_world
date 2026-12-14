// 100% Procedural 3D Sky Dome Shader (with dynamic 9-chapter gradients, sun/moon glow,
// crisp circular starfield, and Chapter VIII Aurora Borealis drapery) + Animated
// Procedural 3D Ocean / Cloudsea Shader with stylized wave ribbons & Fresnel horizon blend.

import * as THREE from 'three';

export function createProceduralSky() {
  const geo = new THREE.SphereGeometry(280, 36, 22);
  const uniforms = {
    uTopColor: { value: new THREE.Color('#6db3d8') },
    uBotColor: { value: new THREE.Color('#f8ead2') },
    uSunColor: { value: new THREE.Color('#ffe0a8') },
    uSunDir: { value: new THREE.Vector3(0.52, 0.38, -0.76).normalize() },
    uTime: { value: 0 },
    uDarkFactor: { value: 0 },
    uAuroraWeight: { value: 0 },
    uCelestialWeight: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uBotColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uDarkFactor;
      uniform float uAuroraWeight;
      uniform float uCelestialWeight;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      vec2 hash22(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.xx + p3.yz) * p3.zy);
      }

      void main() {
        vec3 dir = normalize(vDir);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uBotColor, uTopColor, pow(h, 0.58));

        // Soft warm horizon band (suppressed cleanly in dark/aurora chapters)
        float horizonGlow = exp(-abs(dir.y) * 7.5);
        col += uSunColor * horizonGlow * (0.22 * (1.0 - uDarkFactor * 0.78));

        // Sun / Moon disc & atmospheric halo
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float sunHalo = pow(sunDot, 14.0) * 0.30 + pow(sunDot, 160.0) * 0.85;
        float sunDisc = smoothstep(0.9968, 0.9986, sunDot);
        col += uSunColor * (sunHalo * (1.0 - uDarkFactor * 0.55) + sunDisc * 1.10);

        // Soft procedural drifting high clouds (day/sunset chapters)
        if (dir.y > 0.03 && uDarkFactor < 0.85) {
          vec2 uv = dir.xz / (dir.y + 0.24);
          float c1 = sin(uv.x * 1.5 + uTime * 0.045) * cos(uv.y * 1.3 - uTime * 0.03);
          float c2 = sin(uv.x * 3.0 - uv.y * 2.1 + uTime * 0.035) * 0.5;
          float cloud = smoothstep(0.35, 0.90, c1 + c2) * smoothstep(0.03, 0.28, dir.y) * (1.0 - dir.y * 0.65);
          vec3 cloudCol = mix(vec3(1.0, 0.98, 0.94), uSunColor, 0.22);
          col = mix(col, cloudCol, cloud * (0.32 * (1.0 - uDarkFactor * 0.85)));
        }

        // Crisp pinpoint circular stars in twilight / night chapters (spherical projection, zero square blocks)
        if (uDarkFactor > 0.05 && dir.y > 0.03) {
          float az = atan(dir.z, dir.x);
          float el = asin(clamp(dir.y, -1.0, 1.0));
          vec2 spUv = vec2(az * 24.0, el * 48.0);
          vec2 cell = floor(spUv);
          vec2 f = fract(spUv);
          vec2 jitter = hash22(cell);
          float starProb = hash21(cell + 19.37);
          if (starProb > 0.915) {
            vec2 center = 0.2 + jitter * 0.6;
            float d = length(f - center);
            float radius = mix(0.055, 0.11, fract(starProb * 17.3));
            float dotCore = smoothstep(radius, 0.0, d);
            float twinkle = 0.62 + 0.38 * sin(uTime * (2.2 + jitter.x * 2.4) + starProb * 80.0);
            float elevFade = smoothstep(0.04, 0.22, dir.y);
            vec3 starTint = mix(vec3(0.86, 0.93, 1.0), vec3(1.0, 0.94, 0.82), jitter.y);
            col += starTint * dotCore * twinkle * elevFade * uDarkFactor * (1.05 + uCelestialWeight * 0.55);
          }
        }

        // Chapter VIII Procedural Aurora Borealis Drapery Curtains
        if (uAuroraWeight > 0.02 && dir.y > 0.06) {
          float az = atan(dir.z, dir.x);
          float ribbon1 = sin(az * 3.2 + uTime * 0.35) * 0.11 + cos(az * 6.5 - uTime * 0.24) * 0.05;
          float ribbon2 = cos(az * 4.4 - uTime * 0.28 + 1.4) * 0.12 + sin(az * 8.2 + uTime * 0.42) * 0.04;

          float base1 = 0.24 + ribbon1;
          float base2 = 0.36 + ribbon2;

          // Curtain rises sharply from its lower rim and softly fades upward
          float curtain1 = smoothstep(base1 - 0.03, base1 + 0.03, dir.y) * exp(-max(0.0, dir.y - base1) * 5.8);
          float curtain2 = smoothstep(base2 - 0.03, base2 + 0.03, dir.y) * exp(-max(0.0, dir.y - base2) * 5.2);

          // Vertical magnetic fold rays
          float rays1 = 0.52 + 0.48 * sin(az * 26.0 + sin(az * 5.0 + uTime * 0.5) * 3.0 + uTime * 0.9);
          float rays2 = 0.52 + 0.48 * cos(az * 32.0 - uTime * 1.1);

          vec3 col1 = mix(vec3(0.18, 0.98, 0.68), vec3(0.28, 0.72, 1.0), smoothstep(base1, base1 + 0.26, dir.y));
          vec3 col2 = mix(vec3(0.25, 0.92, 0.82), vec3(0.62, 0.42, 0.98), smoothstep(base2, base2 + 0.24, dir.y));

          col += (col1 * curtain1 * rays1 * 0.88 + col2 * curtain2 * rays2 * 0.68) * uAuroraWeight;
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;

  function update(camPos, pal, time) {
    mesh.position.copy(camPos);
    uniforms.uTopColor.value.copy(pal.skyTop);
    uniforms.uBotColor.value.copy(pal.skyBot);
    uniforms.uSunColor.value.copy(pal.sunColor);
    uniforms.uTime.value = time;
    uniforms.uDarkFactor.value = pal.darkFactor;
    uniforms.uAuroraWeight.value = pal.auroraWeight;
    uniforms.uCelestialWeight.value = pal.celestialWeight;
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
  }

  return { mesh, update, dispose };
}

export function createProceduralSea() {
  const geo = new THREE.PlaneGeometry(540, 440, 1, 1);
  geo.rotateX(-Math.PI / 2);

  const uniforms = {
    uDeepColor: { value: new THREE.Color('#2b6f7e') },
    uHorizonColor: { value: new THREE.Color('#e4e8e2') },
    uSunColor: { value: new THREE.Color('#ffe0a8') },
    uTime: { value: 0 },
    uCloudseaWeight: { value: 0 },
    uDarkFactor: { value: 0 },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uDeepColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform float uTime;
      uniform float uCloudseaWeight;
      uniform float uDarkFactor;
      varying vec3 vWorldPos;

      void main() {
        vec2 p = vWorldPos.xz;
        // Multi-scale stylized ocean swell + crisp thin wave ridges (zero giant blurry ovals)
        float swell = sin(p.x * 0.22 + p.y * 0.14 + uTime * 0.7) * 0.5 + 0.5;
        float ridge1 = sin(p.x * 0.55 + p.y * 1.15 + uTime * 1.35 + sin(p.x * 0.25) * 1.4);
        float ridge2 = sin(p.x * 0.92 - p.y * 1.45 - uTime * 1.65);
        float crest = smoothstep(0.84, 0.97, ridge1 * 0.6 + ridge2 * 0.4);

        vec3 shallowTint = mix(uDeepColor * 1.28, uHorizonColor, 0.18);
        vec3 seaCol = mix(uDeepColor * 0.76, shallowTint, swell * 0.65);

        // Subtle crisp painterly wave highlights
        vec3 crestCol = mix(uSunColor, vec3(0.95, 0.99, 1.0), 0.45);
        seaCol = mix(seaCol, crestCol, crest * (0.28 - uDarkFactor * 0.10));

        // View-angle Fresnel sky sheen
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float fresnel = pow(1.0 - max(viewDir.y, 0.0), 3.2);
        seaCol = mix(seaCol, mix(uHorizonColor, uSunColor, 0.25), fresnel * (0.36 - uDarkFactor * 0.12));

        // Billowing golden Cloudsea in Chapter V
        if (uCloudseaWeight > 0.02) {
          float b1 = sin(p.x * 0.15 + uTime * 0.22) * cos(p.y * 0.13 - uTime * 0.16) * 0.5 + 0.5;
          float b2 = sin(p.x * 0.34 - p.y * 0.28 + uTime * 0.30) * 0.5 + 0.5;
          vec3 cloudCol = mix(vec3(0.94, 0.85, 0.79), vec3(1.0, 0.96, 0.91), b1 * 0.65 + b2 * 0.35);
          seaCol = mix(seaCol, cloudCol, uCloudseaWeight * 0.92);
        }

        // Smooth distance blend into horizon fog
        float dist = length(vWorldPos.xz - cameraPosition.xz);
        float fogAmt = smoothstep(42.0, 210.0, dist);
        vec3 finalCol = mix(seaCol, uHorizonColor, fogAmt);

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = -3.4;
  mesh.frustumCulled = false;

  function update(camPos, pal, time) {
    mesh.position.x = camPos.x;
    mesh.position.z = camPos.z;
    uniforms.uDeepColor.value.copy(pal.waterColor);
    uniforms.uHorizonColor.value.copy(pal.fogColor);
    uniforms.uSunColor.value.copy(pal.sunColor);
    uniforms.uTime.value = time;
    uniforms.uCloudseaWeight.value = pal.cloudseaWeight;
    uniforms.uDarkFactor.value = pal.darkFactor;
  }

  function dispose() {
    geo.dispose();
    mat.dispose();
  }

  return { mesh, update, dispose };
}
