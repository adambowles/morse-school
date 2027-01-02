import { plan } from '../shared/morse.mjs'
import { stopVibration, vibrateKey, vibrateNotes } from './vibration.mjs'

let ctx, current
export function unlock() {
  // Safari mutes Web Audio in silent mode unless the page asks for media playback.
  try {
    const session = navigator.audioSession
    if (session && session.type !== 'playback') session.type = 'playback'
  } catch {
    // A restricted browser can refuse the optional mode and still play Web Audio.
  }
  ctx ??= new AudioContext()
  if (ctx.state !== 'running') return ctx.resume()
  return Promise.resolve()
}

export function silence() {
  if (!current) return
  stopVibration()
  const { wave, gain, done } = current
  current = null
  gain.gain.cancelScheduledValues(ctx.currentTime)
  gain.gain.setTargetAtTime(0, ctx.currentTime, 0.002)
  wave.stop(ctx.currentTime + 0.012)
  done?.()
}

function voice(settings, done) {
  silence()
  const wave = ctx.createOscillator()
  const gain = ctx.createGain()
  wave.frequency.value = settings.pitch
  gain.gain.value = 0
  wave.connect(gain).connect(ctx.destination)
  wave.onended = () => {
    wave.disconnect()
    gain.disconnect()
    if (current?.wave === wave) {
      stopVibration()
      current = null
      done?.()
    }
  }
  current = { wave, gain, done }
  wave.start()
  return { wave, amplitude: gain.gain, level: settings.volume * 0.002 }
}

export function play(text, settings, done, vibrate = true) {
  const { notes, end } = plan(text, settings)
  const { wave, amplitude, level } = voice(settings, done)
  const origin = ctx.currentTime + 0.045
  for (const { start, duration } of notes) {
    const t = origin + start
    amplitude.setValueAtTime(0, t)
    amplitude.linearRampToValueAtTime(level, t + 0.004)
    amplitude.setValueAtTime(level, t + duration - 0.004)
    amplitude.linearRampToValueAtTime(0, t + duration)
  }
  wave.stop(origin + end + 0.005)
  if (vibrate) vibrateNotes(notes, () => ctx.currentTime - origin)
  return () => {
    const elapsed = ctx.currentTime - origin
    return notes.some((n) => elapsed >= n.start && elapsed < n.start + n.duration)
  }
}

export function keyDown(settings) {
  const { amplitude, level, wave } = voice(settings)
  amplitude.linearRampToValueAtTime(level, ctx.currentTime + 0.004)
  // A lost pointer or suspended page must never leave an indefinite sidetone.
  const limit = 2
  wave.stop(ctx.currentTime + limit)
  vibrateKey(limit * 1000)
}
