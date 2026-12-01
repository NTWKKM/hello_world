// Keyboard + on-screen pad merged into one state object.
const sharedTouch = {};
let padBound = false;

function bindPad() {
  if (padBound) return;
  padBound = true;
  for (const b of document.querySelectorAll('#pad button')) {
    const set = (v) => (e) => { e.preventDefault(); sharedTouch[b.dataset.k] = v; b.classList.toggle('on', v); };
    b.addEventListener('pointerdown', set(true));
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, set(false));
  }
}

export class Input {
  constructor(scene) {
    this.keys = scene.input.keyboard.addKeys('W,A,S,D,UP,LEFT,DOWN,RIGHT,SPACE,E,J,X,K,C,SHIFT,L,Q,M,Z');
    this.touch = sharedTouch;
    this.prev = {};
    bindPad();
    const onBlur = () => this.clear();
    window.addEventListener('blur', onBlur);
    scene.events.on('wake', () => this.clear());      // keys released while the scene slept
    scene.events.once('shutdown', () => window.removeEventListener('blur', onBlur));
    this.scene = scene;
  }

  clear() {
    for (const k of Object.keys(this.touch)) this.touch[k] = false;
    this.prev = {};
    this.scene.input.keyboard.resetKeys();
  }

  read() {
    const k = this.keys, t = this.touch, d = (key) => key.isDown;
    const s = {
      left: d(k.A) || d(k.LEFT) || !!t.left, right: d(k.D) || d(k.RIGHT) || !!t.right,
      up: d(k.W) || d(k.UP) || !!t.up, down: d(k.S) || d(k.DOWN) || !!t.down,
      jump: d(k.SPACE) || d(k.W) || d(k.UP) || !!t.jump || !!t.up, act: d(k.E) || !!t.act,
      // Main world: jumping uses dedicated keys.
      leap: d(k.SPACE) || d(k.Z) || !!t.jump, hit: d(k.J) || d(k.X) || !!t.hit,
      dash: d(k.K) || d(k.C) || d(k.SHIFT) || !!t.dash, heal: d(k.L) || d(k.Q) || !!t.heal, map: d(k.M) || !!t.map,
    };
    for (const b of ['jump', 'act', 'leap', 'hit', 'dash', 'map']) s[`${b}Pressed`] = s[b] && !this.prev[b];
    this.prev = s;
    return s;
  }
}
