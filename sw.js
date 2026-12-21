// Offline app shell. Each CACHE_VERSION downloads a complete, fresh copy of
// the app and serves only that copy, so an update lands all at once.
// Bump CACHE_VERSION (and APP_VERSION in src/logic.js) whenever a shipped
// file changes. New code then shows up on the second launch after a push.

const CACHE_VERSION = 'quadrant-v1';
const SHELL = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'src/main.js',
  'src/logic.js',
  'src/store.js',
  'src/ui.js',
  'icons/apple-touch-icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png'
];

self.addEventListener('install', event => {
  // cache: 'reload' skips the browser's HTTP cache (GitHub Pages allows 10 minutes).
  event.waitUntil(caches.open(CACHE_VERSION).then(cache => Promise.all(SHELL.map(url =>
    fetch(new Request(url, { cache: 'reload' })).then(res => {
      if (!res.ok) throw new Error(`${url}: ${res.status}`);
      return cache.put(url, res);
    })))));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return;
  event.respondWith(caches.open(CACHE_VERSION)
    .then(cache => cache.match(event.request, { ignoreSearch: event.request.mode === 'navigate' }))
    .then(hit => hit || fetch(event.request)));
});
