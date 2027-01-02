import React from 'react'
import {
  ArrowRight,
  BookOpen,
  ChevronRight,
  Check,
  LockKeyhole,
  Pencil,
  Trophy,
  Zap,
  Crosshair,
  Play
} from 'lucide-react'
import { course, lessons, introduced } from '../shared/morse.mjs'
import { finished, fewestWords, wordList } from '../shared/drills.mjs'
import { answered } from '../shared/endless.mjs'
import { shiftDay } from '../shared/progress.mjs'
import { Bar, DrillLink, modeTitle, percent, Begin } from './ui.jsx'
import { Station } from './Station.jsx'

function Goal({ p, state: { settings, day } }) {
  const secs = p.days[day] || 0
  const ratio = Math.min(secs / (settings.goal * 60), 1)
  const days = Array.from({ length: 7 }, (_, i) => shiftDay(day, i - 6))
  return (
    <section className="panel goal">
      <div className="between">
        <h2>Daily goal</h2>
        <a className="edit" href="#settings" aria-label="Edit daily goal">
          <Pencil size={16} />
        </a>
      </div>
      <div className="goal-content">
        <div className="ring">
          <svg viewBox="0 0 100 100" aria-hidden="true">
            <circle cx="50" cy="50" r="44" />
            <circle
              cx="50"
              cy="50"
              r="44"
              pathLength="100"
              strokeDasharray={ratio * 100 + ' 100'}
              strokeLinecap={ratio ? 'round' : 'butt'}
            />
          </svg>
          {ratio === 1 ? <Check size={32} /> : <Crosshair size={28} />}
        </div>
        <div>
          <strong>
            {Math.floor(secs / 60)} <span>/ {settings.goal} min</span>
          </strong>
          <small>
            {ratio === 1 ? 'Goal reached' : secs && secs < 60 ? secs + ' seconds so far' : 'Practised today'}
          </small>
        </div>
      </div>
      <div className="week">
        {days.map((d) => (
          <div key={d} className={d === day ? 'today' : ''} title={d}>
            <span>
              {new Date(d + 'T12:00Z').toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' })}
            </span>
            <i className={d in p.days ? 'filled' : ''} aria-label={d in p.days ? 'Practised' : 'No session'}>
              {d in p.days && <Check size={15} />}
            </i>
          </div>
        ))}
      </div>
    </section>
  )
}

function Challenge({ p }) {
  return (
    <a href="#practice/daily" className="panel challenge">
      <div className="between">
        <h2>
          <Trophy size={21} className="gold" /> Daily challenge
        </h2>
        <ChevronRight size={19} />
      </div>
      <p>{p.bonus ? 'Challenge complete. A new one arrives tomorrow.' : 'Copy 8 of 10 signals correctly.'}</p>
      <strong className="gold">
        {p.bonus ? <Check size={16} /> : <Zap size={16} fill="currentColor" />}
        {p.bonus ? '50 XP earned' : '+50 XP'}
      </strong>
    </a>
  )
}

export function Hero({ p }) {
  const all = p.completed === lessons
  const title = all ? 'Course complete' : p.lesson === 1 ? 'Meet K and M' : 'Add ' + introduced(p.lesson)
  return (
    <section className="hero">
      <Station />
      <div className="intro">
        <a className="course-link" href="#lessons">
          <BookOpen size={18} /> Koch course <span>·</span> Lesson {p.lesson} of {lessons}
        </a>
        <h2>{title}</h2>
        <p>
          {all
            ? 'Try a one-pass speed test.'
            : p.lesson === 1
              ? 'Learn your first two letters by sound.'
              : 'Listen for the new character among the ones you know.'}
        </p>
        <a className="primary" href={all ? '#practice/benchmark' : '#lessons/' + p.lesson}>
          {all ? 'Test your speed' : 'Start lesson'} <ArrowRight size={19} />
        </a>
      </div>
    </section>
  )
}

export function Dashboard({ state, p, draft, resume, discard, finish }) {
  const words = wordList('short', course(p.practiceLesson)).length >= fewestWords
  const next = p.weak.length ? 'review' : words ? 'words' : 'survival'
  return (
    <>
      {draft && (
        <div className="panel resume">
          <div>
            <strong>{modeTitle(draft)}</strong>
            <small>
              {draft.endless
                ? answered(draft) + ' answered in endless practice'
                : draft.rows.length + ' of ' + draft.questions.length + ' answered on this device'}
            </small>
          </div>
          {draft.endless ? (
            <button className="text" onClick={() => finish(draft)}>
              Finish
            </button>
          ) : (
            <button className="text" onClick={discard}>
              Discard
            </button>
          )}
          <Begin settings={draft.settings} onStart={resume}>
            {finished(draft) && !draft.endless ? 'Retry save' : 'Resume'}
          </Begin>
        </div>
      )}
      <Hero p={p} />
      <div className="columns dashboard">
        <section className="panel practice-list">
          <div className="between">
            <h2>Quick practice</h2>
            <a className="link" href="#practice">
              View all <ArrowRight size={16} />
            </a>
          </div>
          {['listen', 'send', next, 'benchmark'].map((mode) => (
            <DrillLink key={mode} mode={mode} />
          ))}
        </section>
        <div className="stack">
          <Goal {...{ p, state }} />
          <Challenge p={p} />
        </div>
      </div>
    </>
  )
}

export function Lessons({ p, state }) {
  return (
    <>
      <Hero p={p} />
      <section className="panel">
        <div className="between">
          <h2>Course progress</h2>
          <span>
            {p.completed} / {lessons}
          </span>
        </div>
        <Bar value={p.completed} max={lessons} label="Lessons passed" />
        <p>
          Start with two sounds. Copy at least 90% of the characters to add a new one. Each lesson mixes in
          earlier sounds.
        </p>
        <div className="lesson-grid">
          {Array.from({ length: lessons }, (_, i) => {
            const n = i + 1,
              open = n <= p.lesson,
              done = n <= p.completed
            const Tag = open ? 'a' : 'div'
            const Icon = done ? Check : open ? Play : LockKeyhole
            const high = Math.max(
              -1,
              ...state.sessions.filter((s) => s.lesson === n).map((s) => s.matched / s.total)
            )
            return (
              <Tag
                key={n}
                className={'lesson ' + (done ? 'done' : open ? 'current' : 'locked')}
                href={open ? '#lessons/' + n : undefined}
              >
                <span>
                  Lesson {n}
                  <strong>{[...introduced(n)].join(' + ')}</strong>
                </span>
                <span>
                  {high >= 0 && percent(high, 1)}
                  <Icon size={16} aria-label={done ? 'Passed' : open ? 'Available' : 'Locked'} />
                </span>
              </Tag>
            )
          })}
        </div>
      </section>
    </>
  )
}
