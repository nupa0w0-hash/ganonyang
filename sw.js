/* The production build fills this list with the complete versioned app shell. */
const VERSION = '89639131f702b53a'
const FILES = ["./assets/index-CB9CmQKB.css","./assets/index-Cvx8nJEV.js","./data/bundle.enc","./data/figures.enc","./data/lessons.enc","./favicon.svg","./icons/apple-touch-icon.png","./icons/icon-192.png","./icons/icon-512.png","./index.html","./manifest.webmanifest","./study-cat.svg"]
const PREFIX = 'ganonyang:' + self.registration.scope + ':'
const CACHE = PREFIX + VERSION
const local = path => new URL(path, self.registration.scope).href

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    await cache.addAll(FILES.map(path => new Request(local(path), { cache: 'reload' })))
    // Allow a normal refresh to upgrade installed copies, even with another tab open.
    await self.skipWaiting()
  })())
})
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return
  event.respondWith((async () => {
    const cache = await caches.open(CACHE)
    const request = event.request.mode === 'navigate' ? local('./index.html') : event.request
    return (await cache.match(request)) || fetch(event.request)
  })())
})
