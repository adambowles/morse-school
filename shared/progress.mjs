import { codes, course, introduced, lessons, order, decode } from './morse.mjs'
import { batchSize, endlessModes, modes, prompts, survivalSize } from './drills.mjs'

export const dayAt = (time, zone) => new Intl.DateTimeFormat('sv-SE', { timeZone: zone }).format(time)
export function shiftDay(day, offset) {
  const date = new Date(day + 'T12:00Z')
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

export function levelAt(sessions, before) {
  // Unlock the next lesson immediately, but introduce its sound in the lesson
  // before using it in drills. A failed attempt still needs review.
  let completed = 0,
    practiceLesson = 1
  for (const s of sessions) {
    if (!s.lesson || (before && s.day >= before)) continue
    if (s.passed) completed = Math.max(completed, s.lesson)
    if (practised(s)) practiceLesson = Math.max(practiceLesson, s.lesson)
  }
  return { completed, practiceLesson, lesson: Math.min(lessons, completed + 1) }
}

// The Koch pass mark. Extra characters count against it.
export const accurate = ({ matched, total }) => matched / total >= 0.9

// "KM" and a custom "MK" measure the same skill. A broader set needs its own best.
export const poolKey = (pool) => [...order].filter((c) => pool.includes(c)).join('')

// Align insertions and omissions so a missed letter doesn't spoil the entire word.
export function align(expected, answer) {
  const costs = Array.from({ length: expected.length + 1 }, (_, i) =>
    Array.from({ length: answer.length + 1 }, (_, j) => i + j)
  )
  for (let i = 1; i <= expected.length; i++) {
    for (let j = 1; j <= answer.length; j++) {
      costs[i][j] = Math.min(
        costs[i - 1][j] + 1,
        costs[i][j - 1] + 1,
        costs[i - 1][j - 1] + (expected[i - 1] !== answer[j - 1] ? 1 : 0)
      )
    }
  }
  let i = expected.length,
    j = answer.length
  const result = []
  while (i || j) {
    const cost = costs[i][j]
    const same = expected[i - 1] === answer[j - 1]
    if (i && j && cost === costs[i - 1][j - 1] + (same ? 0 : 1)) result.push([expected[--i], answer[--j]])
    else if (i && cost === costs[i - 1][j] + 1) result.push([expected[--i], ''])
    else result.push(['', answer[--j]])
  }
  return result.reverse()
}

export function pairs(row, mode) {
  if (mode === 'send') return [[row.target, decode(row.answer) || '']]
  const strip = (s) => (mode === 'benchmark' ? s.replaceAll(' ', '') : s)
  return align(strip(row.target), strip(row.answer))
}
export function correct(row, mode) {
  return pairs(row, mode).every(([a, b]) => a === b)
}

const fail = () => {
  throw RangeError('Invalid session. Check the exercise and try again.')
}
const within = (n, a, b) => Number.isInteger(n) && n >= a && n <= b

// An offline session may arrive days later. The challenge seed still uses
// the start day, while streaks and daily bonuses use the actual finish day.
export function scoreAttempt(record, sessions, zone, now = Date.now()) {
  const at = record.completedAt === undefined ? now : record.completedAt
  if (!within(at, 0, 8640000000000000)) fail()
  const completedAt = Math.min(at, now)
  return { ...score(record, sessions, dayAt(completedAt, zone)), completedAt }
}

// Old summaries only have a day. Keep their original order within that day.
export function byTime(a, b) {
  return a.day.localeCompare(b.day) || (a.completedAt || 0) - (b.completedAt || 0)
}

export function score(record, sessions, day) {
  const { id, mode, rows, seconds, speed, spacing, lesson } = record
  if (
    typeof id !== 'string' ||
    typeof mode !== 'string' ||
    !/^[a-f0-9]{32}$/.test(id) ||
    !Object.hasOwn(modes, mode) ||
    !within(seconds, 0, 7200) ||
    !within(speed, 5, 40) ||
    !within(spacing, 3, speed) ||
    !Array.isArray(rows) ||
    !within(rows.length, 1, batchSize)
  )
    fail()
  const guided = mode === 'lesson'
  if (guided && (!within(lesson, 1, levelAt(sessions).lesson) || rows.length !== 10)) fail()
  const survival = mode === 'survival'
  if (survival && !within(lesson, 1, levelAt(sessions).lesson)) fail()
  const daily = mode === 'daily'
  if (
    daily &&
    (!within(lesson, 1, levelAt(sessions).lesson) ||
      rows.length !== 10 ||
      typeof record.day !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(record.day))
  )
    fail()
  const challenge = daily && prompts({ mode, lesson, day: record.day })
  if (
    mode === 'benchmark' &&
    (rows.length !== 1 || !/^([A-Z0-9.,?/=]{5} ){4}[A-Z0-9.,?/=]{5}$/.test(rows[0]?.target))
  )
    fail()
  // Older speed tests didn't record the selected set. Don't guess it from a short sample.
  let pool
  if (mode === 'benchmark' && record.pool !== undefined) {
    if (typeof record.pool !== 'string' || !within(record.pool.length, 2, order.length)) fail()
    pool = poolKey(record.pool)
    if (pool.length !== record.pool.length || [...rows[0].target].some((c) => c !== ' ' && !pool.includes(c)))
      fail()
  }
  // Endless practice arrives in batches. Correct answers in a row carry on from the one before.
  const { series } = record
  const previous = series && sessions.findLast((s) => s.series === series)
  if (
    series !== undefined &&
    (typeof series !== 'string' ||
      !/^[a-f0-9]{32}$/.test(series) ||
      !endlessModes.includes(mode) ||
      (previous && previous.mode !== mode))
  )
    fail()
  const stats = {}
  let hits = 0,
    combo = previous?.combo || 0,
    best = 0,
    matched = 0,
    total = 0
  for (const [index, row] of rows.entries()) {
    if (
      !row ||
      typeof row.target !== 'string' ||
      typeof row.answer !== 'string' ||
      !/^[A-Z0-9.,?/= ]{1,32}$/.test(row.target) ||
      !row.target.trim() ||
      !/^[A-Z0-9.,?/= -]{0,40}$/.test(row.answer)
    )
      fail()
    if (guided && (row.target.length > 5 || [...row.target].some((c) => !course(lesson).includes(c)))) fail()
    if (
      survival &&
      (index - hits >= 3 ||
        row.target.length !== survivalSize(index) ||
        [...row.target].some((c) => !course(lesson).includes(c)))
    )
      fail()
    if (daily && row.target !== challenge[index]) fail()
    if (mode === 'send' && (!codes[row.target] || !/^[.-]{0,8}$/.test(row.answer))) fail()
    const result = pairs(row, mode)
    const hit = result.every(([a, b]) => a === b)
    if (hit) hits++
    combo = hit ? combo + 1 : 0
    best = Math.max(combo, best)
    for (const [a, b] of result) {
      if (a === ' ' && b === ' ') continue
      total++
      if (a === b) matched++
      if (!a || a === ' ') continue
      const counts = (stats[a] ??= [0, 0])
      counts[1]++
      if (a === b) counts[0]++
    }
  }
  if (guided && [...introduced(lesson)].some((c) => !stats[c])) fail()
  if (survival && rows.length !== 20 && rows.length - hits !== 3) fail()
  const passed = guided && accurate({ matched, total })
  const newLesson = passed && !sessions.some((s) => s.passed && s.lesson === lesson)
  const bonus = daily && day === record.day && hits >= 8 && !sessions.some((s) => s.day === day && s.bonus)
  const perfect = matched === total && (!series || rows.length === batchSize)
  const xp = matched * 2 + (perfect ? 10 : 0) + (newLesson ? 30 : 0) + (bonus ? 50 : 0)
  return {
    id,
    day,
    mode,
    ...(pool && { pool }),
    ...(series && { series, combo }),
    lesson: guided ? lesson : null,
    speed,
    spacing,
    seconds,
    hits,
    rounds: rows.length,
    answered: rows.filter((row) => row.answer.trim()).length,
    best,
    matched,
    total,
    stats,
    passed,
    newLesson,
    bonus,
    xp
  }
}

const ranks = [
  'Recruit',
  'Listener',
  'Apprentice',
  'Signaller',
  'Operator',
  'Specialist',
  'Veteran',
  'Master'
]
// Skipping every prompt isn't practice. Results saved without a count are kept as they were.
const practised = (s) => s.answered !== 0

export function progress(sessions, day) {
  const speedByPool = new Map()
  let speedPool
  const days = {},
    recent = {},
    totals = {}
  let survivalBest = 0,
    xp = 0,
    time = 0,
    matched = 0,
    count = 0,
    best = 0,
    speed = 0,
    longest = 0,
    run = 0,
    last
  for (const s of sessions) {
    xp += s.xp
    if (practised(s)) {
      time += s.seconds
      days[s.day] = (days[s.day] || 0) + s.seconds
    }
    matched += s.matched
    count += s.total
    best = Math.max(best, s.best)
    if (s.mode === 'survival') survivalBest = Math.max(survivalBest, s.hits)
    if (s.mode === 'benchmark' && accurate(s)) {
      if (s.pool) speedByPool.set(s.pool, Math.max(speedByPool.get(s.pool) || 0, s.spacing))
      if (s.spacing >= speed) {
        speed = s.spacing
        speedPool = s.pool
      }
    }
    if (s.mode === 'send') continue
    for (const [char, [right, seen]] of Object.entries(s.stats)) {
      const t = (totals[char] ??= [0, 0])
      t[0] += right
      t[1] += seen
      const prev = recent[char] ?? 1
      recent[char] = 0.45 * prev + (0.55 * right) / seen
    }
  }
  for (const d of Object.keys(days).sort()) {
    run = last && shiftDay(d, -1) === last ? run + 1 : 1
    longest = Math.max(longest, run)
    last = d
  }
  const streak = last && last >= shiftDay(day, -1) ? run : 0
  const { completed, lesson, practiceLesson } = levelAt(sessions)
  // A sound you haven't been taught or ever copied is new, not weak.
  const known = (c) => course(practiceLesson).includes(c) || totals[c][0] > 0
  const weak = [...order]
    .filter((c) => recent[c] < 0.96 && known(c))
    .sort((a, b) => recent[a] - recent[b])
    .slice(0, 6)
  const level = Math.floor(Math.sqrt(xp / 100)) + 1
  const rank = ranks[Math.min(ranks.length - 1, Math.floor((level - 1) / 2))]
  const medals = [
    ['First contact', 'Complete a session', sessions.some(practised)],
    [
      'Clean copy',
      'Perfect listening over 10 prompts',
      sessions.some((s) => s.mode !== 'send' && s.rounds >= 10 && s.hits === s.rounds)
    ],
    [
      'On the air',
      'Send 10 correct characters',
      sessions.filter((s) => s.mode === 'send').reduce((n, s) => n + s.hits, 0) >= 10
    ],
    ['Daily regular', 'Earn 5 challenge bonuses', sessions.filter((s) => s.bonus).length >= 5],
    [
      'Last one standing',
      'Finish Survival with a life left',
      sessions.some((s) => s.mode === 'survival' && s.rounds === 20 && s.hits >= 18)
    ],
    ['Seven days', 'Reach a week-long streak', longest >= 7],
    ['Halfway there', 'Pass 20 lessons', completed >= 20],
    ['Full alphabet', 'Pass all 40 lessons', completed === lessons],
    ['At speed', 'Pass a 15 WPM speed test', speed >= 15],
    ['Dedicated', 'Practise for ten hours', time >= 36000]
  ]
  return {
    days,
    survivalBest,
    xp,
    time,
    matched,
    count,
    best,
    speed,
    speedPool,
    speedByPool,
    streak,
    longest,
    completed,
    lesson,
    practiceLesson,
    weak,
    level,
    rank,
    totals,
    medals,
    next: level ** 2 * 100,
    base: (level - 1) ** 2 * 100,
    dailyLesson: levelAt(sessions, day).practiceLesson,
    bonus: sessions.some((s) => s.day === day && s.bonus)
  }
}
