// Modern film-grade post-processing: WebGL2 MSAA HDR render target, soft atmospheric bloom,
// underwater refraction wobble, subtle chromatic dispersion, cinematic vignette, and color lift.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export function buildPost(renderer, scene, camera) {
  const dpr = renderer.getPixelRatio();
  const rt = new THREE.WebGLRenderTarget(
    Math.max(1, Math.floor(innerWidth * dpr)),
    Math.max(1, Math.floor(innerHeight * dpr)),
    { type: THREE.HalfFloatType, samples: 4 },
  );
  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(dpr);
  composer.addPass(new RenderPass(scene, camera));

  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.42, 0.72, 0.80);
  composer.addPass(bloom);

  const wobble = new ShaderPass({
    uniforms: {
      tDiffuse: { value: null },
      uUnder: { value: 0 },
      uTime: { value: 0 },
      uFlash: { value: 0 },
      uGrade: { value: new THREE.Vector3(1.0, 1.0, 1.0) },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: /* glsl */`
      uniform sampler2D tDiffuse;
      uniform float uUnder;
      uniform float uTime;
      uniform float uFlash;
      uniform vec3 uGrade;
      varying vec2 vUv;

      void main() {
        vec2 centered = vUv - 0.5;
        float r2 = dot(centered, centered);

        // Gentle organic underwater caustic refraction.
        vec2 uv = vUv + uUnder * vec2(
          sin(vUv.y * 22.0 + uTime * 1.5) + 0.4 * sin(vUv.y * 47.0 - uTime * 2.1),
          cos(vUv.x * 17.0 + uTime * 1.2)
        ) * 0.0014;

        // Subtle optical lens dispersion at screen edges (stronger under water).
        float ca = (0.00055 + uUnder * 0.00095) * r2;
        vec2 dir = centered * ca;
        vec3 col = vec3(
          texture2D(tDiffuse, uv + dir).r,
          texture2D(tDiffuse, uv).g,
          texture2D(tDiffuse, uv - dir).b
        );

        // Subtle realm color grade & soft shadow lift.
        col *= uGrade;

        // Soft cinematic vignette (gentle so bright realms stay airy).
        float vig = smoothstep(1.12, 0.32, length(centered) * 1.18);
        col *= mix(0.74, 1.0, vig);

        // Soft bloom-friendly transition flash.
        col += uFlash * vec3(0.92, 0.96, 1.0);

        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  composer.addPass(wobble);
  composer.addPass(new OutputPass());

  return {
    composer,
    bloom,
    wobble,
    resize(w, h) {
      const ratio = renderer.getPixelRatio();
      composer.setPixelRatio(ratio);
      composer.setSize(w, h);
      bloom.setSize(w, h);
    },
  };
}
