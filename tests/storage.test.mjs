import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { connect } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { APP_VERSION } from '../version.mjs'
import { app } from '../server/app.mjs'
import { openStore } from '../server/store.mjs'
import { defaults } from '../shared/morse.mjs'

const record = {
  id: 'a'.repeat(32),
  mode: 'listen',
  speed: 20,
  spacing: 10,
  seconds: 18,
  rows: [
    { target: 'K', answer: 'K' },
    { target: 'M', answer: 'K' }
  ]
}

test('first boot, restart, transaction rollback, retry and settings conflict', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'school-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'school.sqlite')
  let db = openStore(path)
  assert.deepEqual(db.state().settings, defaults)
  db.settings({ revision: 0, settings: { ...defaults, goal: 5 } })
  assert.throws(() => db.settings({ revision: 0, settings: defaults }), /Reload/)
  assert.throws(() => db.finish({ ...record, mode: 'lesson' }))
  db.finish(record)
  db.close()
  db = openStore(path)
  db.finish(record)
  const { settings, sessions } = db.state()
  assert.equal(settings.goal, 5)
  assert.equal(sessions.length, 1)
  assert.equal(sessions[0].hits, 1)
  assert.equal(sessions[0].xp, 2)
  assert.ok(!('rows' in sessions[0]))
  db.close()
})
test('HTTP health, version, input bounds, same-origin writes and parallel retries', async (t) => {
  const db = openStore(':memory:')
  const server = app(db).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
    db.close()
  })
  const url = 'http://127.0.0.1:' + server.address().port
  const call = (body, headers = {}) =>
    fetch(url + '/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body)
    })
  assert.deepEqual(await (await fetch(url + '/api/health')).json(), { ok: true, version: APP_VERSION })
  assert.equal((await fetch(url + '/pyproject.toml')).status, 404)
  assert.equal((await call(record, { 'Content-Type': 'text/plain' })).status, 403)
  assert.equal((await call(record, { 'Sec-Fetch-Site': 'cross-site' })).status, 403)
  assert.equal((await call({ large: 'a'.repeat(18000) })).status, 413)
  for (const body of [
    null,
    [],
    {},
    { ...record, mode: 'daily' },
    { ...record, mode: '__proto__' },
    { ...record, rows: [null] },
    { ...record, seconds: -1 },
    { ...record, rows: [{ target: '%', answer: '' }] }
  ]) {
    assert.equal((await call(body)).status, 400)
  }
  const attempts = await Promise.all([call(record), call(record)])
  for (const r of attempts) assert.equal((await r.json()).sessions.length, 1)
  assert.equal(db.state().sessions.length, 1)
})

test('shutdown closes the database despite a browser’s unused connection', { timeout: 10000 }, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'school-'))
  const path = join(dir, 'school.sqlite')
  const child = spawn(process.execPath, ['server/index.mjs'], {
    env: { ...process.env, PORT: '0', HOST: '127.0.0.1', DB_PATH: path },
    stdio: ['ignore', 'pipe', 'inherit']
  })
  t.after(() => {
    child.kill('SIGKILL')
    rmSync(dir, { recursive: true, force: true })
  })
  const [ready] = await once(child.stdout, 'data')
  const spare = connect(Number(/port (\d+)/.exec(ready)[1]), '127.0.0.1')
  spare.on('error', () => {})
  await once(spare, 'connect')
  child.kill('SIGTERM')
  assert.deepEqual(await once(child, 'exit'), [0, null])
  assert.equal(existsSync(path + '-wal'), false)
})
