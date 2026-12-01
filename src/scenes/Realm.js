import * as Phaser from 'phaser';
import { BIOMES, ZONES } from '../forms.js';
import { Input } from '../input.js';
import { view } from '../view.js';
import { Hero } from '../realm/hero.js';
import { Foes } from '../realm/foes.js';
import { T, TILE } from '../realm/moves.js';
import { save, store, reset } from '../realm/save.js';

const ZOOM = view.zoom, FRONT = 9e5;
const $ = (id) => document.getElementById(id);
const touch = matchMedia('(pointer:coarse)').matches;
const ABILITY = {
  dash: `Gust learned. ${touch ? '»' : 'K, C or Shift'} to dash, even in the air.`,
  grip: 'Grip learned. Push into a wall to slide, jump to kick off.',
  updraft: 'Updraft learned. Jump a third time in mid-air.',
};
const GATES = { hub: ['p_hub', 0xffc46e], retro: ['p_retro', 0xaac896], maze: ['p_maze', 0x6e78ff], side: ['p_side', 0x78dc78], neon: ['p_neon', 0xff50be], fantasy: ['p_fantasy', 0x5ae6c8] };
const FORGE_COST = [0, 30, 70];                        // price of the next flame upgrade, by current might

// The main world: one side-scrolling map of connected rooms.
export class Realm extends Phaser.Scene {
  constructor() { super('Realm'); }

  create() {
    const r = this.data_ = this.cache.json.get('realm');
    this.grid = Uint8Array.from(r.solid);
    this.at = (x, y) => (x < 0 || y < 0 || x >= r.w || y >= r.h ? TILE.solid : this.grid[y * r.w + x]);
    this.lights.enable().setAmbientColor(0x707080);
    const rows = Array.from({ length: r.h }, (_, y) => r.ground.slice(y * r.w, (y + 1) * r.w));
    const map = this.make.tilemap({ data: rows, tileWidth: T, tileHeight: T });
    this.ground = map.createLayer(0, map.addTilesetImage('rtiles', 'rtiles', T, T), 0, 0).setPipeline('Light2D').setDepth(500);

    this.buildBackdrop();
    this.buildProps(r);
    this.buildAir();

    this.inp = new Input(this);
    const lamp = r.lamps.find((l) => l.id === save.lamp);
    this.hero = new Hero(this, 0, 0);
    this.hero.teleport(lamp?.x ?? r.spawn.x, lamp?.y ?? r.spawn.y);
    this.foes = new Foes(this, r);
    for (const d of r.doors) this.setDoor(d.id, d.id === 'dark' ? save.boss || this.allLit() : save.doors.includes(d.id));

    const cam = this.cameras.main;
    cam.setZoom(ZOOM).setRoundPixels(true).setPostPipeline('HD2D');
    this.fx = [cam.getPostPipeline('HD2D')].flat()[0];
    this.camPos = new Phaser.Math.Vector2();
    this.ambient = new Phaser.Display.Color(112, 112, 128);
    this.enter(this.roomAt(this.hero.x, this.hero.y - 8), true);
    this.hud();
    this.events.on('wake', () => this.show());
    this.events.on('sleep', () => {
      clearTimeout(this.hudTimer);
      this.hint = null;
      $('hint').style.opacity = 0;
      document.body.classList.remove('realm');
      $('foe').style.display = 'none';
    });
    $('closemap').onclick = () => this.toggleMap(false);
    $('reset').onclick = () => this.startOver();
    this.show();
    if (!save.lamp) this.say(touch ? 'The city went dark. Light the lamps.' : 'The city went dark. Light the lamps. WASD move · Space jump (×2) · J shoot · M map', 6000);
  }

  show() {
    document.body.classList.add('realm');
    this.warping = this.hero.frozen = false;
    this.fx.flash = 1;
    this.title(this.room);
  }

  // ---- building -----------------------------------------------------------
  buildBackdrop() {
    this.back = this.add.image(0, 0, 'bg_wick_0').setDepth(-20);
    this.layers = [0.12, 0.28, 0.5].map((rate, i) => ({ rate, t: this.add.tileSprite(0, 0, 700, 400, `bg_wick_${i + 1}`).setDepth(-19 + i * 2) }));
    this.fog = Array.from({ length: 7 }, (_, i) => ({
      img: this.add.image(0, 0, 'glow').setBlendMode('ADD').setDepth(i < 4 ? -16 : FRONT - 5).setScale(4.2, 1.6), seed: i * 137.5, rate: i < 4 ? 0.3 : 0.75,
    }));
    this.curtains = [0, 1].map(() => this.add.rectangle(0, 0, 900, 600, 0x05060a).setDepth(FRONT + 5));
  }

  buildProps(r) {
    const prop = (k, x, y, depth) => this.add.image(x, y, 'rprops', k).setOrigin(0.5, 1).setDepth(depth).setPipeline('Light2D');
    for (const d of r.deco) prop(d.k, d.x, d.y + (d.hang ? -2 : 1), d.back ? 10 : 1200).setOrigin(0.5, d.hang ? 0 : 1).setFlipX(d.x % 3 === 0);
    this.lamps2d = r.lights.map((l, i) => this.lampLight(l.x, l.y, l.r, parseInt(l.c, 16), l.i * 0.7, i));
    this.lamps = r.lamps.map((l, i) => ({ ...l, img: prop('lamp0', l.x, l.y + 1, 400), glow: this.lampLight(l.x, l.y - 58, 240, 0xffc46e, 0, 50 + i) }));
    this.paintLamps();
    this.shrines = r.shrines.map((s, i) => {
      const img = prop('shrine', s.x, s.y + 1, 400), glow = this.lampLight(s.x, s.y - 42, 160, 0xc8e8ff, 1.1, 70 + i);
      return { ...s, img, glow };
    });
    this.levers = r.levers.map((l) => ({ ...l, img: prop(save.doors.includes(l.id) ? 'lever1' : 'lever0', l.x, l.y + 1, 400) }));
    this.vessels = r.vessels.filter((v) => !save.vessels.includes(v.id)).map((v, i) => ({ ...v, img: prop('vessel', v.x, v.y - 8, 410), glow: this.lampLight(v.x, v.y - 20, 90, 0xff8a6a, 0.9, 80 + i) }));
    this.glows = [...this.lamps2d, ...this.lamps.map((v) => v.glow), ...this.shrines.map((v) => v.glow), ...this.vessels.map((v) => v.glow)];
    const got = new Set(save.embers);
    this.embers = r.embers.map((e, i) => ({ ...e, i })).filter((e) => !got.has(e.i)).map((e) => ({ ...e, img: this.add.image(e.x, e.y, 'rprops', 'ember').setDepth(410) }));
    this.forge = { ...r.forge, img: prop('forge', r.forge.x, r.forge.y + 1, 400) };
    this.lampLight(r.forge.x, r.forge.y - 30, 120, 0xff8a3c, 0.8, 90);
    this.gates = r.gates.map((g) => {
      const [k, tint] = GATES[g.to];
      this.add.image(g.x, g.y + 1, 'props', k).setOrigin(0.5, 1).setDepth(390).setPipeline('Light2D');
      const halo = this.add.image(g.x, g.y - 30, 'glow').setBlendMode('ADD').setTint(tint).setScale(0.7).setDepth(391);
      this.tweens.add({ targets: halo, alpha: { from: 0.16, to: 0.4 }, duration: 1300, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      return g;
    });
    // Out-of-focus shapes between the viewer and the hero.
    this.fore = [];
    const art = { wick: ['chain', 'banner'], roots: ['vine', 'fern', 'vine2'], archive: ['chain', 'vine'], keep: ['chain', 'banner'], ash: ['chain', 'fern_ash'] };
    for (const room of r.rooms) {
      for (let x = room.x * T + 260, i = 0; x < (room.x + room.w) * T - 160; x += 420, i++) {
        const k = art[room.biome][i % art[room.biome].length], fern = k.startsWith('fern');
        const img = this.add.image(x, 0, 'rprops', k).setOrigin(0.5, fern ? 1 : 0).setScale(fern ? 2.4 : 1.6).setTint(0x04050a).setAlpha(0.9).setDepth(FRONT);
        this.fore.push({ img, x, room, y: fern ? (room.y + room.h) * T + 18 : room.y * T + 16 });
      }
    }
  }

  lampLight(x, y, radius, color, base, seed) {
    return { light: this.lights.addLight(x, y, radius, color, base), base, seed,
      halo: this.add.image(x, y, 'glow').setBlendMode('ADD').setTint(color).setAlpha(base * 0.2).setScale(radius / 150).setDepth(1300) };
  }

  buildAir() {
    const emitZone = { type: 'random', source: new Phaser.Geom.Rectangle(-380, -320, 760, 640) };
    const add = (key, o) => this.add.particles(0, 0, key, { emitZone, emitting: false, ...o }).setDepth(FRONT - 10);
    this.motes = {
      dust: add('dot', { lifespan: 6000, frequency: 160, speedX: { min: -12, max: 4 }, speedY: { min: -4, max: 10 }, alpha: { values: [0, 0.5, 0] }, tint: [0xffe6c0, 0xc8b8ff] }),
      spores: add('glow', { lifespan: 4600, frequency: 110, speed: { min: 4, max: 20 }, scale: { min: 0.03, max: 0.09 }, alpha: { values: [0, 1, 0.4, 1, 0] }, tint: [0xd9ff9a, 0x8ff0c8], blendMode: 'ADD' }),
      bubbles: add('glow', { lifespan: 5200, frequency: 140, speedX: { min: -6, max: 6 }, speedY: { min: -34, max: -12 }, scale: { min: 0.02, max: 0.06 }, alpha: { values: [0, 0.9, 0] }, tint: [0xa8d8ff, 0xe0f4ff], blendMode: 'ADD' }),
      cinders: add('dot', { lifespan: 3600, frequency: 50, speedX: { min: -24, max: 24 }, speedY: { min: -70, max: -20 }, scale: { start: 1.4, end: 0.3 }, alpha: { values: [0, 1, 0] }, tint: [0xff7a3c, 0xffc46e], blendMode: 'ADD' }),
    };
  }

  // ---- rooms -------------------------------------------------------------
  roomAt(x, y) {
    const tx = x / T, ty = y / T;
    return this.data_.rooms.find((q) => tx >= q.x && tx < q.x + q.w && ty >= q.y && ty < q.y + q.h) || this.room;
  }

  enter(room, instant = false) {
    const from = this.room;
    this.room = room;
    this.look = BIOMES[room.biome];
    if (!save.seen.includes(room.id)) { save.seen.push(room.id); store(); }
    this.back.setTexture(`bg_${room.biome}_0`);
    this.layers.forEach((l, i) => l.t.setTexture(`bg_${room.biome}_${i + 1}`));
    for (const f of this.fog) f.img.setTint(this.look.mist);
    for (const [k, e] of Object.entries(this.motes)) e.emitting = this.look.mote === k;
    this.hero.setBiome(room.biome, instant);
    this.hero.clearBolts();
    this.foes.clearShots();
    if (this.foes.fight && room.id !== 'arena') { this.foes.fight = false; }
    $('foe').style.display = 'none';
    this.camPos.set(...this.cameraGoal());
    this.blink(0x05060a, 1);
    if (!from || from.name !== room.name) this.title(room);
  }

  title(room) {
    $('zone').textContent = room.name;
    $('zone').style.opacity = 1;
    $('form').textContent = '';
    clearTimeout(this.hudTimer);
    this.hudTimer = setTimeout(() => { $('zone').style.opacity = 0; }, 2600);
  }

  blink(color, amount) {
    this.fx.flash = amount;
    this.fx.flashColor = Phaser.Display.Color.IntegerToColor(color).gl.slice(0, 3);
  }

  firm(x, y) {
    return [-24, 0, 24].every((d) => this.at(Math.floor((x + d) / T), Math.floor((y + 4) / T)) === TILE.solid);
  }

  setDoor(id, open) {
    const d = this.data_.doors.find((v) => v.id === id), { w, ground } = this.data_;
    for (let y = d.y; y < d.y + d.h; y++) {
      for (let x = d.x; x < d.x + d.w; x++) {
        this.grid[y * w + x] = open ? TILE.air : TILE.solid;
        this.ground.putTileAt(open ? -1 : ground[y * w + x], x, y);
      }
    }
  }

  // ---- things to use ------------------------------------------------------
  allLit() { return save.lamps.length === this.data_.lamps.length; }

  paintLamps() {
    for (const l of this.lamps) {
      const on = save.lamps.includes(l.id);
      l.img.setFrame(on ? 'lamp1' : 'lamp0');
      l.glow.base = on ? 1.2 : 0;
    }
  }

  rest(l) {
    const first = !save.lamps.includes(l.id);
    if (first) save.lamps.push(l.id);
    save.lamp = l.id;
    store();
    this.paintLamps();
    const h = this.hero;
    h.hp = h.maxHp;
    h.burst.particleTint = 0xffc46e;
    h.burst.emitParticleAt(l.x, l.y - 56, 40);
    this.blink(0xffc46e, 0.4);
    this.foes.reviveAll();
    this.hud();
    const left = this.data_.lamps.length - save.lamps.length;
    if (!first) this.say('Rested. Progress saved.', 2000);
    else this.say(left ? `Lamp lit. ${left} still dark.` : 'Every lamp burns. The door of the Dark Lantern opens, west of the Keep.', left ? 2600 : 6000);
  }

  useForge() {
    const cost = FORGE_COST[save.might];
    if (!cost) this.say('The flame cannot burn any hotter.', 2200);
    else if (save.purse < cost) this.say(`Tempering the flame takes ${cost} embers.`, 2200);
    else {
      save.purse -= cost;
      save.might++;
      store();
      this.hero.burst.particleTint = 0xff8a3c;
      this.hero.burst.emitParticleAt(this.forge.x, this.forge.y - 30, 40);
      this.say('The flame burns hotter. Bolts hit harder.', 2600);
      this.hud();
    }
  }

  strikeLevers(a) {
    let hit = false;
    for (const l of this.levers) {
      if (save.doors.includes(l.id) || l.x < a.x0 - 8 || l.x > a.x1 + 8 || l.y < a.y0 || l.y - 28 > a.y1) continue;
      save.doors.push(l.id);
      store();
      l.img.setFrame('lever1');
      this.setDoor(l.id, true);
      this.cameras.main.shake(200, 0.004);
      this.say('Somewhere a gate opens.', 2400);
      hit = true;
    }
    return hit;
  }

  useGate(g) {
    this.warping = this.hero.frozen = true;
    this.fx.flashColor = Phaser.Display.Color.IntegerToColor(GATES[g.to][1]).gl.slice(0, 3);
    this.tweens.add({ targets: this.fx, flash: 1, duration: 260, onComplete: () => this.scene.switch('World', { to: g.to }) });
  }

  fallen() {
    const h = this.hero;
    h.clearBolts();
    save.purse -= Math.floor(save.purse / 2);
    store();
    this.fx.flashColor = [0.02, 0.02, 0.04];
    this.warping = true;
    this.tweens.add({ targets: this.fx, flash: 1, duration: 500, delay: 700, onComplete: () => {
      const l = this.data_.lamps.find((v) => v.id === save.lamp) ?? this.data_.spawn;
      h.dead = false;
      h.hp = h.maxHp;
      h.oil = 0;
      h.teleport(l.x, l.y);
      this.foes.reviveAll();
      this.enter(this.roomAt(l.x, l.y - 8), true);
      this.warping = false;
      this.hud();
    } });
  }

  victory() {
    save.boss = true;
    store();
    this.foes.fight = false;
    this.foes.clearShots();
    this.setDoor('dark', true);
    $('foe').style.display = 'none';
    this.cameras.main.shake(900, 0.01);
    this.blink(0xffe2a8, 1);
    this.say('The Snuffer is out. Wickhaven is alight again.', 8000);
  }

  // ---- screen text ----------------------------------------------------------
  say(text, ms) { this.sayText = text; this.sayUntil = this.time.now + ms; }

  showHint(text) {
    if (text === this.hint) return;
    this.hint = text;
    if (text) $('hint').textContent = text;
    $('hint').style.opacity = text ? 1 : 0;
  }

  hud() {
    const h = this.hero;
    $('hp').innerHTML = Array.from({ length: h.maxHp }, (_, i) => `<i class="${i < h.hp ? '' : 'off'}"></i>`).join('');
    $('oil').firstChild.style.width = `${(h.oil / 9) * 100}%`;
    $('purse').textContent = `Embers ${save.purse}   Lamps ${save.lamps.length}/${this.data_.lamps.length}`;
  }

  bossBar(q) {
    $('foe').style.display = q > 0 ? 'block' : 'none';
    $('foe').querySelector('span').textContent = 'The Snuffer';
    $('foe').querySelector('b').style.width = `${q * 100}%`;
  }

  toggleMap(on = !this.mapOpen) {
    this.mapOpen = this.hero.frozen = on;
    $('map').classList.toggle('on', on);
    $('reset').textContent = 'Start over';
    if (on) this.drawMap();
  }

  startOver() {
    if ($('reset').textContent === 'Start over') { $('reset').textContent = 'Erase all progress?'; return; }
    reset();
    location.reload();
  }

  drawMap() {
    const c = $('map').querySelector('canvas'), g = c.getContext('2d'), k = 5, oy = 50, r = this.data_;
    const hex = (v) => `#${v.toString(16).padStart(6, '0')}`, dot = (o, color, size = 5) => { g.fillStyle = color; g.beginPath(); g.arc((o.x / T) * k, (o.y / T - 1.5) * k + oy, size, 0, 7); g.fill(); };
    g.clearRect(0, 0, c.width, c.height);
    const seen = r.rooms.filter((q) => save.seen.includes(q.id)), known = (o) => seen.includes(this.roomAt(o.x, o.y - 8));
    g.font = '15px ui-monospace,monospace';
    g.textAlign = 'center';
    for (const q of seen) {
      g.fillStyle = hex(BIOMES[q.biome].mist);
      g.globalAlpha = 0.42;
      for (let y = q.y; y < q.y + q.h; y++) for (let x = q.x; x < q.x + q.w; x++) if (this.at(x, y) !== TILE.solid) g.fillRect(x * k, y * k + oy, k, k);
      g.globalAlpha = 0.8;
      g.fillStyle = '#e8dcc4';
      g.fillText(q.name, (q.x + q.w / 2) * k, (q.y + 5) * k + oy);
      g.globalAlpha = 1;
    }
    for (const l of r.lamps.filter(known)) dot(l, save.lamps.includes(l.id) ? '#ffc46e' : '#5a5674', 6);
    for (const s of this.shrines.filter(known)) if (!save.can[s.id]) dot(s, '#c8e8ff');
    for (const v of this.vessels.filter(known)) dot(v, '#ff8a6a');
    dot(this.hero, '#ffffff', 5);
    const can = Object.keys(ABILITY).filter((a) => save.can[a]).map((a) => ({ dash: 'Gust', grip: 'Grip', updraft: 'Updraft' })[a]);
    $('keys').innerText = `${touch ? '' : 'Move WASD · Jump Space (×2) · Shoot J · Dash K · Heal hold L · Use E · Map M\n'}Learned: ${can.join(', ') || 'nothing yet'} · White: you · Gold: lit lamps · Grey: dark lamps`;
  }

  // ---- frame --------------------------------------------------------------
  update(time, delta) {
    const dt = Math.min(delta, 50) / 1000, inp = this.inp.read(), h = this.hero;
    if (inp.mapPressed && !this.warping) this.toggleMap();
    if (this.mapOpen) return;
    if (!this.warping) this.use(inp, time);
    h.update(inp, dt);
    const room = this.roomAt(h.x, h.y - 8);
    if (room !== this.room) this.enter(room);
    this.foes.update(dt, time);
    if (!h.dead) this.collect(time);
    this.moveCamera(dt);
    this.animate(time, dt);
  }

  use(inp, time) {
    const h = this.hero, near = (o, d = 26) => Math.abs(o.x - h.x) < d && Math.abs(o.y - h.y) < 20;
    const lamp = this.lamps.find((l) => near(l)), gate = this.gates.find((g) => near(g));
    const todo = lamp ? [save.lamps.includes(lamp.id) ? 'Rest' : 'Light the lamp', () => this.rest(lamp)]
      : gate ? [ZONES[gate.to].name, () => this.useGate(gate)]
      : near(this.forge) ? ['Temper the flame', () => this.useForge()] : null;
    this.showHint(time < this.sayUntil ? this.sayText : todo ? `E — ${todo[0]}` : '');
    if (todo && inp.actPressed && h.s.floor) todo[1]();
  }

  collect(time) {
    const h = this.hero, hit = (o, r) => Math.abs(o.x - h.x) < r && Math.abs(o.y - 14 - (h.y - 22)) < r + 14;
    for (const e of this.embers) {
      if (e.got) continue;
      e.img.y = e.y + Math.sin(time / 260 + e.i) * 2;
      if (Math.abs(e.x - h.x) < 18 && Math.abs(e.y - (h.y - 20)) < 30) {
        e.got = true;
        e.img.setVisible(false);
        save.embers.push(e.i);
        save.purse++;
        store();
        h.trail.particleTint = 0xffc46e;
        h.trail.emitParticleAt(e.x, e.y, 6);
        this.hud();
      }
    }
    for (const s of this.shrines) {
      const had = save.can[s.id];
      s.glow.base = had ? 0.2 : 1.1;
      if (!had && hit(s, 18) && h.s.floor) {
        save.can[s.id] = true;
        store();
        this.blink(0xc8e8ff, 0.9);
        h.burst.particleTint = 0xc8e8ff;
        h.burst.emitParticleAt(s.x, s.y - 40, 60);
        this.say(ABILITY[s.id], 6000);
      }
    }
    for (const v of this.vessels) {
      if (v.got || !hit(v, 16)) continue;
      v.got = true;
      v.img.setVisible(false);
      v.glow.base = 0;
      save.vessels.push(v.id);
      store();
      h.hp = h.maxHp;
      this.blink(0xff8a6a, 0.6);
      this.say('A flame vessel. One more flame to live by.', 3600);
      this.hud();
    }
  }

  cameraGoal() {
    const q = this.room, h = this.hero, clamp = (v, lo, hi) => (lo > hi ? (lo + hi) / 2 : Phaser.Math.Clamp(v, lo, hi));
    return [
      clamp(h.x + h.s.face * 34 + h.s.vx * 0.12, q.x * T + view.w / 2, (q.x + q.w) * T - view.w / 2),
      clamp(h.y - 58, q.y * T + view.h / 2, (q.y + q.h) * T - view.h / 2),
    ];
  }

  moveCamera(dt) {
    const [gx, gy] = this.cameraGoal();
    this.camPos.x += (gx - this.camPos.x) * (1 - Math.exp(-dt * 4.5));
    this.camPos.y += (gy - this.camPos.y) * (1 - Math.exp(-dt * 7));
    this.cameras.main.centerOn(this.camPos.x, this.camPos.y);
  }

  animate(time, dt) {
    const { x, y } = this.camPos, k = 1 - Math.exp(-dt * 4), look = this.look, q = this.room;
    const snap = (v) => Math.round(v * ZOOM) / ZOOM;
    this.back.setPosition(x, y).setDisplaySize(view.w + 24, view.h + 24);
    for (const { t, rate } of this.layers) {
      t.setPosition(x, y).setSize(view.w + 24, view.h + 24);
      t.tilePositionX = snap(x * rate);
      t.tilePositionY = snap((y + view.h / 2 - (q.y + q.h) * T) * rate + 500 - view.h);
    }
    for (const f of this.fog) {
      const span = view.w + 560, px = (f.seed * 5 + time * 0.006 - x * f.rate) % span;
      f.img.setPosition(x - span / 2 + ((px + span) % span), y + Math.sin(time / 5000 + f.seed) * 60 + ((f.seed * 3) % 160) - 40).setAlpha(0.1);
    }
    for (const f of this.fore) {
      f.img.visible = f.room === q && Math.abs(f.x - x) < view.w;
      if (f.img.visible) f.img.setPosition(f.x + (f.x - x) * 0.4, f.y);
    }
    const top = q.y * T, bottom = (q.y + q.h) * T;         // hide the rooms above and below on tall screens
    this.curtains[0].setPosition(x, top - 300);
    this.curtains[1].setPosition(x, bottom + 300);
    for (const l of this.glows) {
      const fl = l.base * (0.92 + 0.08 * Math.sin(time / 130 + l.seed) * Math.sin(time / 310 + l.seed * 2));
      l.light.setIntensity(fl);
      l.halo.setAlpha(fl * 0.2);
    }
    for (const e of Object.values(this.motes)) e.setPosition(x, y);
    const a = Phaser.Display.Color.IntegerToColor(look.ambient), m = this.ambient, gain = save.boss ? 1.3 : 1;
    for (const ch of ['red', 'green', 'blue']) m[ch] += (Math.min(255, a[ch] * gain) - m[ch]) * k;
    this.lights.setAmbientColor(Phaser.Display.Color.GetColor(Math.round(m.red), Math.round(m.green), Math.round(m.blue)));
    this.fx.blend(look, k);
    const focus = 1 - (this.hero.y - 24 - (y - view.h / 2)) / view.h;
    this.fx.focus += (Phaser.Math.Clamp(focus, 0.2, 0.8) - this.fx.focus) * k;
    if (!this.warping) this.fx.flash *= Math.exp(-dt * 5);
  }
}
