/* The production build fills this list with the complete versioned app shell. */
const VERSION = '5447200557b8e134'
const FILES = ["./assets/index-CiaewD7q.css","./assets/index-DIJaMGAq.js","./data/bundle.enc","./favicon.svg","./icons/apple-touch-icon.png","./icons/icon-192.png","./icons/icon-512.png","./index.html","./manifest.webmanifest","./study-cat.svg"]
const PREFIX = 'ganonyang:' + self.registration.scope + ':'
const CACHE = PREFIX + VERSION
const local = path => new URL(path, self.registration.scope).href

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(
    FILES.map(path => new Request(local(path), { cache: 'reload' }))
  )))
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
