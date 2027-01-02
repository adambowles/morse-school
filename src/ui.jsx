import React, { useEffect, useState } from 'react'
import {
  Volume2,
  Square,
  Headphones,
  Radio,
  BookOpenText,
  AudioLines,
  Gauge,
  Target,
  Trophy,
  ChevronRight,
  ArrowRight,
  Heart,
  Infinity as Endless
} from 'lucide-react'
import { codes, ranges } from '../shared/morse.mjs'
import { modes } from '../shared/drills.mjs'
import { play, silence, unlock } from './audio.mjs'

export const percent = (x, n) => (n ? Math.floor((x * 100) / n) + '%' : '—')
export const duration = (n) =>
  n < 60
    ? n + 's'
    : n < 3600
      ? Math.floor(n / 60) + 'm ' + (n % 60) + 's'
      : Math.floor(n / 3600) + 'h ' + Math.floor((n % 3600) / 60) + 'm'
export const modeTitle = (s) => (s.mode === 'lesson' ? 'Lesson ' + s.lesson : titles[s.mode])
const titles = { ...modes, endless: 'Endless' }
export const details = {
  listen: [Headphones, 'mint', 'Recognise characters and groups by ear'],
  send: [Radio, 'blue', 'Tap out Morse with a straight key'],
  words: [BookOpenText, 'gold', 'Copy everyday words and phrases'],
  calls: [AudioLines, 'blue', 'Copy simulated radio call signs'],
  review: [Target, 'rose', 'Revisit the sounds you find tricky'],
  endless: [Endless, 'gold', 'Keep practising until you choose to stop'],
  benchmark: [Gauge, 'mint', 'Copy 25 characters in one transmission'],
  survival: [Heart, 'rose', 'Three lives, longer groups, no replays'],
  daily: [Trophy, 'gold', 'Score 8 out of 10 to earn 50 bonus XP']
}

export function DrillLink({ mode }) {
  const [Icon, colour, desc] = details[mode]
  return (
    <a className="drill" href={'#practice/' + mode}>
      <span className={'icon-box ' + colour}>
        <Icon size={23} />
      </span>
      <span>
        <strong>{titles[mode]}</strong>
        <small>{desc}</small>
      </span>
      <ChevronRight size={19} />
    </a>
  )
}

export function Bar({ value, max, label }) {
  return (
    <div
      className="bar"
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.min(value, max)}
      aria-valuemax={max}
    >
      <div style={{ width: Math.min((value / max) * 100, 100) + '%' }} />
    </div>
  )
}

export function Pattern({ value }) {
  return (
    <span
      className="pattern"
      role="img"
      aria-label={[...value].map((c) => (c === '.' ? 'dit' : 'dah')).join(' ')}
    >
      {[...value].map((c, i) => (
        <i key={i} className={c === '.' ? 'dot' : 'dash'} />
      ))}
    </span>
  )
}

export function Listen({ text, settings, children, className = 'secondary', label, disabled }) {
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState(false)
  async function click() {
    if (playing) return silence()
    try {
      await unlock()
      play(text, settings, () => setPlaying(false))
      setPlaying(true)
      setError(false)
    } catch {
      setError(true)
    }
  }
  return (
    <>
      <button
        type="button"
        className={className}
        aria-label={label}
        onClick={click}
        disabled={disabled}
        aria-pressed={playing}
      >
        {children ?? (
          <>
            <b>{text}</b>
            <Pattern value={codes[text]} />
          </>
        )}
        {playing ? <Square size={17} /> : <Volume2 size={18} />}
      </button>
      {error && <span role="alert">Audio unavailable. Enable sound and try again.</span>}
    </>
  )
}

export function Slider({ settings, change, name, label, unit = ' WPM', step = 1 }) {
  const [min, max] = ranges[name]
  return (
    <label className="slider">
      <span>{label}</span>
      <span className="value">
        {settings[name]}
        {unit}
      </span>
      <input
        type="range"
        min={min}
        max={name === 'spacing' ? settings.speed : max}
        step={step}
        value={settings[name]}
        aria-label={label}
        onChange={(e) => change(name, Number(e.target.value))}
      />
    </label>
  )
}

export function Speed({ settings, change }) {
  return (
    <>
      <Slider {...{ settings, change }} name="speed" label="Character speed" />
      <Slider {...{ settings, change }} name="spacing" label="Effective speed" />
      <p className="hint">
        Lower effective speed adds space between characters while keeping each sound at full speed.
      </p>
    </>
  )
}
export function update(settings, name, value) {
  const next = { ...settings, [name]: value }
  next.spacing = Math.min(next.speed, next.spacing)
  return next
}

export function Begin({ onStart, children, settings, disabled }) {
  const [error, setError] = useState('')
  useEffect(() => () => silence(), [])
  return (
    <>
      {!settings.volume && (
        <p role="alert">
          Volume is off. Turn it up in <a href="#settings">Settings</a> before training.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      <button
        className="primary"
        disabled={disabled || !settings.volume}
        onClick={async () => {
          try {
            await unlock()
          } catch {
            setError('Enable audio in this browser and try again.')
            return
          }
          silence()
          onStart()
        }}
      >
        {children}
        <ArrowRight size={18} />
      </button>
    </>
  )
}
