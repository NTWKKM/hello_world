// Unified Keyboard & Touch Input Controller with edge-triggered one-shots and focus-loss safety.

const held = new Set();
const pressed = new Set();

const PREVENT_KEYS = new Set([
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space',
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
    sprint: held.has('ShiftLeft') || held.has('ShiftRight'),
    jumpHeld: held.has('Space') || held.has('ArrowUp') || held.has('KeyW'),
    jumpPressed: pressed.has('Space') || pressed.has('ArrowUp') || pressed.has('KeyW'),
    confirmPressed: pressed.has('Enter') || pressed.has('Space'),
    actPressed: pressed.has('KeyE'),
    weatherPressed: pressed.has('KeyQ') || pressed.has('KeyR'),
    timePressed: pressed.has('KeyT'),
    bikePressed: pressed.has('KeyB'),
    cameraPressed: pressed.has('KeyF'),
    mapPressed: pressed.has('KeyM'),
    journalPressed: pressed.has('KeyJ'),
    mutePressed: pressed.has('KeyU'),
    pausePressed: pressed.has('Escape') || pressed.has('KeyP'),
    hideHudPressed: pressed.has('KeyH'),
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
    down: 'ArrowDown',
    jump: 'Space',
    act: 'KeyE',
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
