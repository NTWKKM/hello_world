import { Player } from '../player.js';
import { FORMS, BIOMES } from '../forms.js';
import { TILE, fresh, step, touching } from './moves.js';
import { save } from './save.js';

const TICK = 1 / 120, SWING = 0.16, REST = 0.3, HURT = 1.1, HEAL_TIME = 0.75, HEAL_COST = 3, OIL = 9;
const NONE = { left: false, right: false, up: false, down: false, still: true, jump: false };

// The player's body in the main world. Looks come from Player; movement is moves.js, stepped at a
// fixed rate so jumps are the same height on every screen.
export class Hero extends Player {
  constructor(scene, x, y) {
    super(scene, x, y);
    this.phys.enable = false;
    this.s = fresh(x, y);
    const s = this.s;
    this.phys = { velocity: { get x() { return s.vx; }, get y() { return s.vy; } }, blocked: { get down() { return s.floor; } } };
    this.mode = this.dir = 'side';
    this.pole = scene.add.image(0, 0, 'rprops', 'pole').setOrigin(0.22, 0.5).setVisible(false);
    this.slash = scene.add.image(0, 0, 'slash').setBlendMode('ADD').setVisible(false);
    this.trail = scene.add.particles(0, 0, 'dot', { lifespan: 320, speed: { min: 5, max: 40 }, scale: { start: 1.6, end: 0 }, blendMode: 'ADD', emitting: false }).setDepth(9e4);
    this.acc = this.swing = this.rest = this.hurtT = this.healT = this.oil = 0;
    this.tap = {};
    this.hp = this.maxHp;
  }

  get maxHp() { return 5 + save.vessels.length; }

  teleport(x, y) {
    Object.assign(this.s, fresh(x, y), { face: this.s.face });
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
    this.heal(inp, dt, busy);
    if (inp.hitPressed && !busy && this.healT <= 0 && this.rest <= 0) this.strike(inp);
    const ctl = busy ? NONE : { left: inp.left, right: inp.right, down: inp.down, jump: inp.leap, still: this.healT > 0 };
    for (this.acc = Math.min(this.acc + dt, 0.1); this.acc >= TICK; this.acc -= TICK) {
      step(s, { ...ctl, jumpPressed: !!this.tap.jump, dashPressed: !!this.tap.dash }, TICK, save.can, at);
      this.tap = {};
    }
    this.body.setPosition(s.x, s.y);
    this.effects();
    if (touching(s, TILE.spike, at) && !this.dead) this.prick();
    if (s.floor && s.on === TILE.solid && this.hurtT <= 0 && this.scene.firm(s.x, s.y)) this.safe = { x: s.x, y: s.y };
    if (this.swing > 0) { this.swing -= dt; this.scene.foes.strike(this.hitbox(), this); }
    this.look();
  }

  // ---- fighting ---------------------------------------------------------
  strike(inp) {
    this.swing = SWING;
    this.rest = REST;
    this.aim = inp.up ? 'up' : inp.down && !this.s.floor ? 'down' : 'side';
    this.aimFace = this.s.sliding ? -this.s.wall : this.s.face;
    this.struck = new Set();
  }

  hitbox() {
    const { x, y } = this.s;
    if (this.aim === 'up') return { x0: x - 24, x1: x + 24, y0: y - 86, y1: y - 34 };
    if (this.aim === 'down') return { x0: x - 24, x1: x + 24, y0: y - 16, y1: y + 30 };
    return { x0: this.aimFace > 0 ? x - 6 : x - 54, x1: this.aimFace > 0 ? x + 54 : x + 6, y0: y - 50, y1: y };
  }

  // Called by foes when the pole connects.
  landed(gain) {
    this.oil = Math.min(OIL, this.oil + gain);
    if (this.aim === 'down') Object.assign(this.s, { vy: -370, free: true, airJumps: 1, dashes: 1 });
    else if (this.aim === 'side' && this.s.dash <= 0) Object.assign(this.s, { vx: -this.aimFace * 110, lock: 0.06 });
    this.scene.hud();
  }

  heal(inp, dt, busy) {
    const can = !busy && inp.heal && this.s.floor && this.oil >= HEAL_COST && this.hp < this.maxHp && this.swing <= 0;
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
    this.healT = this.swing = 0;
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
    this.flip = (this.swing > 0 ? this.aimFace : s.sliding ? -s.wall : s.face) < 0;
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
    this.drawPole();
  }

  drawPole() {
    const on = this.swing > 0 && !this.dead, s = this.s;
    this.pole.setVisible(on);
    this.slash.setVisible(on);
    if (!on) return;
    const t = 1 - this.swing / SWING, f = this.aimFace;
    const mid = this.aim === 'up' ? -90 : this.aim === 'down' ? 90 : 0;         // degrees, facing right
    const deg = mid - 75 + 150 * Math.min(1, t * 1.6), ox = s.x + f * 4, oy = s.y - 24;
    this.pole.setPosition(ox, oy).setAngle(f > 0 ? deg : 180 - deg).setDepth(1001);
    const reach = { up: [0, -26], down: [0, 22], side: [f * 22, -2] }[this.aim];
    this.slash.setPosition(ox + reach[0], oy + reach[1]).setAngle(f > 0 ? mid : 180 - mid)
      .setFlipY(f < 0).setScale(0.75 + t * 0.2, 0.9).setAlpha(0.85 * (1 - t)).setTint(BIOMES[this.biome].spark).setDepth(1002);
  }
}
