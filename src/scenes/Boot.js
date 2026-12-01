import * as Phaser from 'phaser';
import { BIOMES, FORMS } from '../forms.js';

const BG = { side: 4, neon: 4, fantasy: 4 };
const sheets = () => [...new Map(Object.values(FORMS).map((f) => [`${f.profile}/${f.set}`, f])).values()];

export class Boot extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload() {
    for (const { profile, set } of sheets()) this.load.json(`${profile}/${set}.json`, `assets/sprites/${profile}/${set}.json`);
    const w = 'assets/world/';
    this.load.image({ key: 'tiles', url: `${w}tiles.png`, normalMap: `${w}tiles_n.png` });
    this.load.atlas({ key: 'props', textureURL: `${w}props.png`, normalMap: `${w}props_n.png`, atlasURL: `${w}props.json` });
    for (const [z, n] of Object.entries(BG)) for (let i = 0; i < n; i++) this.load.image(`bg_${z}_${i}`, `${w}bg_${z}_${i}.png`);
    this.load.json('world', 'maps/world.json');
    const r = 'assets/realm/';
    this.load.image({ key: 'rtiles', url: `${r}tiles.png`, normalMap: `${r}tiles_n.png` });
    this.load.atlas({ key: 'rprops', textureURL: `${r}props.png`, normalMap: `${r}props_n.png`, atlasURL: `${r}props.json` });
    for (const b of Object.keys(BIOMES)) for (let i = 0; i < 4; i++) this.load.image(`bg_${b}_${i}`, `${r}bg_${b}_${i}.png`);
    this.load.json('realm', 'maps/realm.json');
  }

  create() {
    // Second stage: sheet cell sizes come from each sheet's JSON.
    for (const { profile, set } of sheets()) {
      const meta = this.cache.json.get(`${profile}/${set}.json`);
      const dir = `assets/sprites/${profile}/`;
      this.load.spritesheet({
        key: `${profile}/${set}`, url: dir + meta.image, normalMap: dir + meta.normal,
        frameConfig: { frameWidth: meta.cell[0], frameHeight: meta.cell[1] },
      });
    }
    this.load.once('complete', async () => {
      await this.texturesReady(['tiles', 'props', 'rtiles', 'rprops', ...sheets().map((f) => `${f.profile}/${f.set}`)]);
      for (const { profile, set } of sheets()) {
        const key = `${profile}/${set}`;
        const { clips } = this.cache.json.get(`${key}.json`);
        for (const [name, c] of Object.entries(clips)) {
          this.anims.create({
            key: `${key}/${name}`, frameRate: c.fps, repeat: c.loop ? -1 : 0,
            frames: c.frames.map((frame) => ({ key, frame })),
          });
        }
      }
      this.makeSoftTextures();
      this.scene.start('World');
    });
    this.load.start();
  }

  // 'complete' can fire before a texture that is paired with a normal map has been added.
  texturesReady(keys) {
    return new Promise((resolve) => {
      const check = () => {
        if (!keys.every((k) => this.textures.exists(k))) return;
        this.textures.off('addtexture', check);
        resolve();
      };
      this.textures.on('addtexture', check);
      check();
    });
  }

  makeSoftTextures() {
    const radial = (key, r, stops) => {
      const t = this.textures.createCanvas(key, r * 2, r * 2);
      const g = t.context.createRadialGradient(r, r, 0, r, r, r);
      stops.forEach(([o, c]) => g.addColorStop(o, c));
      t.context.fillStyle = g;
      t.context.fillRect(0, 0, r * 2, r * 2);
      t.refresh();
      t.setFilter(Phaser.Textures.FilterMode.LINEAR);
    };
    radial('glow', 64, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.45)'], [1, 'rgba(255,255,255,0)']]);
    radial('shadow', 32, [[0, 'rgba(0,0,0,.62)'], [0.55, 'rgba(0,0,0,.4)'], [1, 'rgba(0,0,0,0)']]);
    const mist = this.textures.createCanvas('mist', 128, 4);
    const mg = mist.context.createLinearGradient(0, 0, 128, 0);
    [[0, 0], [0.3, 0.55], [0.5, 1], [0.7, 0.55], [1, 0]].forEach(([o, a]) => mg.addColorStop(o, `rgba(255,255,255,${a})`));
    mist.context.fillStyle = mg;
    mist.context.fillRect(0, 0, 128, 4);
    mist.refresh();
    mist.setFilter(Phaser.Textures.FilterMode.LINEAR);
    // Energy bolt fired by the hero in side-scrolling combat.
    const bolt = this.textures.createCanvas('bolt', 26, 12), bc = bolt.context;
    const bg = bc.createLinearGradient(0, 6, 26, 6);
    bg.addColorStop(0, 'rgba(255,255,255,0)');
    bg.addColorStop(0.55, 'rgba(255,255,255,0.85)');
    bg.addColorStop(1, 'rgba(255,255,255,1)');
    bc.fillStyle = bg;
    bc.beginPath();
    bc.moveTo(0, 6);
    bc.quadraticCurveTo(14, 0, 25, 6);
    bc.quadraticCurveTo(14, 12, 0, 6);
    bc.fill();
    bc.fillStyle = '#fff';
    bc.beginPath();
    bc.arc(20, 6, 2.8, 0, Math.PI * 2);
    bc.fill();
    bolt.refresh();
    bolt.setFilter(Phaser.Textures.FilterMode.LINEAR);
    const dot = this.textures.createCanvas('dot', 2, 2);
    dot.context.fillStyle = '#fff';
    dot.context.fillRect(0, 0, 2, 2);
    dot.refresh();
    const rain = this.textures.createCanvas('rain', 1, 12);
    rain.context.fillStyle = '#bfe4ff';
    rain.context.fillRect(0, 0, 1, 12);
    rain.refresh();
  }
}
