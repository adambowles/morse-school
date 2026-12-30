// Store the last confirmed profile and the outstanding work together. Each
// change reads the latest copy under the IndexedDB write lock. A second tab
// cannot overwrite a newer queue with the result of a slow network request.
export function profileTransaction(update) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('morse-school', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('profile')
    open.onerror = () => reject(open.error)
    open.onblocked = () => reject(Error('Close other Morse School tabs and retry.'))
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('profile', update ? 'readwrite' : 'readonly')
      const store = tx.objectStore('profile')
      const request = store.get('learner')
      let value
      request.onsuccess = () => {
        try {
          value = request.result
          if (update) {
            value = update(value)
            store.put(value, 'learner')
          }
        } catch (error) {
          tx.abort()
          reject(error)
        }
      }
      tx.oncomplete = () => resolve(value)
      tx.onabort = () => reject(tx.error)
      db.close()
    }
  })
}

let registration
// An installed app can stay open for days, so look for a new build whenever it
// comes back to the front. The browser only checks by itself when a page loads.
export function checkShell() {
  registration?.update().catch(() => {})
}

export async function installShell(notify) {
  if (!window.isSecureContext) return notify('https')
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return notify('unavailable')
  try {
    // An existing worker can control an offline launch even if the browser
    // cannot check for a newer version of sw.js.
    let controlled = !!navigator.serviceWorker.controller
    if (controlled) notify('ready')
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      // The first worker takes over the page that installed it. Any later one is an update.
      if (controlled) notify('updated')
      controlled = true
    })
    registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' })
    const worker = registration.installing
    if (worker) {
      worker.addEventListener('statechange', () => {
        if (worker.state === 'redundant' && !registration.active) notify('unavailable')
      })
    }
    await navigator.serviceWorker.ready
    notify((shell) => (shell === 'updated' ? shell : 'ready'))
  } catch {
    if (!navigator.serviceWorker.controller) notify('unavailable')
  }
}
