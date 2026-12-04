// Offline support: precache the game, network-first for it so a new deploy shows at once,
// cache-first for the pinned three.js build (its URL carries the version and never changes).
const CACHE = 'hello_world-__VERSION__';
const THREE_CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/';
const FILES = [
  './',
  'index.html',
  'src/main.js',
  'src/level.js',
  'src/physics.js',
  'src/input.js',
  'src/gfx/sea.js',
  'src/gfx/env.js',
  'src/gfx/terrain.js',
  'src/gfx/props.js',
  'src/gfx/life.js',
  'src/gfx/hero.js',
  'src/gfx/post.js',
  'assets/sprites/hd/base.png',
  'assets/sprites/hd/side.json',
  'assets/sprites/hd/side.png',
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
  if (request.url.startsWith(THREE_CDN)) {
    // three.js and its addons: cached on first use, so a second visit works offline.
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(request);
      if (hit) return hit;
      const res = await fetch(request);
      if (res.ok) c.put(request, res.clone());
      return res;
    }));
  } else if (request.url.startsWith(self.registration.scope)) {
    const hit = () => caches.open(CACHE).then((c) => c.match(request, { ignoreSearch: true }));
    e.respondWith(fetch(request).catch(() => hit().then((r) => r || Response.error())));
  }
});
