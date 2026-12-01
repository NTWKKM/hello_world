// Zone-aware enemies for the seamless World (both top-down and side-scrolling zones).
const KINDS = {
  soot:    { w: 22, h: 18, hp: 3, worth: 2, speed: 42 },
  tome:    { w: 24, h: 18, hp: 2, worth: 2, speed: 78, flies: true },
  sentry:  { w: 24, h: 46, hp: 5, worth: 4, speed: 38 },
  spitter: { w: 24, h: 24, hp: 3, worth: 3, speed: 0 },
};

const hits = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
const box = (f) => ({ x0: f.x - f.w / 2, x1: f.x + f.w / 2, y0: f.y - f.h, y1: f.y });

export class WorldFoes {
  constructor(scene, data) {
    this.scene = scene;
    const zoneMode = new Map(data.zones.map((z) => [z.id, z.mode]));
    this.list = (data.foes || []).map((f, i) => {
      const spec = KINDS[f.k];
      const mode = zoneMode.get(f.z) || 'side';
      const y0 = spec.flies && mode === 'side' ? f.y - 28 : f.y;
      const img = scene.add.image(f.x, y0, 'rprops', `${f.k}0`)
        .setOrigin(0.5, 1).setPipeline('Light2D').setDepth(mode === 'side' ? 12 : y0);
      const foe = { k: f.k, z: f.z, mode, ...spec, home: { x: f.x, y: y0 }, seed: i, img };
      this.revive(foe);
      return foe;
    });
    this.shots = [];
  }

  revive(f) {
    Object.assign(f, {
      hp: KINDS[f.k].hp, x: f.home.x, y: f.home.y, vx: 0, vy: 0,
      dir: f.seed % 2 ? 1 : -1, t: 0, cd: 1.2 + (f.seed % 3) * 0.4, flash: 0, dead: false, push: 0,
    });
  }

  reviveAll() {
    for (const f of this.list) this.revive(f);
    this.clearShots();
  }

  clearShots() {
    for (const s of this.shots) s.img.destroy();
    this.shots.length = 0;
  }

  isSolid(x, y) {
    return this.scene.solid.getTileAtWorldXY(x, y)?.index === 0;
  }

  hitBolt(bolt, player) {
    const area = { x0: bolt.x - bolt.r, x1: bolt.x + bolt.r, y0: bolt.y - bolt.r, y1: bolt.y + bolt.r };
    for (const f of this.list) {
      if (f.dead || !f.img.visible || !hits(area, box(f))) continue;
      f.hp -= 1;
      f.flash = 0.12;
      f.push = Math.sign(bolt.vx || f.x - player.x || 1) * 130;
      player.landed(1);
      player.burst.particleTint = 0xffe2a8;
      player.burst.emitParticleAt(f.x, f.y - f.h / 2, 8);
      if (f.hp <= 0) this.kill(f, player);
      return true;
    }
    for (const s of this.shots) {
      if (!s.gone && hits(area, { x0: s.x - 6, x1: s.x + 6, y0: s.y - 6, y1: s.y + 6 })) {
        s.gone = true;
        return true;
      }
    }
    return false;
  }

  kill(f, player) {
    f.dead = true;
    f.img.visible = false;
    player.burst.particleTint = 0xff9a4c;
    player.burst.emitParticleAt(f.x, f.y - f.h / 2, 24);
    this.scene.goals?.add(f.worth * 25);
    this.scene.goals?.hud();
  }

  shoot(x, y, vx, vy) {
    const img = this.scene.add.image(x, y, 'rprops', 'shot').setDepth(9e5);
    this.shots.push({ x, y, vx, vy, life: 3.2, img, gone: false });
  }

  update(dt, time, player) {
    const cx = this.scene.camPos.x, cy = this.scene.camPos.y;
    const ph = player.mode === 'side' ? 36 : 16;
    const hb = { x0: player.x - 7, x1: player.x + 7, y0: player.y - ph, y1: player.y - 2 };

    for (const f of this.list) {
      const nearCam = Math.abs(f.x - cx) < 420 && Math.abs(f.y - cy) < 320;
      const on = !f.dead && nearCam;
      f.img.visible = on;
      if (!on) continue;

      f.t += dt;
      f.flash -= dt;
      f.push *= Math.exp(-dt * 12);

      const dx = player.x - f.x, dy = (player.y - 16) - (f.y - f.h / 2);
      const dist = Math.hypot(dx, dy);

      if (f.k === 'soot' || f.k === 'sentry') {
        const aggro = f.k === 'sentry' && Math.abs(dy) < 44 && Math.abs(dx) < 160;
        if (aggro) f.dir = Math.sign(dx) || f.dir;
        const spd = f.speed * (aggro ? 1.8 : 1);
        const nx = f.x + (f.dir * spd + f.push) * dt;
        const wall = this.isSolid(nx + f.dir * (f.w / 2 + 2), f.y - 8);
        const drop = f.mode === 'side' && !this.isSolid(nx + f.dir * (f.w / 2 + 4), f.y + 4);
        const far = Math.abs(nx - f.home.x) > 110;
        if (wall || drop || far) { f.dir *= -1; } else { f.x = nx; }
        f.img.setFlipX(f.dir < 0);
        f.img.setFrame(`${f.k}${Math.floor(f.t * (aggro ? 7 : 4)) % 2}`);
      } else if (f.k === 'tome') {
        if (dist < 180) {
          const ang = Math.atan2(dy, dx);
          const nx = f.x + (Math.cos(ang) * f.speed + f.push) * dt;
          const ny = f.y + Math.sin(ang) * f.speed * 0.7 * dt;
          if (!this.isSolid(nx, ny - 8)) { f.x = nx; f.y = ny; }
          f.img.setFlipX(dx < 0);
        } else {
          f.x += (Math.sin(time / 900 + f.seed) * 28 + f.push) * dt;
          f.y = f.home.y + Math.sin(time / 420 + f.seed) * 10;
        }
        f.img.setFrame(`tome${Math.floor(f.t * 6) % 2}`);
      } else if (f.k === 'spitter') {
        f.cd -= dt;
        f.img.setFlipX(dx < 0);
        f.img.setFrame(`spitter${f.cd < 0.25 ? 1 : 0}`);
        if (f.cd <= 0 && dist < 240) {
          f.cd = 2.1;
          const ang = Math.atan2(dy, dx);
          this.shoot(f.x, f.y - 16, Math.cos(ang) * 165, Math.sin(ang) * 165);
        }
      }

      if (f.flash > 0) {
        f.img.resetPipeline();
        f.img.setTintFill(0xfff0d0);
      } else if (f.img.isTinted) {
        f.img.clearTint().setPipeline('Light2D');
      }
      f.img.setPosition(f.x, f.y + 1).setDepth(f.mode === 'side' ? 12 : f.y);

      const soft = { x0: f.x - f.w / 2 + 3, x1: f.x + f.w / 2 - 3, y0: f.y - f.h + 3, y1: f.y };
      if (hits(soft, hb)) player.hurt(f.x, f.y);
    }

    for (const s of this.shots) {
      if (s.gone) {
        s.img.destroy();
        continue;
      }
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.img.setPosition(s.x, s.y);
      s.img.angle += 300 * dt;
      if (hits({ x0: s.x - 5, x1: s.x + 5, y0: s.y - 5, y1: s.y + 5 }, hb)) {
        player.hurt(s.x, s.y);
        s.gone = true;
      }
      if (s.life <= 0 || this.isSolid(s.x, s.y)) s.gone = true;
      if (s.gone) s.img.destroy();
    }
    this.shots = this.shots.filter((s) => !s.gone);
  }
}
