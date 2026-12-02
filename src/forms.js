// Which body the player wears in each zone, and how the zone looks.
// scale 1 = 2 screen px per art px, 1.5 = 3 (the camera zoom is 2, so both stay on the pixel grid).
export const FORMS = {
  hub:     { profile: 'hd',      set: 'chibi',    scale: 1,   label: 'Pilgrim' },
  garden:  { profile: 'native',  set: 'chibi',    scale: 1.5, label: 'Orchard Seeker' },
  retro:   { profile: 'hd',      set: 'top_down', scale: 1,   label: 'Pale Courier' },
  pocket:  { profile: 'compact', set: 'top_down', scale: 1.5, label: 'Silent Novice' },
  maze:    { profile: 'compact', set: 'chibi',    scale: 1.5, label: 'Vault Keeper' },
  side:    { profile: 'compact', set: 'side',     scale: 1.5, label: 'Aqueduct Strider' },
  neon:    { profile: 'hd',      set: 'side',     scale: 1,   label: 'Stormglass Walker' },
  fantasy: { profile: 'native',  set: 'side',     scale: 1.5, label: 'Mire Wanderer' },
  // Connected side-scrolling biomes (each with its own look & form):
  wick:    { profile: 'hd',      set: 'side',     scale: 1,   label: 'Lamplighter' },
  roots:   { profile: 'native',  set: 'side',     scale: 1.5, label: 'Root-Tread Pilgrim' },
  archive: { profile: 'compact', set: 'side',     scale: 1.5, label: 'Drowned Archivist' },
  keep:    { profile: 'hd',      set: 'side',     scale: 1,   label: 'Clockwork Knight' },
  ash:     { profile: 'native',  set: 'side',     scale: 1.5, label: 'Cinder Vessel' },
};

// ambient: Light2D base colour. The rest feeds the HD2D shader and is blended between zones.
const LOOK = {
  ambient: 0xb0b0b8, tint: [1, 1, 1], sat: 1.05, contrast: 1.08, bloom: 0.55, tilt: 1, rays: 0, gb: 0, scan: 0, vignette: 0.58, hero: 0.45,
};
export const ZONES = {
  hub:     { ...LOOK, name: 'Highgate Square',   sub: 'The hearth of a kingdom now still',          ambient: 0x988e9c, tint: [1.04, 0.99, 0.93], rays: 0.42, fx: 'petals',    spark: 0xffd58a, mist: 0xc8aa8c },
  garden:  { ...LOOK, name: 'Whispering Orchard', sub: 'Roots remember what stone forgets',         ambient: 0x708c84, tint: [0.94, 1.04, 0.99], bloom: 0.85, rays: 0.55, hero: 0.7,  fx: 'fireflies', spark: 0x86e8c8, mist: 0x489c82 },
  retro:   { ...LOOK, name: 'Pale Meadow',       sub: 'Barrows of the nameless watch',              group: 'handheld', ambient: 0xc8c8c8, bloom: 0.18, tilt: 0.6,  gb: 1, vignette: 0.35, hero: 0.1, spark: 0xd0dec0, mist: 0x94a882 },
  pocket:  { ...LOOK, name: 'Ashen Cloister',    sub: 'Where the first vows of silence were kept',  group: 'handheld', ambient: 0xc2c2c2, bloom: 0.14, tilt: 0.3,  gb: 1, scan: 0.35, vignette: 0.4, hero: 0.1, spark: 0xc8d6b8, mist: 0x889c78 },
  maze:    { ...LOOK, name: 'Ossuary Labyrinth', sub: 'Vaults of sealed memory',                    ambient: 0x8288b0, hero: 0.65, tint: [0.94, 0.96, 1.1], bloom: 0.8, scan: 0.15, sat: 1.12, spark: 0x9ab0ff, mist: 0x5264b8 },
  side:    { ...LOOK, name: 'Sunbreak Aqueduct', sub: 'High arches above the drifting mist',        group: 'run', ambient: 0xa69b98, tint: [1.05, 0.99, 0.92], rays: 0.45, sat: 1.04, bloom: 0.65, vignette: 0.64, fx: 'dust',      spark: 0xf2cfa0, mist: 0xb8a696 },
  neon:    { ...LOOK, name: 'Stormglass Quarter', sub: 'Where starlight was bound in iron and glass', group: 'run', ambient: 0x686e96, hero: 0.85, tilt: 0.45, vignette: 0.76, tint: [0.94, 0.96, 1.12], bloom: 0.95, sat: 1.14, contrast: 1.12, fx: 'rain', spark: 0x88d4f2, wet: true, mist: 0x58649a },
  fantasy: { ...LOOK, name: 'Mirewood Canopy',   sub: 'Beneath boughs older than the crown',        group: 'run', ambient: 0x6a8884, hero: 0.8,  tilt: 0.45, vignette: 0.72, tint: [0.93, 1.04, 0.99], bloom: 0.9,  rays: 0.65, fx: 'fireflies', spark: 0x86e8c8, mist: 0x449484 },
  wick:    { ...LOOK, name: 'Wickhaven Dusk',    sub: 'Last watch before the deep',                 group: 'run', ambient: 0x7c78a2, hero: 0.9,  tilt: 0.4,  vignette: 0.78, tint: [1.02, 0.98, 1.06], bloom: 0.85, rays: 0.35, fx: 'dust',      spark: 0xffd58a, mist: 0x8a78c8 },
  roots:   { ...LOOK, name: 'The Rootgardens',   sub: 'The earth’s tangled lung',                   group: 'run', ambient: 0x698e82, hero: 0.9,  tilt: 0.4,  vignette: 0.76, tint: [0.96, 1.05, 1.0],  bloom: 0.85, rays: 0.5,  fx: 'spores',    spark: 0x8ff0c8, mist: 0x4fae8c },
  archive: { ...LOOK, name: 'Drowned Archive',   sub: 'Ink dissolved, silence preserved',           group: 'run', ambient: 0x6a82ae, hero: 0.9,  tilt: 0.4,  vignette: 0.78, tint: [0.95, 1.0, 1.1],   bloom: 0.9,  rays: 0.4,  fx: 'bubbles',   spark: 0x8fd0ff, wet: true, mist: 0x4f8ad0 },
  keep:    { ...LOOK, name: 'Clockwork Keep',    sub: 'An engine built to outlive the sun',         group: 'run', ambient: 0x846a82, hero: 0.9,  tilt: 0.4,  vignette: 0.78, tint: [1.07, 0.97, 1.0],  bloom: 0.95, rays: 0.38, sat: 1.16, fx: 'dust',      spark: 0xff9a5c, mist: 0xb04a6a },
  ash:     { ...LOOK, name: 'Cinder Sanctum',    sub: 'Where the First Flame bowed',                group: 'run', ambient: 0x846458, hero: 0.95, tilt: 0.4,  vignette: 0.82, tint: [1.1, 0.98, 0.9],   bloom: 1.05, sat: 1.16, fx: 'cinders',   spark: 0xff7a3c, mist: 0xc04a20 },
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
