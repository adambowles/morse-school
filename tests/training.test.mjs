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
import { fewestWords, prompts, reviewPool, seeded, wordList } from '../shared/drills.mjs'
import { combo, endlessPrompts, joined, misses, nextBatch } from '../shared/endless.mjs'
import { align, dayAt, poolKey, progress, score, shiftDay } from '../shared/progress.mjs'

const day = '2026-12-29'
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, a + ' != ' + b)
function session(mode, options = {}, misses = 0, seed = 'exercise') {
  const config = { mode, pool: 'KM', lesson: 1, day, ...options }
  const list = prompts(config, seeded(seed))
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
test('first lesson pass threshold, locked lessons and one-time award', () => {
  assert.throws(() => score(session('lesson', { lesson: 2 }), [], day))
  const fail = score(session('lesson', {}, 2), [], day)
  assert.equal(fail.passed, false)
  const pass = score(session('lesson', {}, 1), [fail], day)
  assert.equal(pass.passed, true)
  const again = score(session('lesson', {}, 1), [pass], day)
  assert.equal(pass.xp - again.xp, 30)
})
test('practice follows attempted lessons, not the next unlocked lesson', () => {
  const pass = score(session('lesson'), [], day)
  const next = progress([pass], day)
  assert.equal(next.lesson, 2)
  assert.equal(course(next.practiceLesson), 'KM')
  assert.equal(progress([pass], shiftDay(day, 1)).dailyLesson, 1)
  const skipped = score(session('lesson', { lesson: 2 }, 10), [pass], day)
  const before = progress([pass, skipped], day)
  assert.equal(before.practiceLesson, 1)
  assert.ok(!before.weak.includes('U'))
  const tried = score(session('lesson', { lesson: 2 }, 3), [pass], day)
  const history = [pass, tried]
  assert.equal(tried.passed, false)
  assert.equal(course(progress(history, day).practiceLesson), 'KMU')
  assert.equal(progress(history, day).dailyLesson, 1)
  assert.equal(progress(history, shiftDay(day, 1)).dailyLesson, 2)
})
test('a lone weak sound gets a familiar contrast and both actually play', () => {
  assert.equal(reviewPool([], 1), '')
  assert.equal(reviewPool(['M', 'K'], 1), 'MK')
  for (let lesson = 1; lesson <= lessons; lesson++) {
    const weak = order[lesson]
    const pool = reviewPool([weak], lesson)
    assert.equal(new Set(pool).size, 2)
    assert.ok([...pool].every((c) => course(lesson).includes(c)))
    const list = prompts({ mode: 'review', pool }, seeded('review'))
    assert.equal(list.filter((c) => c === weak).length, 5)
    assert.deepEqual(new Set(list), new Set(pool))
  }
})
test('lessons pass on 90% of characters, whichever groups the misses fall in', () => {
  const unlocked = [{ passed: true, lesson: 18, day }]
  // Lesson 19 sends 44 characters. Drop one from each of the first few groups.
  const attempt = (misses) => {
    const record = session('lesson', { lesson: 19 })
    for (const row of record.rows.slice(0, misses)) row.answer = row.answer.slice(1)
    return score(record, unlocked, day)
  }
  assert.deepEqual([attempt(4).total, attempt(4).matched, attempt(4).hits], [44, 40, 6])
  assert.equal(attempt(4).passed, true)
  assert.equal(attempt(5).passed, false)
  const padded = session('lesson', { lesson: 19 })
  for (const row of padded.rows) row.answer += 'K'
  assert.equal(score(padded, unlocked, day).passed, false)
})
test('missing every new character fails, so a lesson cannot pass on old sounds alone', () => {
  for (let lesson = 2; lesson <= lessons; lesson++) {
    for (let run = 0; run < 25; run++) {
      const record = session('lesson', { lesson }, 0, 'run ' + run)
      const sent = record.rows.map((row) => row.target).join('')
      assert.ok([...sent].filter((c) => c === order[lesson]).length >= sent.length / 6)
      for (const row of record.rows) row.answer = row.target.replaceAll(order[lesson], '')
      assert.equal(score(record, [{ passed: true, lesson: lesson - 1, day }], day).passed, false)
    }
  }
})
test('daily challenge opens differently from one day to the next', () => {
  const first = Array.from(
    { length: 365 },
    (_, i) => prompts({ mode: 'daily', lesson: 12, day: shiftDay(day, i) })[0]
  )
  let run = 1,
    longest = 1
  for (let i = 1; i < first.length; i++) {
    run = first[i] === first[i - 1] ? run + 1 : 1
    longest = Math.max(longest, run)
  }
  assert.ok(longest <= 4, longest + ' days in a row opened with the same signal')
  assert.equal(new Set(first).size, 13)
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
  const phrases = { mode: 'words', level: 'phrases', count: 20, pool: letters }
  assert.equal(new Set(prompts(phrases, () => 0)).size, 20)
  assert.throws(() => prompts({ ...phrases, count: 21 }), RangeError)
  for (const level of ['short', 'long', 'phrases']) {
    const s = session('words', { level, count: 20, pool: letters })
    assert.equal(new Set(s.rows.map((r) => r.target)).size, 20)
    assert.equal(score(s, [], day).hits, 20)
  }
  for (const row of session('calls').rows) assert.match(row.target, /^[A-Z]{1,2}\d[A-Z]{2,3}$/)
})
test('word copy only uses characters from the chosen set', () => {
  assert.deepEqual(wordList('short', course(1)), [])
  assert.throws(() => prompts({ mode: 'words', pool: course(1), count: 5 }), RangeError)
  for (const lesson of [6, 12, 20, 40]) {
    const pool = course(lesson)
    assert.ok(wordList('short', pool).length >= fewestWords)
    for (const word of prompts({ mode: 'words', pool, count: 5 }))
      assert.ok([...word].every((c) => pool.includes(c)))
  }
  assert.ok(wordList('phrases', letters).includes('GOOD MORNING'))
})
test('endless practice keeps supplying full batches, even from a short word list', () => {
  const random = seeded('endless')
  const pool = course(6)
  const few = wordList('short', pool)
  assert.ok(few.length < 20)
  let previous
  for (let i = 0; i < 50; i++) {
    const batch = endlessPrompts({ mode: 'words', level: 'short', pool }, previous, random)
    assert.equal(batch.length, 20)
    assert.ok(batch.every((word, j) => few.includes(word) && word !== (j ? batch[j - 1] : previous)))
    previous = batch.at(-1)
  }
  assert.throws(() => endlessPrompts({ mode: 'words', level: 'short', pool: 'KM' }), RangeError)
  for (const mode of ['listen', 'send', 'calls', 'review'])
    assert.equal(endlessPrompts({ mode, pool: 'KM' }, '', random).length, 20)
})
test('endless batches score as one run, with correct answers in a row carried across', () => {
  const random = seeded('run')
  const id = (n) => n.toString(16).padStart(32, '0')
  const endless = { series: id(1), size: 1, level: 'short', answered: 0, combo: 0, missed: [] }
  let run = { mode: 'listen', pool: 'KM', lesson: 1, id: id(1), rows: [], seconds: 0, endless }
  run.questions = endlessPrompts({ ...run, ...endless }, '', random)
  const sessions = []
  const wrong = [3, 45]
  for (let i = 0; i < 50; i++) {
    const target = run.questions[run.rows.length]
    run.rows.push({ target, answer: wrong.includes(i) ? '' : target })
    run.seconds += 2
    if (run.rows.length === 20 || i === 49) {
      const record = { ...run, speed: 20, spacing: 8, series: endless.series }
      sessions.push(score(record, sessions, day))
      assert.equal(sessions.at(-1).combo, combo(run))
      if (i < 49) run = nextBatch(run, id(i), random)
    }
  }
  assert.deepEqual(
    sessions.map((s) => [s.rounds, s.best, s.xp]),
    [
      [20, 16, 38],
      [20, 36, 50],
      [10, 41, 18]
    ]
  )
  assert.equal(progress(sessions, day).best, 41)
  const other = score(session('listen', { pool: 'K' }), [], day)
  const [whole, separate] = joined([...sessions, other])
  assert.deepEqual(
    [whole.rounds, whole.hits, whole.seconds, whole.best, whole.xp],
    [50, 48, 100, 41, sessions.reduce((n, s) => n + s.xp, 0)]
  )
  assert.deepEqual(separate, other)
  assert.equal(sessions[0].rounds, 20)
  // A miss carries over once per prompt, so it still fits in one drill.
  const missed = misses(run)
  assert.equal(new Set(missed.map((row) => row.target)).size, missed.length)
  assert.ok(missed.length > 0 && missed.every((row) => row.answer === ''))
})
test('only drills can be endless, and a run keeps to one activity', () => {
  const series = 'a'.repeat(32)
  const first = score({ ...session('listen'), series }, [], day)
  assert.throws(() => score({ ...session('send'), series }, [first], day), RangeError)
  for (const mode of ['lesson', 'daily', 'benchmark', 'survival'])
    assert.throws(() => score({ ...session(mode), series }, [], day), RangeError)
  for (const bad of ['', 'A'.repeat(32), 7, null])
    assert.throws(() => score({ ...session('listen'), series: bad }, [], day), RangeError)
  assert.equal('series' in score(session('listen'), [], day), false)
  // Ten perfect prompts earn the bonus as a session, but not as the tail of an endless run.
  assert.equal(score(session('listen'), [], day).xp - first.xp, 10)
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
test('speed suggestions compare like character sets, preserving unlabelled records', () => {
  const old = score({ ...session('benchmark'), spacing: 19 }, [], day)
  const km = score({ ...session('benchmark'), pool: 'MK', spacing: 16 }, [], day)
  const lettersTest = score(
    { ...session('benchmark', { pool: letters }), pool: letters, spacing: 10 },
    [],
    day
  )
  const p = progress([old, km, lettersTest], day)
  assert.equal(p.speed, 19)
  assert.equal(p.speedPool, undefined)
  assert.equal(p.speedByPool.get(poolKey('KM')), 16)
  assert.equal(p.speedByPool.get(poolKey(letters)), 10)
  assert.equal(p.speedByPool.has(poolKey('KMU')), false)
  assert.equal(progress([lettersTest, km], day).speedPool, 'KM')
  for (const invalid of ['K', 'KMK', 'ET', 'K%M', {}]) {
    assert.throws(() => score({ ...session('benchmark'), pool: invalid }, [], day), RangeError)
  }
})
test('weak characters are ones you have been taught or have copied before', () => {
  const miss = session('listen', { pool: 'K', count: 5 }, 5)
  miss.rows[0].target = 'Z'
  const missed = score(miss, [], day)
  assert.deepEqual(progress([missed], day).weak, ['K'])
  const copied = session('listen', { pool: 'Z', count: 5 })
  assert.deepEqual(progress([score(copied, [], day), missed], day).weak, ['K', 'Z'])
})
test('skipping every prompt earns no streak, practice time or achievement', () => {
  const skipped = score(session('listen', {}, 10), [], day)
  assert.equal(skipped.answered, 0)
  const p = progress([skipped], day)
  assert.deepEqual([p.streak, p.time, p.days], [0, 0, {}])
  assert.ok(p.medals.every((medal) => !medal[2]))
  assert.equal(progress([score(session('listen', {}, 9), [], day)], day).streak, 1)
  // Results saved before answers were counted keep their streak.
  delete skipped.answered
  assert.equal(progress([skipped], day).streak, 1)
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
