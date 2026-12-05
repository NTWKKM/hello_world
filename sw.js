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
  'src/gfx/realms.js',
  'src/gfx/pixel.js',
  'src/gfx/post.js',
  'assets/sprites/hd/base.png',
  'assets/sprites/hd/side.json',
  'assets/sprites/hd/side.png',
  'assets/sprites/hd/chibi.json',
  'assets/sprites/hd/chibi.png',
  'assets/sprites/hd/top_down.json',
  'assets/sprites/hd/top_down.png',
];
// three.js core and every addon module the game imports, transitive imports included
// (EffectComposer pulls in MaskPass, Pass and CopyShader, and so on).
const THREE_FILES = [
  'build/three.module.js',
  'examples/jsm/postprocessing/EffectComposer.js',
  'examples/jsm/postprocessing/RenderPass.js',
  'examples/jsm/postprocessing/UnrealBloomPass.js',
  'examples/jsm/postprocessing/ShaderPass.js',
  'examples/jsm/postprocessing/OutputPass.js',
  'examples/jsm/postprocessing/Pass.js',
  'examples/jsm/postprocessing/MaskPass.js',
  'examples/jsm/shaders/CopyShader.js',
  'examples/jsm/shaders/LuminosityHighPassShader.js',
  'examples/jsm/shaders/OutputShader.js',
  'examples/jsm/utils/BufferGeometryUtils.js',
].map((p) => THREE_CDN + p);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll([...FILES, ...THREE_FILES])).then(() => self.skipWaiting()));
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
    // three.js and its addons: precached at install, so the game runs offline once the
    // worker is installed. Served cache-first; any CDN file missing from the list is
    // fetched and cached on first use.
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(request);
      if (hit) return hit;
      const res = await fetch(request);
      if (res.ok) {
        e.waitUntil(c.put(request, res.clone())
          .catch((err) => console.warn('sw: could not cache', request.url, err)));
      }
      return res;
    }));
  } else if (request.url.startsWith(self.registration.scope)) {
    const hit = () => caches.open(CACHE).then((c) => c.match(request, { ignoreSearch: true }));
    e.respondWith(fetch(request).catch(() => hit().then((r) => r || Response.error())));
  }
});
