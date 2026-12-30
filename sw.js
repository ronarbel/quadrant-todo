// Offline app shell. Each CACHE_VERSION downloads a complete, fresh copy of
// the app and serves only that copy, so an update lands all at once.
// Bump CACHE_VERSION (and APP_VERSION in src/logic.js) whenever a shipped
// file changes. A new version installs in the background and waits: tapping
// "Update ready" switches to it, or it takes over the next time the app starts.

const CACHE_VERSION = 'quadrant-v5';
const SHELL = [
  './',
  'index.html',
  'styles.css',
  'manifest.webmanifest',
  'src/main.js',
  'src/logic.js',
  'src/store.js',
  'src/ui.js',
  'src/drag.js',
  'icons/apple-touch-icon-180.png',
  'icons/icon-192.png',
  'icons/icon-512.png'
];

self.addEventListener('install', event => {
  // cache: 'reload' skips the phone's HTTP cache, but GitHub Pages' CDN can
  // still hand out an old file for minutes after a push. A URL unique to this
  // version is one the CDN has never cached, so every file is the new one.
  // Each is stored under its plain name, which is what the page asks for.
  // If logic.js still isn't this version, the install fails and retries later.
  event.waitUntil(caches.open(CACHE_VERSION).then(cache => Promise.all(SHELL.map(url =>
    fetch(new Request(`${url}?v=${CACHE_VERSION}`, { cache: 'reload' })).then(async res => {
      if (!res.ok) throw new Error(`${url}: ${res.status}`);
      if (url === 'src/logic.js' && !(await res.clone().text()).includes(`'${CACHE_VERSION}'`)) throw new Error(`${url} is not ${CACHE_VERSION}`);
      return cache.put(url, res);
    })))));
});

// Sent by the "Update ready" banner. This worker has already cached every
// file, so switching now still swaps the whole app at once.
self.addEventListener('message', event => {
  if (event.data === 'skip-waiting') self.skipWaiting();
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
