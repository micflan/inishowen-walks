// Service worker: keeps the app's own files on the device so it opens offline.
//
// RELEASES: change VERSION whenever you push a change to the app. That changes this file,
// which is how browsers notice an update. The new version installs in the background and
// the app shows "New version available"; it takes over when you tap Reload.
//
// Tide and weather requests (other sites) aren't touched here: the app caches that data
// itself in localStorage (js/cache.js), with its own "stale" handling.

const VERSION = '2026-12-18.2';
const CACHE = `iwp-shell-${VERSION}`;

const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'data/walks.json',
  'vendor/suncalc.js',
  'js/config.js',
  'js/cache.js',
  'js/daylight.js',
  'js/main.js',
  'js/pwa.js',
  'js/score.js',
  'js/sheet.js',
  'js/tides.js',
  'js/ui.js',
  'js/walks.js',
  'js/weather.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/maskable-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', event => {
  // cache: 'reload' skips the browser's HTTP cache, so we store the files as deployed.
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(SHELL.map(url => new Request(url, { cache: 'reload' })))));
  // No skipWaiting() here: the page asks the user first (see js/pwa.js).
});

self.addEventListener('message', event => {
  if (event.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys
        .filter(key => key.startsWith('iwp-shell-') && key !== CACHE)
        .map(key => caches.delete(key))))
      .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== location.origin) return; // APIs: network as usual

  // The app's own files: from this version's cache, falling back to the network.
  event.respondWith(
    caches.open(CACHE)
      .then(cache => cache.match(event.request, { ignoreSearch: true }))
      .then(hit => hit || fetch(event.request)));
});
