const CACHE_NAME = 'pixel-runner-__VERSION__';
const PRECACHE_URLS = [
  './',
  './index.html',
  './src/main.js',
  './src/input.js',
  './src/sprite.js',
  './src/player.js',
  './src/physics.js',
  './src/world.js',
  './src/entities.js',
  './src/save.js',
  './src/audio.js',
  './src/levels/index.js',
  './assets/sprites/native/side.json',
  './assets/sprites/native/side.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});
