// This preference belongs to the browser, even when resuming an old drill.
const storageKey = 'school.vibration'
export const supportsVibration = typeof navigator.vibrate === 'function'
let enabled = true
try {
  enabled = localStorage.getItem(storageKey) !== 'off'
} catch {
  // Storage can be blocked. The toggle still works for the open page.
}

export function vibrationEnabled() {
  return supportsVibration && enabled
}

export function setVibration(value) {
  enabled = value
  if (!enabled) stopVibration()
  try {
    localStorage.setItem(storageKey, value ? 'on' : 'off')
    return true
  } catch {
    return false
  }
}

let timer, active
function vibrate(pattern) {
  try {
    return navigator.vibrate(pattern)
  } catch {
    // A browser may expose the API but refuse the request. Keep playing audio.
    return false
  }
}

export function stopVibration() {
  clearTimeout(timer)
  if (active) vibrate(0)
  active = false
}

export function vibrateKey(ms) {
  if (vibrationEnabled() && !document.hidden) active = vibrate(ms)
}

// The Vibration API can truncate after ten entries. Send at most five marks
// and four gaps, anchoring each new group to the original Web Audio clock.
export function vibrateNotes(notes, elapsed) {
  if (!vibrationEnabled()) return
  let index = 0
  function next() {
    if (document.hidden) return
    const now = elapsed()
    // Don't replay missed marks if the main thread was busy.
    while (index < notes.length && notes[index].start + notes[index].duration <= now) index++
    if (index === notes.length) return
    // Allow one audio render block (about 3 ms) when comparing the two clocks.
    const delay = (notes[index].start - now) * 1000
    if (delay > 3) {
      timer = setTimeout(next, Math.ceil(delay))
      return
    }
    const pattern = []
    let end = 0
    while (index < notes.length && pattern.length < 9) {
      const { start, duration } = notes[index++]
      const begin = Math.round(start * 1000)
      if (pattern.length) pattern.push(begin - end)
      end = Math.round((start + duration) * 1000)
      pattern.push(end - begin)
    }
    active = vibrate(pattern)
    if (active && index < notes.length) next()
  }
  next()
}
