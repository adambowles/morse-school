import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults, plan } from '../shared/morse.mjs'

async function capture(t) {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const calls = []
  globalThis.document = { hidden: false }
  navigator.vibrate = (pattern) => {
    calls.push(pattern)
    return true
  }
  const vibration = await import('../src/vibration.mjs')
  t.after(() => {
    vibration.stopVibration()
    delete navigator.vibrate
    delete globalThis.document
  })
  return { calls, ...vibration }
}

test('vibration follows the audio lead-in, dits, dahs and Farnsworth gaps', async (t) => {
  const { calls, vibrateNotes } = await capture(t)
  const { notes } = plan('KM KM', defaults)
  const origin = Date.now() + 45
  vibrateNotes(notes, () => (Date.now() - origin) / 1000)
  t.mock.timers.tick(44)
  assert.deepEqual(calls, [])
  t.mock.timers.tick(1)
  const km = [180, 60, 60, 60, 180, 891, 180, 60, 180]
  assert.deepEqual(calls, [km])
  t.mock.timers.tick(3927)
  assert.equal(calls.length, 1)
  t.mock.timers.tick(3)
  assert.deepEqual(calls, [km, km])
})

test('a long transmission keeps every pulse within the browser pattern limit', async (t) => {
  const { calls, vibrateNotes } = await capture(t)
  const { notes } = plan('????? '.repeat(5), { speed: 37, spacing: 23 })
  const elapsed = () => Date.now() / 1000
  vibrateNotes(notes, elapsed)
  for (let i = 0; i < notes.length; i += 5) {
    t.mock.timers.tick(Math.ceil(notes[i].start * 1000) - Date.now() + 1)
    const pattern = calls[i / 5]
    assert.equal(pattern.length, 9)
    let time = notes[i].start * 1000
    for (let j = 0; j < pattern.length; j++) {
      const note = notes[i + Math.floor(j / 2)]
      if (j % 2 === 0) assert.ok(Math.abs(time - note.start * 1000) < 1)
      time += pattern[j]
      if (j % 2 === 0) assert.ok(Math.abs(time - (note.start + note.duration) * 1000) < 1)
    }
  }
})

test('stopping cancels both a pending start and the rest of a playing message', async (t) => {
  const { calls, vibrateNotes, stopVibration } = await capture(t)
  const { notes } = plan('KM KM', defaults)
  vibrateNotes(notes, () => (Date.now() - 45) / 1000)
  stopVibration()
  t.mock.timers.tick(100)
  assert.deepEqual(calls, [])
  vibrateNotes(notes, () => (Date.now() - 100) / 1000)
  stopVibration()
  t.mock.timers.tick(4000)
  assert.equal(calls.length, 2)
  assert.equal(calls[1], 0)
})

test('blocked vibration is harmless and never retries the rest of a message', async (t) => {
  const { vibrateNotes, vibrateKey } = await capture(t)
  const { notes } = plan('KM KM', defaults)
  function blocked() {
    throw new Error('Blocked')
  }
  for (const denied of [() => false, blocked]) {
    navigator.vibrate = t.mock.fn(denied)
    const origin = Date.now()
    vibrateNotes(notes, () => (Date.now() - origin) / 1000)
    t.mock.timers.tick(4000)
    assert.equal(navigator.vibrate.mock.callCount(), 1)
    vibrateKey(2000)
    assert.equal(navigator.vibrate.mock.callCount(), 2)
  }
})
