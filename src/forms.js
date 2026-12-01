// Which body the player wears in each zone, and how the zone looks.
// scale 1 = 2 screen px per art px, 1.5 = 3 (the camera zoom is 2, so both stay on the pixel grid).
export const FORMS = {
  hub:     { profile: 'hd',      set: 'chibi',    scale: 1,   label: 'Chibi HD' },
  garden:  { profile: 'native',  set: 'chibi',    scale: 1.5, label: 'Chibi Storybook' },
  retro:   { profile: 'hd',      set: 'top_down', scale: 1,   label: 'Handheld HD' },
  pocket:  { profile: 'compact', set: 'top_down', scale: 1.5, label: 'Handheld Pocket' },
  maze:    { profile: 'compact', set: 'chibi',    scale: 1.5, label: 'Chibi Arcade' },
  side:    { profile: 'compact', set: 'side',     scale: 1.5, label: 'Runner 8-bit' },
  neon:    { profile: 'hd',      set: 'side',     scale: 1,   label: 'Runner HD' },
  fantasy: { profile: 'native',  set: 'side',     scale: 1.5, label: 'Runner Storybook' },
  // Connected side-scrolling biomes (each with its own look & form):
  wick:    { profile: 'hd',      set: 'side',     scale: 1,   label: 'Lamplighter HD' },
  roots:   { profile: 'native',  set: 'side',     scale: 1.5, label: 'Lamplighter Storybook' },
  archive: { profile: 'compact', set: 'side',     scale: 1.5, label: 'Lamplighter 8-bit' },
  keep:    { profile: 'hd',      set: 'side',     scale: 1,   label: 'Clockwork Knight' },
  ash:     { profile: 'native',  set: 'side',     scale: 1.5, label: 'Cinder Wanderer' },
};

// ambient: Light2D base colour. The rest feeds the HD2D shader and is blended between zones.
const LOOK = {
  ambient: 0xb0b0b8, tint: [1, 1, 1], sat: 1.1, contrast: 1.06, bloom: 0.5, tilt: 1, rays: 0, gb: 0, scan: 0, vignette: 0.5, hero: 0.35,
};
export const ZONES = {
  hub:     { ...LOOK, name: 'Old Plaza',       ambient: 0xa79aa8, tint: [1.06, 1.0, 0.92], rays: 0.4,  fx: 'petals',    spark: 0xffd58a, mist: 0xd8b896 },
  garden:  { ...LOOK, name: 'Storybook Grove', ambient: 0x7c9a92, tint: [0.94, 1.06, 1.0], bloom: 0.85, rays: 0.55, hero: 0.65, fx: 'fireflies', spark: 0x7cf0d0, mist: 0x4fae8c },
  retro:   { ...LOOK, name: 'Retro Fields',    group: 'handheld', ambient: 0xd2d2d2, bloom: 0.15, tilt: 0.6, gb: 1, vignette: 0.25, hero: 0, spark: 0xd6e8b0, mist: 0x9ab878 },
  pocket:  { ...LOOK, name: 'Pocket District', group: 'handheld', ambient: 0xd2d2d2, bloom: 0.1, tilt: 0.25, gb: 1, scan: 0.5, vignette: 0.25, hero: 0, spark: 0xd6e8b0, mist: 0x9ab878 },
  maze:    { ...LOOK, name: 'Maze Arcade',     ambient: 0x9c9cc8, hero: 0.6, tint: [0.95, 0.97, 1.12], bloom: 0.85, scan: 0.25, sat: 1.2, spark: 0x8fa0ff, mist: 0x5868d8 },
  side:    { ...LOOK, name: 'Sunny Run',       group: 'run', ambient: 0xc2bcb8, tint: [1.05, 1.01, 0.94], rays: 0.35, sat: 1.15, bloom: 0.6, vignette: 0.55, spark: 0xc8ff9a, mist: 0xcfe0d8 },
  neon:    { ...LOOK, name: 'Neon City',       group: 'run', ambient: 0x726c98, hero: 0.8, tilt: 0.45, vignette: 0.72, tint: [0.96, 0.94, 1.14], bloom: 1.0, sat: 1.25, contrast: 1.1, fx: 'rain', spark: 0xff66c4, wet: true, mist: 0x7a4898 },
  fantasy: { ...LOOK, name: 'Fantasy Forest',  group: 'run', ambient: 0x769490, hero: 0.75, tilt: 0.45, vignette: 0.68, tint: [0.94, 1.05, 1.0], bloom: 0.9, rays: 0.65, fx: 'fireflies', spark: 0x7cf0d0, mist: 0x4ca896 },
  wick:    { ...LOOK, name: 'Wickhaven Dusk',  group: 'run', ambient: 0x7c78a2, hero: 0.9, tilt: 0.4, vignette: 0.78, tint: [1.02, 0.98, 1.06], bloom: 0.85, rays: 0.35, fx: 'dust',    spark: 0xffd58a, mist: 0x8a78c8 },
  roots:   { ...LOOK, name: 'Rootgardens',     group: 'run', ambient: 0x698e82, hero: 0.9, tilt: 0.4, vignette: 0.76, tint: [0.96, 1.05, 1.0],  bloom: 0.85, rays: 0.5,  fx: 'spores',  spark: 0x8ff0c8, mist: 0x4fae8c },
  archive: { ...LOOK, name: 'Drowned Archive', group: 'run', ambient: 0x6a82ae, hero: 0.9, tilt: 0.4, vignette: 0.78, tint: [0.95, 1.0, 1.1],   bloom: 0.9,  rays: 0.4,  fx: 'bubbles', spark: 0x8fd0ff, wet: true, mist: 0x4f8ad0 },
  keep:    { ...LOOK, name: 'Clockwork Keep',  group: 'run', ambient: 0x846a82, hero: 0.9, tilt: 0.4, vignette: 0.78, tint: [1.07, 0.97, 1.0],  bloom: 0.95, rays: 0.38, sat: 1.2, fx: 'dust', spark: 0xff9a5c, mist: 0xb04a6a },
  ash:     { ...LOOK, name: 'Cinder Ash',      group: 'run', ambient: 0x846458, hero: 0.95, tilt: 0.4, vignette: 0.8,  tint: [1.1, 0.98, 0.9],   bloom: 1.05, sat: 1.18, fx: 'cinders', spark: 0xff7a3c, mist: 0xc04a20 },
};

// Biomes of the main world. mist: drifting fog colour, mote: floating particles.
const DUSK = { ...LOOK, tilt: 0.35, vignette: 0.75, hero: 0.9 };
export const BIOMES = {
  wick:    { ...DUSK, ambient: 0x8480a8, tint: [1.02, 0.98, 1.06], bloom: 0.8, rays: 0.25, spark: 0xffd58a, mist: 0x8a78c8, mote: 'dust' },
  roots:   { ...DUSK, ambient: 0x6f9488, tint: [0.96, 1.05, 1.0], bloom: 0.8, rays: 0.45, spark: 0x8ff0c8, mist: 0x4fae8c, mote: 'spores' },
  archive: { ...DUSK, ambient: 0x7088b4, tint: [0.95, 1.0, 1.1], bloom: 0.85, rays: 0.35, spark: 0x8fd0ff, mist: 0x4f8ad0, mote: 'bubbles' },
  keep:    { ...DUSK, ambient: 0x8a7088, tint: [1.07, 0.97, 1.0], bloom: 0.9, rays: 0.3, sat: 1.2, spark: 0xff9a5c, mist: 0xb04a6a, mote: 'dust' },
  ash:     { ...DUSK, ambient: 0x8a6a5e, tint: [1.1, 0.98, 0.9], bloom: 1.0, sat: 1.15, spark: 0xff7a3c, mist: 0xc04a20, mote: 'cinders' },
};
