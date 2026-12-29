import React, { useState } from 'react'
import { Check, Download } from 'lucide-react'
import { codes, letters, numbers, punctuation, normalise, decode } from '../shared/morse.mjs'
import { Speed, Slider, Listen, update } from './ui.jsx'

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

export function Settings({ state, save }) {
  const [settings, set] = useState(state.settings)
  const [message, notify] = useState('')
  const [revision, setRevision] = useState(state.revision)
  const [busy, setBusy] = useState(false)
  const change = (name, value) => {
    set(update(settings, name, value))
    notify('')
  }
  const props = { settings, change }
  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    try {
      setRevision(await save(settings, revision))
      notify('Saved')
    } catch (error) {
      notify(error.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className="narrow stack">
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
        <Listen text="KM KM" settings={settings}>
          Test sound
        </Listen>
      </section>
      <div className="actions">
        <button className="primary" disabled={busy}>
          <Check size={18} />
          Save settings
        </button>
        {message && <span role="status">{message}</span>}
      </div>
      <section className="panel">
        <h2>Progress data</h2>
        <p>
          Everyone using this server shares one training profile. Download a copy of your settings and
          results.
        </p>
        <a className="secondary" download={'morse-school-' + state.day + '.json'} href="/api/state">
          <Download size={16} />
          Export data
        </a>
      </section>
    </form>
  )
}
