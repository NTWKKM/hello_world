// Keyboard, on-screen pad and gamepad merged into one state, with "pressed this frame" edges.
const keys = new Set();
const pad = {};
const JUMP = ['Space', 'KeyW', 'ArrowUp', 'KeyZ', 'KeyK'];

addEventListener('keydown', (e) => {
  if (e.target instanceof HTMLInputElement) return;
  if (e.code === 'Space' && e.target instanceof Element && e.target.closest('dialog')) return;
  keys.add(e.code);
  if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); for (const k in pad) pad[k] = false; });

for (const b of document.querySelectorAll('#pad button')) {
  const set = (v) => (e) => { e.preventDefault(); pad[b.dataset.k] = v; b.classList.toggle('on', v); };
  b.addEventListener('pointerdown', set(true));
  for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, set(false));
}

let prev = {};
// A jump press stays pending until a fixed physics step consumes it, so a render frame
// that runs zero steps (high refresh rate) does not drop the press.
let jumpPending = false;
export function consumeJump() { jumpPending = false; }

export function readInput() {
  const k = (...codes) => codes.some((c) => keys.has(c));
  const gp = navigator.getGamepads?.().find(Boolean);
  const ax = gp ? gp.axes[0] : 0, ay = gp ? gp.axes[1] : 0, btn = (i) => !!gp?.buttons[i]?.pressed;
  const s = {
    left: k('KeyA', 'ArrowLeft') || !!pad.left || ax < -0.4 || btn(14),
    right: k('KeyD', 'ArrowRight') || !!pad.right || ax > 0.4 || btn(15),
    down: k('KeyS', 'ArrowDown') || !!pad.down || ay > 0.5 || btn(13),
    jump: k(...JUMP) || !!pad.jump || btn(0),
    act: k('KeyE', 'Enter') || btn(3),
    menu: k('Escape', 'KeyR') || btn(9),
  };
  for (const n of ['jump', 'act', 'menu']) s[`${n}Pressed`] = s[n] && !prev[n];
  prev = { jump: s.jump, act: s.act, menu: s.menu };
  if (s.jumpPressed) jumpPending = true;
  s.jumpPressed = jumpPending;
  return s;
}
