import { FORMS } from '../forms.js';
import { cleanChat, readPeer } from './clean.js';
import { STALE } from './limits.js';

const TINT = 0x8fd0ff, ALPHA = 0.6, SNAP = 160, BUBBLE = 6000;
const FONT = { fontFamily: 'ui-monospace, Menlo, monospace', fontSize: '8px', color: '#dff2ff', stroke: '#07080f', strokeThickness: 2, resolution: 4, align: 'center' };

// The other visitors of one room, drawn in one scene.
export class Ghosts {
  constructor(scene) {
    this.scene = scene;
    this.side = !!scene.hero;
    this.all = new Map();
  }

  peer(id, raw) {
    const v = readPeer(raw);
    if (!v) { this.gone(id); return; }
    let g = this.all.get(id);
    if (!g) {
      const s = this.scene;
      g = {
        x: v.x, y: v.y, alpha: 0,
        img: s.add.sprite(v.x, v.y, 'hd/chibi').setOrigin(0.5, 1).setTint(TINT),
        tag: s.add.text(v.x, v.y, '', FONT).setOrigin(0.5, 1),
        bubble: s.add.text(v.x, v.y, '', { ...FONT, color: '#fff6dc', wordWrap: { width: 130, useAdvancedWrap: true } }).setOrigin(0.5, 1).setVisible(false),
      };
      this.all.set(id, g);
    }
    g.v = v;
    g.seen = performance.now();
    if (g.tag.text !== v.n) g.tag.setText(v.n);
    const f = FORMS[v.f], key = `${f.profile}/${f.set}/${v.a}`;
    if (this.scene.anims.exists(key) && g.img.anims.currentAnim?.key !== key) g.img.play(key);
    g.img.setScale(f.scale).setFlipX(v.l);
  }

  // Returns what was said, cleaned, or null when the speaker is not in view.
  chat(id, m) {
    const g = this.all.get(id), text = cleanChat(m?.m);
    if (!g || !text) return null;
    g.bubble.setText(text);
    g.until = performance.now() + BUBBLE;
    return { n: g.v.n, m: text };
  }

  gone(id) {
    const g = this.all.get(id);
    if (!g) return;
    for (const o of [g.img, g.tag, g.bubble]) o.destroy();
    this.all.delete(id);
  }

  clear() { for (const id of [...this.all.keys()]) this.gone(id); }

  update(dt) {
    const now = performance.now(), k = 1 - Math.exp(-dt * 10);
    for (const [id, g] of this.all) {
      if (now - g.seen > STALE) { this.gone(id); continue; }
      const { x, y } = g.v, jump = Math.hypot(x - g.x, y - g.y) > SNAP;
      g.x = jump ? x : g.x + (x - g.x) * k;
      g.y = jump ? y : g.y + (y - g.y) * k;
      g.alpha += (ALPHA - g.alpha) * k;
      const depth = this.side ? 990 : g.y - 0.1, top = g.y - g.img.displayHeight + 4;
      g.img.setPosition(g.x, g.y + 2).setAlpha(g.alpha).setDepth(depth);
      g.tag.setPosition(g.x, top).setDepth(8e5);
      g.bubble.setPosition(g.x, top - 13).setDepth(8e5).setVisible(now < (g.until || 0));
    }
  }
}
