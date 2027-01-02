import { letters, numbers, order, course, introduced } from './morse.mjs'

export const modes = {
  lesson: 'Lesson',
  listen: 'Listening',
  send: 'Sending',
  words: 'Word copy',
  calls: 'Call signs',
  review: 'Weak characters',
  daily: 'Daily challenge',
  benchmark: 'Speed test',
  survival: 'Survival'
}
export const endlessModes = ['listen', 'send', 'words', 'calls', 'review']
export const batchSize = 20

const words = `
AM AN AS AT BE BY DO GO HE IF IN IS IT ME MY NO OF ON OR SO TO UP US WE
AIR ANT ARM ART ASH ASK BAY BED BIG BOX BUS CAT CAR DAY DOG EAR END FAR
FLY FOX FUN GET HAM HAT HOT ICE KEY KIT LOG LOW MAN MAP MAY NEW NOW OAK
OLD ONE OUT OWN RUN SEA SKY SUN TEN THE TOP TWO USE VAN WAY WHO WIN YES
BACK BIRD BLUE BOAT CALL CAMP COLD COPY CREW DAWN DECK ECHO FISH FIVE
FLAG FOUR FROM GOOD HILL HOME HOPE INTO KEEP LAKE LAND LAST LEFT LINE
LONG LOVE MOON MORE NEXT NINE OPEN OVER PATH PLAY RAIN READ ROAD ROCK
SAFE SEND SHIP SLOW SNOW STAR STOP TEAM TEST TIME TONE TREE TURN WAVE
WEST WILL WIND WIRE WORK YEAR AGAIN AUDIO BLACK BREAK BROWN CLEAR CLOUD
COAST DELTA EIGHT FIELD FIRST GREEN HELLO HOTEL HOURS LIGHT NIGHT NORTH
OCEAN POWER QUICK RADIO READY RIGHT RIVER ROGER SEVEN SHORT SOUND SOUTH
SPEED START STORM THREE TRAIN WATER WHITE WORLD YOUNG ANSWER BRIDGE
BRIGHT CHANGE COURSE FLIGHT FRIEND GARDEN LETTER LISTEN NUMBER ORANGE
REPORT RETURN SIGNAL SILENT SILVER SPRING STRONG SUMMER THANKS TOWER
WINTER WEATHER STATION MESSAGE MORNING EVENING
`
  .trim()
  .split(/\s+/)
const phrases = [
  'GOOD MORNING',
  'HOW ARE YOU',
  'ALL CLEAR',
  'SEE YOU SOON',
  'ON MY WAY',
  'SEND AGAIN',
  'READ YOU WELL',
  'COME IN',
  'OVER AND OUT',
  'THANK YOU',
  'CALL ME LATER',
  'STAND BY',
  'HAVE A GOOD DAY',
  'BEST WISHES',
  'GOOD NIGHT',
  'STRONG SIGNAL',
  'NICE TO MEET YOU',
  'CLEAR SKIES',
  'WELL DONE',
  'LIGHT RAIN'
]

// Deterministic daily draws. Separate from practice and assessment randomness.
export function seeded(seed) {
  let n = 1
  for (const c of seed) n = (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0
  return lcg(n)
}
const lcg = (n) => () => (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 2 ** 32

// Neighbouring dates hash to neighbouring numbers, which open with the same draw.
// Scatter the bits so every day starts somewhere new.
function daily(day) {
  let n = seeded(day)() * 2 ** 32
  n = Math.imul(n ^ (n >>> 16), 0x85ebca6b)
  n = Math.imul(n ^ (n >>> 13), 0xc2b2ae35)
  return lcg((n ^ (n >>> 16)) >>> 0)
}

export const fewestWords = 5
// Words or phrases made only from the given characters.
export function wordList(level, pool) {
  const set =
    level === 'phrases' ? phrases : words.filter((w) => (level === 'short' ? w.length <= 4 : w.length > 4))
  return set.filter((text) => [...text].every((c) => c === ' ' || pool.includes(c)))
}

// A single answer button would reveal the sound and reward blind taps.
export function reviewPool(weak, lesson) {
  if (weak.length !== 1) return weak.join('')
  const contrast = [...course(lesson)].findLast((c) => c !== weak[0])
  return weak[0] + contrast
}

export const survivalSize = (index) => 1 + Math.floor(index / 4)
export const lives = (rows) => 3 - rows.filter((row) => row.target !== row.answer).length
export const finished = (run) =>
  run.rows.length === run.questions.length || (run.mode === 'survival' && !lives(run.rows))

export function prompts(
  { mode, lesson, day, pool, count = 10, size = 1, level = 'short', weak = [] },
  random = Math.random
) {
  if (mode === 'daily') random = daily(day)
  const pick = (set) => set[Math.floor(random() * set.length)]
  const group = (set, length) => Array.from({ length }, () => pick(set)).join('')
  if (mode === 'review') {
    // Balance the sounds, then shuffle so the learner can't rely on alternation.
    const bag = Array.from({ length: count }, (_, i) => pool[i % pool.length])
    return Array.from({ length: count }, () => bag.splice(Math.floor(random() * bag.length), 1)[0])
  }
  if (mode === 'survival') return Array.from({ length: 20 }, (_, i) => group(course(lesson), survivalSize(i)))
  if (mode === 'benchmark') return Array.from({ length: 5 }, () => group(pool, 5))
  if (mode === 'calls')
    return Array.from(
      { length: count },
      () =>
        pick(['G', 'M', 'W', 'K', 'N', 'VK', 'DL', 'F', 'JA', 'VE']) +
        pick(numbers) +
        group(letters, 2 + Math.floor(random() * 2))
    )
  if (mode === 'words') {
    const remaining = wordList(level, pool)
    if (count > remaining.length) throw RangeError('Too many prompts for this word list')
    return Array.from(
      { length: count },
      () => remaining.splice(Math.floor(random() * remaining.length), 1)[0]
    )
  }
  if (mode === 'daily')
    return Array.from({ length: 10 }, (_, i) => group(course(lesson), 1 + Math.floor(i / 3)))
  if (mode !== 'lesson') return Array.from({ length: count }, () => group(pool, size))

  const lengths = Array.from(
    { length: 10 },
    (_, i) => Math.min(4, 1 + Math.floor((lesson - 1) / 6)) + Number(i >= 6)
  )
  const total = lengths.reduce((a, b) => a + b)
  // Guarantee exposure to the new sound while revisiting the learned set.
  // At a sixth of the lesson, missing it every time is enough to fail.
  const fresh = introduced(lesson)
  const known = course(lesson)
  const bag = [...known, ...weak.filter((c) => known.includes(c))].join('')
  const queue = [...fresh.repeat(Math.ceil(total / 6))]
  const draw = () => (queue.length ? queue.splice(Math.floor(random() * queue.length), 1)[0] : pick(bag))
  const groups = lengths.map((length) => Array.from({ length }, draw))
  // Shuffle individual symbols to avoid predictable positions.
  const chars = groups.flat()
  return groups.map((row) => row.map(() => chars.splice(Math.floor(random() * chars.length), 1)[0]).join(''))
}
