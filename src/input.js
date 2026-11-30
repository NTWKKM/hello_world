// Keyboard + on-screen pad merged into one state object.
export class Input {
  constructor(scene) {
    this.keys = scene.input.keyboard.addKeys('W,A,S,D,UP,LEFT,DOWN,RIGHT,SPACE,E');
    this.touch = {};
    this.prev = {};
    for (const b of document.querySelectorAll('#pad button')) {
      const set = (v) => (e) => { e.preventDefault(); this.touch[b.dataset.k] = v; b.classList.toggle('on', v); };
      b.addEventListener('pointerdown', set(true));
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, set(false));
    }
    window.addEventListener('blur', () => { this.touch = {}; });
  }

  read() {
    const k = this.keys, t = this.touch, d = (key) => key.isDown;
    const s = {
      left: d(k.A) || d(k.LEFT) || !!t.left, right: d(k.D) || d(k.RIGHT) || !!t.right,
      up: d(k.W) || d(k.UP) || !!t.up, down: d(k.S) || d(k.DOWN) || !!t.down,
      jump: d(k.SPACE) || d(k.W) || d(k.UP) || !!t.jump || !!t.up, act: d(k.E) || !!t.act,
    };
    s.jumpPressed = s.jump && !this.prev.jump;
    s.actPressed = s.act && !this.prev.act;
    this.prev = s;
    return s;
  }
}
