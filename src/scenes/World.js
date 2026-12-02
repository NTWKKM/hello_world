import * as Phaser from 'phaser';
import { ZONES } from '../forms.js';
import { Input } from '../input.js';
import { Player } from '../player.js';
import { Goals } from '../goals.js';
import { WorldFoes } from '../world/foes.js';
import { view } from '../view.js';

const ZOOM = view.zoom;
const $ = (id) => document.getElementById(id);
const touch = matchMedia('(pointer:coarse)').matches;

export class World extends Phaser.Scene {
  constructor() { super('World'); }

  create() {
    const w = this.cache.json.get('world');
    const T = w.tile;
    this.groundY = w.groundRow * T;
    this.spawnPos = { x: w.spawn[0], y: w.spawn[1] };
    this.checkpoint = { ...this.spawnPos };
    this.visited = new Set();
    this.mapOpen = false;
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
    this.foes = new WorldFoes(this, w);

    const cam = this.cameras.main;
    cam.setZoom(ZOOM).setRoundPixels(true).setPostPipeline('HD2D');
    this.fx = cam.getPostPipeline('HD2D');
    if (Array.isArray(this.fx)) this.fx = this.fx[0];
    this.camPos = new Phaser.Math.Vector2(...w.spawn);
    this.ambient = new Phaser.Display.Color(176, 176, 184);
    this.enter(this.zoneAt(...w.spawn), true);
    this.snapCamera();

    document.body.classList.add('combat');
    this.loreOpen = false;
    this.journalTab = false;
    this.updateCombatHud();
    $('closemap').onclick = () => this.toggleMap(false);
    $('reset').onclick = () => { this.toggleMap(false); this.fallen(); };
    $('tabmap').onclick = () => this.setMapTab(false);
    $('tabjournal').onclick = () => this.setMapTab(true);
    $('lore').onclick = () => this.closeLore();
    this.say(
      touch
        ? 'The Waning Kingdom · Tap E at lamps & monoliths · ▦ Map & Journal'
        : 'The Waning Kingdom · WASD move · Space jump · J bolt · K dash · L heal · E lamps & monoliths · M map & journal',
      6500,
    );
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
    // Soft tall columns of mist blend the backdrop seam between adjacent side-scrolling zones.
    const seams = [
      [134, 0xcfe0d8], [282, 0x7a5a86], [430, 0x2c5f6b], [578, 0x62588a],
      [726, 0x3b7a68], [874, 0x3b6896], [1022, 0x82445e], [1170, 0x9c4628],
    ];
    for (const [x, c] of seams) {
      this.add.image(x * 16, this.groundY, 'mist').setOrigin(0.5, 1).setDisplaySize(260, 640).setTint(c).setDepth(-5);
    }
    // Volumetric drifting Hollow Knight / Silksong fog ribbons (midground & soft foreground).
    this.fog = Array.from({ length: 6 }, (_, i) => ({
      img: this.add.image(0, 0, 'glow').setBlendMode('ADD').setDepth(i < 3 ? -4 : 8.2e5).setScale(4.6, 1.5),
      seed: i * 137.5,
      rate: i < 3 ? 0.35 : 0.72,
    }));
    // Dark out-of-focus foreground silhouettes framing the screen edges.
    this.fore = [];
    const art = {
      side:    ['props',  ['cypress', 'waystone', 'spire']],
      neon:    ['props',  ['lamp', 'neon2', 'spire']],
      fantasy: ['props',  ['titan_blade', 'mush1', 'mush2', 'spire']],
      wick:    ['rprops', ['banner', 'statue', 'chain']],
      roots:   ['rprops', ['fern', 'vine', 'vine2']],
      archive: ['rprops', ['shelf', 'statue', 'chain']],
      keep:    ['rprops', ['gear', 'banner', 'chain']],
      ash:     ['rprops', ['fern_ash', 'statue', 'chain']],
    };
    for (const z of this.zones.filter((v) => v.mode === 'side')) {
      const [atlas, list] = art[z.id];
      for (let x = z.x + 190, i = 0; x < z.x + z.w - 150; x += 250, i++) {
        const k = list[i % list.length];
        const topHang = k === 'chain' || k === 'vine' || k === 'vine2';
        const img = this.add.image(x, topHang ? z.y + 40 : this.groundY + 124, atlas, k)
          .setOrigin(0.5, topHang ? 0 : 1).setScale(topHang ? 2.0 : 2.5).setTint(0x090b14).setAlpha(0.88).setDepth(9e5);
        this.fore.push({ img, x, z });
      }
    }
  }

  buildProps(w) {
    const lit = (img) => img.setPipeline('Light2D');
    this.sway = [];
    for (const p of w.props) {
      const img = lit(this.add.image(p.x, p.y, p.a || 'props', p.k).setOrigin(0.5, p.hang ? 0 : 1));
      if (p.back) {
        img.setDepth(-2).setTint(0xa8aec8);
      } else if (p.hang) {
        img.setDepth(4);
        if (p.k === 'bell' || p.k === 'lantern_hang' || p.k === 'silkweb') {
          this.sway.push({ img, seed: p.x * 0.03 + p.y * 0.01, amp: p.k === 'silkweb' ? 1.4 : 3.2 });
        }
      } else if (p.y === this.groundY + 1) {
        img.setDepth(5);
      } else {
        img.setDepth(p.y);
        this.add.image(p.x, p.y - 2, 'shadow').setScale(img.width / 48, img.width / 130).setDepth(2);
      }
    }
    this.lamps = w.lights.map((l, i) => {
      const color = parseInt(l.c, 16);
      const light = this.lights.addLight(l.x, l.y, l.r, color, l.i * 0.42);
      const halo = this.add.image(l.x, l.y, 'glow').setBlendMode('ADD').setTint(color).setAlpha(0.16).setScale(l.r / 150).setDepth(8e5);
      return { light, halo, base: l.i * 0.42, seed: i * 1.7 };
    });
    // Interactive checkpoint lamps (light with E to heal & set respawn).
    this.checkpoints = (w.lamps || []).map((l, i) => {
      const isSide = l.y === this.groundY;
      const img = lit(this.add.image(l.x, l.y + 1, 'rprops', 'lamp0').setOrigin(0.5, 1).setDepth(isSide ? 6 : l.y));
      const light = this.lights.addLight(l.x, l.y - 46, 200, 0xffc46e, 0);
      const halo = this.add.image(l.x, l.y - 46, 'glow').setBlendMode('ADD').setTint(0xffc46e).setAlpha(0).setScale(1.1).setDepth(8e5);
      this.lamps.push({ light, halo, base: 0, seed: 80 + i * 2.1, checkpoint: true });
      return { ...l, lit: false, img, light, halo, lampRef: this.lamps[this.lamps.length - 1] };
    });
    // Interactive lore monoliths (inspect with E for subtle poetic inscriptions & Field Journal).
    let found = [];
    try { found = JSON.parse(localStorage.getItem('hello_world.relics') || '[]'); } catch { found = []; }
    this.foundRelics = new Set(Array.isArray(found) ? found : []);
    this.relics = (w.relics || []).map((r, i) => {
      const isSide = r.y === this.groundY;
      const seen = this.foundRelics.has(r.id);
      const img = lit(this.add.image(r.x, r.y + 1, 'props', seen ? 'lore_stele1' : 'lore_stele0').setOrigin(0.5, 1).setDepth(isSide ? 6 : r.y));
      if (!isSide) this.add.image(r.x, r.y - 2, 'shadow').setScale(0.7, 0.25).setDepth(2);
      const light = this.lights.addLight(r.x, r.y - 38, 150, seen ? 0xffd58a : 0x98b4e6, seen ? 0.65 : 0.24);
      const halo = this.add.image(r.x, r.y - 38, 'glow').setBlendMode('ADD').setTint(seen ? 0xffd58a : 0x98b4e6).setAlpha(seen ? 0.14 : 0.06).setScale(0.75).setDepth(8e5);
      this.lamps.push({ light, halo, base: seen ? 0.65 : 0.24, seed: 140 + i * 3.1 });
      return { ...r, seen, img, light, halo, lampRef: this.lamps[this.lamps.length - 1] };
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
      dust: this.add.particles(0, 0, 'dot', { emitZone, lifespan: 5600, frequency: 160, speedX: { min: -12, max: 4 }, speedY: { min: -4, max: 10 }, alpha: { values: [0, 0.55, 0] }, tint: [0xffe6c0, 0xc8b8ff], emitting: false }),
      spores: this.add.particles(0, 0, 'glow', { emitZone, lifespan: 4500, frequency: 110, speed: { min: 4, max: 20 }, scale: { min: 0.03, max: 0.09 }, alpha: { values: [0, 1, 0.4, 1, 0] }, tint: [0xd9ff9a, 0x8ff0c8], blendMode: 'ADD', emitting: false }),
      bubbles: this.add.particles(0, 0, 'glow', { emitZone, lifespan: 5000, frequency: 140, speedX: { min: -6, max: 6 }, speedY: { min: -34, max: -12 }, scale: { min: 0.02, max: 0.06 }, alpha: { values: [0, 0.9, 0] }, tint: [0xa8d8ff, 0xe0f4ff], blendMode: 'ADD', emitting: false }),
      cinders: this.add.particles(0, 0, 'dot', { emitZone, lifespan: 3500, frequency: 55, speedX: { min: -24, max: 24 }, speedY: { min: -70, max: -20 }, scale: { start: 1.4, end: 0.3 }, alpha: { values: [0, 1, 0] }, tint: [0xff7a3c, 0xffc46e], blendMode: 'ADD', emitting: false }),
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
    this.visited.add(z.id);
    this.player.setMode(z.mode);
    this.player.morph(z.id, instant);
    for (const [k, e] of Object.entries(this.weather)) e.emitting = z.look.fx === k;
    for (const f of this.fog) f.img.setTint(z.look.mist ?? z.look.spark);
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
    $('zonesub').textContent = z.look.sub || '';
    $('zonesub').style.opacity = z.look.sub ? 0.88 : 0;
    $('form').textContent = this.player.form.label;
    clearTimeout(this.hudTimer);
    this.hudTimer = setTimeout(() => {
      $('zone').style.opacity = 0;
      $('zonesub').style.opacity = 0;
    }, 3400);
  }

  lightLamp(lamp) {
    const fresh = !lamp.lit;
    lamp.lit = true;
    lamp.img.setFrame('lamp1');
    lamp.lampRef.base = 0.95;
    this.checkpoint = { x: lamp.x, y: lamp.y - 2 };
    this.player.hp = this.player.maxHp;
    this.player.oil = this.player.maxOil;
    this.player.burst.particleTint = 0xffd58a;
    this.player.burst.emitParticleAt(lamp.x, lamp.y - 44, 32);
    this.fx.flash = 0.45;
    this.fx.flashColor = [1, 0.92, 0.72];
    const litCount = this.checkpoints.filter((l) => l.lit).length;
    const left = this.checkpoints.length - litCount;
    this.say(
      fresh
        ? left ? `Lamp lit! (${litCount}/${this.checkpoints.length}) — HP & Oil restored.` : 'Every lamp across all worlds burns bright!'
        : 'Rested at lamp — HP & Oil restored.',
      2800,
    );
    this.updateCombatHud();
  }

  updateCombatHud() {
    const p = this.player;
    $('hp').innerHTML = Array.from({ length: p.maxHp }, (_, i) => `<i${i < p.hp ? '' : ' class="off"'}></i>`).join('');
    $('oil').firstChild.style.width = `${(p.oil / p.maxOil) * 100}%`;
    const lit = this.checkpoints.filter((l) => l.lit).length;
    const rel = this.relics ? this.relics.filter((r) => r.seen).length : 0;
    $('purse').textContent = `Lamps ${lit}/${this.checkpoints.length} · Relics ${rel}/${this.relics?.length || 0}`;
  }

  inspectRelic(r) {
    const fresh = !r.seen;
    r.seen = true;
    r.img.setFrame('lore_stele1');
    r.light.setColor(0xffd58a);
    r.halo.setTint(0xffd58a);
    r.lampRef.base = 0.68;
    if (fresh) {
      this.foundRelics.add(r.id);
      try { localStorage.setItem('hello_world.relics', JSON.stringify([...this.foundRelics])); } catch { /* private mode */ }
      this.player.burst.particleTint = 0xffd58a;
      this.player.burst.emitParticleAt(r.x, r.y - 36, 22);
      this.fx.flash = 0.25;
      this.fx.flashColor = [1, 0.92, 0.72];
      this.updateCombatHud();
    }
    const lore = $('lore');
    lore.querySelector('h3').textContent = r.title;
    const body = $('lorebody');
    body.replaceChildren();
    for (const line of r.lines) {
      const p = document.createElement('p');
      p.textContent = line;
      body.appendChild(p);
    }
    lore.classList.add('on');
    this.loreOpen = true;
    this.loreOpenedAt = this.time.now;
  }

  closeLore() {
    if (!this.loreOpen) return;
    $('lore').classList.remove('on');
    this.loreOpen = false;
  }

  fallen() {
    this.fx.flash = 0.9;
    this.fx.flashColor = [0.6, 0.12, 0.12];
    this.player.hp = this.player.maxHp;
    this.player.oil = Math.max(this.player.oil, 3);
    this.foes.reviveAll();
    this.player.teleport(this.checkpoint.x, this.checkpoint.y);
    const z = this.zoneAt(this.checkpoint.x, this.checkpoint.y);
    if (z && z !== this.zone) this.enter(z, true);
    this.snapCamera();
    this.updateCombatHud();
    this.say('Returned to the last lamp.', 2200);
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
    if (inp.mapPressed) {
      this.closeLore();
      this.toggleMap();
    }
    if (this.mapOpen) return;
    if (this.loreOpen && time - this.loreOpenedAt > 220) {
      if (inp.actPressed || Math.abs(inp.x) > 0.1 || Math.abs(inp.y) > 0.1 || inp.jumpPressed) {
        this.closeLore();
        if (inp.actPressed) return;
      }
    }
    p.update(inp, dt);
    const z = this.zoneAt(p.x, p.y);
    if (z !== this.zone) this.enter(z);

    const lamp = this.checkpoints.find((l) => Math.abs(l.x - p.x) < 32 && Math.abs(l.y - p.y) < 32);
    const relic = !lamp && this.relics.find((r) => Math.abs(r.x - p.x) < 34 && Math.abs(r.y - p.y) < 34);
    const hint = lamp
      ? (lamp.lit ? 'E — Rest at Lamp & Bench' : 'E — Light Lamp (Heal & Save)')
      : relic
        ? (relic.seen ? `E — Read “${relic.title}”` : 'E — Inspect Monolith')
        : '';
    this.showHint(time < this.sayUntil ? this.sayText : hint);
    if (lamp && inp.actPressed) this.lightLamp(lamp);
    else if (relic && inp.actPressed) this.inspectRelic(relic);

    this.foes.update(dt, time, p);
    this.goals.update(dt, time, p, this.zone);
    this.moveCamera(dt);
    this.animateWorld(time, dt);
  }

  setMapTab(journal) {
    this.journalTab = journal;
    $('map').classList.toggle('journal', journal);
    $('tabmap').classList.toggle('on', !journal);
    $('tabjournal').classList.toggle('on', journal);
    if (journal) this.renderJournal();
  }

  renderJournal() {
    const el = $('journal');
    el.replaceChildren();
    for (const r of this.relics) {
      const z = ZONES[r.z];
      const art = document.createElement('article');
      if (!r.seen) art.className = 'dim';
      const jz = document.createElement('div');
      jz.className = 'jzone';
      jz.textContent = z ? z.name : r.z;
      const h4 = document.createElement('h4');
      h4.textContent = r.seen ? r.title : 'Unawakened Monolith';
      art.append(jz, h4);
      if (r.seen) {
        for (const line of r.lines) {
          const p = document.createElement('p');
          p.textContent = line;
          art.appendChild(p);
        }
      } else {
        const p = document.createElement('p');
        p.textContent = 'Seek the carved stele in this district to record its inscription.';
        art.appendChild(p);
      }
      el.appendChild(art);
    }
  }

  toggleMap(open = !this.mapOpen) {
    this.mapOpen = open;
    if (open) { this.physics.world.pause(); this.showHint(''); }
    else this.physics.world.resume();
    $('map').classList.toggle('on', open);
    if (!open) return;
    const found = this.relics.filter((r) => r.seen).length;
    $('tabjournal').textContent = `Field Journal (${found}/${this.relics.length})`;
    if (this.journalTab) this.renderJournal();
    const cv = $('map').querySelector('canvas'), ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, cv.width, cv.height);
    const w = this.cache.json.get('world'), worldW = w.w * w.tile, worldH = w.h * w.tile;
    const pad = 42, sx = (cv.width - pad * 2) / worldW, sy = (cv.height - pad * 2) / worldH;
    const sc = Math.min(sx, sy), ox = (cv.width - worldW * sc) / 2, oy = (cv.height - worldH * sc) / 2;
    const mx = (x) => ox + x * sc, my = (y) => oy + y * sc;

    for (const z of this.zones) {
      const seen = this.visited.has(z.id);
      const col = '#' + (z.look.spark ?? 0xd8ccb8).toString(16).padStart(6, '0');
      ctx.fillStyle = seen ? `${col}30` : '#1a1d2e88';
      ctx.strokeStyle = seen ? col : '#4a506a';
      ctx.lineWidth = z === this.zone ? 3 : 1.5;
      ctx.fillRect(mx(z.x), my(z.y), z.w * sc, z.h * sc);
      ctx.strokeRect(mx(z.x), my(z.y), z.w * sc, z.h * sc);
      ctx.fillStyle = seen ? '#fff4dc' : '#7b829e';
      ctx.font = '11px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(seen ? z.look.name : '???', mx(z.x + z.w / 2), my(z.y + z.h / 2) + 4);
    }
    for (const r of this.relics) {
      const rx = mx(r.x), ry = my(r.y);
      ctx.fillStyle = r.seen ? '#88d4f2' : '#4a546e';
      ctx.beginPath();
      ctx.moveTo(rx, ry - 4.5);
      ctx.lineTo(rx + 4.5, ry);
      ctx.lineTo(rx, ry + 4.5);
      ctx.lineTo(rx - 4.5, ry);
      ctx.closePath();
      ctx.fill();
    }
    for (const l of this.checkpoints) {
      ctx.fillStyle = l.lit ? '#ffd27a' : '#555b70';
      ctx.beginPath();
      ctx.arc(mx(l.x), my(l.y), l.lit ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(mx(this.player.x), my(this.player.y), 5.5, 0, Math.PI * 2);
    ctx.fill();
    $('keys').textContent = `Discovered ${this.visited.size}/${this.zones.length} districts · Relics ${found}/${this.relics.length} · WASD move · Space jump · J bolt · K dash · L heal · E interact · M map`;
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
    for (const s of this.sway) {
      s.img.angle = Math.sin(time / 950 + s.seed) * s.amp;
    }
    for (const f of this.fog) {
      const show = this.zone.mode === 'side' || this.zone.id === 'garden';
      f.img.visible = show;
      if (!show) continue;
      const dx = ((time * 0.012 * f.rate + f.seed * 7) % (view.w + 280)) - (view.w / 2 + 140);
      f.img.setPosition(c.x + dx, c.y + Math.sin(f.seed) * (view.h * 0.34)).setAlpha(f.rate > 0.5 ? 0.08 : 0.14);
    }
    for (const l of this.lamps) {
      const fl = 0.92 + 0.08 * Math.sin(time / 130 + l.seed) * Math.sin(time / 310 + l.seed * 2);
      l.light.setIntensity(l.base * fl);
      l.halo.setAlpha((l.base > 0 ? 0.16 : 0) * fl);
    }
    for (const e of Object.values(this.weather)) e.setPosition(c.x, c.y);
    const a = Phaser.Display.Color.IntegerToColor(look.ambient), m = this.ambient;
    for (const ch of ['red', 'green', 'blue']) m[ch] += (a[ch] - m[ch]) * k;
    this.lights.setAmbientColor(Phaser.Display.Color.GetColor(Math.round(m.red), Math.round(m.green), Math.round(m.blue)));
    this.fx.blend(look, k);
    const focus = 1 - (this.player.y - 24 - (c.y - view.h / 2)) / view.h;
    this.fx.focus += (Phaser.Math.Clamp(focus, 0.2, 0.8) - this.fx.focus) * k;
    this.fx.flash *= Math.exp(-dt * 5);
  }
}
