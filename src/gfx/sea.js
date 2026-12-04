// Shared look of the sea: per-fragment water fog, light absorption with depth, and caustics.
// sea(material) patches a built-in three.js material so every object fogs the same way,
// which lets the screen split cleanly at the waterline when the camera sits near the surface.
import * as THREE from 'three';

export const U = {
  uTime: { value: 0 },
  uAir: { value: new THREE.Color(0xb4cfdc) },
  uShallow: { value: new THREE.Color(0x0e6f86) },
  uDeep: { value: new THREE.Color(0x051a38) },
  uWaterDen: { value: 0.036 },
  uSunDir: { value: new THREE.Vector3(0.32, 0.4, -0.86).normalize() },
  uCaveX: { value: 172 },
  // Theme: the realms above blend these toward their own sky, air and light (see realms.js).
  uAirDen: { value: 0.0016 },
  uZen: { value: new THREE.Color(0.08, 0.25, 0.6) },
  uHor: { value: new THREE.Color(0.62, 0.74, 0.82) },
  uLow: { value: new THREE.Color(0.12, 0.3, 0.38) },
  uSunCol: { value: new THREE.Color(1.0, 0.72, 0.42) },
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
  vec3 c = mix(uHor, uZen, pow(clamp(y, 0.0, 1.0), 0.5));
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunCol * (pow(s, 6.0) * 0.4 + pow(s, 900.0) * 14.0);
  if (uStars > 0.0 && y > 0.0) {
    vec3 q = floor(d * 260.0);
    float h = skyHash(q);
    float tw = 0.6 + 0.4 * sin(uTime * 3.0 + h * 40.0);
    c += vec3(0.85, 0.9, 1.0) * step(0.9975, h) * tw * uStars * smoothstep(0.0, 0.25, y) * 2.5;
  }
  if (uAurora > 0.0 && y > 0.05) {
    float a = atan(d.x, -d.z);
    float band = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float yc = 0.28 + fi * 0.09 + 0.06 * sin(a * (3.0 + fi) + uTime * (0.15 + fi * 0.05));
      float w = 0.025 + 0.02 * sin(a * 7.0 + uTime * 0.3 + fi);
      band += exp(-pow((y - yc) / w, 2.0)) * (0.55 + 0.45 * sin(a * 23.0 + uTime * 0.8 + fi * 2.0));
    }
    vec3 ac = mix(vec3(0.15, 1.0, 0.55), vec3(0.6, 0.35, 1.0), smoothstep(0.25, 0.5, y));
    c += ac * band * uAurora * 0.9;
  }
  if (y < 0.0) c = mix(uHor, uLow, clamp(-y * 5.0, 0.0, 1.0));
  return c;
}`;

// Options: caustics (lit materials), absorb 0..1 (how much depth darkens it),
// sway (kelp-like bending, grows with local y), under (discard above the water).
export function sea(mat, { caustics = true, absorb = 1, sway = 0, under = false } = {}) {
  const lit = mat.isMeshStandardMaterial || mat.isMeshLambertMaterial;
  mat.defines = { ...(mat.defines || {}), ...(lit ? { SEA_LIT: '' } : {}), ...(under ? { SEA_UNDER: '' } : {}) };
  mat.customProgramCacheKey = () => `sea${caustics ? 1 : 0}${absorb}${sway}${under}${lit}`;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.uniforms.uAbsorb = { value: absorb };
    sh.uniforms.uSway = { value: sway };
    sh.uniforms.uCaust = { value: caustics ? 1 : 0 };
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
        uniform float uTime; uniform float uAbsorb; uniform float uCaust; uniform float uCaveX; varying vec3 vWPos; varying vec3 vWNor;
        ${GLSL_CAUSTIC}
        ${GLSL_FOG}`)
      .replace('#include <opaque_fragment>', `
        #ifdef SEA_UNDER
        if (vWPos.y > 0.05) discard;
        #endif
        {
          float d = max(0.0, -vWPos.y);
          vec3 ab = mix(vec3(1.0), vec3(0.5, 0.8, 0.92), clamp(d / 28.0, 0.0, 1.0)) * exp(-d * 0.018);
          ab = mix(vec3(1.0), ab, uAbsorb);
          #ifdef SEA_LIT
          vec3 em = totalEmissiveRadiance;
          outgoingLight = (outgoingLight - em) * ab + em;
          if (vWPos.y < 0.4 && uCaust > 0.5 && vWPos.x < uCaveX + 2.0) {
            float up = clamp(vWNor.y * 0.75 + 0.25, 0.0, 1.0);
            float c = caustic(vWPos.xz * 0.45 + vec2(vWPos.y * 0.07), uTime * 0.55);
            outgoingLight += diffuseColor.rgb * c * 1.4 * up * exp(-d * 0.075) * (1.0 - smoothstep(uCaveX - 4.0, uCaveX + 2.0, vWPos.x));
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
export function canvasTex(w, h, draw, { repeat = false } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
