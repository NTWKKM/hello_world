// Shared shading: per-fragment air fog, rim light, glitter and the sky colour (sea features stay off above y = 0).
// sea(material) patches a built-in three.js material so every object fogs the same way,
// which lets the screen split cleanly at the waterline when the camera sits near the surface.
import * as THREE from 'three';

export const U = {
  uTime: { value: 0 },
  uAir: { value: new THREE.Color(0xdcc0a0) },
  uShallow: { value: new THREE.Color(0x147a8c) },
  uDeep: { value: new THREE.Color(0x0b1f3a) },
  uWaterDen: { value: 0.032 },
  uSunDir: { value: new THREE.Vector3(0.32, 0.36, -0.88).normalize() },
  uCaveX: { value: 172 },
  // Theme: the realms above blend these toward their own sky, air and light (see realms.js).
  uAirDen: { value: 0.0018 },
  uZen: { value: new THREE.Color(0.14, 0.24, 0.46) },
  uHor: { value: new THREE.Color(0.92, 0.72, 0.52) },
  uLow: { value: new THREE.Color(0.28, 0.26, 0.34) },
  uSunCol: { value: new THREE.Color(1.0, 0.86, 0.62) },
  uRimCol: { value: new THREE.Color(0xffdfa8) },
  uStars: { value: 0 },
  uAurora: { value: 0 },
};

export const GLSL_CAUSTIC = /* glsl */`
float caustic(vec2 p, float t) {
  vec2 i = p; float c = 1.0; float inten = 0.005;
  for (int n = 0; n < 4; n++) {
    float tt = t * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
    float sx = sin(i.x + tt), cy = cos(i.y + tt);
    sx = sign(sx) * max(abs(sx), 1e-3); cy = sign(cy) * max(abs(cy), 1e-3);
    c += 1.0 / max(length(vec2(p.x / (sx / inten), p.y / (cy / inten))), 1e-3);
  }
  c = min(c / 4.0, 4.0); c = 1.17 - pow(c, 1.4);
  // Unbounded values here would reach the bloom pass as Inf and white out the frame.
  return clamp(pow(abs(c), 8.0), 0.0, 1.5);
}`;

export const GLSL_FOG = /* glsl */`
uniform vec3 uAir; uniform vec3 uShallow; uniform vec3 uDeep; uniform float uWaterDen; uniform float uAirDen;
vec3 seaFog(vec3 col, vec3 wp) {
  vec3 cp = cameraPosition;
  float dist = length(wp - cp);
  float wd = 0.0;
  if (wp.y < 0.0 && cp.y < 0.0) wd = dist;
  else if (wp.y < 0.0) wd = dist * (-wp.y) / (cp.y - wp.y);
  else if (cp.y < 0.0) wd = dist * (-cp.y) / (wp.y - cp.y);
  float ad = dist - wd;
  float depth = -0.5 * (min(wp.y, 0.0) + min(cp.y, 0.0));
  vec3 wc = mix(uShallow, uDeep, 1.0 - exp(-depth * 0.055));
  col = mix(col, wc, 1.0 - exp(-wd * uWaterDen));
  col = mix(col, uAir, 1.0 - exp(-ad * uAirDen));
  return col;
}`;

// Needs uTime declared before it. Stars and aurora are off (0) by the sea.
export const GLSL_SKY = /* glsl */`
uniform vec3 uSunDir; uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uLow; uniform vec3 uSunCol;
uniform float uStars; uniform float uAurora;
float skyHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
vec3 skyColor(vec3 d) {
  float y = d.y;
  vec3 c = mix(uHor, uZen, pow(clamp(y, 0.0, 1.0), 0.48));
  c += uHor * exp(-abs(y) * 9.0) * 0.14;
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunCol * (pow(s, 5.0) * 0.42 + pow(s, 48.0) * 0.55 + pow(s, 850.0) * 14.0);
  if (uStars > 0.0 && y > -0.05) {
    vec3 q = floor(d * 290.0);
    float h = skyHash(q);
    float tw = 0.55 + 0.45 * sin(uTime * 2.8 + h * 50.0);
    float star = step(0.9968, h) * tw * uStars * smoothstep(-0.02, 0.24, y);
    vec3 sc = mix(vec3(0.82, 0.9, 1.0), vec3(1.0, 0.92, 0.8), fract(h * 31.7));
    c += sc * star * 2.4;
  }
  if (uAurora > 0.0 && y > 0.02) {
    float a = atan(d.x, -d.z);
    vec3 aur = vec3(0.0);
    for (int i = 0; i < 4; i++) {
      float fi = float(i);
      float wave1 = sin(a * (2.6 + fi * 1.1) + uTime * (0.14 + fi * 0.04) + fi * 1.7);
      float wave2 = sin(a * (6.2 + fi * 1.7) - uTime * (0.22 + fi * 0.05));
      float yc = 0.18 + fi * 0.085 + 0.055 * wave1 + 0.022 * wave2;
      float curtain = smoothstep(yc - 0.035, yc + 0.01, y) * exp(-max(0.0, y - yc) * (6.8 - fi * 0.6));
      float rays = 0.52 + 0.48 * sin(a * (28.0 + fi * 7.0) + uTime * (0.65 + fi * 0.15) + wave1 * 3.0);
      vec3 ribbonCol = mix(
        mix(vec3(0.12, 0.98, 0.64), vec3(0.18, 0.85, 1.0), fi / 3.0),
        vec3(0.68, 0.30, 1.0),
        smoothstep(yc, yc + 0.22, y)
      );
      aur += ribbonCol * curtain * rays * (0.42 - fi * 0.05);
    }
    c += aur * uAurora * smoothstep(0.02, 0.14, y);
  }
  if (y < 0.0) c = mix(uHor, uLow, clamp(-y * 4.5, 0.0, 1.0));
  return c;
}`;

// Options: caustics (lit materials), absorb 0..1 (how much depth darkens it),
// sway (kelp-like bending, grows with local y), under (discard above the water).
export function sea(mat, { caustics = true, absorb = 1, sway = 0, under = false, rim = 0.28, glitter = 0 } = {}) {
  const lit = mat.isMeshStandardMaterial || mat.isMeshLambertMaterial || mat.isMeshPhysicalMaterial;
  mat.defines = { ...(mat.defines || {}), ...(lit ? { SEA_LIT: '' } : {}), ...(under ? { SEA_UNDER: '' } : {}) };
  mat.customProgramCacheKey = () => `sea3_${caustics ? 1 : 0}_${absorb}_${sway}_${under}_${lit}_${rim}_${glitter}`;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.uniforms.uAbsorb = { value: absorb };
    sh.uniforms.uSway = { value: sway };
    sh.uniforms.uCaust = { value: caustics ? 1 : 0 };
    sh.uniforms.uRim = { value: rim };
    sh.uniforms.uGlitter = { value: glitter };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; uniform float uSway; varying vec3 vWPos; varying vec3 vWNor;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (uSway > 0.0) {
          vec3 o = vec3(0.0);
          #ifdef USE_INSTANCING
          o = instanceMatrix[3].xyz;
          #endif
          float k = max(position.y, 0.0);
          transformed.x += sin(uTime * 1.1 + o.x * 0.6 + o.z * 0.4 + position.y * 0.45) * uSway * k * k * 0.05;
          transformed.z += cos(uTime * 0.8 + o.x * 0.3 + position.y * 0.3) * uSway * k * 0.04;
        }`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        {
          vec4 wp = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
          #endif
          vWPos = (modelMatrix * wp).xyz;
          #ifdef SEA_LIT
          vec3 n = normal;
          #ifdef USE_INSTANCING
          n = mat3(instanceMatrix) * n;
          #endif
          vWNor = normalize(mat3(modelMatrix) * n);
          #else
          vWNor = vec3(0.0, 1.0, 0.0);
          #endif
        }`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uTime; uniform float uAbsorb; uniform float uCaust; uniform float uCaveX;
        uniform float uRim; uniform float uGlitter; uniform vec3 uRimCol;
        varying vec3 vWPos; varying vec3 vWNor;
        ${GLSL_CAUSTIC}
        ${GLSL_FOG}
        float glitHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }`)
      .replace('#include <opaque_fragment>', `
        #ifdef SEA_UNDER
        if (vWPos.y > 0.05) discard;
        #endif
        {
          float d = max(0.0, -vWPos.y);
          vec3 ab = mix(vec3(1.0), vec3(0.48, 0.80, 0.94), clamp(d / 28.0, 0.0, 1.0)) * exp(-d * 0.017);
          ab = mix(vec3(1.0), ab, uAbsorb);
          #ifdef SEA_LIT
          vec3 em = totalEmissiveRadiance;
          outgoingLight = (outgoingLight - em) * ab + em;
          if (vWPos.y < 0.4 && uCaust > 0.5 && vWPos.x < uCaveX + 2.0) {
            float up = clamp(vWNor.y * 0.75 + 0.25, 0.0, 1.0);
            float c = caustic(vWPos.xz * 0.45 + vec2(vWPos.y * 0.07), uTime * 0.55);
            outgoingLight += diffuseColor.rgb * c * 1.45 * up * exp(-d * 0.072) * (1.0 - smoothstep(uCaveX - 4.0, uCaveX + 2.0, vWPos.x));
          }
          if (uRim > 0.001) {
            vec3 viewDir = normalize(cameraPosition - vWPos);
            vec3 nrm = normalize(vWNor);
            float fres = pow(1.0 - max(dot(nrm, viewDir), 0.0), 2.8);
            float upBias = clamp(nrm.y * 0.6 + 0.5, 0.0, 1.0);
            outgoingLight += uRimCol * fres * uRim * upBias * ab;
            if (uGlitter > 0.001 && nrm.y > 0.55) {
              vec3 cell = floor(vWPos * 14.0);
              float h = glitHash(cell);
              vec3 H = normalize(viewDir + normalize(vec3(0.3, 0.7, 0.5)));
              float spark = step(0.962, h) * pow(max(dot(nrm, H), 0.0), 6.0) * (0.55 + 0.45 * sin(uTime * 3.5 + h * 90.0));
              outgoingLight += uRimCol * spark * uGlitter * 1.65 * ab;
            }
          }
          #else
          outgoingLight *= ab;
          #endif
        }
        outgoingLight = clamp(outgoingLight, 0.0, 64.0);
        #include <opaque_fragment>`)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = seaFog(gl_FragColor.rgb, vWPos);');
  };
  return mat;
}

// Small seeded RNG so the scenery is the same on every visit.
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Cheap 3D value noise for displacing rocks on the CPU.
function hash(x, y, z) {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
}
export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const l = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash(xi + dx, yi + dy, zi + dz);
  return l(
    l(l(c(0, 0, 0), c(1, 0, 0), u), l(c(0, 1, 0), c(1, 1, 0), u), v),
    l(l(c(0, 0, 1), c(1, 0, 1), u), l(c(0, 1, 1), c(1, 1, 1), u), v), w) * 2 - 1;
}
export const fbm = (x, y, z) => noise3(x, y, z) * 0.6 + noise3(x * 2.1, y * 2.1, z * 2.1) * 0.28 + noise3(x * 4.3, y * 4.3, z * 4.3) * 0.12;

// Canvas texture helper.
export function canvasTex(w, h, draw, { repeat = false, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// Tileable procedural bump texture so rock, ice, snow, and wood catch real IBL & specular.
export function bumpTex(size = 128, { freq = 6, ridge = false, seed = 1 } = {}) {
  return canvasTex(size, size, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    const d = img.data;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const a = (x / w) * Math.PI * 2, b = (y / h) * Math.PI * 2;
        const nx = Math.cos(a) * freq * 0.25 + seed, ny = Math.sin(a) * freq * 0.25;
        const nz = Math.cos(b) * freq * 0.25 + Math.sin(b) * freq * 0.25;
        let v = fbm(nx, ny, nz) * 0.5 + 0.5;
        if (ridge) v = 1 - Math.abs(v * 2 - 1);
        const g = Math.max(0, Math.min(255, Math.round(v * 255)));
        const idx = (y * w + x) * 4;
        d[idx] = d[idx + 1] = d[idx + 2] = g;
        d[idx + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }, { repeat: true, srgb: false });
}
