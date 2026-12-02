import { Wisps } from './maze.js';

const POINTS = { dot: 10, coin: 20, chip: 20, seed: 20, cart: 100, ember: 25 };
const NAMES = {
  maze: 'Wisp Motes', side: 'Tallow Coins', neon: 'Stormglass', fantasy: 'Pale Seeds', garden: 'Pale Seeds', handheld: 'Tablets',
  wick: 'Embers', roots: 'Embers', archive: 'Embers', keep: 'Embers', ash: 'Embers',
};
const LIVES = 3, REACH = { dot: 16, coin: 22, chip: 22, seed: 22, cart: 20, ember: 22 };
const groupOf = (zone) => (zone === 'retro' || zone === 'pocket' ? 'handheld' : zone);
const store = {
  get: (k) => { try { return +localStorage.getItem(`hello_world.${k}`) || 0; } catch { return 0; } },
  set: (k, v) => { try { localStorage.setItem(`hello_world.${k}`, v); } catch { /* private mode */ } },
};

// Collectibles, score, lives and the maze round.
export class Goals {
  constructor(scene, world) {
    this.scene = scene;
    this.score = 0;
    this.lives = LIVES;
    this.best = store.get('best');
    this.items = world.pickups.map((p, i) => ({
      ...p, seed: i, g: groupOf(p.z),
      img: scene.add.image(p.x, p.y, p.k === 'ember' ? 'rprops' : 'props', p.k)
        .setDepth(p.k === 'dot' || p.k === 'cart' || (p.z === 'garden') ? p.y : 6)
        .setTint(p.k === 'dot' ? 0xffb454 : 0xffffff),
    }));
    this.wisps = new Wisps(scene, world.maze, () => this.caught());
  }

  left(g) { return this.items.filter((p) => p.g === g && !p.got).length; }
  total(g) { return this.items.filter((p) => p.g === g).length; }

  enter(zone) {
    this.g = groupOf(zone);
    if (zone === 'maze') this.wisps.reset();
    this.hud();
  }

  hud() {
    const n = this.total(this.g), lines = [];
    if (n) lines.push(`${NAMES[this.g]} ${n - this.left(this.g)}/${n}`);
    if (this.g === 'maze') lines.push('Lives ' + '♥'.repeat(this.lives));
    lines.push(`Score ${this.score}`, `Best ${this.best}`);
    document.getElementById('score').innerText = lines.join('\n');
  }

  add(points) {
    this.score += points;
    if (this.score > this.best) store.set('best', this.best = this.score);
  }

  say(text) { this.scene.say(text, 2600); }

  refill(g) { for (const p of this.items) if (p.g === g) p.got = false; }

  hitWisp(bolt, player) {
    if (this.g !== 'maze') return false;
    for (const w of this.wisps.list) {
      if (Math.hypot(w.x - bolt.x, w.y - bolt.y) < 18) {
        w.from = w.to = w.home;
        w.t = 0;
        w.prev = -1;
        player.landed(1);
        player.burst.particleTint = 0x8fa0ff;
        player.burst.emitParticleAt(bolt.x, bolt.y, 18);
        this.add(50);
        this.hud();
        return true;
      }
    }
    return false;
  }

  caught() {
    const s = this.scene;
    this.lives--;
    s.cameras.main.shake(180, 0.006);
    if (this.lives <= 0) {
      this.say('The wisps got you. New round!');
      this.lives = LIVES;
      this.score = 0;
      this.refill('maze');
    }
    s.respawn(s.mazeGate);
    this.wisps.reset();
    this.hud();
  }

  update(dt, time, p, zone) {
    const inMaze = zone.id === 'maze', side = p.mode === 'side', cy = side ? p.y - 22 : p.y - 6;
    let changed = false;
    for (const it of this.items) {
      const show = it.g === this.g;
      it.img.visible = show && !it.got;
      if (!show || it.got) continue;
      if (it.k !== 'dot') it.img.y = it.y + Math.sin(time / 260 + it.seed) * 2;
      const r = REACH[it.k];
      if (Math.abs(it.x - p.x) < r && Math.abs(it.y - cy) < (side ? r + 12 : r)) {
        it.got = changed = true;
        it.img.visible = false;
        this.add(POINTS[it.k]);
        p.burst.particleTint = zone.look.spark;
        p.burst.emitParticleAt(it.x, it.y, it.k === 'dot' ? 2 : 8);
      }
    }
    if (changed) {
      if (!this.left(this.g)) {
        this.add(500);
        this.say(`All ${NAMES[this.g].toLowerCase()} collected! +500`);
        if (inMaze) { this.refill('maze'); this.lives = LIVES; this.scene.respawn(this.scene.mazeGate); this.wisps.reset(); }
      }
      this.hud();
    }
    this.wisps.update(dt, time, p, inMaze);
  }
}
