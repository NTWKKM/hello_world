// Unified Keyboard & Touch Input Controller.
// Edge-triggered one-shots for Jump, Dash, Interact, Atlas/Map, Restart, Mute, Pause + focus-loss hygiene.

const held = new Set();
const pressed = new Set();

const PREVENT_KEYS = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'Tab',
]);

function onKeyDown(e) {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
  if (PREVENT_KEYS.has(e.code)) e.preventDefault();
  if (!held.has(e.code)) {
    pressed.add(e.code);
  }
  held.add(e.code);
}

function onKeyUp(e) {
  held.delete(e.code);
}

export function clearInputState() {
  held.clear();
  pressed.clear();
}

window.addEventListener('keydown', onKeyDown, { passive: false });
window.addEventListener('keyup', onKeyUp);
window.addEventListener('blur', clearInputState);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') clearInputState();
});

export function readInput() {
  const inp = {
    left: held.has('ArrowLeft') || held.has('KeyA'),
    right: held.has('ArrowRight') || held.has('KeyD'),
    down: held.has('ArrowDown') || held.has('KeyS'),
    jumpHeld: held.has('Space') || held.has('ArrowUp') || held.has('KeyW'),
    jumpPressed: pressed.has('Space') || pressed.has('ArrowUp') || pressed.has('KeyW'),
    dashPressed: pressed.has('ShiftLeft') || pressed.has('ShiftRight') || pressed.has('KeyK') || pressed.has('KeyX'),
    actPressed: pressed.has('KeyE'),
    atlasPressed: pressed.has('Tab') || pressed.has('KeyG'),
    restartPressed: pressed.has('KeyR'),
    mutePressed: pressed.has('KeyM') || pressed.has('KeyU'),
    pausePressed: pressed.has('Escape') || pressed.has('KeyP'),
    confirmPressed: pressed.has('Enter') || pressed.has('Space'),
  };
  pressed.clear();
  return inp;
}

export function bindTouchPad() {
  const pad = document.getElementById('pad');
  if (!pad) return;
  const map = {
    left: 'ArrowLeft',
    right: 'ArrowRight',
    dash: 'ShiftLeft',
    jump: 'Space',
  };
  for (const btn of pad.querySelectorAll('button[data-k]')) {
    const code = map[btn.dataset.k];
    if (!code) continue;
    const press = (e) => {
      e.preventDefault();
      btn.classList.add('on');
      if (!held.has(code)) pressed.add(code);
      held.add(code);
    };
    const release = (e) => {
      e.preventDefault();
      btn.classList.remove('on');
      held.delete(code);
    };
    btn.addEventListener('pointerdown', press);
    btn.addEventListener('pointerup', release);
    btn.addEventListener('pointercancel', release);
    btn.addEventListener('pointerleave', release);
  }
}
