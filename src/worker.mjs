// Vite supplies the list and content fingerprint in sw.js. Install a whole build
// before replacing the previous one, even if the connection drops mid-update.
const prefix = 'morse-school-shell-'
const name = prefix + build.id
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(name)
      .then((cache) => cache.addAll(build.assets.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  )
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await self.clients.claim()
      for (const key of await caches.keys()) {
        if (key.startsWith(prefix) && key !== name) await caches.delete(key)
      }
    })()
  )
})

// Only the fixed app files belong in Cache Storage. The profile and all
// writes go directly to the server, with offline handling in the page.
self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin) return
  const path = url.pathname === '/' ? '/index.html' : url.pathname
  if (!build.assets.includes(path)) return
  event.respondWith(caches.match(path, { cacheName: name }).then((hit) => hit || fetch(request)))
})
