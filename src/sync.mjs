import { validSettings } from '../shared/morse.mjs'
import { byTime, dayAt, scoreAttempt } from '../shared/progress.mjs'
import { profileTransaction } from './local.mjs'

const same = (a, b) => Object.keys(a).every((k) => a[k] === b[k])

// Acknowledgement is by session ID, never by the number sent. This also
// covers a lost response after the server has already committed a write.
export function reconcile(local, server) {
  const ids = new Set(server.sessions.map((s) => s.id))
  const pending = (local?.pending || []).filter((record) => !ids.has(record.id))
  const { sent } = local || {}
  // An earlier save may still be on its way, so matching the server isn't final.
  const sending = !!sent && server.revision === sent.revision
  let edit = local?.edit
  if (edit && !sending && same(edit.settings, server.settings)) edit = null
  // The newer revision may be this device's own last save. An edit started
  // before that reply arrived follows on from it and isn't a conflict.
  const ours = sent && server.revision === sent.revision + 1 && same(sent.settings, server.settings)
  if (edit && ours && edit.revision === sent.revision) edit = { ...edit, revision: server.revision }
  return { server, pending, edit, sent: ours || sending ? sent : null }
}

export function preview({ server, pending, edit }, now = Date.now()) {
  const sessions = [...server.sessions]
  for (const record of pending) {
    try {
      sessions.push(scoreAttempt(record, sessions, server.zone, now))
    } catch (error) {
      // A restored server backup may lack a prerequisite. Keep the raw
      // attempt queued, but don't award it or block the remaining practice.
      if (!(error instanceof RangeError)) throw error
    }
  }
  return {
    ...server,
    day: dayAt(now, server.zone),
    settings: edit?.settings ?? server.settings,
    sessions: sessions.sort(byTime)
  }
}

async function api(path, body) {
  const response = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    signal: AbortSignal.timeout(10000),
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  })
  const data = await response.json()
  if (!response.ok) {
    const error = Error(data.error || 'Could not save. Try again.')
    error.status = response.status
    throw error
  }
  if (!Array.isArray(data.sessions) || !validSettings(data.settings)) throw Error('Invalid profile')
  return data
}

export function createSchool(render) {
  let local, running, again, problem
  let storage = true
  let offline = !navigator.onLine
  function publish() {
    const conflict = local?.edit && local.edit.revision !== local.server.revision
    const state = local && preview(local)
    const unscored = state && state.sessions.length < local.server.sessions.length + local.pending.length
    render({
      state,
      pending: local?.pending.length || 0,
      editing: !!local?.edit,
      conflict: conflict && local.server.settings,
      offline,
      problem: problem || (unscored && 'A saved attempt needs earlier progress to sync.'),
      storage
    })
  }
  async function commit(update) {
    if (!storage) return false
    try {
      local = await profileTransaction(update)
    } catch {
      // Browser storage can be disabled or run out of space mid-session.
      // Fall back to an acknowledged server save, never a memory-only save.
      storage = false
      publish()
      return false
    }
    publish()
    return true
  }
  async function accept(server) {
    offline = false
    problem = ''
    if (await commit((latest) => reconcile(latest, server))) return
    local = reconcile(local, server)
    publish()
  }
  async function flush() {
    try {
      await accept(await api('state'))
      // A passed lesson can unlock the next pending one. Submit in order
      // and let SQLite validate the answers and award one-time bonuses.
      let rejected
      for (const record of local.pending) {
        try {
          await accept(await api('sessions', record))
        } catch (error) {
          // A refused attempt remains on the device for retry. Don't hold
          // unrelated drills or settings behind a validation error.
          if (error.status !== 400) throw error
          rejected = error
        }
      }
      const { edit, server } = local
      if (edit && edit.revision === server.revision) {
        try {
          await commit((latest) => ({ ...latest, sent: edit }))
          await accept(await api('settings', edit))
        } catch (error) {
          if (error.status !== 400) throw error
          // Another device may have saved between GET and POST.
          await accept(await api('state'))
          if (local.edit?.revision === local.server.revision) throw error
        }
      }
      if (rejected) throw rejected
    } catch (error) {
      offline = !error.status
      problem = error.status ? error.message : ''
      publish()
    }
  }
  function sync() {
    if (running) {
      again = true
      return running
    }
    running = flush().finally(() => {
      running = null
      if (again) {
        again = false
        sync()
      }
    })
    return running
  }
  async function load() {
    try {
      local = await profileTransaction()
    } catch {
      storage = false
    }
    if (local) publish()
    await sync()
  }
  async function submit(record) {
    const state = preview(local)
    if (state.sessions.some((s) => s.id === record.id)) return sync()
    scoreAttempt(record, state.sessions, state.zone)
    const saved = await commit((current) => {
      if (![...current.server.sessions, ...current.pending].some((s) => s.id === record.id))
        current.pending.push(record)
      return current
    })
    if (!saved) return accept(await api('sessions', record))
    sync()
  }
  async function save(settings, revision) {
    if (!validSettings(settings)) throw Error('Check your settings and try again.')
    const edit = { settings, revision }
    const saved = await commit((current) => reconcile({ ...current, edit }, current.server))
    if (!saved) return accept(await api('settings', edit))
    sync()
  }
  async function resolveSettings(settings) {
    const { revision } = local.server
    const saved = await commit((current) => {
      if (current.edit && current.server.revision === revision)
        current.edit = settings ? { settings, revision } : null
      return current
    })
    if (!saved) throw Error('Cannot store this choice. Check browser storage and reload.')
    sync()
  }
  function disconnect() {
    offline = true
    publish()
  }
  return { load, sync, submit, save, resolveSettings, disconnect }
}
