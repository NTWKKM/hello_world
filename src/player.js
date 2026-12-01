import { FORMS, ZONES } from './forms.js';

const WALK = 150, RUN = 190, ACCEL = 1500, GRAVITY = 1150, JUMP = -445, AIR_JUMP = -400, COYOTE = 0.1, BUFFER = 0.12;
const DASH_SPEED = 430, DASH_TIME = 0.15, DASH_CD = 0.45;
const BOLT_SPEED = 440, BOLT_LIFE = 0.72, BOLT_R = 10, REST = 0.24;
const MAX_HP = 5, MAX_OIL = 9, HEAL_COST = 3, HEAL_TIME = 0.65, HURT_TIME = 1.05;
const BODY = { top: [16, 10], side: [14, 40] };

// The physics body is an invisible zone whose position is the feet. The visible sprite only
// follows it, so swapping to a form of another size can never push the player into a wall.
export class Player {
  constructor(scene, x, y) {
    this.scene = scene;
    this.body = scene.add.zone(x, y, 2, 2);
    scene.physics.add.existing(this.body);
    this.phys = this.body.body;
    this.phys.setMaxVelocityY(620);
    this.blob = scene.add.image(x, y, 'shadow').setScale(0.6, 0.24);
    this.cast = scene.add.sprite(x, y, 'hd/chibi').setOrigin(0.5, 0).setTintFill(0x05060f).setAlpha(0.28);
    this.mirror = scene.add.sprite(x, y, 'hd/chibi').setOrigin(0.5, 0).setAlpha(0).setFlipY(true);
    this.sprite = scene.add.sprite(x, y, 'hd/chibi').setOrigin(0.5, 1).setPipeline('Light2D');
    this.light = scene.lights.addLight(x, y, 150, 0xfff0d8, 0.35);
    this.burst = scene.add.particles(0, 0, 'dot', {
      speed: { min: 40, max: 190 }, lifespan: { min: 250, max: 700 }, scale: { start: 1.5, end: 0 },
      gravityY: -60, blendMode: 'ADD', emitting: false,
    }).setDepth(1e6);
    this.trail = scene.add.particles(0, 0, 'dot', {
      lifespan: 300, speed: { min: 5, max: 35 }, scale: { start: 1.5, end: 0 }, blendMode: 'ADD', emitting: false,
    }).setDepth(9e5);
    this.dust = scene.add.particles(0, 0, 'dot', {
      speedX: { min: -25, max: 25 }, speedY: { min: -30, max: -5 }, lifespan: 380,
      scale: { start: 1, end: 0 }, alpha: { start: 0.5, end: 0 }, tint: 0xd8ccb8, emitting: false,
    });
    this.dir = 'front';
    this.flip = false;
    this.coyote = this.buffer = this.landing = this.step = 0;
    this.airJumps = 1;
    this.stretch = 1;
    this.bolts = [];
    this.rest = this.dashT = this.dashCd = this.hurtT = this.healT = 0;
    this.dashVx = this.dashVy = 0;
    this.hp = MAX_HP;
    this.oil = 0;
    this.maxOil = MAX_OIL;
  }

  get maxHp() { return MAX_HP; }
  get x() { return this.body.x; }
  get y() { return this.body.y; }

  teleport(x, y) { this.phys.reset(x, y); }

  setMode(mode) {
    if (this.mode === mode) return;
    this.mode = mode;
    this.safe = null;
    this.dashT = 0;
    const [w, h] = BODY[mode];
    this.phys.setSize(w, h, false).setOffset(1 - w / 2, 1 - h);
    this.phys.setGravityY(mode === 'side' ? GRAVITY : 0);
    this.phys.setVelocity(this.phys.velocity.x, 0);
    this.airJumps = 1;
    if (mode === 'side' && this.dir !== 'side') this.dir = 'side';
  }

  // Real-time form change: the old body flares out as light while the new one springs in.
  morph(zoneId, instant) {
    const f = FORMS[zoneId], s = this.scene;
    const old = this.form;
    this.form = f;
    this.key = `${f.profile}/${f.set}`;
    if (old && !instant) {
      const color = ZONES[zoneId].spark;
      const ghost = s.add.sprite(this.sprite.x, this.sprite.y, this.sprite.texture.key, this.sprite.frame.name)
        .setOrigin(0.5, 1).setFlipX(this.sprite.flipX).setScale(this.sprite.scaleX, this.sprite.scaleY)
        .setTintFill(color).setBlendMode('ADD').setDepth(1e6);
      s.tweens.add({ targets: ghost, alpha: 0, scaleX: ghost.scaleX * 1.5, scaleY: ghost.scaleY * 1.25, duration: 420, ease: 'Cubic.Out', onComplete: () => ghost.destroy() });
      this.burst.particleTint = color;
      this.burst.emitParticleAt(this.x, this.y - 28, 46);
      this.stretch = 0.25;
      s.tweens.add({ targets: this, stretch: 1, duration: 480, ease: 'Back.Out' });
      this.light.setColor(color).setIntensity(1.6);
      s.tweens.add({ targets: this.light, intensity: ZONES[zoneId].hero, duration: 700, onComplete: () => this.light.setColor(0xfff0d8) });
    }
    if (instant) this.light.setIntensity(ZONES[zoneId].hero);
    this.play(this.mode === 'side' ? 'idle_side' : `idle_${this.dir}`);
  }

  play(clip) {
    const key = `${this.key}/${clip}`;
    if (this.sprite.anims.currentAnim?.key !== key) this.sprite.play(key);
  }

  update(inp, dt) {
    const v = this.phys.velocity;
    this.rest -= dt;
    this.dashCd -= dt;
    this.hurtT -= dt;

    // Heal channel (hold L / Q / Heal button when standing still with >= 3 oil)
    const canHeal = inp.heal && this.oil >= HEAL_COST && this.hp < this.maxHp && this.dashT <= 0
      && (this.mode === 'top' || this.phys.blocked.down);
    if (canHeal) {
      this.healT += dt;
      this.trail.particleTint = 0xffd27a;
      this.trail.emitParticleAt(this.x - 10 + Math.random() * 20, this.y - Math.random() * 34, 1);
      if (this.healT >= HEAL_TIME) {
        this.healT = 0;
        this.oil -= HEAL_COST;
        this.hp = Math.min(this.maxHp, this.hp + 1);
        this.burst.particleTint = 0xffd27a;
        this.burst.emitParticleAt(this.x, this.y - 22, 20);
        this.scene.updateCombatHud?.();
      }
    } else {
      this.healT = 0;
    }

    // Fire energy bolt (J / X / Shoot button)
    if (inp.hitPressed && this.rest <= 0 && this.healT <= 0) this.fireBolt();

    // Dash burst (K / C / Shift / Dash button)
    if (inp.dashPressed && this.dashCd <= 0 && this.dashT <= 0) this.startDash(inp);

    if (this.dashT > 0) {
      this.dashT -= dt;
      this.phys.setGravityY(0);
      this.phys.setVelocity(this.dashVx, this.dashVy);
      const spark = this.scene.zone?.look.spark ?? 0xffffff;
      this.trail.particleTint = spark;
      this.trail.emitParticleAt(this.x, this.y - 16, 2);
      // Silksong-style afterimage ghost every ~45ms during dash
      this.echoT = (this.echoT || 0) - dt;
      if (this.echoT <= 0) {
        this.echoT = 0.045;
        const g = this.scene.add.sprite(this.sprite.x, this.sprite.y, this.sprite.texture.key, this.sprite.frame.name)
          .setOrigin(0.5, 1).setFlipX(this.sprite.flipX).setScale(this.sprite.scaleX, this.sprite.scaleY)
          .setTintFill(spark).setAlpha(0.55).setBlendMode('ADD').setDepth(this.sprite.depth - 0.1);
        this.scene.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
      }
      if (this.dashT <= 0 && this.mode === 'side') this.phys.setGravityY(GRAVITY);
    } else if (this.healT > 0) {
      this.phys.setVelocity(0, this.mode === 'side' ? v.y : 0);
      this.play(this.mode === 'side' ? 'land_side' : `idle_${this.dir}`);
    } else {
      if (this.mode === 'top') this.walk(inp, v); else this.run(inp, v, dt);
    }

    if (this.mode === 'side') {
      // Pits: remember the last firm footing and return there after a fall.
      const gy = this.scene.groundY;
      if (this.phys.blocked.down && this.scene.firm(this.x, this.y)) this.safe = { x: this.x, y: this.y - 4 };
      const lost = this.safe && Math.abs(this.safe.x - this.x) < 400 ? this.safe : { x: this.x, y: gy - 60 };
      if (this.y > gy + 110 || (this.y > gy + 6 && this.scene.firm(this.x, gy))) this.scene.respawn(lost);
    }
    this.updateBolts(dt);
    this.follow();
    const blink = this.hurtT > 0 && Math.floor(this.hurtT * 14) % 2;
    this.sprite.setAlpha(blink ? 0.35 : 1);
    if (this.dashT > 0) { this.sprite.scaleX *= 1.14; this.sprite.scaleY *= 0.9; }
  }

  startDash(inp) {
    let dx = inp.right - inp.left, dy = this.mode === 'top' ? inp.down - inp.up : 0;
    if (!dx && !dy) {
      if (this.mode === 'top' && this.dir === 'front') dy = 1;
      else if (this.mode === 'top' && this.dir === 'back') dy = -1;
      else dx = this.flip ? -1 : 1;
    }
    if (dx && dy) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; }
    this.dashVx = dx * DASH_SPEED;
    this.dashVy = dy * DASH_SPEED;
    this.dashT = DASH_TIME;
    this.dashCd = DASH_CD;
    if (dx) this.flip = dx < 0;
    const spark = this.scene.zone?.look.spark ?? 0xffffff;
    this.burst.particleTint = spark;
    this.burst.emitParticleAt(this.x, this.y - 18, 12);
  }

  fireBolt() {
    const side = this.mode === 'side';
    let dx = 0, dy = 0;
    if (side || this.dir === 'side') dx = this.flip ? -1 : 1;
    else dy = this.dir === 'back' ? -1 : 1;
    const x = this.x + dx * 14, y = (side ? this.y - 24 : this.y - 14) + dy * 10;
    const color = this.scene.zone?.look.spark ?? 0xffd58a;
    this.rest = REST;
    const angle = Math.atan2(dy, dx);
    const img = this.scene.add.image(x, y, 'bolt').setBlendMode('ADD').setTint(color).setRotation(angle).setDepth(9.2e5);
    const halo = this.scene.add.image(x, y, 'glow').setBlendMode('ADD').setTint(color).setScale(0.32).setAlpha(0.55).setDepth(9.1e5);
    this.bolts.push({ x, y, vx: dx * BOLT_SPEED, vy: dy * BOLT_SPEED, r: BOLT_R, life: BOLT_LIFE, color, img, halo });
    this.trail.particleTint = color;
    this.trail.emitParticleAt(x, y, 6);
  }

  updateBolts(dt) {
    if (!this.bolts.length) return;
    const { solid, foes, goals } = this.scene;
    for (const b of this.bolts) {
      const steps = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / 8));
      let hit = false;
      for (let i = 0; i < steps && !hit; i++) {
        b.x += (b.vx * dt) / steps;
        b.y += (b.vy * dt) / steps;
        if (solid?.getTileAtWorldXY(b.x, b.y)?.index === 0) hit = true;
        else if (foes?.hitBolt(b, this)) hit = true;
        else if (goals?.hitWisp?.(b, this)) hit = true;
      }
      b.life -= dt;
      b.img.setPosition(b.x, b.y);
      b.halo.setPosition(b.x, b.y);
      if (Math.random() < 0.45) { this.trail.particleTint = b.color; this.trail.emitParticleAt(b.x, b.y, 1); }
      if (hit || b.life <= 0) {
        if (hit) { this.burst.particleTint = b.color; this.burst.emitParticleAt(b.x, b.y, 10); }
        b.img.destroy();
        b.halo.destroy();
        b.gone = true;
      }
    }
    this.bolts = this.bolts.filter((b) => !b.gone);
  }

  landed(gain = 1) {
    this.oil = Math.min(this.maxOil, this.oil + gain);
    this.scene.updateCombatHud?.();
  }

  hurt(fromX, fromY, dmg = 1) {
    if (this.hurtT > 0 || this.dashT > 0) return;
    this.hp = Math.max(0, this.hp - dmg);
    this.hurtT = HURT_TIME;
    this.healT = 0;
    this.scene.cameras.main.shake(140, 0.005);
    this.burst.particleTint = 0xff5a3c;
    this.burst.emitParticleAt(this.x, this.y - 20, 18);
    if (this.mode === 'side') {
      this.phys.setVelocity((Math.sign(this.x - fromX) || 1) * 190, -210);
    } else {
      const ang = Math.atan2(this.y - fromY, this.x - fromX);
      this.phys.setVelocity(Math.cos(ang) * 190, Math.sin(ang) * 190);
    }
    this.scene.updateCombatHud?.();
    if (this.hp <= 0) this.scene.fallen?.();
  }

  walk(inp, v) {
    let dx = inp.right - inp.left, dy = inp.down - inp.up;
    if (dx && dy) { dx *= Math.SQRT1_2; dy *= Math.SQRT1_2; }
    this.phys.setVelocity(dx * WALK, dy * WALK);
    if (dx) { this.dir = 'side'; this.flip = dx < 0; } else if (dy) this.dir = dy < 0 ? 'back' : 'front';
    this.play(`${dx || dy ? 'walk' : 'idle'}_${this.dir}`);
  }

  run(inp, v, dt) {
    const want = (inp.right - inp.left) * RUN, floor = this.phys.blocked.down;
    const wall = !floor && (this.phys.blocked.left ? -1 : this.phys.blocked.right ? 1 : 0);
    const sliding = wall !== 0 && v.y > 0 && ((wall < 0 && inp.left) || (wall > 0 && inp.right));
    if (sliding && v.y > 95) this.phys.setVelocityY(95);
    if (sliding && Math.random() < 0.35) this.dust.emitParticleAt(this.x + wall * 7, this.y - 22, 1);

    const dv = want - v.x, lim = ACCEL * dt * (floor ? 1 : 0.72);
    this.phys.setVelocityX(Math.abs(dv) <= lim ? want : v.x + Math.sign(dv) * lim);
    if (want) this.flip = want < 0;
    if (floor && !this.wasFloor && this.fallSpeed > 240) { this.landing = 0.13; this.dust.emitParticleAt(this.x, this.y - 2, 8); }
    if (floor) this.airJumps = 1;
    this.coyote = floor ? COYOTE : this.coyote - dt;
    this.buffer = inp.jumpPressed ? BUFFER : this.buffer - dt;
    if (this.buffer > 0 && this.coyote > 0) {
      this.phys.setVelocityY(JUMP);
      this.buffer = this.coyote = this.landing = 0;
      this.dust.emitParticleAt(this.x, this.y - 2, 6);
    } else if (this.buffer > 0 && wall !== 0) {
      // Hollow Knight / Silksong wall-jump kick-off!
      this.phys.setVelocity(-wall * 230, JUMP * 0.94);
      this.flip = wall > 0;
      this.airJumps = 1;
      this.buffer = this.landing = 0;
      this.dust.emitParticleAt(this.x + wall * 7, this.y - 18, 9);
    } else if (this.buffer > 0 && this.airJumps > 0) {
      this.phys.setVelocityY(AIR_JUMP);
      this.airJumps--;
      this.buffer = this.landing = 0;
      this.burst.particleTint = this.scene.zone?.look.spark ?? 0xffffff;
      this.burst.emitParticleAt(this.x, this.y - 2, 10);
    } else if (!inp.jump && v.y < -170) this.phys.setVelocityY(-170);   // short hop on early release
    this.landing -= dt;
    this.step -= dt;
    if (floor && Math.abs(v.x) > 120 && this.step < 0) { this.step = 0.14; this.dust.emitParticleAt(this.x, this.y - 1, 2); }
    this.wasFloor = floor;
    this.fallSpeed = v.y;
    if (!floor && this.coyote <= 0) this.play(v.y < 40 ? 'jump_side' : 'fall_side');
    else if (this.landing > 0 && !want) this.play('land_side');
    else this.play(Math.abs(v.x) > 20 ? 'run_side' : 'idle_side');
  }

  follow() {
    const { x, y } = this.body, f = this.form, top = this.mode === 'top';
    const s = this.sprite, k = f.scale;
    s.setPosition(x, y + 2).setFlipX((top ? this.dir === 'side' : true) && this.flip).setDepth(y);
    s.setScale(k * (2 - this.stretch), k * this.stretch);
    this.blob.setPosition(x, y).setDepth(y - 0.5).setVisible(top || this.phys.blocked.down);
    const { texture, frame } = s;
    this.cast.setVisible(top).setTexture(texture.key, frame.name).setFlipX(s.flipX).setFlipY(true)
      .setPosition(x + 5, y - 2).setScale(k, k * 0.42).setAngle(-14).setDepth(y - 0.6);
    const wet = this.scene.zone?.look.wet;
    this.mirror.setVisible(!!wet);
    if (wet) {
      const ground = this.scene.groundY;
      this.mirror.setTexture(texture.key, frame.name).setFlipX(s.flipX).setScale(k, k * 0.8)
        .setPosition(x, ground + (ground - y) * 0.8 + 1).setAlpha(0.3).setDepth(1);
    }
    this.light.setPosition(x + (this.flip ? 14 : -14), y - 46);
  }
}
