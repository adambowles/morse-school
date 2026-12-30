import React, { useState } from 'react'
import { Check, Download } from 'lucide-react'
import { codes, letters, numbers, punctuation, normalise, decode } from '../shared/morse.mjs'
import { Speed, Slider, Listen, update } from './ui.jsx'
import { setVibration, supportsVibration, vibrationEnabled } from './vibration.mjs'

export function Reference({ settings }) {
  const [input, write] = useState('')
  const [morse, setMorse] = useState(false)
  const text = normalise(input)
  const decoded = morse
    ? text
        .split('/')
        .map((w) =>
          w
            .trim()
            .split(' ')
            .map((mark) => decode(mark) || '�')
            .join('')
        )
        .join(' ')
    : text
  const invalid = [...decoded].some((c) => c !== ' ' && !codes[c])
  return (
    <div className="stack">
      <section className="panel">
        <div className="between">
          <h2>Sound player</h2>
          <select
            aria-label="Input format"
            value={morse ? 'morse' : 'text'}
            onChange={(e) => {
              write('')
              setMorse(e.target.value === 'morse')
            }}
          >
            <option value="text">Text</option>
            <option value="morse">Morse</option>
          </select>
        </div>
        <textarea
          rows="2"
          maxLength="120"
          placeholder={morse ? '... --- ...' : 'Enter a word, phrase or call sign'}
          aria-label="Message"
          value={input}
          onChange={(e) => write(e.target.value)}
        />
        {morse && <p>Separate letters with spaces and words with a slash.</p>}
        {text &&
          (invalid ? (
            <p role="alert">Use only characters from the reference below.</p>
          ) : (
            <p className="translation">{morse ? decoded : [...text].map((c) => codes[c] || '/').join(' ')}</p>
          ))}
        <Listen text={decoded} settings={settings} disabled={!text || invalid}>
          Play message
        </Listen>
      </section>
      {[
        [letters, 'Letters'],
        [numbers, 'Numbers'],
        [punctuation, 'Punctuation']
      ].map(([set, title]) => (
        <section key={title} className="panel">
          <h2>{title}</h2>
          <div className="reference">
            {[...set].map((c) => (
              <Listen
                key={c}
                className="example"
                settings={settings}
                text={c}
                label={'Hear ' + c + ' ' + codes[c]}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

const availability = {
  installing: 'Preparing this device for offline practice…',
  ready: 'Ready for offline practice',
  updated: 'Ready for offline practice',
  https: 'Use an HTTPS address to open Morse School offline.',
  unavailable: 'Offline launch is unavailable. Check your browser storage and reopen the app online.'
}

const settingNames = {
  goal: 'Daily goal (min)',
  advance: 'Auto-advance',
  visual: 'Visual cues',
  volume: 'Volume (%)',
  pitch: 'Tone (Hz)',
  speed: 'Character speed (WPM)',
  spacing: 'Effective speed (WPM)',
  keySpeed: 'Straight key (WPM)'
}
const display = (value) => (typeof value === 'boolean' ? (value ? 'On' : 'Off') : value)

function downloadProfile(state) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(state)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.download = 'morse-school-' + state.day + '.json'
  link.href = url
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 30000)
}

function VibrationToggle() {
  const [saved, setSaved] = useState(true)
  return (
    <>
      <label className="toggle">
        <input
          type="checkbox"
          defaultChecked={vibrationEnabled()}
          onChange={(e) => setSaved(setVibration(e.target.checked))}
        />
        Morse vibration on this device
      </label>
      {!saved && <p role="alert">Storage unavailable. Your vibration choice lasts until you reload.</p>}
    </>
  )
}

export function Settings({ state, school, shell, status }) {
  const [form, set] = useState(null)
  const { settings, revision } = form || state
  const [message, notify] = useState('')
  const [busy, setBusy] = useState(false)
  const change = (name, value) => {
    set({ settings: update(settings, name, value), revision })
    notify('')
  }
  const props = { settings, change }
  async function submit(keepMine) {
    setBusy(true)
    try {
      if (typeof keepMine === 'boolean') await school.resolveSettings(keepMine ? settings : null)
      else await school.save(settings, revision)
      set(null)
      notify('Saved')
    } catch {
      notify('Could not save your settings. Check your connection and device storage.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      className="narrow stack"
      onSubmit={(e) => {
        e.preventDefault()
        if (!status.conflict) submit()
      }}
    >
      {status.conflict && (
        <section className="panel">
          <h2>Settings changed on another device</h2>
          <p>Choose which settings to keep. Practice results sync either way.</p>
          <table className="differences">
            <thead>
              <tr>
                <th>Setting</th>
                <th>Here</th>
                <th>Server</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(settingNames).map(
                ([key, label]) =>
                  settings[key] !== status.conflict[key] && (
                    <tr key={key}>
                      <td>{label}</td>
                      <td>{display(settings[key])}</td>
                      <td>{display(status.conflict[key])}</td>
                    </tr>
                  )
              )}
            </tbody>
          </table>
          <div className="actions">
            <button type="button" className="primary" disabled={busy} onClick={() => submit(true)}>
              Keep this device’s settings
            </button>
            <button type="button" className="secondary" disabled={busy} onClick={() => submit(false)}>
              Use server settings
            </button>
          </div>
          {message && message !== 'Saved' && <p role="alert">{message}</p>}
        </section>
      )}
      <section className="panel">
        <h2>Training</h2>
        <Slider {...props} name="goal" label="Daily goal" unit=" min" />
        <p className="hint">
          Completed sessions count towards your goal. Your day resets at midnight in {state.zone}.
        </p>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.advance}
            onChange={(e) => change('advance', e.target.checked)}
          />
          Advance after correct answers
        </label>
        <label className="toggle">
          <input
            type="checkbox"
            checked={settings.visual}
            onChange={(e) => change('visual', e.target.checked)}
          />
          Light up the headphones with each tone
        </label>
      </section>
      <section className="panel">
        <h2>Sound and speed</h2>
        <Slider {...props} name="volume" label="Volume" unit="%" />
        <Slider {...props} name="pitch" label="Tone" unit=" Hz" step={10} />
        <Speed {...props} />
        <Slider {...props} name="keySpeed" label="Straight key speed" />
        {supportsVibration && <VibrationToggle />}
        <Listen text="KM KM" settings={settings}>
          Test sound
        </Listen>
      </section>
      <div className="actions">
        <button className="primary" disabled={busy || !!status.conflict}>
          <Check size={18} />
          Save settings
        </button>
        {message && !status.conflict && (
          <span role="status">
            {message === 'Saved' && status.editing ? 'Saved on this device' : message}
          </span>
        )}
      </div>
      <section className="panel">
        <h2>Progress data</h2>
        <p className="hint">{availability[status.storage ? shell : 'unavailable']}</p>
        <p>
          Everyone using this server shares one training profile. Leave the app open when you reconnect to
          sync your practice. The download includes results waiting to sync.
        </p>
        <button type="button" className="secondary" onClick={() => downloadProfile(state)}>
          <Download size={16} />
          Export data
        </button>
      </section>
    </form>
  )
}
