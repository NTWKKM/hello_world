import * as Phaser from 'phaser';
import { ZONES } from '../forms.js';
import { Input } from '../input.js';
import { Player } from '../player.js';
import { Goals } from '../goals.js';
import { view } from '../view.js';

const ZOOM = view.zoom;
const $ = (id) => document.getElementById(id);

export class World extends Phaser.Scene {
  constructor() { super('World'); }

  create() {
    const w = this.cache.json.get('world');
    const T = w.tile;
    this.groundY = w.groundRow * T;
    this.zones = w.zones.map((z) => ({ ...z, look: ZONES[z.id] }));
    this.lights.enable().setAmbientColor(0xb0b0b8);

    const rows = (flat) => Array.from({ length: w.h }, (_, y) => flat.slice(y * w.w, (y + 1) * w.w));
    const map = this.make.tilemap({ data: rows(w.ground), tileWidth: T, tileHeight: T });
    this.ground = map.createLayer(0, map.addTilesetImage('tiles', 'tiles', T, T), 0, 0).setPipeline('Light2D').setDepth(0);
    const smap = this.make.tilemap({ data: rows(w.solid.map((v) => v - 1)), tileWidth: T, tileHeight: T });
    this.solid = smap.createLayer(0, smap.addTilesetImage('tiles', 'tiles', T, T), 0, 0).setVisible(false);
    this.solid.setCollision(0);

    this.buildParallax();
    this.buildProps(w);
    this.buildWeather();

    this.inp = new Input(this);
    this.mazeGate = { x: w.maze.x + 7 * w.maze.pitch, y: w.maze.y + 7 * w.maze.pitch };
    this.player = new Player(this, ...w.spawn);
    this.physics.add.collider(this.player.body, this.solid);
    this.goals = new Goals(this, w);

    const cam = this.cameras.main;
    cam.setZoom(ZOOM).setRoundPixels(true).setPostPipeline('HD2D');
    this.fx = cam.getPostPipeline('HD2D');
    if (Array.isArray(this.fx)) this.fx = this.fx[0];
    this.camPos = new Phaser.Math.Vector2(...w.spawn);
    this.ambient = new Phaser.Display.Color(176, 176, 184);
    this.enter(this.zoneAt(...w.spawn), true);
    this.snapCamera();
    this.events.on('wake', (_, data) => this.arrive(data));
    this.events.on('sleep', () => { clearTimeout(this.hudTimer); this.hint = null; $('hint').style.opacity = 0; });
    this.arrive(this.scene.settings.data);
  }

  // Step out of a gate of the main world. The hub has no portal of its own to land on.
  arrive({ to } = {}) {
    this.warping = false;
    if (!to) return;
    const w = this.cache.json.get('world'), p = this.portals.find((q) => q.to === to);
    this.player.teleport(...(p ? [p.tx, p.ty] : w.spawn));
    this.enter(this.zones.find((z) => z.id === to), true);
    this.snapCamera();
    this.fx.flash = 1;
  }

  // ---- building -----------------------------------------------------------
  buildParallax() {
    this.parallax = [];
    const rate = [0.96, 0.9, 0.78, 0.6];
    for (const z of this.zones.filter((v) => v.mode === 'side')) {
      for (let i = 0; i < 4; i++) {
        const h = this.groundY - z.y;
        const t = this.add.tileSprite(z.x, z.y, z.w, h, `bg_${z.id}_${i}`).setOrigin(0).setDepth(-10 + i);
        t.tilePositionY = 512 - h;
        this.parallax.push({ t, rate: rate[i], z });
      }
    }
    // A soft column of mist hides the hard edge between two backdrops.
    for (const [x, c] of [[134, 0xcfe0d8], [244, 0x7a5a86], [354, 0x2c5f6b]]) {
      this.add.image(x * 16, this.groundY, 'mist').setOrigin(0.5, 1).setDisplaySize(230, 352).setTint(c).setDepth(-5);
    }
    // Dark out-of-focus foreground shapes that slide faster than the world.
    this.fore = [];
    const art = { side: ['bush', 'bushgb'], neon: ['lamp', 'neon2'], fantasy: ['bush', 'mush1', 'mush2'] };
    for (const z of this.zones.filter((v) => v.mode === 'side')) {
      for (let x = z.x + 200, i = 0; x < z.x + z.w - 160; x += 260, i++) {
        const img = this.add.image(x, this.groundY + 124, 'props', art[z.id][i % art[z.id].length])
          .setOrigin(0.5, 1).setScale(2.5).setTint(0x10121f).setDepth(9e5);
        this.fore.push({ img, x, z });
      }
    }
  }

  buildProps(w) {
    const lit = (img) => img.setPipeline('Light2D');
    for (const p of w.props) {
      const img = lit(this.add.image(p.x, p.y, 'props', p.k).setOrigin(0.5, 1).setDepth(p.y));
      if (p.y !== this.groundY + 1) this.add.image(p.x, p.y - 2, 'shadow').setScale(img.width / 48, img.width / 130).setDepth(2);
      else img.setDepth(5);
    }
    this.lamps = w.lights.map((l, i) => {
      const color = parseInt(l.c, 16);
      const light = this.lights.addLight(l.x, l.y, l.r, color, l.i * 0.42);
      const halo = this.add.image(l.x, l.y, 'glow').setBlendMode('ADD').setTint(color).setAlpha(0.16).setScale(l.r / 150).setDepth(8e5);
      return { light, halo, base: l.i * 0.42, seed: i * 1.7 };
    });
    this.portals = w.portals.map((p) => {
      const img = lit(this.add.image(p.x, p.y, 'props', p.k).setOrigin(0.5, 1).setDepth(p.y));
      const tint = { p_hub: 0xffc46e, p_retro: 0xaac896, p_maze: 0x6e78ff, p_side: 0x78dc78, p_neon: 0xff50be, p_fantasy: 0x5ae6c8 }[p.k];
      const halo = this.add.image(p.x, p.y - 30, 'glow').setBlendMode('ADD').setTint(tint).setScale(0.8).setDepth(p.y + 0.1);
      this.tweens.add({ targets: halo, alpha: { from: 0.18, to: 0.42 }, scale: { from: 0.7, to: 0.95 }, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      this.lights.addLight(p.x, p.y - 30, 90, tint, 0.45);
      return { ...p, img };
    });
  }

  buildWeather() {
    const area = new Phaser.Geom.Rectangle(-380, -320, 760, 640);
    const emitZone = { type: 'random', source: area };
    const top = { type: 'random', source: new Phaser.Geom.Rectangle(-400, -310, 900, 8) };
    this.weather = {
      petals: this.add.particles(0, 0, 'dot', { emitZone, lifespan: 5200, frequency: 170, speedX: { min: -32, max: -12 }, speedY: { min: 8, max: 24 }, scale: { min: 0.7, max: 1.4 }, alpha: { start: 0.8, end: 0 }, tint: [0xffc9d6, 0xfff0c2, 0xffffff], emitting: false }),
      rain: this.add.particles(0, 0, 'rain', { emitZone: top, lifespan: 1150, frequency: 8, speedX: -70, speedY: { min: 520, max: 640 }, rotate: 7, alpha: { min: 0.15, max: 0.42 }, emitting: false }),
      fireflies: this.add.particles(0, 0, 'glow', { emitZone, lifespan: 4200, frequency: 130, speed: { min: 4, max: 20 }, scale: { min: 0.04, max: 0.1 }, alpha: { values: [0, 1, 0.4, 1, 0] }, tint: [0xd9ff9a, 0x8ff0c8, 0xfff2a0], blendMode: 'ADD', emitting: false }),
    };
    for (const e of Object.values(this.weather)) e.setDepth(8.5e5);
  }

  // ---- zones --------------------------------------------------------------
  zoneAt(x, y) {
    return this.zones.find((z) => x >= z.x && x < z.x + z.w && y - 1 >= z.y && y - 1 < z.y + z.h) || this.zone;
  }

  enter(z, instant = false) {
    const from = this.zone;
    this.zone = z;
    this.player.setMode(z.mode);
    this.player.morph(z.id, instant);
    for (const [k, e] of Object.entries(this.weather)) e.emitting = z.look.fx === k;
    if (from && !instant) {
      // Step clear of the border so standing on it cannot flicker between forms.
      const dx = this.player.x < z.x + 10 ? z.x + 10 - this.player.x : this.player.x > z.x + z.w - 10 ? z.x + z.w - 10 - this.player.x : 0;
      const dy = z.mode === 'side' || from.mode === 'side' ? 0
        : this.player.y < z.y + 12 ? z.y + 12 - this.player.y : this.player.y > z.y + z.h - 12 ? z.y + z.h - 12 - this.player.y : 0;
      this.player.body.x += dx;
      this.player.body.y += dy;
      this.fx.flash = 0.35;
      this.fx.flashColor = Phaser.Display.Color.IntegerToColor(z.look.spark).gl.slice(0, 3);
    }
    this.goals.enter(z.id);
    $('zone').textContent = z.look.name;
    $('zone').style.opacity = 1;
    $('form').textContent = this.player.form.label;
    clearTimeout(this.hudTimer);
    this.hudTimer = setTimeout(() => { $('zone').style.opacity = 0; }, 2600);
  }

  usePortal(p) {
    if (this.warping) return;
    this.warping = true;
    const z = this.zones.find((v) => v.id === p.to);
    this.tweens.add({
      targets: this.fx, flash: 1, duration: 260, onComplete: () => {
        if (p.to === 'realm') { this.scene.switch('Realm'); return; }
        this.player.teleport(p.tx, p.ty);
        this.enter(z, true);
        this.snapCamera();
        this.player.stretch = 0.25;
        this.tweens.add({ targets: this.player, stretch: 1, duration: 480, ease: 'Back.Out' });
        this.fx.flash = 1;
        this.warping = false;
      },
    });
  }

  say(text, ms) { this.sayText = text; this.sayUntil = this.time.now + ms; }

  showHint(text) {
    if (text === this.hint) return;
    this.hint = text;
    if (text) $('hint').textContent = text;
    $('hint').style.opacity = text ? 1 : 0;
  }

  // Solid ground under (x, y) with a tile of margin either side.
  firm(x, y) {
    return [-18, 0, 18].every((d) => this.solid.getTileAtWorldXY(x + d, y + 4)?.index === 0);
  }

  respawn({ x, y }) {
    this.player.teleport(x, y);
    this.player.stretch = 0.25;
    this.tweens.add({ targets: this.player, stretch: 1, duration: 480, ease: 'Back.Out' });
    this.fx.flash = 0.8;
    this.fx.flashColor = [1, 1, 1];
  }

  // ---- frame --------------------------------------------------------------
  update(time, delta) {
    const dt = Math.min(delta, 50) / 1000, inp = this.inp.read(), p = this.player;
    if (this.warping) { inp.left = inp.right = inp.up = inp.down = inp.jump = inp.jumpPressed = false; }
    p.update(inp, dt);
    const z = this.zoneAt(p.x, p.y);
    if (z !== this.zone) this.enter(z);

    const near = this.portals.find((q) => Math.abs(q.x - p.x) < 26 && Math.abs(q.y - p.y) < 24);
    const hint = near ? `E — ${ZONES[near.to].name}` : '';
    this.showHint(time < this.sayUntil ? this.sayText : hint);
    if (near && inp.actPressed) this.usePortal(near);

    if (!this.warping) this.goals.update(dt, time, p, this.zone);
    this.moveCamera(dt);
    this.animateWorld(time, dt);
  }

  cameraGoal() {
    const z = this.zone, p = this.player, side = z.mode === 'side';
    const clamp = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Phaser.Math.Clamp(v, lo, hi));
    // Zones of one group share a camera strip, so only its outer ends clamp.
    const strip = this.zones.filter((v) => v.look.group && v.look.group === z.look.group);
    if (!strip.length) strip.push(z);
    const x0 = Math.min(...strip.map((v) => v.x)), x1 = Math.max(...strip.map((v) => v.x + v.w));
    const px = p.x + (side ? p.phys.velocity.x * 0.22 : 0), py = side ? Math.min(p.y, this.groundY) - 78 : p.y - 22;
    return [clamp(px, x0 + view.w / 2, x1 - view.w / 2), clamp(py, z.y + view.h / 2, z.y + z.h - view.h / 2)];
  }

  snapCamera() {
    this.camPos.set(...this.cameraGoal());
    this.cameras.main.centerOn(this.camPos.x, this.camPos.y);
  }

  moveCamera(dt) {
    const [gx, gy] = this.cameraGoal(), k = 1 - Math.exp(-dt * 6.5);
    this.camPos.x += (gx - this.camPos.x) * k;
    this.camPos.y += (gy - this.camPos.y) * k;
    this.cameras.main.centerOn(this.camPos.x, this.camPos.y);
  }

  animateWorld(time, dt) {
    const k = 1 - Math.exp(-dt * 4), look = this.zone.look, c = { x: this.camPos.x, y: this.camPos.y };
    const left = c.x - view.w / 2;
    for (const { t, rate, z } of this.parallax) {
      t.visible = z.x < c.x + view.w / 2 + 8 && z.x + z.w > left - 8;
      if (t.visible) t.tilePositionX = Math.round((left - z.x) * rate * ZOOM) / ZOOM;
    }
    for (const f of this.fore) {
      f.img.x = f.x + (f.x - c.x) * 0.35;
      f.img.visible = this.zone === f.z && Math.abs(f.img.x - c.x) < view.w;
    }
    for (const l of this.lamps) {
      const fl = 0.92 + 0.08 * Math.sin(time / 130 + l.seed) * Math.sin(time / 310 + l.seed * 2);
      l.light.setIntensity(l.base * fl);
      l.halo.setAlpha(0.16 * fl);
    }
    for (const e of Object.values(this.weather)) e.setPosition(c.x, c.y);
    const a = Phaser.Display.Color.IntegerToColor(look.ambient), m = this.ambient;
    for (const ch of ['red', 'green', 'blue']) m[ch] += (a[ch] - m[ch]) * k;
    this.lights.setAmbientColor(Phaser.Display.Color.GetColor(Math.round(m.red), Math.round(m.green), Math.round(m.blue)));
    this.fx.blend(look, k);
    const focus = 1 - (this.player.y - 24 - (c.y - view.h / 2)) / view.h;
    this.fx.focus += (Phaser.Math.Clamp(focus, 0.2, 0.8) - this.fx.focus) * k;
    if (!this.warping) this.fx.flash *= Math.exp(-dt * 5);
  }
}
