// Visible world size in world pixels.
export const view = { w: 640, h: 360, zoom: 2 };

// Returns true when the orientation changed.
export function pickView() {
  const portrait = window.innerHeight > window.innerWidth * 1.1;
  const [w, h] = portrait ? [360, 560] : [640, 360];
  const changed = w !== view.w;
  view.w = w;
  view.h = h;
  return changed;
}
