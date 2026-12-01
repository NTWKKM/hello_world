import { Player } from '../player.js';
import { FORMS, BIOMES } from '../forms.js';
import { T, TILE, fresh, step, touching } from './moves.js';
import { save } from './save.js';

const TICK = 1 / 120, CAST = 0.14, REST = 0.28, HURT = 1.1, HEAL_TIME = 0.75, HEAL_COST = 3, OIL = 9;
const BOLT_SPEED = 440, BOLT_LIFE = 0.75, BOLT_R = 9;
const NONE = { left: false, right: false, up: false, down: false, still: true, jump: false };

// The player's body in the main world. Looks come from Player; movement is moves.js, stepped at a
// fixed rate so jumps are the same height on every screen.
export class Hero extends Player {
  constructor(scene, x, y) {
    super(scene, x, y);
    this.phys.enable = false;
    this.s = fresh(x, y, save.can);
    const s = this.s;
    this.phys = { velocity: { get x() { return s.vx; }, get y() { return s.vy; } }, blocked: { get down() { return s.floor; } } };
    this.mode = this.dir = 'side';
    this.trail = scene.add.particles(0, 0, 'dot', { lifespan: 320, speed: { min: 5, max: 40 }, scale: { start: 1.6, end: 0 }, blendMode: 'ADD', emitting: false }).setDepth(9e4);
    this.bolts = [];
    this.acc = this.castT = this.rest = this.hurtT = this.healT = this.oil = 0;
    this.tap = {};
    this.hp = this.maxHp;
  }

  get maxHp() { return 5 + save.vessels.length; }

  teleport(x, y) {
    Object.assign(this.s, fresh(x, y, save.can), { face: this.s.face });
    this.body.setPosition(x, y);
    this.safe = { x, y };
  }

  setBiome(id, instant) {
    if (this.biome === id) return;
    this.biome = id;
    const f = FORMS[id], same = this.form && this.form.profile === f.profile;
    this.form = f;
    this.key = `${f.profile}/${f.set}`;
    this.light.setIntensity(BIOMES[id].hero);
    if (!same && !instant) {
      this.burst.particleTint = BIOMES[id].spark;
      this.burst.emitParticleAt(this.x, this.y - 24, 24);
      this.stretch = 0.4;
      this.scene.tweens.add({ targets: this, stretch: 1, duration: 380, ease: 'Back.Out' });
    }
    this.play('idle_side');
  }

  update(inp, dt) {
    const s = this.s, at = this.scene.at, busy = this.dead || this.frozen;
    // A press is kept until a tick consumes it, so fast displays never drop one.
    if (!busy) { this.tap.jump ||= inp.leapPressed; this.tap.dash ||= inp.dashPressed; }
    this.hurtT -= dt;
    this.rest -= dt;
    this.castT -= dt;
    this.heal(inp, dt, busy);
    if (inp.hitPressed && !busy && this.healT <= 0 && this.rest <= 0) this.fire();
    const ctl = busy ? NONE : { left: inp.left, right: inp.right, down: inp.down, jump: inp.leap, still: this.healT > 0 };
    for (this.acc = Math.min(this.acc + dt, 0.1); this.acc >= TICK; this.acc -= TICK) {
      step(s, { ...ctl, jumpPressed: !!this.tap.jump, dashPressed: !!this.tap.dash }, TICK, save.can, at);
      this.tap = {};
    }
    this.body.setPosition(s.x, s.y);
    this.effects();
    if (touching(s, TILE.spike, at) && !this.dead) this.prick();
    if (s.floor && s.on === TILE.solid && this.hurtT <= 0 && this.scene.firm(s.x, s.y)) this.safe = { x: s.x, y: s.y };
    this.updateBolts(dt);
    this.look();
  }

  // ---- fighting ---------------------------------------------------------
  fire() {
    const dir = this.s.sliding ? -this.s.wall : this.s.face;
    const x = this.s.x + dir * 14, y = this.s.y - 24;
    const color = BIOMES[this.biome].spark, scale = 1 + (save.might - 1) * 0.15;
    this.rest = REST;
    this.castT = CAST;
    this.castFace = dir;
    const img = this.scene.add.image(x, y, 'bolt').setBlendMode('ADD').setTint(color).setFlipX(dir < 0).setScale(scale).setDepth(1002);
    const halo = this.scene.add.image(x, y, 'glow').setBlendMode('ADD').setTint(color).setScale(0.32 * scale).setAlpha(0.55).setDepth(1001);
    this.bolts.push({ x, y, vx: dir * BOLT_SPEED, r: BOLT_R * scale, life: BOLT_LIFE, color, img, halo });
    this.trail.particleTint = color;
    this.trail.emitParticleAt(x, y, 6);
  }

  updateBolts(dt) {
    if (!this.bolts.length) return;
    const { at, foes } = this.scene;
    for (const b of this.bolts) {
      const dir = Math.sign(b.vx), dx = b.vx * dt;
      const steps = Math.max(1, Math.ceil(Math.abs(dx) / (T / 2)));
      let hit = false;
      for (let i = 0; i < steps && !hit; i++) {
        b.x += dx / steps;
        if (at(Math.floor((b.x + dir * 6) / T), Math.floor(b.y / T)) === TILE.solid || foes.hitBolt(b, this)) hit = true;
      }
      b.life -= dt;
      b.img.setPosition(b.x, b.y);
      b.halo.setPosition(b.x, b.y);
      if (Math.random() < 0.5) { this.trail.particleTint = b.color; this.trail.emitParticleAt(b.x - dir * 6, b.y, 1); }
      if (hit || b.life <= 0) {
        if (hit) { this.burst.particleTint = b.color; this.burst.emitParticleAt(b.x, b.y, 10); }
        b.img.destroy();
        b.halo.destroy();
        b.gone = true;
      }
    }
    this.bolts = this.bolts.filter((b) => !b.gone);
  }

  clearBolts() {
    for (const b of this.bolts) { b.img.destroy(); b.halo.destroy(); }
    this.bolts.length = 0;
  }

  // Called by foes when an energy bolt connects.
  landed(gain) {
    this.oil = Math.min(OIL, this.oil + gain);
    this.scene.hud();
  }

  heal(inp, dt, busy) {
    const can = !busy && inp.heal && this.s.floor && this.oil >= HEAL_COST && this.hp < this.maxHp && this.castT <= 0;
    if (!can) { this.healT = 0; return; }
    this.healT += dt;
    this.trail.particleTint = 0xffd27a;
    this.trail.emitParticleAt(this.x - 12 + Math.random() * 24, this.y - Math.random() * 40, 1);
    if (this.healT > HEAL_TIME) {
      this.healT = 0;
      this.oil -= HEAL_COST;
      this.hp++;
      this.burst.particleTint = 0xffd27a;
      this.burst.emitParticleAt(this.x, this.y - 24, 20);
      this.scene.hud();
    }
  }

  hurt(fromX, dmg = 1) {
    if (this.hurtT > 0 || this.dead) return;
    this.damage(dmg);
    if (!this.dead) Object.assign(this.s, { vx: (Math.sign(this.s.x - fromX) || 1) * 210, vy: -230, lock: 0.2, dash: 0, free: true });
  }

  prick() {
    this.hurtT = 0;
    this.damage(1);
    if (!this.dead) { this.teleport(this.safe.x, this.safe.y); this.scene.blink(0x05060a, 0.9); }
  }

  damage(n) {
    this.hp = Math.max(0, this.hp - n);
    this.hurtT = HURT;
    this.healT = this.castT = 0;
    this.scene.cameras.main.shake(140, 0.005);
    this.burst.particleTint = 0xff5a3c;
    this.burst.emitParticleAt(this.x, this.y - 24, 18);
    this.scene.hud();
    if (!this.hp) { this.dead = true; this.scene.fallen(); }
  }

  // ---- looks --------------------------------------------------------------
  effects() {
    const s = this.s;
    for (const e of s.events) {
      if (e === 'land') { if (s.hit > 260) { this.landing = 0.13; this.dust.emitParticleAt(s.x, s.y - 2, 8); } }
      else if (e === 'dash' || e === 'air') {
        this.trail.particleTint = BIOMES[this.biome].spark;
        this.trail.emitParticleAt(s.x, s.y - (e === 'air' ? 2 : 22), 14);
      } else this.dust.emitParticleAt(s.x, s.y - 2, 6);
    }
    s.events.length = 0;
    if (s.sliding && Math.random() < 0.3) this.dust.emitParticleAt(s.x + s.wall * 7, s.y - 24, 1);
  }

  look() {
    const s = this.s, dt = this.scene.game.loop.delta / 1000, moving = Math.abs(s.vx) > 20;
    this.flip = (this.castT > 0 ? this.castFace : s.sliding ? -s.wall : s.face) < 0;
    this.landing -= dt;
    this.step -= dt;
    if (s.floor && Math.abs(s.vx) > 120 && this.step < 0) { this.step = 0.14; this.dust.emitParticleAt(s.x, s.y - 1, 2); }
    if (s.dash > 0) this.play('run_reach_side');
    else if (!s.floor && s.coyote <= 0) this.play(s.vy < 40 && !s.sliding ? 'jump_side' : 'fall_side');
    else if ((this.landing > 0 && !moving) || this.healT > 0) this.play('land_side');
    else this.play(moving ? 'run_side' : 'idle_side');
    this.follow();
    const blink = this.hurtT > 0 && !this.dead && Math.floor(this.hurtT * 14) % 2;
    this.sprite.setAlpha(this.dead ? 0 : blink ? 0.35 : 1).setDepth(1000);
    this.blob.setDepth(999).setVisible(s.floor && !this.dead);
    if (s.dash > 0) { this.sprite.scaleX *= 1.12; this.sprite.scaleY *= 0.92; this.trail.emitParticleAt(s.x - s.face * 10, s.y - 10 - Math.random() * 26, 2); }
  }
}
