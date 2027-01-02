import React, { useState, useRef, useEffect } from 'react'
import {
  Check,
  X,
  RotateCcw,
  Delete,
  ArrowRight,
  Radio,
  Headphones,
  Zap,
  Trophy,
  Heart,
  Pause,
  Play,
  Award
} from 'lucide-react'
import { codes, markFor, normalise, decode, lessons } from '../shared/morse.mjs'
import { finished, lives } from '../shared/drills.mjs'
import { answered, combo, joined, misses } from '../shared/endless.mjs'
import { accurate, correct, pairs, progress } from '../shared/progress.mjs'
import { play, silence, keyDown, unlock } from './audio.mjs'
import { Bar, Pattern, Listen, duration, percent, modeTitle } from './ui.jsx'

function useKeys(handle) {
  useEffect(() => {
    const listener = (e) => {
      if (!e.altKey && !e.metaKey && !e.ctrlKey && !e.repeat && !e.isComposing) handle(e)
    }
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [handle])
}

function Sending({ target, settings, submit }) {
  const [marks, setMarks] = useState('')
  const [down, setDown] = useState(false)
  const [timing, setTiming] = useState('')
  const [hint, setHint] = useState(false)
  const start = useRef(null)
  const dit = Math.round(1200 / settings.keySpeed)
  const tone = { ...settings, speed: settings.keySpeed, spacing: settings.keySpeed }
  function press(id) {
    if (start.current || marks.length >= 8) return
    start.current = { id, time: performance.now() }
    keyDown(tone)
    setDown(true)
  }
  function release(id) {
    if (!start.current || start.current.id !== id) return
    const elapsed = performance.now() - start.current.time
    start.current = null
    silence()
    setDown(false)
    const symbol = markFor(elapsed, settings.keySpeed)
    const ideal = symbol === '.' ? dit : 3 * dit
    setTiming(
      Math.round(elapsed) +
        ' ms · ' +
        (symbol === '.' ? 'Dit' : 'Dah') +
        ' · ' +
        (elapsed < ideal * 0.65
          ? 'Hold a little longer'
          : elapsed > ideal * 1.35
            ? 'Release a little sooner'
            : 'Good timing')
    )
    setMarks((s) => s + symbol)
  }
  function cancel() {
    silence()
    start.current = null
    setDown(false)
  }
  function undo() {
    setTiming('')
    setMarks((s) => s.slice(0, -1))
  }
  function paddle(symbol) {
    if (marks.length >= 8 || down) return
    setTiming('')
    setMarks((s) => s + symbol)
    play(symbol === '.' ? 'E' : 'T', tone)
  }
  useEffect(() => {
    const up = (e) => {
      if (e.code === 'Space') release('keyboard')
    }
    window.addEventListener('keyup', up)
    window.addEventListener('blur', cancel)
    return () => {
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', cancel)
      silence()
    }
  }, [])
  useKeys((e) => {
    if (e.code === 'Space') {
      e.preventDefault()
      press('keyboard')
    }
    if (down) return
    if (e.key === 'Backspace') undo()
    if (e.key === '.' || e.key === '-') paddle(e.key)
    if (e.key === 'Enter' && marks && !e.target.closest('button')) submit(marks)
  })
  return (
    <>
      <h2>
        Send <b className="target">{target}</b>
      </h2>
      <div className="key-output" aria-live="polite">
        {marks ? (
          <>
            <Pattern value={marks} /> {decode(marks) || '?'}
          </>
        ) : (
          'Your signal'
        )}
      </div>
      <small>{timing || 'Dit ' + dit + ' ms · Dah ' + 3 * dit + ' ms'}</small>
      <button
        className={'straight ' + (down ? 'down' : '')}
        aria-label="Straight key"
        aria-pressed={down}
        onPointerDown={(e) => {
          if (e.button === 0) {
            e.preventDefault()
            e.currentTarget.setPointerCapture(e.pointerId)
            press(e.pointerId)
          }
        }}
        onPointerUp={(e) => release(e.pointerId)}
        onPointerCancel={cancel}
        onLostPointerCapture={(e) => release(e.pointerId)}
        onContextMenu={(e) => e.preventDefault()}
      >
        <Radio /> {down ? 'Sending…' : 'Tap or hold'}
        <small>Space bar</small>
      </button>
      <div className="actions">
        <button className="secondary" onClick={() => paddle('.')}>
          Dit <Pattern value="." />
        </button>
        <button className="secondary" onClick={() => paddle('-')}>
          Dah <Pattern value="-" />
        </button>
        <button className="secondary" onClick={undo} disabled={!marks || down} aria-label="Undo">
          <Delete size={18} />
        </button>
      </div>
      <div className="actions">
        <Listen settings={tone} text={target} className="text">
          Hear it
        </Listen>
        <button className="text" onClick={() => setHint(!hint)}>
          {hint ? <Pattern value={codes[target]} /> : 'Show hint'}
        </button>
      </div>
      <button className="primary" disabled={!marks || down} onClick={() => submit(marks)}>
        Check answer
      </button>
    </>
  )
}

function Receiving({ target, run, submit }) {
  const { mode, settings, pool } = run
  const [playing, setPlaying] = useState(false)
  const [lit, setLit] = useState(false)
  const [input, setInput] = useState('')
  const [error, setError] = useState(false)
  const test = mode === 'benchmark'
  const replayAllowed = !test && mode !== 'survival'
  const single = target.length === 1
  const buttons = single || pool.length <= 12
  const frame = useRef(0)
  function replay() {
    cancelAnimationFrame(frame.current)
    try {
      const ended = () => {
        cancelAnimationFrame(frame.current)
        setPlaying(false)
        setLit(false)
      }
      // Speed tests and Survival are by ear alone, so they skip vibration as well as visual cues.
      const active = play(target, settings, ended, replayAllowed)
      setError(false)
      setPlaying(true)
      if (settings.visual) {
        const tick = () => {
          setLit(active())
          frame.current = requestAnimationFrame(tick)
        }
        tick()
      }
    } catch {
      setError(true)
    }
  }
  useEffect(() => {
    replay()
    return () => {
      cancelAnimationFrame(frame.current)
      silence()
    }
  }, [])
  function enter(char) {
    if (single) submit(char)
    else setInput((prev) => (prev + char).slice(0, 40))
  }
  const check = () => {
    if (input.trim()) submit(normalise(input))
  }
  useKeys((e) => {
    if (e.target.tagName === 'INPUT') return
    const letter = e.key.toUpperCase()
    if (e.key.length === 1 && pool.includes(letter)) {
      e.preventDefault()
      enter(letter)
    } else if (e.key === 'Backspace') setInput(input.slice(0, -1))
    else if (e.key === 'Enter' && !single && input && (!test || !playing)) {
      e.preventDefault()
      check()
    } else if (e.code === 'Space' && replayAllowed && !e.target.closest('button')) {
      e.preventDefault()
      replay()
    }
  })
  return (
    <>
      <div className={'sound ' + (playing ? 'playing ' : '') + (lit ? 'lit' : '')}>
        <Headphones size={34} />
      </div>
      <h2>{playing ? 'Listening…' : 'What did you hear?'}</h2>
      {error && <p role="alert">Could not play audio. Check your sound settings.</p>}
      {replayAllowed && (
        <button className="text replay" onClick={replay}>
          <RotateCcw size={16} />
          Replay
        </button>
      )}
      {test && <p>Five groups of five · one play</p>}
      {!single && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!test || !playing) check()
          }}
        >
          <input
            aria-label="Your answer"
            value={input}
            maxLength={40}
            className="copy"
            placeholder={test ? 'Enter all 25 characters' : 'Type your answer'}
            autoComplete="off"
            autoCorrect="off"
            spellCheck="false"
            autoCapitalize="characters"
            autoFocus={!buttons}
            onChange={(e) => setInput(e.target.value.toUpperCase().replace(/[^A-Z0-9.,?/= ]/g, ''))}
          />
        </form>
      )}
      {buttons && (
        <div className={'keys ' + (pool.length <= 4 ? 'few' : '')}>
          {[...pool].map((c) => (
            <button key={c} onClick={() => enter(c)}>
              {c}
            </button>
          ))}
          {!single && (
            <button aria-label="Backspace" onClick={() => setInput(input.slice(0, -1))}>
              <Delete size={21} />
            </button>
          )}
        </div>
      )}
      {!single && (
        <button className="primary" disabled={!input.trim() || (test && playing)} onClick={check}>
          Check answer
        </button>
      )}
      <button className="text skip" disabled={test && playing} onClick={() => submit('')}>
        Skip
      </button>
    </>
  )
}

function Feedback({ row, run, next, last }) {
  const good = correct(row, run.mode)
  useKeys((e) => {
    if (e.key === 'Enter' && !e.target.closest('button')) next()
  })
  useEffect(() => {
    if (good && run.settings.advance && !last) {
      const timer = setTimeout(next, 700)
      return () => clearTimeout(timer)
    }
  }, [])
  const sending = run.mode === 'send'
  return (
    <div className="feedback">
      <div className={'sound ' + (good ? 'right' : 'wrong')}>{good ? <Check /> : <X />}</div>
      <h2 aria-live="polite">{good ? 'Correct' : row.answer ? 'Not quite' : 'Skipped'}</h2>
      <h3>{row.target}</h3>
      {row.target.length === 1 && <Pattern value={codes[row.target]} />}
      {!good && row.answer && <p>Your answer · {sending ? <Pattern value={row.answer} /> : row.answer}</p>}
      {(!good || !run.settings.advance || last) && (
        <>
          <Listen text={row.target} settings={run.settings} className="text">
            Hear again
          </Listen>
          <button className="primary" onClick={next} autoFocus>
            {last ? 'See results' : 'Next'} <ArrowRight size={18} />
          </button>
        </>
      )}
    </div>
  )
}

export function Session({ initial, save, exit, finish, roll }) {
  const [run, setRun] = useState(initial)
  const [feedback, setFeedback] = useState(false)
  const [paused, setPaused] = useState(false)
  // Answering time for this prompt, kept across pauses. A null start means stopped.
  const clock = useRef({ spent: initial.spent || 0, start: performance.now() })
  const lock = useRef(false)
  const rolling = useRef(false)
  const held = useRef(false)
  const test = run.mode === 'benchmark'
  const i = run.rows.length - Number(feedback)
  const survival = run.mode === 'survival'
  const last = finished(run) && !run.endless
  const target = run.questions[i]
  function stopClock() {
    const { spent, start } = clock.current
    const running = start === null ? 0 : (performance.now() - start) / 1000
    clock.current = { spent: Math.min(test ? 600 : 120, spent + running), start: null }
    return clock.current.spent
  }
  function submit(answer) {
    if (lock.current) return
    lock.current = true
    silence()
    const seconds = run.seconds + stopClock()
    clock.current.spent = 0
    const updated = { ...run, rows: [...run.rows, { target, answer }], seconds, spent: 0 }
    // Endless practice can stop after any answer, and counts on the day of the last one.
    if (finished(updated) || run.endless) updated.completedAt = Date.now()
    setRun(updated)
    save(updated)
    if (test) return finish(updated)
    setFeedback(true)
  }
  async function next() {
    silence()
    if (last) return finish(run)
    if (finished(run)) {
      if (rolling.current) return
      rolling.current = true
      const more = await roll(run)
      rolling.current = false
      if (!more) return
      setRun(more)
    }
    clock.current = { spent: 0, start: held.current ? null : performance.now() }
    lock.current = false
    setFeedback(false)
  }
  function pause() {
    silence()
    stopClock()
    held.current = true
    setPaused(true)
  }
  useEffect(() => {
    const hide = () => {
      if (document.hidden && !test && !survival) pause()
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      silence()
    }
  }, [])
  return (
    <main className="room">
      <div className="between">
        <button
          className="secondary"
          onClick={
            test || survival
              ? () => {
                  if (confirm('End this game without a score?')) exit(true)
                }
              : pause
          }
        >
          {test || survival ? <X size={17} /> : <Pause size={17} />}{' '}
          {test ? 'End test' : survival ? 'End game' : 'Pause'}
        </button>
        <strong>{modeTitle(run)}</strong>
        {survival ? (
          <span className="combo rose" aria-label={lives(run.rows) + ' lives left'}>
            {[0, 1, 2].map((n) => (
              <Heart key={n} size={17} fill={lives(run.rows) > n ? 'currentColor' : 'none'} />
            ))}
          </span>
        ) : run.endless ? (
          <button className="secondary" onClick={() => rolling.current || finish(run)}>
            <Check size={17} /> Finish
          </button>
        ) : (
          <span className="combo">
            <Zap size={17} />
            {combo(run)} in a row
          </span>
        )}
      </div>
      {!run.endless && <Bar value={run.rows.length} max={run.questions.length} label="Session progress" />}
      <div className="between hint">
        <span>
          {test
            ? 'Speed test'
            : run.endless
              ? answered(run) + ' answered · ' + combo(run) + ' in a row'
              : i + 1 + ' of ' + run.questions.length}
        </span>
        <span>
          {run.mode === 'send' ? run.settings.keySpeed : run.settings.speed + ' / ' + run.settings.spacing}{' '}
          WPM
        </span>
      </div>
      <section className="panel question">
        {paused ? (
          <div className="pause">
            <h2>Paused</h2>
            <button
              className="primary"
              onClick={async () => {
                await unlock()
                // During feedback the clock waits for the next prompt.
                if (!lock.current) clock.current.start = performance.now()
                held.current = false
                setPaused(false)
              }}
            >
              <Play size={17} />
              Resume
            </button>
            {!run.endless && (
              <>
                <button
                  className="secondary"
                  onClick={() => {
                    save({ ...run, spent: clock.current.spent })
                    exit(false)
                  }}
                >
                  Save and exit
                </button>
                <button
                  className="text"
                  onClick={() => {
                    if (confirm('Discard this session?')) exit(true)
                  }}
                >
                  Discard
                </button>
              </>
            )}
          </div>
        ) : feedback ? (
          <Feedback row={run.rows.at(-1)} {...{ run, next, last }} />
        ) : run.mode === 'send' ? (
          <Sending target={target} settings={run.settings} submit={submit} />
        ) : (
          <Receiving {...{ target, run, submit }} />
        )}
      </section>
    </main>
  )
}

export function Results({ run, state, done, restart, retry, failure, children }) {
  const batches = state.sessions.filter(
    (s) => s.id === run.id || (run.endless && s.series === run.endless.series)
  )
  const [session] = joined(batches)
  if (!session || (run.rows.length && !batches.some((s) => s.id === run.id)))
    return (
      <main className="room">
        <section className="panel">
          {failure ? (
            <>
              <p role="alert">{failure}</p>
              <button className="primary" onClick={retry}>
                Retry save
              </button>
              <button className="text" onClick={done}>
                Back home
              </button>
            </>
          ) : (
            <h2>Saving session…</h2>
          )}
        </section>
      </main>
    )
  const before = progress(
    state.sessions.filter((s) => !batches.includes(s)),
    state.day
  )
  const p = progress(state.sessions, state.day)
  const earned = p.medals.filter((m, i) => m[2] && !before.medals[i][2])
  const { mode, hits, rounds, matched, total, bonus, passed, lesson } = session
  const test = mode === 'benchmark'
  const missed = misses(run)
  const resultLine = test
    ? session.spacing + ' WPM'
    : mode === 'lesson'
      ? matched + ' of ' + total + ' characters correct'
      : hits + ' of ' + rounds + ' correct'
  const title =
    mode === 'survival'
      ? hits >= 18
        ? 'You survived!'
        : 'Out of lives'
      : mode === 'lesson'
        ? passed
          ? 'Lesson passed'
          : 'Keep practising'
        : test
          ? accurate(session)
            ? 'Speed test passed'
            : 'Try again at a slower speed'
          : bonus
            ? 'Challenge complete'
            : matched === total
              ? 'Perfect session'
              : 'Session complete'
  return (
    <main className="room results">
      {children}
      <section className="panel">
        <Trophy className="gold" size={42} />
        <h1>{title}</h1>
        <p>
          {modeTitle(run)} · {resultLine} · {duration(session.seconds)}
        </p>
        {mode === 'survival' && (
          <p className="mint">
            {hits > before.survivalBest ? 'New personal best' : 'Personal best'} · {p.survivalBest} correct
          </p>
        )}
        {mode === 'lesson' && !passed && <p>Copy at least 90% of the characters to pass.</p>}
        {mode === 'daily' && !bonus && (
          <p>
            {p.bonus
              ? 'Daily bonus already collected.'
              : 'Score at least 8 out of 10 on today’s challenge for the bonus.'}
          </p>
        )}
        <div className="figures">
          <div>
            <strong>{percent(matched, total)}</strong>
            <small>Character accuracy</small>
          </div>
          <div>
            <strong className="mint">+{session.xp}</strong>
            <small>XP gained</small>
          </div>
          <div>
            <strong>{p.streak}</strong>
            <small>Day streak</small>
          </div>
        </div>
        {before.level < p.level && (
          <p className="gold">
            Level up · {p.level} · {p.rank}
          </p>
        )}
        {earned.map(([name]) => (
          <p className="award" key={name}>
            <Award size={18} />
            {name}
          </p>
        ))}
        <div className="actions">
          <button className="secondary" onClick={done}>
            Dashboard
          </button>
          {passed && lesson < lessons ? (
            <button className="primary" onClick={() => done('lessons/' + (lesson + 1))}>
              Next lesson <ArrowRight size={18} />
            </button>
          ) : (
            <button className="primary" onClick={restart}>
              Practise again <RotateCcw size={17} />
            </button>
          )}
        </div>
      </section>
      {(missed.length > 0 || test) && (
        <section className="panel misses">
          <h2>{test ? 'Transmission' : 'Review misses'}</h2>
          {(test ? run.rows : missed).map((row, i) => (
            <div className="miss" key={i}>
              <div>
                <strong>{row.target}</strong>
                <small>
                  {row.answer
                    ? mode === 'send'
                      ? row.answer
                      : pairs(row, mode).map(([a, b], j) => (
                          <span key={j} className={a === b ? '' : 'rose'}>
                            {b || '_'}
                          </span>
                        ))
                    : 'Skipped'}
                </small>
              </div>
              <Listen settings={run.settings} text={row.target}>
                Replay
              </Listen>
            </div>
          ))}
          {!test && (
            <button className="secondary" onClick={() => restart(missed)}>
              Practise misses
            </button>
          )}
        </section>
      )}
    </main>
  )
}
