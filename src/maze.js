import * as Phaser from 'phaser';

const SPEED = [108, 100, 92], HIT = 15, GRACE = 2.5, START = [0, 14, 105];

// Three lantern spirits walking the maze's cell graph. Positions are always on an edge of the
// graph, so they need no physics and can never get stuck on a corner.
export class Wisps {
  constructor(scene, maze, onHit) {
    Object.assign(this, { scene, maze, onHit });
    this.next = Array.from({ length: maze.cw * maze.ch }, () => []);
    for (const [a, b] of maze.edges) { this.next[a].push(b); this.next[b].push(a); }
    const tints = [0xff6e78, 0x6ee6ff, 0xbeff82];
    this.list = START.map((cell, i) => ({
      i, home: cell,
      img: scene.add.image(0, 0, 'props', `wisp${i}`).setOrigin(0.5, 1).setScale(1.5),
      halo: scene.add.image(0, 0, 'glow').setBlendMode('ADD').setTint(tints[i]).setAlpha(0.4).setScale(0.7),
      light: scene.lights.addLight(0, 0, 110, tints[i], 0.8),
    }));
    this.reset();
  }

  pos(cell) { const m = this.maze; return [m.x + (cell % m.cw) * m.pitch, m.y + Math.floor(cell / m.cw) * m.pitch]; }

  cellAt(x, y) {
    const m = this.maze, c = (v, n) => Phaser.Math.Clamp(Math.round(v / m.pitch), 0, n - 1);
    return c(y - m.y, m.ch) * m.cw + c(x - m.x, m.cw);
  }

  reset() {
    this.grace = GRACE;
    for (const w of this.list) { w.from = w.to = w.home; w.t = 0; w.prev = -1; }
  }

  // First step of the shortest path (breadth-first search over at most 120 cells).
  step(from, goal) {
    if (from === goal) return goal;
    const seen = new Set([goal]), queue = [goal];
    for (let h = 0; h < queue.length; h++) {
      for (const n of this.next[queue[h]]) {
        if (n === from) return queue[h];
        if (!seen.has(n)) { seen.add(n); queue.push(n); }
      }
    }
    return this.next[from][0];
  }

  choose(w, p) {
    const here = this.cellAt(p.x, p.y), m = this.maze;
    if (w.i === 0) return this.step(w.to, here);                    // chaser
    if (w.i === 1) {                                                // cuts off: aims ahead of the player
      const v = p.phys.velocity;
      const ahead = this.cellAt(p.x + Math.sign(v.x) * m.pitch * 2, p.y + Math.sign(v.y) * m.pitch * 2);
      return this.step(w.to, ahead === w.to ? here : ahead);
    }
    const opts = this.next[w.to].filter((n) => n !== w.prev);       // wanderer: never doubles back unless stuck
    return opts.length ? Phaser.Utils.Array.GetRandom(opts) : w.prev;
  }

  update(dt, time, p, active) {
    for (const w of this.list) { w.img.visible = w.halo.visible = w.light.visible = active; }
    if (!active) return;
    this.grace -= dt;
    for (const w of this.list) {
      if (this.grace <= 0) {
        w.t += (SPEED[w.i] * dt) / this.maze.pitch;
        if (w.from === w.to || w.t >= 1) {
          const over = w.from === w.to ? 0 : w.t - 1, from = w.from;
          const to = this.choose(w, p);
          w.prev = from;
          w.from = w.to;
          w.to = to;
          w.t = w.from === w.to ? 0 : over;
        }
      }
      const [ax, ay] = this.pos(w.from), [bx, by] = this.pos(w.to);
      w.x = ax + (bx - ax) * w.t;
      w.y = ay + (by - ay) * w.t;
      const bob = Math.sin(time / 180 + w.i * 2) * 3;
      w.img.setPosition(w.x, w.y + 10 + bob).setDepth(w.y + 10).setAlpha(this.grace > 0 ? 0.5 : 1)
        .setFrame(`wisp${w.i}${(time + w.i * 700) % 2600 < 130 ? 'b' : ''}`);
      w.halo.setPosition(w.x, w.y - 14 + bob).setDepth(w.y + 11);
      w.light.setPosition(w.x, w.y - 14);
      if (this.grace <= 0 && Math.hypot(w.x - p.x, w.y - (p.y - 4)) < HIT) { this.onHit(w); return; }
    }
  }
}
