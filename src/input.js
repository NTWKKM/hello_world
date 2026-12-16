// Open-World Input Controller (Keyboard + Mouse Orbit/Combat + Touch Pad)
// Differentiates quick left-click (< 6px drag) as Starlight Blade Slash vs pointer drag (>= 6px) as Camera Orbit.
// Supports Zelda Paraglider (hold Space in mid-air) and Honkai: Star Rail Astral Burst Ultimate (U).

const held = new Set();
const justPressed = new Set();
const touchState = {
  forward: 0,
  right: 0,
  sprint: false,
  jump: false,
};

let pointerOrbitDeltaX = 0;
let initialized = false;

const PREVENT_KEYS = new Set([
  'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab',
]);

function isEditable(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

export function initInput() {
  if (initialized) return;
  initialized = true;

  window.addEventListener('keydown', (e) => {
    if (isEditable(e.target)) return;
    if (PREVENT_KEYS.has(e.code)) {
      e.preventDefault();
    }
    if (!held.has(e.code)) {
      justPressed.add(e.code);
    }
    held.add(e.code);
  });

  window.addEventListener('keyup', (e) => {
    held.delete(e.code);
  });

  window.addEventListener('blur', () => {
    clearInputState();
  });
}

export function bindCanvasPointer(canvas, { isPlaying }) {
  if (!canvas) return;
  let pointerDown = false;
  let pointerId = null;
  let downX = 0;
  let downY = 0;
  let lastX = 0;
  let dragged = false;

  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!isPlaying()) return;
    if (e.button === 2) {
      justPressed.add('MouseRight');
      return;
    }
    if (e.button !== 0) return;
    pointerDown = true;
    pointerId = e.pointerId;
    downX = e.clientX;
    downY = e.clientY;
    lastX = e.clientX;
    dragged = false;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic pointer events
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!pointerDown || e.pointerId !== pointerId) return;
    const dx = e.clientX - lastX;
    lastX = e.clientX;
    if (!dragged && Math.hypot(e.clientX - downX, e.clientY - downY) >= 6) {
      dragged = true;
    }
    if (dragged) {
      pointerOrbitDeltaX += dx;
    }
  });

  const finishPointer = (e) => {
    if (!pointerDown || e.pointerId !== pointerId) return;
    pointerDown = false;
    pointerId = null;
    try {
      canvas.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
    if (!dragged && isPlaying()) {
      justPressed.add('MouseLeft');
    }
  };

  canvas.addEventListener('pointerup', finishPointer);
  canvas.addEventListener('pointercancel', finishPointer);
}

export function bindTouchPad(rootEl) {
  if (!rootEl) return;
  const buttons = rootEl.querySelectorAll('[data-touch]');
  buttons.forEach((btn) => {
    const action = btn.dataset.touch;
    const onDown = (e) => {
      e.preventDefault();
      btn.classList.add('active');
      if (action === 'up') touchState.forward = 1;
      else if (action === 'down') touchState.forward = -1;
      else if (action === 'left') touchState.right = -1;
      else if (action === 'right') touchState.right = 1;
      else if (action === 'sprint') touchState.sprint = true;
      else if (action === 'jump') {
        touchState.jump = true;
        justPressed.add('TouchJump');
      } else if (action === 'attack') justPressed.add('TouchAttack');
      else if (action === 'parry') justPressed.add('TouchParry');
      else if (action === 'dodge') justPressed.add('TouchDodge');
      else if (action === 'wind') justPressed.add('TouchWind');
      else if (action === 'ultimate' || action === 'sense') justPressed.add('TouchSense');
      else if (action === 'interact') justPressed.add('TouchInteract');
    };
    const onUp = (e) => {
      e.preventDefault();
      btn.classList.remove('active');
      if (action === 'up' && touchState.forward > 0) touchState.forward = 0;
      else if (action === 'down' && touchState.forward < 0) touchState.forward = 0;
      else if (action === 'left' && touchState.right < 0) touchState.right = 0;
      else if (action === 'right' && touchState.right > 0) touchState.right = 0;
      else if (action === 'sprint') touchState.sprint = false;
      else if (action === 'jump') touchState.jump = false;
    };
    btn.addEventListener('pointerdown', onDown);
    btn.addEventListener('pointerup', onUp);
    btn.addEventListener('pointercancel', onUp);
    btn.addEventListener('pointerleave', onUp);
  });
}

export function clearInputState() {
  held.clear();
  justPressed.clear();
  touchState.forward = 0;
  touchState.right = 0;
  touchState.sprint = false;
  touchState.jump = false;
  pointerOrbitDeltaX = 0;
}

export function readInput() {
  const fwdKey = (held.has('KeyW') || held.has('ArrowUp') ? 1 : 0) -
    (held.has('KeyS') || held.has('ArrowDown') ? 1 : 0);
  const rightKey = (held.has('KeyD') || held.has('ArrowRight') ? 1 : 0) -
    (held.has('KeyA') || held.has('ArrowLeft') ? 1 : 0);

  const moveForward = Math.max(-1, Math.min(1, fwdKey + touchState.forward));
  const moveRight = Math.max(-1, Math.min(1, rightKey + touchState.right));

  const camOrbitKey = (held.has('KeyQ') || held.has('BracketLeft') ? 1 : 0) -
    (held.has('KeyX') || held.has('BracketRight') ? 1 : 0);

  const snap = {
    moveForward,
    moveRight,
    sprintHeld: held.has('ShiftLeft') || held.has('ShiftRight') || touchState.sprint,
    jumpHeld: held.has('Space') || touchState.jump,
    jumpPressed: justPressed.has('Space') || justPressed.has('TouchJump'),
    interactPressed: justPressed.has('KeyE') || justPressed.has('TouchInteract'),
    windPressed: justPressed.has('KeyG') || justPressed.has('TouchWind'),
    sensePressed: justPressed.has('KeyU') || justPressed.has('KeyF') || justPressed.has('TouchSense'),
    ultimatePressed: justPressed.has('KeyU') || justPressed.has('KeyF') || justPressed.has('TouchSense'),
    atmoPressed: justPressed.has('KeyT'),
    camTogglePressed: justPressed.has('KeyV'),
    camResetPressed: justPressed.has('KeyC'),
    camOrbitKey,
    pointerOrbitDeltaX,
    mapPressed: justPressed.has('Tab'),
    mutePressed: justPressed.has('KeyM'),
    pausePressed: justPressed.has('Escape') || justPressed.has('KeyP'),
    restartPressed: justPressed.has('KeyR'),
    confirmPressed: justPressed.has('Enter') || justPressed.has('Space'),
  };

  justPressed.clear();
  pointerOrbitDeltaX = 0;
  return snap;
}
