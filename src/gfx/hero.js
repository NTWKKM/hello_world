// The diver: the author's own side-view pixel sprite on a plane in the 3D world.
import * as THREE from 'three';
import { sea } from './sea.js';

const COLS = 8, ROWS = 4;

export async function buildHero(scene) {
  const sheet = await (await fetch('assets/sprites/hd/side.json')).json();
  const tex = await new THREE.TextureLoader().loadAsync('assets/sprites/hd/side.png');
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.repeat.set(1 / COLS, 1 / ROWS);

  const size = 2.1;                                     // a 96 px cell drawn 2.1 m tall
  const geo = new THREE.PlaneGeometry(size, size).translate(0, size / 2 - 0.04, 0);
  const mat = sea(new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide }), { absorb: 0.55 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.position.z = 0.35;
  scene.add(mesh);

  const clips = sheet.clips;
  let clip = 'idle_side', start = 0;
  const play = (name, t) => { if (name !== clip) { clip = name; start = t; } };

  return {
    mesh,
    update(b, t, dt) {
      const moving = Math.abs(b.vx) > 0.4;
      if (b.water && !b.ground) {
        play(moving || b.vy > 1 ? 'run_reach_side' : 'fall_side', t);
      } else if (!b.ground) play(b.vy > 0 ? 'jump_side' : 'fall_side', t);
      else play(moving ? 'run_side' : 'idle_side', t);
      const c = clips[clip];
      const fps = b.water && !b.ground ? c.fps * 0.55 : c.fps;
      let i = Math.floor((t - start) * fps);
      i = c.loop ? i % c.frames.length : Math.min(i, c.frames.length - 1);
      const f = c.frames[i];
      tex.offset.set((f % COLS) / COLS, 1 - (Math.floor(f / COLS) + 1) / ROWS);
      mesh.position.x = b.x;
      mesh.position.y = b.y;
      mesh.scale.x += ((b.facing < 0 ? -1 : 1) - mesh.scale.x) * Math.min(1, dt * 20);
      // Lean into the stroke while swimming.
      const tilt = b.water && !b.ground ? -b.facing * Math.min(0.5, Math.abs(b.vx) * 0.07) + b.vy * 0.02 * b.facing : 0;
      mesh.rotation.z += (tilt - mesh.rotation.z) * Math.min(1, dt * 6);
    },
  };
}
