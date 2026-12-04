// Post-processing: bloom for pearls and bioluminescence, a gentle underwater wobble, vignette.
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
  return {
    composer, bloom, wobble,
    resize(w, h) { composer.setSize(w, h); bloom.setSize(w, h); },
  };
}
