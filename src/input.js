// Unified Full-3D Keyboard, Mouse-Drag Orbit & Touch Input Controller.
// WASD / Arrows steer camera-relative 3D movement, Space jumps, Shift dashes,
// Q / E or pointer drag orbits the third-person camera, V toggles camera distance, C resets view.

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
  const forward = (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) -
    (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);
  const right = (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) -
    (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);
  const camOrbit = (held.has('KeyE') ? 1 : 0) - (held.has('KeyQ') ? 1 : 0);

  const inp = {
    moveForward: forward,
    moveRight: right,
    camOrbit,
    jumpHeld: held.has('Space'),
    jumpPressed: pressed.has('Space'),
    dashPressed: pressed.has('ShiftLeft') || pressed.has('ShiftRight') || pressed.has('KeyK') || pressed.has('KeyX'),
    actPressed: pressed.has('KeyF'),
    camTogglePressed: pressed.has('KeyV'),
    camResetPressed: pressed.has('KeyC'),
    atlasPressed: pressed.has('Tab') || pressed.has('KeyG'),
    restartPressed: pressed.has('KeyR'),
    mutePressed: pressed.has('KeyM') || pressed.has('KeyU'),
    pausePressed: pressed.has('Escape') || pressed.has('KeyP'),
    confirmPressed: pressed.has('Enter') || pressed.has('Space'),
  };
  pressed.clear();
  return inp;
}

export function bindCameraDrag(canvas, onOrbitDelta) {
  let dragging = false;
  let lastX = 0;

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.button !== 2) return;
    dragging = true;
    lastX = e.clientX;
    canvas.setPointerCapture?.(e.pointerId);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    if (Math.abs(dx) > 0) {
      onOrbitDelta(dx * 0.0065);
    }
  });

  const endDrag = () => { dragging = false; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

export function bindTouchPad() {
  const pad = document.getElementById('pad');
  if (!pad) return;
  const map = {
    up: 'KeyW',
    down: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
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
