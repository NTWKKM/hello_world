/**
 * Unified input handler for Keyboard, Gamepad, and Touch buttons.
 */
export function createInput() {
  const keys = new Set();
  const touch = {
    left: false,
    right: false,
    down: false,
    jump: false,
    dash: false,
    attack: false,
  };

  let prevJump = false;
  let prevDash = false;
  let prevAttack = false;
  let prevMap = false;
  let prevPause = false;
  let prevRestart = false;

  const onKeyDown = (e) => {
    const code = e.code;
    if (
      code === 'ArrowLeft' ||
      code === 'ArrowRight' ||
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'Space' ||
      code === 'Tab'
    ) {
      e.preventDefault();
    }
    keys.add(code);
  };

  const onKeyUp = (e) => {
    keys.delete(e.code);
  };

  const onBlur = () => {
    keys.clear();
    touch.left = false;
    touch.right = false;
    touch.down = false;
    touch.jump = false;
    touch.dash = false;
  };

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);

  function bindTouchButton(el, action) {
    if (!el) return;
    const set = (val) => (e) => {
      e.preventDefault();
      touch[action] = val;
      el.classList.toggle('active', val);
    };
    el.addEventListener('pointerdown', set(true), { passive: false });
    el.addEventListener('pointerup', set(false), { passive: false });
    el.addEventListener('pointercancel', set(false), { passive: false });
    el.addEventListener('pointerleave', set(false), { passive: false });
  }

  function poll() {
    let gpLeft = false;
    let gpRight = false;
    let gpDown = false;
    let gpJump = false;
    let gpDash = false;
    let gpPause = false;

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
      if (!gp) continue;
      if (gp.axes[0] < -0.35 || gp.buttons[14]?.pressed) gpLeft = true;
      if (gp.axes[0] > 0.35 || gp.buttons[15]?.pressed) gpRight = true;
      if (gp.axes[1] > 0.5 || gp.buttons[13]?.pressed) gpDown = true;
      if (gp.buttons[0]?.pressed || gp.buttons[1]?.pressed) gpJump = true;
      if (gp.buttons[2]?.pressed || gp.buttons[5]?.pressed) gpDash = true;
      if (gp.buttons[9]?.pressed) gpPause = true;
    }

    const left = keys.has('ArrowLeft') || keys.has('KeyA') || touch.left || gpLeft;
    const right = keys.has('ArrowRight') || keys.has('KeyD') || touch.right || gpRight;
    const down = keys.has('ArrowDown') || keys.has('KeyS') || touch.down || gpDown;
    const jump =
      keys.has('Space') ||
      keys.has('KeyZ') ||
      keys.has('ArrowUp') ||
      keys.has('KeyW') ||
      touch.jump ||
      gpJump;
    const dash =
      keys.has('ShiftLeft') ||
      keys.has('ShiftRight') ||
      keys.has('KeyX') ||
      keys.has('KeyK') ||
      touch.dash ||
      gpDash;
    const attack =
      keys.has('KeyJ') ||
      keys.has('KeyC') ||
      keys.has('KeyF') ||
      touch.attack;
    const map = keys.has('KeyM') || keys.has('Tab');
    const pause = keys.has('Escape') || keys.has('KeyP') || gpPause;
    const restart = keys.has('KeyR');

    const state = {
      left,
      right,
      down,
      jump,
      jumpPressed: jump && !prevJump,
      jumpReleased: !jump && prevJump,
      dash,
      dashPressed: dash && !prevDash,
      attack,
      attackPressed: attack && !prevAttack,
      mapPressed: map && !prevMap,
      pausePressed: pause && !prevPause,
      restartPressed: restart && !prevRestart,
    };

    prevJump = jump;
    prevDash = dash;
    prevAttack = attack;
    prevMap = map;
    prevPause = pause;
    prevRestart = restart;

    return state;
  }

  return {
    poll,
    bindTouchButton,
    destroy() {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    },
  };
}
