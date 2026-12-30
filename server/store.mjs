import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { defaults, validSettings } from '../shared/morse.mjs'
import { byTime, dayAt, scoreAttempt } from '../shared/progress.mjs'

export function openStore(path, zone = 'Europe/London', now = Date.now) {
  const today = () => dayAt(now(), zone)
  today() // Require a valid time zone at startup.
  mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec('PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL')
  const schema = db.prepare('PRAGMA user_version').get().user_version
  if (schema > 1) throw Error('Database is newer than this version of Morse School')
  if (!schema)
    db.exec(`
    BEGIN IMMEDIATE;
    CREATE TABLE settings (id INTEGER PRIMARY KEY CHECK(id = 1), revision INTEGER NOT NULL, value TEXT NOT NULL);
    CREATE TABLE sessions (id TEXT PRIMARY KEY, summary TEXT NOT NULL);
    PRAGMA user_version = 1;
    COMMIT;`)
  db.prepare('INSERT OR IGNORE INTO settings VALUES (1, 0, ?)').run(JSON.stringify(defaults))
  const getSettings = db.prepare('SELECT * FROM settings')
  const list = db.prepare('SELECT summary FROM sessions ORDER BY rowid')
  function state() {
    const { revision, value } = getSettings.get()
    return {
      day: today(),
      zone,
      revision,
      settings: JSON.parse(value),
      sessions: list.all().map((row) => JSON.parse(row.summary)).sort(byTime)
    }
  }
  return {
    state,
    close: () => db.close(),
    healthy: () => getSettings.get().id === 1,
    settings({ settings, revision }) {
      if (!validSettings(settings) || !Number.isSafeInteger(revision)) throw RangeError('Invalid settings')
      const result = db
        .prepare('UPDATE settings SET value=?,revision=revision+1 WHERE revision=?')
        .run(JSON.stringify(settings), revision)
      if (!result.changes) throw RangeError('Settings changed on another device. Reload before saving.')
    },
    finish(record) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const { sessions } = state()
        if (!sessions.some((s) => s.id === record.id)) {
          const summary = scoreAttempt(record, sessions, zone, now())
          db.prepare('INSERT INTO sessions VALUES (?, ?)').run(summary.id, JSON.stringify(summary))
        }
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    }
  }
}
