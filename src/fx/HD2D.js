import * as Phaser from 'phaser';

// Single-pass HD-2D look: tilt-shift depth of field, bloom, light shafts, grade, palette mode.
// One pass on purpose: every extra full-screen pass costs a phone GPU far more than a few taps.
const frag = (taps) => `
precision mediump float;
#define TAPS ${taps}
uniform sampler2D uMainSampler;
uniform vec2 uRes;
uniform float uTime, uFocus, uTilt, uBloom, uRays, uGB, uScan, uVignette, uSat, uContrast, uFlash;
uniform vec3 uTint, uFlashColor;
varying vec2 outTexCoord;

float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

void main() {
  vec2 uv = outTexCoord, px = 1.0 / uRes;
  vec3 sharp = texture2D(uMainSampler, uv).rgb;
  float dof = smoothstep(0.20, 0.52, abs(uv.y - uFocus)) * uTilt;
  vec3 soft = vec3(0.0), glow = vec3(0.0);
  float a = 0.0;
  for (int i = 0; i < TAPS; i++) {
    float r = sqrt((float(i) + 0.5) / float(TAPS));
    a += 2.39996;
    vec2 dir = vec2(cos(a), sin(a)) * r;
    soft += texture2D(uMainSampler, uv + dir * px * 7.0 * dof).rgb;
    vec3 g = texture2D(uMainSampler, uv + dir * px * 26.0).rgb;
    glow += g * smoothstep(0.55, 0.95, luma(g)) * (1.15 - r);
  }
  vec3 c = mix(sharp, soft / float(TAPS), min(dof * 2.5, 1.0));
  c += glow / float(TAPS) * uBloom * 1.3;

  float beam = uv.x * 1.4 + uv.y * 0.55;
  float shaft = sin(beam * 9.0 + uTime * 0.12) * sin(beam * 21.0 - uTime * 0.2);
  c += vec3(1.0, 0.93, 0.74) * max(shaft, 0.0) * smoothstep(0.1, 1.0, uv.y) * uRays * 0.22;

  c *= uTint;
  c = mix(vec3(luma(c)), c, uSat);
  c = (c - 0.5) * uContrast + 0.5;

  if (uGB > 0.001) {
    vec2 cell = floor(gl_FragCoord.xy / 2.0);
    float dither = (mod(cell.x + cell.y, 2.0) - 0.5) * 0.06;
    float l = clamp(luma(c) * 1.12 + dither, 0.0, 1.0);
    vec3 g = l < 0.2 ? vec3(0.059, 0.16, 0.09) : l < 0.42 ? vec3(0.19, 0.38, 0.19)
           : l < 0.66 ? vec3(0.545, 0.675, 0.16) : vec3(0.78, 0.86, 0.42);
    c = mix(c, g, uGB);
  }
  c *= 1.0 - uScan * 0.22 * step(0.5, fract(gl_FragCoord.y / 6.0));
  vec2 q = uv - 0.5;
  c *= 1.0 - uVignette * smoothstep(0.22, 0.62, dot(q, q) * 1.5);
  c = mix(c, uFlashColor, uFlash);
  gl_FragColor = vec4(c, 1.0);
}`;

const KEYS = ['sat', 'contrast', 'bloom', 'tilt', 'rays', 'gb', 'scan', 'vignette'];

export class HD2D extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  constructor(game) {
    const low = new URLSearchParams(location.search).get('q') === 'low';
    super({ game, name: 'HD2D', fragShader: frag(low ? 5 : 12) });
    this.look = null;
    this.focus = 0.5;
    this.flash = 0;
    this.flashColor = [1, 1, 1];
  }

  // Ease every parameter towards the zone's look.
  blend(target, k) {
    if (!this.look) this.look = { ...target, tint: [...target.tint] };
    for (const key of KEYS) this.look[key] += (target[key] - this.look[key]) * k;
    for (let i = 0; i < 3; i++) this.look.tint[i] += (target.tint[i] - this.look.tint[i]) * k;
  }

  onPreRender() {
    const l = this.look;
    if (!l) return;
    this.set1f('uTime', this.game.loop.time / 1000);
    this.set2f('uRes', this.renderer.width, this.renderer.height);
    this.set1f('uFocus', this.focus);
    this.set1f('uTilt', l.tilt);
    this.set1f('uBloom', l.bloom);
    this.set1f('uRays', l.rays);
    this.set1f('uGB', l.gb);
    this.set1f('uScan', l.scan);
    this.set1f('uVignette', l.vignette);
    this.set1f('uSat', l.sat);
    this.set1f('uContrast', l.contrast);
    this.set3f('uTint', ...l.tint);
    this.set1f('uFlash', this.flash);
    this.set3f('uFlashColor', ...this.flashColor);
  }
}
