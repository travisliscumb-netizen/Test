// Brick Planner service worker.
// Network-first for the app shell so a deploy is picked up on the next load;
// the cache is the offline fallback. The app makes no network calls of its own.

const VERSION = 'brick-planner-v4';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './src/styles.css',
  './src/app.js',
  './src/bricks.js',
  './src/colors.js',
  './src/geometry.js',
  './src/palette.js',
  './src/builds/houses.js',
  './src/builds/castles.js',
  './src/builds/towers.js',
  './src/builds/vehicles.js',
  './src/builds/nature.js',
  './src/builds/fun.js',
  './src/planner.js',
  './src/shapes.js',
  './src/store.js',
  './src/svg.js',
  './src/tiler.js',
  './src/view3d.js',
  './src/worker.js',
  './vendor/three.bundle.js',
  './icons/favicon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION)
      .then((cache) => Promise.allSettled(SHELL.map((url) => cache.add(url))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'))),
  );
});
