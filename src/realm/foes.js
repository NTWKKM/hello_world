import { T, TILE } from './moves.js';
import { save } from './save.js';

// w, h: body. hp, worth: embers dropped. Every foe is hurt by energy bolts and hurts on touch.
const KINDS = {
  soot:    { w: 24, h: 18, hp: 3, worth: 2, speed: 38 },
  tome:    { w: 26, h: 18, hp: 2, worth: 2, speed: 80, flies: true },
  sentry:  { w: 24, h: 48, hp: 6, worth: 4, speed: 34 },
  spitter: { w: 26, h: 26, hp: 4, worth: 3, speed: 0 },
  boss:    { w: 64, h: 96, hp: 80, worth: 0, speed: 60, flies: true },
};
const hits = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const box = (f) => ({ x0: f.x - f.w / 2, x1: f.x + f.w / 2, y0: f.y - f.h, y1: f.y });
const approach = (v, to, by) => (v < to ? Math.min(to, v + by) : Math.max(to, v - by));

export class Foes {
  constructor(scene, data) {
    this.scene = scene;
    this.list = data.foes.map((f, i) => this.make(f.k, f.x, f.y, i));
    this.shots = [];
    if (!save.boss) this.list.push(this.lord = this.make('boss', data.boss.x, data.boss.y, 99));
  }

  make(k, x, y, seed) {
    const img = this.scene.add.image(x, y, 'rprops', `${k}0`).setOrigin(0.5, 1).setPipeline('Light2D').setDepth(k === 'boss' ? 800 : 900);
    const f = { k, ...KINDS[k], home: { x, y: KINDS[k].flies && k !== 'boss' ? y - 20 : y }, seed, img, room: this.scene.roomAt(x, y - 8) };
    this.revive(f);
    return f;
  }

  revive(f) {
    Object.assign(f, { ...KINDS[f.k], x: f.home.x, y: f.home.y, vx: 0, vy: 0, dir: f.seed % 2 ? 1 : -1, t: 0, state: 'idle', flash: 0, dead: false, push: 0, full: KINDS[f.k].hp });
  }

  reviveAll() {
    for (const f of this.list) if (!(f === this.lord && save.boss)) this.revive(f);
    this.clearShots();
    this.fight = false;
    this.scene.setDoor('dark', save.boss || this.scene.allLit());
  }

  clearShots() { for (const s of this.shots) s.img.destroy(); this.shots.length = 0; }

  // ---- the player's energy bolts ------------------------------------------
  hitBolt(bolt, hero) {
    const area = { x0: bolt.x - bolt.r, x1: bolt.x + bolt.r, y0: bolt.y - bolt.r, y1: bolt.y + bolt.r };
    for (const f of this.list) {
      if (f.dead || f.room !== this.scene.room || !hits(area, box(f))) continue;
      if (f === this.lord && !this.fight) continue;
      f.hp -= save.might;
      f.flash = 0.1;
      f.push = f.k === 'boss' ? 0 : Math.sign(bolt.vx) * 140;
      hero.landed(1);
      hero.burst.particleTint = 0xffe2a8;
      hero.burst.emitParticleAt(f.x, f.y - f.h / 2, 8);
      if (f.hp <= 0) this.kill(f);
      return true;
    }
    for (const s of this.shots) {
      if (!s.wave && !s.gone && hits(area, { x0: s.x - 5, x1: s.x + 5, y0: s.y - 5, y1: s.y + 5 })) {
        s.gone = true;
        return true;
      }
    }
    return this.scene.strikeLevers(area);
  }

  kill(f) {
    f.dead = true;
    const { hero } = this.scene;
    hero.burst.particleTint = f.k === 'boss' ? 0xffc46e : 0xff9a4c;
    hero.burst.emitParticleAt(f.x, f.y - f.h / 2, f.k === 'boss' ? 160 : 26);
    save.purse += f.worth;
    if (f === this.lord) this.scene.victory();
    this.scene.hud();
  }

  shoot(x, y, vx, vy, opt = {}) {
    const img = this.scene.add.image(x, y, 'rprops', 'shot').setDepth(1100).setScale(opt.wave ? 2 : 1);
    if (opt.wave) img.setOrigin(0.5, 1);
    this.shots.push({ x, y, vx, vy, g: 0, life: 4, ...opt, img });
  }

  // ---- frame ---------------------------------------------------------------
  update(dt, time) {
    const { hero, room } = this.scene, hb = { x0: hero.x - 6, x1: hero.x + 6, y0: hero.y - 36, y1: hero.y - 2 };
    for (const f of this.list) {
      const on = f.room === room && !f.dead;
      f.img.visible = on;
      if (!on) continue;
      f.t += dt;
      f.flash -= dt;
      f.jig = 0;
      this[f.k](f, hero, dt, time);
      // Light2D ignores fill tints, so a struck foe leaves it for a moment.
      if (f.flash > 0) { f.img.resetPipeline(); f.img.setTintFill(0xfff0d0); } else if (f.img.isTinted) f.img.clearTint().setPipeline('Light2D');
      f.img.setPosition(f.x + f.jig, f.y + 1);
      const soft = { x0: f.x - f.w / 2 + 3, x1: f.x + f.w / 2 - 3, y0: f.y - f.h + 3, y1: f.y };
      if (hits(soft, hb) && (f !== this.lord || this.fight)) hero.hurt(f.x);
    }
    this.moveShots(dt, hero, hb);
  }

  moveShots(dt, hero, hb) {
    const { at } = this.scene;
    for (const s of this.shots) {
      s.life -= dt;
      s.vy += s.g * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.img.setPosition(s.x, s.y);
      s.img.angle += s.wave ? 0 : 300 * dt;
      if (Math.random() < 0.25) { hero.trail.particleTint = 0xff9a4c; hero.trail.emitParticleAt(s.x, s.y - 4, 1); }
      if (hits({ x0: s.x - 5, x1: s.x + 5, y0: s.y - (s.wave ? 18 : 5), y1: s.y + 4 }, hb)) { hero.hurt(s.x); s.gone = !s.wave; }
      if (s.life < 0 || at(Math.floor(s.x / T), Math.floor((s.y - (s.wave ? 6 : 0)) / T)) === TILE.solid) s.gone = true;
      if (s.gone) s.img.destroy();
    }
    this.shots = this.shots.filter((s) => !s.gone);
  }

  // ---- ground walkers ------------------------------------------------------
  walk(f, v, dt) {
    const { at } = this.scene;
    if (f.push) { v += f.push; f.push = approach(f.push, 0, 700 * dt); }
    const nx = f.x + v * dt, d = Math.sign(v) || f.dir, tx = Math.floor((nx + d * (f.w / 2)) / T), row = Math.floor(f.y / T);
    const wall = at(tx, Math.floor((f.y - 8) / T)) === TILE.solid, below = at(tx, row);
    const edge = below !== TILE.solid && below !== TILE.oneway;
    if (wall || edge) return false;
    f.x = nx;
    return true;
  }

  soot(f, hero, dt) {
    if (!this.walk(f, f.dir * f.speed, dt) && !f.push) f.dir *= -1;
    if (f.push) return;
    f.img.setFlipX(f.dir < 0).setFrame(Math.floor(f.t * 6) % 2 ? 'soot1' : 'soot0');
  }

  sentry(f, hero, dt) {
    const dx = hero.x - f.x, sees = Math.abs(dx) < 170 && Math.abs(hero.y - f.y) < 50;
    if (f.state === 'idle') {
      if (!this.walk(f, f.dir * f.speed, dt) && !f.push) f.dir *= -1;
      if (sees && f.t > 0.6) { f.state = 'ready'; f.t = 0; f.dir = Math.sign(dx) || 1; }
    } else if (f.state === 'ready') {                  // telegraph, then charge
      f.jig = Math.sin(f.t * 70) * 1.5;
      if (f.t > 0.45) { f.state = 'charge'; f.t = 0; }
    } else if (!this.walk(f, f.dir * 260, dt) || f.t > 0.75) { f.state = 'idle'; f.t = -0.6; }
    f.img.setFlipX(f.dir < 0).setFrame(f.state !== 'idle' || Math.floor(f.t * 4) % 2 ? 'sentry1' : 'sentry0');
  }

  spitter(f, hero) {
    const dx = hero.x - f.x;
    f.img.setFrame(f.t > 1.5 ? 'spitter1' : 'spitter0');
    if (f.t > 1.9) {
      f.t = 0;
      if (Math.abs(dx) < 300 && Math.abs(hero.y - f.y) < 170) {
        const T0 = 0.95, g = 520;                      // solve the throw so it lands on the player
        this.shoot(f.x, f.y - 24, dx / T0, (hero.y - 20 - f.y + 24) / T0 - 0.5 * g * T0, { g });
      }
    }
  }

  // ---- flyers ----------------------------------------------------------------
  fly(f, tx, ty, max, acc, dt) {
    const dx = tx - f.x, dy = ty - f.y, d = Math.hypot(dx, dy) || 1, { at } = this.scene;
    f.vx = approach(f.vx, (dx / d) * max, acc * dt) + f.push * 0.2;
    f.vy = approach(f.vy, (dy / d) * max, acc * dt);
    f.push = approach(f.push, 0, 900 * dt);
    const free = (x, y) => at(Math.floor(x / T), Math.floor((y - f.h / 2) / T)) !== TILE.solid;
    if (free(f.x + f.vx * dt, f.y)) f.x += f.vx * dt; else f.vx *= -0.6;
    if (free(f.x, f.y + f.vy * dt)) f.y += f.vy * dt; else f.vy *= -0.6;
  }

  tome(f, hero, dt) {
    const near = Math.hypot(hero.x - f.x, hero.y - 24 - f.y) < 190;
    if (near) this.fly(f, hero.x, hero.y - 16, f.speed, 170, dt);
    else this.fly(f, f.home.x + Math.sin(f.t + f.seed) * 40, f.home.y + Math.sin(f.t * 1.7) * 14, 36, 90, dt);
    f.img.setFlipX(f.vx < 0).setFrame(Math.floor(f.t * (near ? 9 : 5)) % 2 ? 'tome1' : 'tome0');
  }

  // The Snuffer. One attack at a time: slam, sweep, ash rain; faster below half health.
  boss(f, hero, dt, time) {
    const r = f.room, left = (r.x + 4) * T, right = (r.x + r.w - 4) * T, ground = f.home.y, mad = f.hp < f.full / 2;
    const go = (state) => { f.state = state; f.t = 0; f.shot = 0; };
    f.img.setFrame(f.state === 'idle' || f.state === 'wake' ? 'boss0' : 'boss1');
    if (!this.fight) {
      f.y = ground + Math.sin(time / 600) * 3;
      if (Math.abs(hero.x - f.x) < 330 && !hero.dead) {
        this.fight = true;
        this.scene.setDoor('dark', false);
        this.scene.say('The Snuffer wakes', 2200);
        go('wake');
      }
      return;
    }
    const pace = mad ? 0.72 : 1, clampX = (x) => Math.max(left + 40, Math.min(right - 40, x));
    switch (f.state) {
      case 'wake': f.y = ground - Math.min(1, f.t) * 40; if (f.t > 1.2) go('idle'); break;
      case 'idle':
        f.x = clampX(f.x + Math.sign(hero.x - f.x) * f.speed * dt);
        f.y = approach(f.y, ground - 30 + Math.sin(time / 300) * 8, 160 * dt);
        if (f.t > 1.1 * pace) {
          const pick = ['rise', 'aim', 'rain'].filter((v) => v !== f.last);
          go(f.last = pick[Math.floor(Math.random() * pick.length)]);
        }
        break;
      case 'rise':                                        // hover over the player, then slam
        f.x = clampX(approach(f.x, hero.x, 330 * dt));
        f.y = approach(f.y, ground - 130, 420 * dt);
        if (f.t > 0.85 * pace) go('hang');
        break;
      case 'hang': f.jig = Math.sin(f.t * 80) * 2; if (f.t > 0.28) go('slam'); break;
      case 'slam':
        f.y += (500 + f.t * 2200) * dt;
        if (f.y >= ground) {
          f.y = ground;
          this.scene.cameras.main.shake(220, 0.009);
          for (const d of [-1, 1]) this.shoot(f.x + d * 34, ground, d * 210, 0, { wave: true, life: 2.4 });
          go('stun');
        }
        break;
      case 'stun': if (f.t > 1.0 * pace) go('idle'); break;   // the opening to hit back
      case 'aim':
        f.dir = Math.sign(hero.x - f.x) || 1;
        f.y = approach(f.y, ground - 4, 220 * dt);
        f.jig = Math.sin(f.t * 60) * 2;
        if (f.t > 0.6 * pace) go('sweep');
        break;
      case 'sweep':
        f.x += f.dir * (mad ? 460 : 390) * dt;
        if (f.x < left + 40 || f.x > right - 40 || f.t > 1.5) { f.x = clampX(f.x); go('stun'); }
        break;
      case 'rain':
        f.y = approach(f.y, ground - 90, 200 * dt);
        if (f.t > 0.4 + f.shot * 0.16 * pace) {
          f.shot++;
          this.shoot(hero.x + (Math.random() - 0.5) * 260, (r.y + 4) * T, 0, 60, { g: 260 });
        }
        if (f.shot > (mad ? 14 : 9)) go('idle');
        break;
    }
    f.img.setFlipX(hero.x < f.x);
    this.scene.bossBar(f.hp / f.full);
  }
}
