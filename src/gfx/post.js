// Post-processing: bloom for pearls and bioluminescence, a gentle underwater wobble, vignette,
// and, in the realms above, a pixel filter that matches the hero's art there: chunky pixels and
// a palette per realm (arcade, fantasy, Game Boy greens, cyberpunk), blended by how far in you are.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export function buildPost(renderer, scene, camera) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.4, 0.5, 0.92);
  composer.addPass(bloom);
  const wobble = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uUnder: { value: 0 }, uTime: { value: 0 }, uFlash: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse; uniform float uUnder; uniform float uTime; uniform float uFlash; varying vec2 vUv;
      void main() {
        vec2 uv = vUv + uUnder * vec2(sin(vUv.y * 24.0 + uTime * 1.6), cos(vUv.x * 19.0 + uTime * 1.2)) * 0.0018;
        vec4 c = texture2D(tDiffuse, uv);
        float v = smoothstep(0.95, 0.3, length(vUv - 0.5) * 1.2);
        c.rgb *= mix(0.62, 1.0, v);
        c.rgb += uFlash * vec3(0.9, 0.95, 1.0);
        gl_FragColor = c;
      }`,
  });
  composer.addPass(wobble);
  composer.addPass(new OutputPass());
  // After OutputPass, so it works on display colours: the Game Boy greens come out exact.
  const pixel = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uW: { value: new THREE.Vector4() }, uRes: { value: new THREE.Vector2(1, 1) }, uPx: { value: 3 }, uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse; uniform vec4 uW; uniform vec2 uRes; uniform float uPx; uniform float uTime; varying vec2 vUv;
      vec3 poster(vec3 c, float n) { return floor(c * n + 0.5) / n; }
      float bayer(vec2 p) {
        p = mod(p, 4.0);
        float b = mod(p.x, 2.0) * 2.0 + mod(p.y, 2.0) * 3.0 - 4.0 * mod(p.x, 2.0) * mod(p.y, 2.0);   // 2x2
        vec2 q = floor(p / 2.0);
        float b2 = mod(q.x, 2.0) * 2.0 + mod(q.y, 2.0) * 3.0 - 4.0 * mod(q.x, 2.0) * mod(q.y, 2.0);
        return (b * 4.0 + b2 + 0.5) / 16.0;
      }
      void main() {
        float amt = clamp(uW.x + uW.y + uW.z + uW.w, 0.0, 1.0);
        vec3 base = texture2D(tDiffuse, vUv).rgb;
        if (amt < 0.002) { gl_FragColor = vec4(base, 1.0); return; }
        float size = mix(1.0, uPx, amt);
        vec2 cell = size / uRes;
        vec2 uv = (floor(vUv / cell) + 0.5) * cell;
        vec2 pp = floor(vUv * uRes / size);
        float d = bayer(pp) - 0.5;
        vec3 c = texture2D(tDiffuse, uv).rgb;
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        // Arcade: punchy saturation, four levels a channel.
        vec3 a = poster(clamp(mix(vec3(l), c, 1.4) + d * 0.1, 0.0, 1.0), 3.0);
        // Fantasy: a warm sixteen-ish colour look.
        vec3 f = poster(clamp(c * vec3(1.06, 1.0, 0.9) + d * 0.06, 0.0, 1.0), 5.0);
        // Game Boy: brightness to four greens, dithered.
        // Dither stays under +-0.019, less than half the 0.055 gap between the two upper greens,
        // so it can shade between levels but never push a painted green across a midpoint.
        float gl = l + d * 0.04;
        // Thresholds sit midway between the four greens' own luma (0.153, 0.303, 0.566, 0.621),
        // so the Game Boy colours painted in pixel.js map to themselves.
        vec3 g = gl < 0.228 ? vec3(0.059, 0.22, 0.059) : gl < 0.434 ? vec3(0.188, 0.384, 0.188) : gl < 0.594 ? vec3(0.545, 0.675, 0.059) : vec3(0.608, 0.737, 0.059);
        // Cyberpunk: split colour edges, posterised, with scanlines.
        vec3 cy = vec3(texture2D(tDiffuse, uv + vec2(cell.x, 0.0)).r, c.g, texture2D(tDiffuse, uv - vec2(cell.x, 0.0)).b);
        cy = poster(cy * vec3(1.05, 0.95, 1.1), 4.0) * (0.82 + 0.18 * step(0.5, fract(pp.y * 0.5)));
        vec3 o = base * (1.0 - amt) + (a * uW.x + f * uW.y + g * uW.z + cy * uW.w);
        gl_FragColor = vec4(o, 1.0);
      }`,
  });
  composer.addPass(pixel);
  const fit = (w, h) => {
    const dpr = renderer.getPixelRatio();
    pixel.uniforms.uRes.value.set(w * dpr, h * dpr);
    pixel.uniforms.uPx.value = 3 * dpr;                 // three CSS pixels a block
  };
  fit(innerWidth, innerHeight);
  return {
    composer, bloom, wobble, pixel,
    resize(w, h) { composer.setSize(w, h); bloom.setSize(w, h); fit(w, h); },
  };
}
