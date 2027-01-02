import { batchSize, prompts, wordList } from './drills.mjs'
import { correct } from './progress.mjs'

// A short word list goes round again once every word has been used.
export function endlessPrompts(options, previous, random) {
  const { mode, level, pool } = options
  const count = mode === 'words' ? Math.min(batchSize, wordList(level, pool).length) : batchSize
  if (!count) throw RangeError('No words use only these characters')
  const questions = []
  while (questions.length < batchSize) {
    const round = prompts({ ...options, count }, random)
    if (mode === 'words' && round[0] === (questions.at(-1) ?? previous)) round.push(round.shift())
    questions.push(...round)
  }
  return questions.slice(0, batchSize)
}

export function combo(run) {
  const miss = run.rows.findLastIndex((row) => !correct(row, run.mode))
  return run.rows.length - 1 - miss + (miss < 0 ? run.endless?.combo || 0 : 0)
}

// Endless practice keeps the latest miss for each prompt, as many as one drill can hold.
export function misses(run) {
  const missed = run.rows.filter((row) => !correct(row, run.mode))
  if (!run.endless) return missed
  return [...run.endless.missed, ...missed]
    .filter((row, i, all) => all.findLastIndex((other) => other.target === row.target) === i)
    .slice(-batchSize)
}

export const answered = (run) => (run.endless?.answered || 0) + run.rows.length

// Each batch is a separate record, so closing the app never loses more than the latest answers.
export function nextBatch(run, id, random) {
  return {
    ...run,
    id,
    rows: [],
    seconds: 0,
    completedAt: undefined,
    questions: endlessPrompts({ ...run, ...run.endless }, run.questions.at(-1), random),
    endless: { ...run.endless, answered: answered(run), combo: combo(run), missed: misses(run) }
  }
}

// Show the batches of one endless run as a single session.
export function joined(sessions) {
  const runs = new Map()
  const result = []
  for (const session of sessions) {
    const run = session.series && runs.get(session.series)
    if (run) {
      for (const key of ['seconds', 'hits', 'rounds', 'answered', 'matched', 'total', 'xp'])
        run[key] += session[key]
      run.best = Math.max(run.best, session.best)
    } else {
      result.push({ ...session })
      if (session.series) runs.set(session.series, result.at(-1))
    }
  }
  return result
}
