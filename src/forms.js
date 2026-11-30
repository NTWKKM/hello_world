// Which body the player wears in each zone, and how the zone looks.
// scale 1 = 2 screen px per art px, 1.5 = 3 (the camera zoom is 2, so both stay on the pixel grid).
export const FORMS = {
  hub:     { profile: 'hd',      set: 'chibi',    scale: 1,   label: 'Chibi HD' },
  retro:   { profile: 'hd',      set: 'top_down', scale: 1,   label: 'Handheld HD' },
  pocket:  { profile: 'compact', set: 'top_down', scale: 1.5, label: 'Handheld Pocket' },
  maze:    { profile: 'compact', set: 'chibi',    scale: 1.5, label: 'Chibi Arcade' },
  side:    { profile: 'compact', set: 'side',     scale: 1.5, label: 'Runner 8-bit' },
  neon:    { profile: 'hd',      set: 'side',     scale: 1,   label: 'Runner HD' },
  fantasy: { profile: 'native',  set: 'side',     scale: 1.5, label: 'Runner Storybook' },
};

// ambient: Light2D base colour. The rest feeds the HD2D shader and is blended between zones.
const LOOK = {
  ambient: 0xb0b0b8, tint: [1, 1, 1], sat: 1.1, contrast: 1.06, bloom: 0.5, tilt: 1, rays: 0, gb: 0, scan: 0, vignette: 0.5, hero: 0.35,
};
export const ZONES = {
  hub:     { ...LOOK, name: 'hello_world', ambient: 0xa79aa8, tint: [1.06, 1.0, 0.92], rays: 0.35, fx: 'petals', spark: 0xffd58a },
  retro:   { ...LOOK, name: 'Retro Fields', group: 'handheld', ambient: 0xd2d2d2, bloom: 0.15, tilt: 0.6, gb: 1, vignette: 0.25, hero: 0, spark: 0xd6e8b0 },
  pocket:  { ...LOOK, name: 'Pocket District', group: 'handheld', ambient: 0xd2d2d2, bloom: 0.1, tilt: 0.25, gb: 1, scan: 0.5, vignette: 0.25, hero: 0, spark: 0xd6e8b0 },
  maze:    { ...LOOK, name: 'Maze Arcade', ambient: 0x9c9cc8, hero: 0.6, tint: [0.95, 0.97, 1.12], bloom: 0.85, scan: 0.25, sat: 1.2, spark: 0x8fa0ff },
  side:    { ...LOOK, name: 'Sunny Run', group: 'run', ambient: 0xc9c2bd, tint: [1.05, 1.01, 0.94], rays: 0.25, sat: 1.15, spark: 0xc8ff9a },
  neon:    { ...LOOK, name: 'Neon City', group: 'run', ambient: 0x7a749c, hero: 0.7, tint: [0.96, 0.94, 1.14], bloom: 1.0, sat: 1.25, contrast: 1.1, fx: 'rain', spark: 0xff66c4, wet: true },
  fantasy: { ...LOOK, name: 'Fantasy Forest', group: 'run', ambient: 0x7d9a96, hero: 0.65, tint: [0.94, 1.05, 1.0], bloom: 0.85, rays: 0.6, fx: 'fireflies', spark: 0x7cf0d0 },
};
