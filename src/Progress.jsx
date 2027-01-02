import React, { useState } from 'react'
import { Award, LockKeyhole, ArrowRight } from 'lucide-react'
import { letters, numbers, punctuation, order } from '../shared/morse.mjs'
import { joined } from '../shared/endless.mjs'
import { poolKey, shiftDay } from '../shared/progress.mjs'
import { Bar, duration, modeTitle, percent } from './ui.jsx'

function setLabel(pool) {
  if (pool === poolKey(letters)) return 'A–Z'
  if (pool === poolKey(numbers)) return '0–9'
  if (pool === poolKey(punctuation)) return 'punctuation'
  if (pool === order) return 'all characters'
  return pool.length <= 5 ? pool : pool.length + ' characters'
}

export function Progress({ p, state }) {
  const [limit, setLimit] = useState(10)
  const history = joined(state.sessions)
  const days = Array.from({ length: 14 }, (_, i) => shiftDay(state.day, i - 13))
  const max = Math.max(state.settings.goal * 60, ...days.map((d) => p.days[d] || 0))
  return (
    <div className="stack">
      <section className="panel">
        <div className="between">
          <h2>
            Level {p.level} · {p.rank}
          </h2>
          <span>
            {p.xp} / {p.next} XP
          </span>
        </div>
        <Bar label="Level" value={p.xp - p.base} max={p.next - p.base} />
        <div className="figures">
          {[
            [duration(p.time), 'Practice time'],
            [percent(p.matched, p.count), 'Accuracy'],
            [p.best, 'Best combo'],
            [p.longest + 'd', 'Best streak'],
            [
              p.speed ? p.speed + ' WPM' : '—',
              p.speedPool ? 'Best · ' + setLabel(p.speedPool) : 'Speed test best'
            ]
          ].map(([v, k]) => (
            <div key={k}>
              <strong>{v}</strong>
              <small>{k}</small>
            </div>
          ))}
        </div>
      </section>
      <section className="panel">
        <h2>Last 14 days</h2>
        <div className="chart">
          {days.map((d) => (
            <div key={d} title={d + ' · ' + duration(p.days[d] || 0)}>
              <strong>{p.days[d] ? Math.ceil(p.days[d] / 60) + 'm' : ''}</strong>
              <i style={{ height: ((p.days[d] || 0) / max) * 110 + 2 }}></i>
              <span>{Number(d.slice(-2))}</span>
            </div>
          ))}
        </div>
      </section>
      <section className="panel">
        <div className="between">
          <h2>Listening accuracy</h2>
          {p.weak.length > 0 && (
            <a href="#practice/review" className="link">
              Review <ArrowRight size={16} />
            </a>
          )}
        </div>
        <p>
          {p.weak.length
            ? 'Practise next · ' + p.weak.join(' ')
            : 'Each character shows your accuracy across listening sessions.'}
        </p>
        <div className="breakdown">
          {[...(letters + numbers + punctuation)].map((c) => {
            const [n, t] = p.totals[c] || [0, 0]
            return (
              <div key={c} title={n + ' of ' + t} className={!t ? 'muted' : n / t >= 0.9 ? 'mint' : 'gold'}>
                <strong>{c}</strong>
                <small>{percent(n, t)}</small>
              </div>
            )
          })}
        </div>
      </section>
      <section className="panel">
        <h2>
          Achievements · {p.medals.filter((a) => a[2]).length} / {p.medals.length}
        </h2>
        <div className="medals">
          {p.medals.map(([name, desc, earned]) => (
            <div key={name}>
              {earned ? (
                <Award size={25} className="gold" aria-label="Earned" />
              ) : (
                <LockKeyhole size={19} aria-label="Locked" />
              )}
              <div>
                <strong>{name}</strong>
                <small>{desc}</small>
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="panel">
        <h2>Session history</h2>
        {!history.length ? (
          <p>Your first finished session will appear here.</p>
        ) : (
          <>
            <div className="scroll">
              <table>
                <thead>
                  <tr>
                    {['Activity', 'Date', 'WPM', 'Accuracy', 'Time', 'XP'].map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {history
                    .slice(-limit)
                    .reverse()
                    .map((s) => (
                      <tr key={s.id}>
                        <td>
                          {modeTitle(s)}
                          {s.pool && ' · ' + setLabel(s.pool)}
                          {s.series && ' · Endless'}
                        </td>
                        <td>{s.day}</td>
                        <td>{s.spacing}</td>
                        <td>{percent(s.matched, s.total)}</td>
                        <td>{duration(s.seconds)}</td>
                        <td>+{s.xp}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            {history.length > limit && (
              <button className="secondary" onClick={() => setLimit(limit + 20)}>
                Show more
              </button>
            )}
          </>
        )}
      </section>
    </div>
  )
}
