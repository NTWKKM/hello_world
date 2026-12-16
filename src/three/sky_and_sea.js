// 100% Procedural Stylized Zelda (BotW/TotK) x Honkai: Star Rail Sky Dome & Turquoise Sea Shaders.
// Features 3-stop luminous cerulean sky gradient, painterly cel-shaded cumulus clouds with sunlit rims,
// sweeping celestial Astral Express gold-cyan orbital ring, twinkling constellations,
// and vibrant Wind Waker / BotW cel-shaded turquoise ocean with shoreline foam and starlight shimmer.

import * as THREE from 'three';
import { ISLAND_RADIUS, SEA_LEVEL } from '../world/terrain.js';

export function createProceduralSky() {
  const geo = new THREE.SphereGeometry(330, 36, 24);
  const uniforms = {
    uTopColor: { value: new THREE.Color('#1f6fd4') },
    uMidColor: { value: new THREE.Color('#58b8f5') },
    uBotColor: { value: new THREE.Color('#c9f0ff') },
    uSunColor: { value: new THREE.Color('#fff4cf') },
    uSunDir: { value: new THREE.Vector3(0.58, 0.48, -0.66).normalize() },
    uTime: { value: 0 },
    uDarkFactor: { value: 0 },
    uAstralStrength: { value: 0.34 },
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
      uniform vec3 uMidColor;
      uniform vec3 uBotColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uDarkFactor;
      uniform float uAstralStrength;
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float noise2(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise2(p);
          p = p * 2.04 + vec2(13.1, 7.7);
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vDir);
        float h = clamp(dir.y, 0.0, 1.0);

        // 3-stop Zelda BotW / anime cerulean sky gradient
        vec3 lowerSky = mix(uBotColor, uMidColor, smoothstep(0.0, 0.34, h));
        vec3 col = mix(lowerSky, uTopColor, smoothstep(0.24, 0.88, h));

        // Soft luminous horizon atmospheric glow
        float horizonGlow = exp(-abs(dir.y) * 7.5);
        col += mix(uBotColor, uSunColor, 0.55) * horizonGlow * (0.24 * (1.0 - uDarkFactor * 0.5));

        // Honkai: Star Rail Celestial Astral Ring arching across the upper sky
        vec3 ringNormal = normalize(vec3(0.32, 0.78, 0.54));
        float planeDist = abs(dot(dir, ringNormal));
        float mainArc = exp(-planeDist * 46.0) * smoothstep(0.04, 0.32, dir.y);
        float twinArc = exp(-abs(planeDist - 0.055) * 85.0) * smoothstep(0.08, 0.36, dir.y);
        float shimmer = 0.72 + 0.28 * sin(atan(dir.z, dir.x) * 14.0 - uTime * 0.9);
        vec3 astralCol = mix(vec3(0.45, 0.92, 1.0), vec3(1.0, 0.88, 0.56), 0.5 + 0.5 * dir.x);
        col += astralCol * (mainArc * 0.55 + twinArc * 0.32) * shimmer * uAstralStrength;

        // Luminous Sun / Celestial Moon with soft anime bloom halo
        vec3 sunDirN = normalize(uSunDir);
        float sunDot = max(dot(dir, sunDirN), 0.0);
        float sunHalo = pow(sunDot, 12.0) * 0.28 + pow(sunDot, 140.0) * 0.92;
        float sunDisc = smoothstep(0.9968, 0.9986, sunDot);
        col += uSunColor * (sunHalo * (1.0 - uDarkFactor * 0.35) + sunDisc * 1.25);

        // Painterly Zelda BotW / Ghibli stepped cel-shaded cumulus clouds
        if (dir.y > 0.015) {
          vec2 uv = dir.xz / (dir.y + 0.26);
          float cShape = fbm(uv * 0.82 + vec2(uTime * 0.014, -uTime * 0.008));
          float cDetail = fbm(uv * 1.95 - vec2(uTime * 0.022, uTime * 0.010));
          float cloudDensity = cShape * 0.72 + cDetail * 0.28;
          // Crisp anime cel-stepped puff silhouette
          float cloudMask = smoothstep(0.50, 0.58, cloudDensity) * smoothstep(0.015, 0.16, dir.y) * (1.0 - smoothstep(0.55, 0.94, dir.y));
          // Two-tone cel cloud shading: bright cream-white sunlit top vs soft sky-lavender underside
          float cloudLit = smoothstep(0.54, 0.68, cloudDensity + sunDot * 0.14);
          vec3 cloudShadowCol = mix(uMidColor * 0.88, uBotColor, 0.45);
          vec3 cloudLightCol = mix(vec3(1.0, 0.99, 0.96), uSunColor, 0.26);
          vec3 cloudCol = mix(cloudShadowCol, cloudLightCol, cloudLit);
          float cloudAlpha = cloudMask * (0.86 - uDarkFactor * 0.52);
          col = mix(col, cloudCol, cloudAlpha);
        }

        // Crisp Starlight Constellation Field (bright in Twilight/Night, subtle diamonds in Noon zenith)
        float starVis = max(uDarkFactor, smoothstep(0.45, 0.92, dir.y) * uAstralStrength * 0.45);
        if (starVis > 0.05 && dir.y > 0.05) {
          float az = atan(dir.z, dir.x);
          float el = asin(clamp(dir.y, -1.0, 1.0));
          vec2 spUv = vec2(az * 26.0, el * 48.0);
          vec2 cell = floor(spUv);
          vec2 f = fract(spUv);
          float prob = hash21(cell + 17.3);
          if (prob > 0.90) {
            vec2 delta = abs(f - vec2(0.5));
            // 4-point Honkai: Star Rail diamond star sparkle
            float diamond = smoothstep(0.14, 0.0, delta.x + delta.y) + smoothstep(0.06, 0.0, length(delta));
            float twinkle = 0.62 + 0.38 * sin(uTime * 2.8 + prob * 95.0);
            vec3 starTint = prob > 0.96 ? vec3(1.0, 0.92, 0.68) : vec3(0.84, 0.96, 1.0);
            col += starTint * diamond * twinkle * smoothstep(0.05, 0.24, dir.y) * starVis;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;

  function update(camPos, atmo, time) {
    mesh.position.copy(camPos);
    uniforms.uTopColor.value.lerp(atmo.skyTop, 0.08);
    uniforms.uMidColor.value.lerp(atmo.skyMid, 0.08);
    uniforms.uBotColor.value.lerp(atmo.skyBot, 0.08);
    uniforms.uSunColor.value.lerp(atmo.sunColor, 0.08);
    uniforms.uSunDir.value.lerp(atmo.sunDir, 0.08).normalize();
    uniforms.uTime.value = time;
    uniforms.uDarkFactor.value += (atmo.darkFactor - uniforms.uDarkFactor.value) * 0.08;
    uniforms.uAstralStrength.value += (atmo.astralStrength - uniforms.uAstralStrength.value) * 0.08;
  }

  return { mesh, update, dispose: () => { geo.dispose(); mat.dispose(); } };
}

export function createProceduralSea() {
  const geo = new THREE.PlaneGeometry(660, 660, 1, 1);
  geo.rotateX(-Math.PI / 2);

  const uniforms = {
    uDeepColor: { value: new THREE.Color('#1997b8') },
    uHorizonColor: { value: new THREE.Color('#a8def5') },
    uSunColor: { value: new THREE.Color('#fff4cf') },
    uSunDir: { value: new THREE.Vector3(0.58, 0.48, -0.66).normalize() },
    uTime: { value: 0 },
    uIslandRadius: { value: ISLAND_RADIUS },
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
      uniform vec3 uSunDir;
      uniform float uTime;
      uniform float uIslandRadius;
      varying vec3 vWorldPos;

      void main() {
        vec2 p = vWorldPos.xz;
        float distFromCenter = length(p);

        // Stylized Wind Waker / BotW cel-shaded turquoise water bands
        float swell = sin(p.x * 0.14 + p.y * 0.11 + uTime * 0.8) * 0.5 + 0.5;
        float celBand = smoothstep(0.32, 0.38, swell) * 0.5 + smoothstep(0.66, 0.72, swell) * 0.5;

        float r1 = sin(p.x * 0.36 + p.y * 0.72 + uTime * 1.2 + sin(p.x * 0.16) * 1.1);
        float r2 = sin(p.x * 0.62 - p.y * 0.96 - uTime * 1.35);
        float foam = smoothstep(0.84, 0.90, r1 * 0.58 + r2 * 0.42);

        // Bright turquoise shallows near island shoreline
        float shallowMask = 1.0 - smoothstep(uIslandRadius - 12.0, uIslandRadius + 24.0, distFromCenter);
        vec3 shallowCol = mix(uDeepColor * 1.35, vec3(0.34, 0.92, 0.88), 0.55);
        vec3 deepTone = mix(uDeepColor * 0.78, uDeepColor * 1.18, celBand);
        vec3 seaCol = mix(deepTone, shallowCol, shallowMask * 0.72);

        // Crisp Wind Waker style white sea-foam ribbons
        float shoreRipple = smoothstep(0.75, 0.92, sin(distFromCenter * 0.75 - uTime * 2.2)) * shallowMask * 0.55;
        seaCol = mix(seaCol, vec3(0.95, 0.99, 1.0), clamp(foam * 0.42 + shoreRipple, 0.0, 0.82));

        // Sparkling golden sun specular path
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 halfVec = normalize(viewDir + normalize(uSunDir));
        float spec = smoothstep(0.94, 0.985, max(halfVec.y, 0.0)) * 0.65 + pow(max(halfVec.y, 0.0), 48.0) * 0.35;
        seaCol += uSunColor * spec;

        float fresnel = pow(1.0 - max(viewDir.y, 0.0), 3.0);
        seaCol = mix(seaCol, uHorizonColor, fresnel * 0.48);

        float dist = length(vWorldPos.xz - cameraPosition.xz);
        float fogAmt = smoothstep(85.0, 285.0, dist);
        gl_FragColor = vec4(mix(seaCol, uHorizonColor, fogAmt), 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = SEA_LEVEL;
  mesh.frustumCulled = false;

  function update(camPos, atmo, time) {
    mesh.position.x = camPos.x;
    mesh.position.z = camPos.z;
    uniforms.uDeepColor.value.lerp(atmo.waterColor, 0.08);
    uniforms.uHorizonColor.value.lerp(atmo.fogColor, 0.08);
    uniforms.uSunColor.value.lerp(atmo.sunColor, 0.08);
    uniforms.uSunDir.value.lerp(atmo.sunDir, 0.08).normalize();
    uniforms.uTime.value = time;
  }

  return { mesh, update, dispose: () => { geo.dispose(); mat.dispose(); } };
}
