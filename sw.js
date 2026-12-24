/* The production build fills this list with the complete versioned app shell. */
const VERSION = '51b1c91225a9a971'
const FILES = ["./assets/index-Cdi3z8gd.js","./assets/index-DbA6EMO2.css","./data/bundle.enc","./data/extra-dabin.enc","./data/extra-figures.enc","./data/extra-pacific.enc","./data/extra-piltong.enc","./data/figures.enc","./data/high-yield.enc","./data/lessons.enc","./data/summaries.enc","./favicon.svg","./icons/apple-touch-icon.png","./icons/icon-192.png","./icons/icon-512.png","./index.html","./manifest.webmanifest","./study-cat.svg"]
const PREFIX = 'ganonyang:' + self.registration.scope + ':'
const CACHE = PREFIX + VERSION
const local = path => new URL(path, self.registration.scope).href
// Vite lists only files present in this build. The original bundle is required to unlock.
const optional = new Set(FILES.filter(path =>
  path.startsWith('./data/') && path.endsWith('.enc') && path !== './data/bundle.enc'
).map(local))

const MIN_ENC_BYTES = 28

async function fetchPack(cache, request, installing = false) {
  const response = await fetch(request)
  // Some static hosts reply to a missing file with the HTML app shell or truncated payloads.
  if (response.status === 200 && !response.headers.get('content-type')?.toLowerCase().includes('text/html')) {
    const length = response.headers.get('content-length')
    if (length !== null && /^\d+$/.test(length) && Number(length) < MIN_ENC_BYTES) {
      return response
    }
    const probe = response.clone()
    const toCache = installing ? response : response.clone()
    try {
      const size = (await probe.arrayBuffer()).byteLength
      if (size >= MIN_ENC_BYTES) {
        await cache.put(request, toCache)
      } else if (!installing) {
        toCache.body?.cancel().catch(() => {})
      }
    } catch {
      if (!installing) toCache.body?.cancel().catch(() => {})
      // Quota or cache errors must not prevent online study.
    }
  }
  return response
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    const required = FILES.map(local).filter(url => !optional.has(url))
    await cache.addAll(required.map(url => new Request(url, { cache: 'reload' })))
    await Promise.allSettled([...optional].map(url =>
      fetchPack(cache, new Request(url, { cache: 'reload', signal: AbortSignal.timeout?.(25000) }), true)
    ))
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
    const bypassCache = optional.has(request.url) && event.request.cache === 'reload'
    if (bypassCache) {
      // Never re-cache a reload retry directly; let the app validate/decrypt it first.
      return fetch(event.request)
    }
    const cached = await cache.match(request)
    if (cached) return cached
    // Retry failed precaches on demand while keeping unrelated requests out of the cache.
    return optional.has(request.url) ? fetchPack(cache, request) : fetch(event.request)
  })())
})
