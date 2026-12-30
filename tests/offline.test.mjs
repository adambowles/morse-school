import test from 'node:test'
import assert from 'node:assert/strict'
import { openStore } from '../server/store.mjs'
import { prompts, seeded } from '../shared/drills.mjs'
import { defaults } from '../shared/morse.mjs'
import { progress, scoreAttempt } from '../shared/progress.mjs'
import { preview, reconcile } from '../src/sync.mjs'

const zone = 'Europe/London'
const now = Date.parse('2026-07-11T08:00Z')
const start = Date.parse('2026-07-09T22:59Z')
function attempt(id, completedAt, mode = 'lesson', lesson = 1) {
  const config = { mode, lesson, day: '2026-07-09' }
  return {
    ...config,
    id: id.repeat(32),
    speed: 20,
    spacing: 8,
    seconds: 40,
    completedAt,
    rows: prompts(config, seeded(id)).map((target) => ({ target, answer: target }))
  }
}

test('late uploads keep London practice days, including a daily round that crosses midnight', (t) => {
  const db = openStore(':memory:', zone, () => now)
  t.after(() => db.close())
  const daily = attempt('a', start, 'daily')
  const afterMidnight = attempt('b', start + 60000, 'daily')
  db.finish(attempt('c', now))
  db.finish(afterMidnight)
  db.finish(daily)
  db.finish({ ...daily, completedAt: now })
  const { sessions, day } = db.state()
  assert.deepEqual(
    sessions.map((s) => s.day),
    ['2026-07-09', '2026-07-10', '2026-07-11']
  )
  assert.deepEqual(
    sessions.map((s) => s.bonus),
    [true, false, false]
  )
  assert.equal(progress(sessions, day).streak, 3)
  assert.equal(scoreAttempt(attempt('a', now + 86400000), [], zone, now).day, day)
  for (const bad of [-1, null, 'yesterday', Infinity, 1.5])
    assert.throws(() => db.finish(attempt('e', bad)), RangeError)
  assert.equal(db.state().sessions.length, 3)
})

test('queued lessons unlock in sequence and rebase on another device’s one-time awards', (t) => {
  const db = openStore(':memory:', zone, () => now)
  t.after(() => db.close())
  const pending = [attempt('a', start), attempt('b', start + 1000, 'lesson', 2), attempt('c', start, 'daily')]
  const local = { server: db.state(), pending }
  const initial = preview(local, now)
  assert.equal(progress(initial.sessions, initial.day).lesson, 3)
  assert.equal(initial.sessions.filter((s) => s.newLesson).length, 2)
  // An independent device passed the same lesson and earned the same daily bonus.
  db.finish(attempt('d', start, 'lesson'))
  db.finish(attempt('e', start, 'daily'))
  const expected = preview(reconcile(local, db.state()), now)
  assert.equal(expected.sessions.filter((s) => s.newLesson).length, 2)
  assert.equal(expected.sessions.filter((s) => s.bonus).length, 1)
  for (const record of pending) {
    db.finish({ ...record, xp: 99999, passed: true })
    db.finish(record)
  }
  assert.deepEqual(db.state(), expected)
  assert.equal(reconcile(local, db.state()).pending.length, 0)
})

test('lost acknowledgements remove only confirmed results and matching settings', (t) => {
  const db = openStore(':memory:', zone, () => now)
  t.after(() => db.close())
  const first = attempt('1', start)
  const next = attempt('2', now)
  const edit = { revision: 0, settings: { ...defaults, goal: 7 } }
  const local = { pending: [first, next], server: db.state(), edit }
  db.finish(first)
  const updated = reconcile(local, db.state())
  assert.deepEqual(updated.pending, [next])
  assert.deepEqual(updated.edit, edit)
  db.settings(edit)
  db.finish(next)
  const synced = reconcile(updated, db.state())
  assert.equal(synced.edit, null)
  assert.deepEqual(synced.pending, [])
  assert.deepEqual(preview(synced, now), db.state())
})

test('a newer edit follows this device’s own save, but not another device’s', (t) => {
  const db = openStore(':memory:', zone, () => now)
  t.after(() => db.close())
  const first = { revision: 0, settings: { ...defaults, goal: 20 } }
  const second = { revision: 0, settings: { ...defaults, goal: 25 } }
  const waiting = reconcile({ pending: [], edit: second, sent: first }, db.state())
  assert.equal(waiting.edit.revision, 0)
  db.settings(first)
  // The reply to the first save was late or lost while the second was made.
  const followed = reconcile(waiting, db.state())
  assert.deepEqual(followed.edit, { ...second, revision: 1 })
  // A form opened before the reply but saved after it still follows on.
  const late = reconcile(reconcile({ pending: [], edit: first, sent: first }, db.state()), db.state())
  assert.equal(late.edit, null)
  assert.equal(reconcile({ ...late, edit: second }, db.state()).edit.revision, 1)
  // Changing back before the first save lands must still undo it.
  const start = { settings: defaults, revision: 0, sessions: [] }
  const undo = reconcile({ pending: [], edit: { revision: 0, settings: defaults }, sent: first }, start)
  assert.deepEqual(undo.edit, { revision: 0, settings: defaults })
  assert.deepEqual(reconcile(undo, db.state()).edit, { revision: 1, settings: defaults })
  // Another device saved in between, so the learner has to choose.
  db.settings({ revision: 1, settings: { ...defaults, goal: 30 } })
  assert.equal(reconcile({ ...waiting, edit: second }, db.state()).edit.revision, 0)
  assert.equal(reconcile({ ...late, edit: second }, db.state()).edit.revision, 0)
})

test('a missing prerequisite after a restore does not discard a queued lesson or block practice', (t) => {
  const db = openStore(':memory:', zone, () => now)
  t.after(() => db.close())
  const locked = attempt('2', now, 'lesson', 2)
  const local = { server: db.state(), pending: [locked, attempt('3', now, 'daily')] }
  assert.deepEqual(
    preview(local, now).sessions.map((s) => s.mode),
    ['daily']
  )
  db.finish(attempt('1', start))
  const restored = reconcile(local, db.state())
  assert.equal(preview(restored, now).sessions.filter((s) => s.passed).length, 2)
})
