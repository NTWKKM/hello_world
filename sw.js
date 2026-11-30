// Offline support: precache everything, then network-first so a new deploy shows at once.
const CACHE = 'hello_world-__VERSION__';
const PHASER = 'https://cdn.jsdelivr.net/npm/phaser@3.90.0/dist/phaser.esm.min.js';
const FILES = [
  './',
  'src/main.js',
  'src/view.js',
  'src/forms.js',
  'src/input.js',
  'src/player.js',
  'src/goals.js',
  'src/maze.js',
  'src/fx/HD2D.js',
  'src/scenes/Boot.js',
  'src/scenes/World.js',
  'src/scenes/Realm.js',
  'src/realm/foes.js',
  'src/realm/hero.js',
  'src/realm/moves.js',
  'src/realm/save.js',
  'src/online/online.js',
  'src/online/ghosts.js',
  'src/online/clean.js',
  'src/online/limits.js',
  'src/online/config.js',
  'src/online/firebase.js',
  'src/online/local.js',
  'maps/realm.json',
  'assets/realm/bg_archive_0.png',
  'assets/realm/bg_archive_1.png',
  'assets/realm/bg_archive_2.png',
  'assets/realm/bg_archive_3.png',
  'assets/realm/bg_ash_0.png',
  'assets/realm/bg_ash_1.png',
  'assets/realm/bg_ash_2.png',
  'assets/realm/bg_ash_3.png',
  'assets/realm/bg_keep_0.png',
  'assets/realm/bg_keep_1.png',
  'assets/realm/bg_keep_2.png',
  'assets/realm/bg_keep_3.png',
  'assets/realm/bg_roots_0.png',
  'assets/realm/bg_roots_1.png',
  'assets/realm/bg_roots_2.png',
  'assets/realm/bg_roots_3.png',
  'assets/realm/bg_wick_0.png',
  'assets/realm/bg_wick_1.png',
  'assets/realm/bg_wick_2.png',
  'assets/realm/bg_wick_3.png',
  'assets/realm/props.json',
  'assets/realm/props.png',
  'assets/realm/props_n.png',
  'assets/realm/tiles.png',
  'assets/realm/tiles_n.png',
  'maps/world.json',
  'assets/sprites/hd/base.png',
  'assets/world/tiles.png',
  'assets/world/tiles_n.png',
  'assets/world/props.png',
  'assets/world/props_n.png',
  'assets/world/props.json',
  'assets/world/bg_side_0.png',
  'assets/world/bg_side_1.png',
  'assets/world/bg_side_2.png',
  'assets/world/bg_side_3.png',
  'assets/world/bg_neon_0.png',
  'assets/world/bg_neon_1.png',
  'assets/world/bg_neon_2.png',
  'assets/world/bg_neon_3.png',
  'assets/world/bg_fantasy_0.png',
  'assets/world/bg_fantasy_1.png',
  'assets/world/bg_fantasy_2.png',
  'assets/world/bg_fantasy_3.png',
  'assets/sprites/compact/chibi.json',
  'assets/sprites/compact/chibi.png',
  'assets/sprites/compact/chibi_n.png',
  'assets/sprites/compact/side.json',
  'assets/sprites/compact/side.png',
  'assets/sprites/compact/side_n.png',
  'assets/sprites/compact/top_down.json',
  'assets/sprites/compact/top_down.png',
  'assets/sprites/compact/top_down_n.png',
  'assets/sprites/hd/chibi.json',
  'assets/sprites/hd/chibi.png',
  'assets/sprites/hd/chibi_n.png',
  'assets/sprites/hd/side.json',
  'assets/sprites/hd/side.png',
  'assets/sprites/hd/side_n.png',
  'assets/sprites/hd/top_down.json',
  'assets/sprites/hd/top_down.png',
  'assets/sprites/hd/top_down_n.png',
  'assets/sprites/native/side.json',
  'assets/sprites/native/side.png',
  'assets/sprites/native/side_n.png',
  PHASER,
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  // Project sites share one origin, so only touch this game's own caches.
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('hello_world-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET') return;
  const hit = () => caches.open(CACHE).then((c) => c.match(request, { ignoreSearch: true }));
  if (request.url === PHASER) {                       // versioned URL, never changes
    e.respondWith(hit().then((r) => r || fetch(request)));
  } else if (request.url.startsWith(self.registration.scope)) {
    e.respondWith(fetch(request).catch(() => hit().then((r) => r || Response.error())));
  }
});
