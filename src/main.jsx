import React, { useEffect, useState, useMemo } from 'react'
import { createRoot } from 'react-dom/client'
import {
  LayoutDashboard,
  BookOpen,
  AudioLines,
  ChartNoAxesColumn,
  Library,
  Settings2,
  Flame,
  Zap,
  Volume2,
  VolumeX,
  ChevronsUp,
  RefreshCw
} from 'lucide-react'
import { Dashboard, Lessons } from './Dashboard.jsx'
import { Practice, Setup } from './Practice.jsx'
import { Progress } from './Progress.jsx'
import { Settings, Reference } from './Tools.jsx'
import { Session, Results } from './Session.jsx'
import { Bar, modeTitle } from './ui.jsx'
import { silence } from './audio.mjs'
import { stopVibration } from './vibration.mjs'
import { checkShell, installShell } from './local.mjs'
import { createSchool } from './sync.mjs'
import { SyncStatus } from './SyncStatus.jsx'
import { modes, finished } from '../shared/drills.mjs'
import { nextBatch } from '../shared/endless.mjs'
import { progress } from '../shared/progress.mjs'
import './style.css'

const pages = {
  dashboard: ['Dashboard', LayoutDashboard, Dashboard],
  lessons: ['Lessons', BookOpen, Lessons],
  practice: ['Practice', AudioLines, Practice],
  progress: ['Progress', ChartNoAxesColumn, Progress],
  reference: ['Reference', Library, Reference],
  settings: ['Settings', Settings2, Settings]
}

function id() {
  // getRandomValues also works on a private LAN over HTTP.
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(
    ''
  )
}
const draftKey = 'school.draft.v1'
function readDraft() {
  try {
    return JSON.parse(localStorage.getItem(draftKey))
  } catch {
    return null
  }
}

function Sidebar({ page, p }) {
  return (
    <aside className="sidebar">
      <a className="brand" href="#dashboard">
        <img alt="" src="/mark.svg" width="40" height="40" />
        Morse School
      </a>
      <nav aria-label="Main">
        {Object.entries(pages).map(([key, [title, Icon]]) => (
          <a href={'#' + key} key={key} aria-current={page === key ? 'page' : undefined}>
            <Icon size={20} />
            <span>{title}</span>
          </a>
        ))}
      </nav>
      <a href="#progress" className="rank">
        <span className="badge">
          <ChevronsUp size={22} />
        </span>
        <span>
          <strong>{p.rank}</strong>
          <small>Level {p.level}</small>
        </span>
        <Bar value={p.xp - p.base} max={p.next - p.base} label="Level progress" />
        <small>
          {p.next - p.xp} XP to level {p.level + 1}
        </small>
      </a>
      <span className="version">Morse School v{__VERSION__}</span>
    </aside>
  )
}
function App() {
  const [route, go] = useState(location.hash)
  const [status, render] = useState({})
  const [shell, setShell] = useState('installing')
  const [school] = useState(() => createSchool(render))
  const { state } = status
  const [error, setError] = useState('')
  const [run, training] = useState(null)
  const [result, report] = useState(null)
  const [failure, failed] = useState('')
  const [draft, setDraft] = useState(readDraft)
  const p = useMemo(() => state && progress(state.sessions, state.day), [state])
  useEffect(() => {
    function routeChanged() {
      go(location.hash)
      window.scrollTo(0, 0)
      silence()
      training(null)
      report(null)
    }
    window.addEventListener('hashchange', routeChanged)
    return () => window.removeEventListener('hashchange', routeChanged)
  }, [])
  useEffect(() => {
    installShell(setShell)
    school.load()
    const check = () => {
      if (!document.hidden) school.sync()
    }
    const show = () => {
      if (document.hidden) return stopVibration()
      school.sync()
      checkShell()
    }
    window.addEventListener('online', check)
    window.addEventListener('offline', school.disconnect)
    document.addEventListener('visibilitychange', show)
    const timer = setInterval(check, 30000)
    return () => {
      window.removeEventListener('online', check)
      window.removeEventListener('offline', school.disconnect)
      document.removeEventListener('visibilitychange', show)
      clearInterval(timer)
    }
  }, [school])
  function saveDraft(value) {
    setDraft(value)
    try {
      if (value) localStorage.setItem(draftKey, JSON.stringify(value))
      else localStorage.removeItem(draftKey)
    } catch {
      setError('Browser storage is full or disabled. Stay on this page until the session is saved.')
    }
  }
  function discard() {
    if (!confirm('Discard your unfinished session on this device?')) return false
    saveDraft(null)
    return true
  }
  function done(destination) {
    training(null)
    report(null)
    silence()
    location.hash = typeof destination === 'string' ? destination : 'dashboard'
    window.scrollTo(0, 0)
  }
  function submit({ completedAt, mode, id, day, rows, seconds, settings, lesson, pool, endless }) {
    return school.submit({
      completedAt: completedAt ?? Date.now(),
      mode,
      id,
      day,
      rows,
      lesson,
      pool: mode === 'benchmark' ? pool : undefined,
      series: endless?.series,
      seconds: Math.round(seconds),
      speed: mode === 'send' ? settings.keySpeed : settings.speed,
      spacing: mode === 'send' ? settings.keySpeed : settings.spacing
    })
  }
  // Answers from endless practice are worth keeping however it ended.
  async function keep(unfinished) {
    try {
      if (unfinished.rows.length) await submit(unfinished)
      return true
    } catch {
      return discard()
    }
  }
  async function start(options) {
    const unfinished = draft && !state.sessions.some((s) => s.id === draft.id)
    if (unfinished && !(draft.endless ? await keep(draft) : discard())) return
    const newRun = { ...options, id: id(), day: state.day, rows: [], seconds: 0 }
    if (newRun.endless)
      newRun.endless = { ...newRun.endless, series: newRun.id, answered: 0, combo: 0, missed: [] }
    if (!['benchmark', 'survival'].includes(newRun.mode)) saveDraft(newRun)
    report(null)
    training(newRun)
    window.scrollTo(0, 0)
  }
  // Save a full batch of endless practice and carry on with the next.
  async function roll(complete) {
    try {
      await submit(complete)
    } catch {
      return void finish(complete)
    }
    const more = nextBatch(complete, id())
    saveDraft(more)
    return more
  }
  async function finish(complete) {
    silence()
    // Only endless practice can finish without a new answer. Earlier batches are already saved.
    const empty = !complete.rows.length
    saveDraft(empty ? null : complete)
    if (empty && !complete.endless.answered) return done()
    training(null)
    report(complete)
    failed('')
    window.scrollTo(0, 0)
    if (empty) return
    try {
      await submit(complete)
      setError('')
      if (!readDraft() || readDraft().id === complete.id) saveDraft(null)
    } catch (err) {
      failed(
        err instanceof RangeError ? err.message : 'Could not save this session. Keep this tab open and retry.'
      )
    }
  }
  function restart(missed) {
    if (!Array.isArray(missed))
      return done(
        result.mode === 'lesson'
          ? 'lessons/' + result.lesson
          : 'practice/' + (result.endless ? 'endless/' : '') + result.mode
      )
    start({
      ...result,
      endless: undefined,
      mode: result.mode === 'send' ? 'send' : 'listen',
      questions: missed.map((r) => r.target)
    })
  }
  if (!state) {
    const message =
      status.problem || (status.offline && 'Connect to your server once to set up offline practice.')
    return (
      <main className="room">
        <p>{message || 'Loading Morse School…'}</p>
        {message && (
          <button className="primary" onClick={school.sync}>
            Retry
          </button>
        )}
      </main>
    )
  }
  if (result)
    return (
      <Results {...{ state, done, restart, failure }} run={result} retry={() => finish(result)}>
        <SyncStatus status={status} retry={school.sync} result />
      </Results>
    )
  if (run)
    return (
      <Session
        initial={run}
        save={run.mode === 'survival' ? () => {} : saveDraft}
        finish={finish}
        roll={roll}
        exit={(clear) => {
          if (clear) saveDraft(null)
          done()
        }}
      />
    )
  const [parent, child, activity] = route.slice(1).split('/')
  const page = Object.hasOwn(pages, parent) ? parent : 'dashboard'
  const [name, , Page] = pages[page]
  const lesson = page === 'lessons' ? Number(child) : p.practiceLesson
  const setup =
    (page === 'lessons' && Number.isInteger(lesson) && lesson >= 1 && lesson <= p.lesson) ||
    (page === 'practice' && child !== 'lesson' && (child === 'endless' || Object.hasOwn(modes, child)))
  const mode = page === 'lessons' ? 'lesson' : child
  const resume = async () => {
    if (!finished(draft)) training(draft)
    else if (draft.endless) training((await roll(draft)) || null)
    else finish(draft)
  }
  const pending = draft && !state.sessions.some((s) => s.id === draft.id) ? draft : null
  return (
    <>
      <Sidebar {...{ page, p }} />
      <main className="content">
        <header>
          <div className="page-title">
            <a href="#dashboard" className="mobile-brand" aria-label="Morse School home">
              <img alt="" src="/mark.svg" width="34" height="34" />
            </a>
            <h1>{setup ? modeTitle({ mode, lesson }) : name}</h1>
          </div>
          <div className="counters">
            <a href="#progress" title="Practice streak">
              <Flame className="orange" size={19} fill="currentColor" />
              {p.streak} {p.streak === 1 ? 'day' : 'days'}
            </a>
            <a href="#progress">
              <Zap size={18} className="gold" fill="currentColor" />
              {p.xp} XP
            </a>
            <a href="#settings" aria-label="Sound settings">
              {state.settings.volume ? <Volume2 size={20} /> : <VolumeX size={20} />}
            </a>
          </div>
        </header>
        <SyncStatus status={status} retry={school.sync} inSettings={page === 'settings'} />
        {shell === 'updated' && (
          <div className="sync-status" role="status">
            <span>A new version is ready.</span>
            <button className="text" onClick={() => location.reload()}>
              <RefreshCw size={14} /> Reload
            </button>
          </div>
        )}
        {error && (
          <div role="alert">
            {error}{' '}
            <button className="text" onClick={() => setError('')}>
              Dismiss
            </button>
          </div>
        )}
        {setup ? (
          <Setup key={route} {...{ mode, activity, lesson, p, state, start }} />
        ) : (
          <Page
            key={route}
            {...{ state, p, school, shell, status, resume, discard, finish }}
            draft={pending}
            settings={state.settings}
          />
        )}
      </main>
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
