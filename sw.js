'use strict';
// Bump VERSION on each release to refresh the complete offline app shell.
// Include scope in the cache name so sibling Pages apps cannot clear it.
const VERSION = '1.0.0';
const PREFIX = `milaqqin-${self.registration.scope}-`;
const CACHE = PREFIX + VERSION;
const SHELL = new URL('./index.html', self.registration.scope).href;
const ASSETS = ['./index.html', './app.css', './app.js', './manifest.json',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './icons/apple-touch-icon.png',
  './fonts/ibm-plex-sans-arabic-arabic-400-normal.woff2', './fonts/ibm-plex-sans-arabic-arabic-600-normal.woff2',
  './fonts/ibm-plex-sans-arabic-latin-400-normal.woff2', './fonts/ibm-plex-sans-arabic-latin-600-normal.woff2'
].map((path) => new URL(path, self.registration.scope).href);
const appEntry = new Set([self.registration.scope, SHELL]);
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, {cache: 'reload'})))));
  // Let open tabs finish on their existing version before activating a new one.
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    await Promise.all((await caches.keys()).filter((name) => name.startsWith(PREFIX) && name !== CACHE).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const path = url.origin + url.pathname;
  const key = event.request.mode === 'navigate' && appEntry.has(path) ? SHELL : ASSETS.includes(path) ? path : null;
  if (!key) return;
  // Only app files enter Cache Storage, never scripts pasted by the user or videos.
  event.respondWith((async () => (await (await caches.open(CACHE)).match(key)) || fetch(event.request))());
});
