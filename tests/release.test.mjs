import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, copyFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { APP_VERSION } from '../version.mjs'

test('admission requires a stable matching tag and exact commit reachable from main', (t) => {
  const cwd = mkdtempSync(join(tmpdir(), 'school-release-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const run = (command, ...args) => execFileSync(command, args, { cwd, encoding: 'utf8', stdio: 'pipe' })
  const git = (...args) => run('git', ...args).trim()
  const verify = (tag, sha) => run('bash', resolve('scripts/verify-release.sh'), tag, sha)
  git('init', '-b', 'main')
  git('config', 'user.name', 'Release test')
  git('config', 'user.email', 'test@example.invalid')
  git('config', 'commit.gpgsign', 'false')
  git('remote', 'add', 'origin', cwd)
  copyFileSync('pyproject.toml', join(cwd, 'pyproject.toml'))
  git('add', 'pyproject.toml')
  git('commit', '-m', 'baseline')
  const tag = 'v' + APP_VERSION,
    sha = git('rev-parse', 'HEAD')
  git('tag', '-a', tag, '-m', 'Release')
  assert.ok(verify(tag, sha).includes('version=' + APP_VERSION + '\n'))
  assert.throws(() => verify(tag, '0'.repeat(40)), /tag moved/)
  assert.throws(() => verify('v1.2.3-beta', sha), /invalid stable tag/)
  git('tag', 'v999.0.9')
  assert.throws(() => verify('v999.0.9', sha), /does not match project version/)
  git('switch', '-c', 'unmerged')
  writeFileSync(join(cwd, 'pyproject.toml'), '[project]\nversion = "999.0.8"\n')
  git('commit', '-am', 'branch')
  git('tag', 'v999.0.8')
  assert.throws(() => verify('v999.0.8', git('rev-parse', 'HEAD')), /not contained in main/)
})
