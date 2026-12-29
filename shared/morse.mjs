// International Morse, with the 41 characters taught in the course.
export const codes = {
  A: '.-',
  B: '-...',
  C: '-.-.',
  D: '-..',
  E: '.',
  F: '..-.',
  G: '--.',
  H: '....',
  I: '..',
  J: '.---',
  K: '-.-',
  L: '.-..',
  M: '--',
  N: '-.',
  O: '---',
  P: '.--.',
  Q: '--.-',
  R: '.-.',
  S: '...',
  T: '-',
  U: '..-',
  V: '...-',
  W: '.--',
  X: '-..-',
  Y: '-.--',
  Z: '--..',
  0: '-----',
  1: '.----',
  2: '..---',
  3: '...--',
  4: '....-',
  5: '.....',
  6: '-....',
  7: '--...',
  8: '---..',
  9: '----.',
  '.': '.-.-.-',
  ',': '--..--',
  '?': '..--..',
  '/': '-..-.',
  '=': '-...-'
}
export const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
export const numbers = '0123456789'
export const punctuation = '.,?=/'
export const order = 'KMURESNAPTLWI.JZ=FOY,VG5/Q92H38B?47C1D60X'
export const lessons = order.length - 1
export const course = (lesson) => order.slice(0, lesson + 1)
export const introduced = (lesson) => (lesson === 1 ? 'KM' : order[lesson])
export const normalise = (text) => text.toUpperCase().trim().replace(/\s+/g, ' ')
export const decode = (pattern) => Object.keys(codes).find((c) => codes[c] === pattern)
export const markFor = (ms, speed) => (ms >= 2400 / speed ? '-' : '.')

// PARIS takes 31 units within letters and 19 in the four gaps plus a word gap.
// Return offsets in seconds so the audio clock can schedule the entire prompt.
export function plan(text, { speed, spacing }) {
  const dit = 1.2 / speed
  const gap = (60 / Math.min(speed, spacing) - 31 * dit) / 19
  const notes = []
  let end = 0
  for (const [w, word] of normalise(text).split(' ').entries()) {
    if (w) end += 7 * gap
    for (const [i, char] of [...word].entries()) {
      if (i) end += 3 * gap
      for (const [j, mark] of [...codes[char]].entries()) {
        if (j) end += dit
        const duration = (mark === '-' ? 3 : 1) * dit
        notes.push({ start: end, duration })
        end += duration
      }
    }
  }
  return { notes, end, gap, dit }
}

export const defaults = {
  speed: 20,
  spacing: 8,
  pitch: 600,
  volume: 35,
  keySpeed: 12,
  goal: 15,
  advance: true,
  visual: false
}
export const ranges = {
  speed: [10, 40],
  spacing: [3, 40],
  pitch: [350, 950],
  volume: [0, 100],
  keySpeed: [5, 30],
  goal: [1, 60]
}
export function validSettings(value) {
  return (
    !!value &&
    Object.keys(value).length === Object.keys(defaults).length &&
    Object.entries(ranges).every(
      ([k, [min, max]]) => Number.isInteger(value[k]) && value[k] >= min && value[k] <= max
    ) &&
    value.spacing <= value.speed &&
    typeof value.advance === 'boolean' &&
    typeof value.visual === 'boolean'
  )
}
