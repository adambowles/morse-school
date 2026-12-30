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
  ChevronsUp
} from 'lucide-react'
import { Dashboard, Lessons } from './Dashboard.jsx'
import { Practice, Setup } from './Practice.jsx'
import { Progress } from './Progress.jsx'
import { Settings, Reference } from './Tools.jsx'
import { Session, Results } from './Session.jsx'
import { Bar, modeTitle } from './ui.jsx'
import { silence } from './audio.mjs'
import { modes, finished } from '../shared/drills.mjs'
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

async function api(path, body) {
  const response = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    signal: AbortSignal.timeout(10000),
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  }).catch(() => {
    throw Error('Cannot reach Morse School. Check your connection and try again.')
  })
  const data = await response.json()
  if (!response.ok) throw Error(data.error || 'Request failed. Try again.')
  return data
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
  const [state, setState] = useState(null)
  const [error, setError] = useState('')
  const [run, training] = useState(null)
  const [result, report] = useState(null)
  const [failure, failed] = useState('')
  const [draft, setDraft] = useState(readDraft)
  const p = useMemo(() => state && progress(state.sessions, state.day), [state])
  const request = React.useRef(0)
  async function refresh() {
    const token = ++request.current
    try {
      const next = await api('state')
      if (token !== request.current) return
      setState(next)
      setError('')
    } catch (err) {
      if (token === request.current) setError(err.message)
    }
  }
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
    if (run || result) return
    const check = () => {
      if (!document.hidden) refresh()
    }
    check()
    document.addEventListener('visibilitychange', check)
    const timer = setInterval(check, 60000)
    return () => {
      document.removeEventListener('visibilitychange', check)
      clearInterval(timer)
    }
  }, [run, result])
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
  function start(options) {
    if (draft && !state.sessions.some((s) => s.id === draft.id) && !discard()) return
    const newRun = { ...options, id: id(), day: state.day, rows: [], seconds: 0 }
    if (!['benchmark', 'survival'].includes(newRun.mode)) saveDraft(newRun)
    report(null)
    training(newRun)
    window.scrollTo(0, 0)
  }
  async function finish(complete) {
    silence()
    training(null)
    report(complete)
    saveDraft(complete)
    failed('')
    window.scrollTo(0, 0)
    const { mode, id, day, rows, seconds, settings, lesson } = complete
    ++request.current
    try {
      const next = await api('sessions', {
        mode,
        id,
        day,
        rows,
        lesson,
        pool: mode === 'benchmark' ? complete.pool : undefined,
        seconds: Math.round(seconds),
        speed: mode === 'send' ? settings.keySpeed : settings.speed,
        spacing: mode === 'send' ? settings.keySpeed : settings.spacing
      })
      setState(next)
      setError('')
      if (!readDraft() || readDraft().id === id) saveDraft(null)
    } catch (err) {
      failed(err.message)
    }
  }
  function restart(missed) {
    if (!Array.isArray(missed))
      return done(result.mode === 'lesson' ? 'lessons/' + result.lesson : 'practice/' + result.mode)
    start({
      ...result,
      mode: result.mode === 'send' ? 'send' : 'listen',
      questions: missed.map((r) => r.target)
    })
  }
  async function save(settings, revision) {
    ++request.current
    const next = await api('settings', { settings, revision })
    setState(next)
    setError('')
    return next.revision
  }
  if (!state)
    return (
      <main className="room">
        <p>{error || 'Loading Morse School…'}</p>
        {error && (
          <button className="primary" onClick={refresh}>
            Retry
          </button>
        )}
      </main>
    )
  if (result)
    return <Results {...{ state, done, restart, failure }} run={result} retry={() => finish(result)} />
  if (run)
    return (
      <Session
        initial={run}
        save={run.mode === 'survival' ? () => {} : saveDraft}
        finish={finish}
        exit={(clear) => {
          if (clear) saveDraft(null)
          done()
        }}
      />
    )
  const [parent, child] = route.slice(1).split('/')
  const page = Object.hasOwn(pages, parent) ? parent : 'dashboard'
  const [name, , Page] = pages[page]
  const lesson = page === 'lessons' ? Number(child) : p.practiceLesson
  const setup =
    (page === 'lessons' && Number.isInteger(lesson) && lesson >= 1 && lesson <= p.lesson) ||
    (page === 'practice' && child !== 'lesson' && Object.hasOwn(modes, child))
  const mode = page === 'lessons' ? 'lesson' : child
  const resume = () => {
    if (finished(draft)) finish(draft)
    else training(draft)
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
        {error && (
          <div role="alert">
            {error}{' '}
            <button className="text" onClick={refresh}>
              Retry
            </button>
          </div>
        )}
        {setup ? (
          <Setup key={route} {...{ mode, lesson, p, state, start }} />
        ) : (
          <Page
            key={route}
            {...{ state, p, save, resume, discard }}
            draft={pending}
            settings={state.settings}
          />
        )}
      </main>
    </>
  )
}
createRoot(document.getElementById('root')).render(<App />)
