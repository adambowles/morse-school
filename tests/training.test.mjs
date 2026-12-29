import test from 'node:test'
import assert from 'node:assert/strict'
import {
  codes,
  course,
  defaults,
  decode,
  introduced,
  lessons,
  letters,
  numbers,
  order,
  plan,
  punctuation,
  markFor,
  validSettings
} from '../shared/morse.mjs'
import { prompts, seeded } from '../shared/drills.mjs'
import { align, dayAt, progress, score, shiftDay } from '../shared/progress.mjs'

const day = '2026-12-29'
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, a + ' != ' + b)
function session(mode, options = {}, misses = 0) {
  const config = { mode, pool: 'KM', lesson: 1, day, ...options }
  const list = prompts(config, seeded('exercise'))
  const questions = mode === 'benchmark' ? [list.join(' ')] : list
  return {
    id: 'f'.repeat(32),
    mode,
    day,
    seconds: 65,
    speed: 20,
    spacing: 8,
    lesson: config.lesson,
    rows: questions.map((target, i) => ({
      target,
      answer: i < misses ? '' : mode === 'send' ? codes[target] : target
    }))
  }
}

test('41 unique International Morse symbols round-trip through the keyer', () => {
  assert.equal(lessons, 40)
  assert.equal(order.length, 41)
  assert.deepEqual(new Set(order), new Set(letters + numbers + punctuation))
  for (const c of order) assert.equal(decode(codes[c]), c)
  assert.equal(codes.K, '-.-')
  assert.equal(codes.M, '--')
  assert.equal(codes['?'], '..--..')
  assert.equal(decode('--------'), undefined)
})

test('PARIS including trailing word space has precisely the configured word speed', () => {
  for (const speed of [10, 15, 20, 25, 40])
    for (const spacing of [3, 8, speed]) {
      const { end, gap, dit } = plan('PARIS', { speed, spacing })
      close(end + 7 * gap, 60 / spacing)
      close(dit, 1.2 / speed)
      if (speed === spacing) close(dit, gap)
    }
})
test('intra-character, letter and word gaps do not double count', () => {
  const { notes, dit, gap } = plan('a e   t', defaults)
  assert.equal(notes.length, 4)
  close(notes[0].duration, dit)
  close(notes[1].duration, 3 * dit)
  close(notes[1].start, 2 * dit)
  close(notes[2].start, 5 * dit + 7 * gap)
  close(notes[3].start, 6 * dit + 14 * gap)
  close(plan('EE', defaults).notes[1].start, dit + 3 * gap)
})
test('straight key splits dits and dahs at two units', () => {
  assert.equal(markFor(199, 12), '.')
  assert.equal(markFor(200, 12), '-')
  assert.equal(markFor(125, 20), '-')
})
test('settings enforce numeric limits and effective speed', () => {
  assert.ok(validSettings(defaults))
  for (const invalid of [
    { pitch: -1 },
    { spacing: 21 },
    { speed: '20' },
    { goal: 0 },
    { advance: 1 },
    { extra: 0 },
    { keySpeed: NaN }
  ]) {
    assert.equal(validSettings({ ...defaults, ...invalid }), false)
  }
})
test('every course level can be passed and introduces the right sounds', () => {
  const history = []
  for (let lesson = 1; lesson <= lessons; lesson++) {
    const record = session('lesson', { lesson })
    assert.equal(record.rows.length, 10)
    const chars = record.rows.map((r) => r.target).join('')
    assert.ok([...chars].every((c) => course(lesson).includes(c)))
    for (const c of introduced(lesson)) assert.ok([...chars].filter((x) => x === c).length >= 3)
    const result = score(record, history, day)
    assert.equal(result.passed, true)
    assert.equal(result.newLesson, true)
    history.push(result)
    assert.equal(progress(history, day).lesson, Math.min(lesson + 1, 40))
  }
  assert.equal(progress(history, day).completed, 40)
})
test('exact prompt pass threshold, locked lessons and one-time award', () => {
  assert.throws(() => score(session('lesson', { lesson: 2 }), [], day))
  const fail = score(session('lesson', {}, 2), [], day)
  assert.equal(fail.passed, false)
  const pass = score(session('lesson', {}, 1), [fail], day)
  assert.equal(pass.passed, true)
  const again = score(session('lesson', {}, 1), [pass], day)
  assert.equal(pass.xp - again.xp, 30)
  assert.equal(progress([pass], day).dailyLesson, 1)
  assert.equal(progress([pass], shiftDay(day, 1)).dailyLesson, 2)
})
test('daily challenge is reproducible and bonus paid once on the correct day', () => {
  const record = session('daily', {}, 2)
  assert.deepEqual(record.rows, session('daily', {}, 2).rows)
  assert.equal(score(session('daily', {}, 3), [], day).bonus, false)
  const win = score(record, [], day)
  assert.equal(win.bonus, true)
  assert.equal(score(record, [win], day).xp, win.xp - 50)
  assert.equal(score(record, [], shiftDay(day, 1)).bonus, false)
  record.rows[0].target = 'FAKE'
  assert.throws(() => score(record, [], day))
})
test('word and call-sign drills are playable, including longest round', () => {
  const phrases = { mode: 'words', level: 'phrases', count: 20 }
  assert.equal(new Set(prompts(phrases, () => 0)).size, 20)
  assert.throws(() => prompts({ ...phrases, count: 21 }), RangeError)
  for (const level of ['short', 'long', 'phrases']) {
    const s = session('words', { level, count: 20 })
    assert.equal(new Set(s.rows.map((r) => r.target)).size, 20)
    assert.equal(score(s, [], day).hits, 20)
  }
  for (const row of session('calls').rows) assert.match(row.target, /^[A-Z]{1,2}\d[A-Z]{2,3}$/)
})
test('deletions and insertions preserve subsequent correct letters', () => {
  assert.deepEqual(align('ABC', 'AC'), [
    ['A', 'A'],
    ['B', ''],
    ['C', 'C']
  ])
  assert.deepEqual(align('ABC', 'ANBC'), [
    ['A', 'A'],
    ['', 'N'],
    ['B', 'B'],
    ['C', 'C']
  ])
  const s = session('listen', { size: 4, count: 1 })
  s.rows[0] = { target: 'MKMK', answer: 'MMK' }
  assert.deepEqual(score(s, [], day).stats, { K: [1, 2], M: [2, 2] })
})
test('sending, weak character recovery and speed records remain distinct', () => {
  const s = score(session('send'), [], day)
  assert.equal(s.hits, 10)
  assert.deepEqual(progress([s], day).totals, {})
  const bad = score(session('listen', { pool: 'K' }, 10), [], day)
  const good = score(session('listen', { pool: 'K' }), [], day)
  assert.deepEqual(progress([bad], day).weak, ['K'])
  assert.deepEqual(progress([bad, good, good, good, good], day).weak, [])
  const test = session('benchmark')
  const row = test.rows[0]
  row.answer = row.target.replaceAll(' ', '').slice(0, 22)
  assert.equal(progress([good, score(test, [], day)], day).speed, 0)
  row.answer = row.target.replaceAll(' ', '').slice(0, 23)
  assert.equal(progress([score(test, [], day)], day).speed, 8)
})
test('London midnight, DST, yesterday grace and broken streak', () => {
  assert.equal(dayAt(Date.parse('2026-07-09T23:15:00Z'), 'Europe/London'), '2026-07-10')
  assert.equal(shiftDay('2026-03-29', 1), '2026-03-30')
  const history = [-3, -2, -2, -1].map((n) => score(session('listen'), [], shiftDay(day, n)))
  assert.equal(progress(history, day).streak, 3)
  assert.equal(progress(history, shiftDay(day, 1)).streak, 0)
  history.push(score(session('send'), [], shiftDay(day, 1)))
  const p = progress(history, shiftDay(day, 1))
  assert.equal(p.streak, 1)
  assert.equal(p.longest, 3)
  assert.equal(p.days[shiftDay(day, -2)], 130)
})
test('survival ramps every four prompts and stops on the third missed group', () => {
  const full = session('survival')
  assert.deepEqual(
    full.rows.map((r) => r.target.length),
    [1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5]
  )
  const win = score(full, [], day)
  assert.equal(progress([win], day).survivalBest, 20)
  const lost = session('survival', {}, 3)
  assert.throws(() => score(lost, [], day))
  lost.rows.length = 3
  assert.equal(score(lost, [], day).hits, 0)
  lost.rows.length = 2
  assert.throws(() => score(lost, [], day))
})
