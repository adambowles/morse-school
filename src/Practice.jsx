import React, { useState } from 'react'
import { ArrowLeft, Lightbulb, ArrowRight } from 'lucide-react'
import { course, introduced, letters, numbers, order, punctuation } from '../shared/morse.mjs'
import { endlessModes, fewestWords, modes, prompts, reviewPool, wordList } from '../shared/drills.mjs'
import { endlessPrompts } from '../shared/endless.mjs'
import { poolKey } from '../shared/progress.mjs'
import { Listen, Slider, Speed, update, Begin, DrillLink, details } from './ui.jsx'

export function Practice({ p }) {
  return (
    <div className="columns">
      <section className="panel practice-list">
        <h2>Drills</h2>
        {[...endlessModes, 'endless', 'benchmark', 'survival', 'daily'].map((mode) => (
          <DrillLink key={mode} mode={mode} />
        ))}
      </section>
      <aside className="stack">
        <div className="panel">
          <h2>Recommended practice</h2>
          {p.weak.length ? (
            <>
              <p>Focus on recent misses. Listen for the whole rhythm of each character.</p>
              <h3 className="characters">{p.weak.join(' ')}</h3>
              <a className="primary" href="#practice/review">
                Review sounds <ArrowRight size={17} />
              </a>
            </>
          ) : (
            <>
              <p>
                {p.completed
                  ? 'Try copying your course characters in longer groups.'
                  : 'Start with the Koch course. Each lesson introduces a sound and tests your recognition.'}
              </p>
              <a className="primary" href={'#lessons/' + p.lesson}>
                Lesson {p.lesson} <ArrowRight size={17} />
              </a>
            </>
          )}
        </div>
        <div className="panel">
          <h2>Free listening</h2>
          <p>Play your own text or look up a character.</p>
          <a className="link" href="#reference">
            Open reference <ArrowRight size={16} />
          </a>
        </div>
      </aside>
    </div>
  )
}

const descriptions = {
  lesson:
    'Copy at least 90% of the characters to pass. The last four of the ten prompts add an extra character.',
  send: 'Use the on-screen key or hold the space bar. Tap for a dit and hold three times as long for a dah. Check each letter when ready.',
  listen: 'Listen, then enter the character or group you heard. Replay as often as you need.',
  review: 'Practise the characters you missed recently. Accurate repeats take them off the review list.',
  words: 'Listen for the whole word. Type what you hear, then check your answer.',
  calls: 'Listen for a radio prefix, a digit and two or three letters.',
  survival:
    'Start with three lives. Each miss costs one life. Groups grow every four rounds. How far can you get in 20 rounds?',
  daily: 'Ten signals grow from one to four characters. Get eight right for a 50 XP bonus, once a day.',
  benchmark:
    'You get one play of five groups of five. Type as you listen. Spaces are optional. Score at least 90% to record this effective speed.'
}

export function Setup({ mode: drill, activity, lesson, p, state, start }) {
  const endless = drill === 'endless'
  const [chosen, choose] = useState(endlessModes.includes(activity) ? activity : 'listen')
  const mode = endless ? chosen : drill
  const [set, setPool] = useState('Course')
  const [custom, setCustom] = useState('')
  const [size, setSize] = useState(1)
  const [wanted, setCount] = useState(10)
  const [level, setLevel] = useState('short')
  const [adjusted, setAdjusted] = useState(null)
  const guided = mode === 'lesson',
    send = mode === 'send',
    daily = mode === 'daily',
    test = mode === 'benchmark'
  if (daily) lesson = p.dailyLesson
  const sets = {
    Course: course(lesson),
    Letters: letters,
    Numbers: numbers,
    Punctuation: punctuation,
    All: order,
    Custom: custom
  }
  const pool =
    guided || daily
      ? course(lesson)
      : mode === 'review'
        ? reviewPool(p.weak, lesson)
        : mode === 'calls'
          ? letters + numbers
          : sets[set]
  const best = test && p.speedByPool.get(poolKey(pool))
  const next = best && Math.min(best + 1, 40)
  const settings =
    adjusted ??
    (next
      ? { ...state.settings, spacing: next, speed: Math.max(state.settings.speed, next) }
      : state.settings)
  const change = (name, value) => setAdjusted(update(settings, name, value))
  // Prompts don't repeat within a word session, so a short list limits its length.
  const available = mode === 'words' ? wordList(level, pool).length : Infinity
  const counts = [5, 10, 15, 20].filter((n) => n <= available)
  const count = Math.min(wanted, counts.at(-1))
  const launch = () => {
    const questions = endless
      ? endlessPrompts({ mode, lesson, pool, size, level })
      : prompts({ mode, lesson, day: state.day, pool, size, count, level, weak: p.weak })
    start({
      endless: endless ? { size, level } : undefined,
      mode,
      lesson,
      pool,
      settings: test || mode === 'survival' ? { ...settings, visual: false } : settings,
      questions: test ? [questions.join(' ')] : questions
    })
  }
  const group = guided ? introduced(lesson) : pool
  return (
    <div className="narrow">
      <a href={guided ? '#lessons' : '#practice'} className="back">
        <ArrowLeft size={17} />
        {guided ? 'All lessons' : 'All drills'}
      </a>
      <section className="panel setup">
        <h2>{guided ? 'Learn ' + [...group].join(' and ') : details[drill][2]}</h2>
        {guided && (
          <>
            <p>Play each sound a few times. Listen to its rhythm without counting dots and dashes.</p>
            <div className="examples">
              {[...group].map((c) => (
                <Listen key={c} text={c} settings={settings} label={'Hear ' + c} className="example" />
              ))}
            </div>
            {lesson === 1 && (
              <p className="tip">
                <Lightbulb size={18} />K has a short sound between two long ones. M has two long sounds.
              </p>
            )}
          </>
        )}
        {endless && (
          <label className="field">
            Activity
            <select
              value={mode}
              onChange={(e) => {
                choose(e.target.value)
                setPool('Course')
              }}
            >
              {endlessModes.map((m) => (
                <option key={m} value={m}>
                  {modes[m]}
                </option>
              ))}
            </select>
          </label>
        )}
        <p>{descriptions[mode]}</p>
        {endless && <p>Keep going until you tap Finish. Every 20 prompts are saved as you go.</p>}
        {mode === 'survival' && <p className="rose">Personal best · {p.survivalBest} correct</p>}
        {best && <p className="mint">Best with this set · {best} WPM</p>}
        {daily && p.bonus && <p className="mint">You earned today’s bonus. Play again for practice.</p>}
        {['listen', 'send', 'words', 'benchmark'].includes(mode) && (
          <label className="field">
            Character set
            <select
              value={set}
              onChange={(e) => {
                setPool(e.target.value)
                if (test) setAdjusted(null)
              }}
            >
              {(mode === 'words' ? ['Course', 'Letters'] : Object.keys(sets)).map((k) => (
                <option key={k} value={k}>
                  {k === 'Course' ? 'Course through lesson ' + lesson : k}
                </option>
              ))}
            </select>
          </label>
        )}
        {set === 'Custom' && (
          <label className="field">
            Characters
            <input
              value={custom}
              placeholder="e.g. KMURS"
              onChange={(e) => {
                if (test) setAdjusted(null)
                setCustom(
                  [...new Set(e.target.value.toUpperCase())].filter((c) => order.includes(c)).join('')
                )
              }}
            />
          </label>
        )}
        {mode === 'review' && !pool ? (
          <p>
            There are no weak characters yet. <a href="#practice/listen">Try listening</a>.
          </p>
        ) : (
          !['words', 'calls'].includes(mode) && (
            <p className="set-preview">
              <span>Practice set</span> <b>{[...pool].join(' ')}</b>
            </p>
          )
        )}
        {mode === 'words' && (
          <label className="field">
            Difficulty
            <select value={level} onChange={(e) => setLevel(e.target.value)}>
              <option value="short">Short words</option>
              <option value="long">Long words</option>
              <option value="phrases">Phrases</option>
            </select>
          </label>
        )}
        {mode === 'listen' && (
          <label className="field">
            Group size
            <select value={size} onChange={(e) => setSize(+e.target.value)}>
              {[1, 2, 3, 4, 5].map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? 'Single characters' : n + ' characters'}
                </option>
              ))}
            </select>
          </label>
        )}
        {available < fewestWords && (
          <p>
            Too few of these use only your course characters. Continue with{' '}
            <a href={'#lessons/' + p.lesson}>Lesson {p.lesson}</a>, or choose Letters if you know the
            alphabet.
          </p>
        )}
        {!endless && !guided && !test && !daily && mode !== 'survival' && counts.length > 0 && (
          <label className="field">
            Prompts
            <select value={count} onChange={(e) => setCount(+e.target.value)}>
              {counts.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
        )}
        <details open={test || send}>
          <summary>
            {send ? 'Key speed' : 'Audio speed'}
            <span>{send ? settings.keySpeed : settings.speed + ' / ' + settings.spacing} WPM</span>
          </summary>
          {send ? (
            <Slider settings={settings} change={change} name="keySpeed" label="Key speed" />
          ) : (
            <Speed {...{ settings, change }} />
          )}
          <Listen
            text={pool.slice(0, 3) || 'KM'}
            settings={send ? { ...settings, speed: settings.keySpeed, spacing: settings.keySpeed } : settings}
          >
            Test sound
          </Listen>
        </details>
        <Begin
          settings={settings}
          disabled={!pool || !counts.length || (test && pool.length < 2)}
          onStart={launch}
        >
          {guided ? 'Start listening' : test ? 'Start test' : daily ? 'Start challenge' : 'Start practice'}
        </Begin>
        {test && pool.length < 2 && <p>Choose at least two characters.</p>}
      </section>
    </div>
  )
}
