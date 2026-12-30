import assert from 'node:assert/strict'
import { once } from 'node:events'
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { app } from '../server/app.mjs'
import { openStore } from '../server/store.mjs'
import { defaults } from '../shared/morse.mjs'

export async function offlineChecks(browser) {
  const db = openStore(':memory:')
  db.settings({ settings: { ...defaults, advance: false }, revision: 0 })
  const next = await mkdtemp(join(tmpdir(), 'school-build-'))
  let server = app(db).listen(0, '127.0.0.1')
  await once(server, 'listening')
  const url = 'http://127.0.0.1:' + server.address().port + '/'
  const context = await browser.newContext({ viewport: { width: 320, height: 800 }, hasTouch: true })
  context.setDefaultTimeout(6000)
  const errors = []
  context.on('page', (p) => p.on('pageerror', (error) => errors.push(error.message)))
  let page = await context.newPage()
  const text = (value) => page.getByText(value, { exact: true }).waitFor()
  const button = (name) => page.getByRole('button', { name, exact: true })
  const goal = () => page.getByLabel('Daily goal')
  const vibration = () => page.getByLabel('Morse vibration on this device')
  const synced = () => page.locator('.sync-status').waitFor({ state: 'hidden' })
  const complete = async (daily = false) => {
    await button(daily ? 'Start challenge' : 'Start listening').click()
    const run = await page.evaluate(() => JSON.parse(localStorage.getItem('school.draft.v1')))
    for (const [i, q] of run.questions.entries()) {
      for (const char of q) await button(char).click()
      if (q.length > 1) await button('Check answer').click()
      await button(i === 9 ? 'See results' : 'Next').click()
    }
    await text(daily ? 'Challenge complete' : 'Lesson passed')
    return run.id
  }
  try {
    await page.goto(url + '#settings')
    await text('Ready for offline practice')
    await page.waitForFunction(() => !!navigator.serviceWorker.controller)
    const cached = await page.evaluate(async () => {
      const cache = await caches.open(
        (await caches.keys()).find((key) => key.startsWith('morse-school-shell-'))
      )
      return (await cache.keys()).map((r) => new URL(r.url).pathname)
    })
    assert.ok(cached.includes('/index.html') && cached.includes('/apple-touch-icon.png'))
    assert.ok(cached.some((path) => path.endsWith('.woff2')))
    assert.ok(cached.every((path) => !path.startsWith('/api/')))

    // Close every tab and stop the real server. A fresh document needs both
    // the installed shell and the last confirmed profile to start.
    const port = server.address().port
    // Chromium can hold a spare connection open without ever using it.
    const stop = async () => {
      const closed = once(server, 'close')
      server.close()
      server.closeAllConnections()
      await closed
    }
    await page.close()
    await stop()
    await context.setOffline(true)
    page = await context.newPage()
    const response = await page.goto(url)
    assert.ok(response.fromServiceWorker())
    await text('Meet K and M')
    await page.locator('.sync-status').getByText('Offline').waitFor()
    await page.goto(url + '#settings')
    assert.ok(await vibration().isChecked())
    await vibration().uncheck()
    await goal().fill('10')
    await button('Save settings').click()
    await text('Saved on this device')
    await page.reload()
    assert.equal(await goal().inputValue(), '10')
    assert.equal(await vibration().isChecked(), false)

    await page.goto(url + '#lessons/1')
    const first = await complete()
    await button('Next lesson').click()
    await text('Lesson 2')
    await page.reload()
    const second = await complete()
    await page.goto(url + '#practice/daily')
    const daily = await complete(true)
    assert.equal(db.state().sessions.length, 0)
    assert.equal(db.state().settings.goal, defaults.goal)
    await page.getByText(/Offline · 4 changes to sync/).waitFor()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
    await page.goto(url + '#settings')
    const exporting = page.waitForEvent('download')
    await button('Export data').click()
    const download = await exporting
    const exported = JSON.parse(await readFile(await download.path(), 'utf8'))
    assert.deepEqual(
      exported.sessions.map((s) => s.id),
      [first, second, daily]
    )
    assert.equal(exported.settings.goal, 10)
    await page.goto(url + '#dashboard')
    await page.reload()
    await text('Add R')

    // Another device changed settings while this phone was offline.
    db.settings({ settings: { ...defaults, goal: 20 }, revision: 1 })
    server.listen(port, '127.0.0.1')
    await once(server, 'listening')
    await context.setOffline(false)
    await page.getByRole('link', { name: 'Review settings conflict' }).click()
    await text('Settings changed on another device')
    await synced()
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
    assert.deepEqual(await page.locator('.differences td').allTextContents(), [
      'Daily goal (min)',
      '10',
      '20',
      'Auto-advance',
      'Off',
      'On'
    ])
    const { sessions, settings } = db.state()
    assert.deepEqual(
      sessions.map((s) => s.id),
      [first, second, daily]
    )
    assert.equal(sessions.filter((s) => s.newLesson).length, 2)
    assert.equal(sessions.filter((s) => s.bonus).length, 1)
    assert.equal(settings.goal, 20)
    await button('Keep this device’s settings').click()
    await text('Saved')
    assert.equal(db.state().settings.goal, 10)
    await page.reload()
    await text('Ready for offline practice')
    assert.equal(db.state().sessions.length, 3)
    assert.equal(await goal().inputValue(), '10')
    await context.setOffline(true)
    await goal().fill('12')
    await button('Save settings').click()
    await text('Saved on this device')
    db.settings({ settings: { ...defaults, goal: 25 }, revision: 3 })
    await context.setOffline(false)
    await button('Use server settings').click()
    await text('Saved')
    assert.equal(await goal().inputValue(), '25')
    assert.equal(await vibration().isChecked(), false)
    assert.equal(db.state().revision, 4)
    // An ordinary offline edit syncs on its own, even after a reload.
    await context.setOffline(true)
    await goal().fill('8')
    await button('Save settings').click()
    await text('Saved on this device')
    await page.reload()
    await page.getByText(/Offline · 1 change to sync/).waitFor()
    await context.setOffline(false)
    await synced()
    assert.equal(db.state().settings.goal, 8)

    // Save again before the first reply arrives. One device can't conflict with itself.
    let release
    const held = new Promise((resolve) => (release = resolve))
    await page.route('**/api/settings', async (route) => {
      const response = await route.fetch()
      await held
      await route.fulfill({ response })
    })
    for (const value of ['9', '11']) {
      const sent = page.waitForRequest('**/api/settings', { timeout: 2000 }).catch(() => {})
      await goal().fill(value)
      await button('Save settings').click()
      if (value === '9') await sent
    }
    release()
    await synced()
    await page.unroute('**/api/settings')
    assert.equal(await page.getByText('Settings changed on another device').count(), 0)
    assert.equal(db.state().settings.goal, 11)

    // An app left open offers a new build when it comes back to the front.
    assert.equal(await page.getByText('A new version is ready.').count(), 0)
    await cp('dist', next, { recursive: true })
    const worker = await readFile('dist/sw.js', 'utf8')
    await writeFile(join(next, 'sw.js'), worker.replace(/"id":"\w+"/, '"id":"next"'))
    await stop()
    server = app(db, next).listen(port, '127.0.0.1')
    await once(server, 'listening')
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await text('A new version is ready.')
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
    await button('Reload').click()
    await text('Ready for offline practice')
    assert.equal(await page.getByText('A new version is ready.').count(), 0)
    assert.deepEqual(await page.evaluate(() => caches.keys()), ['morse-school-shell-next'])

    // Browser restrictions must leave ordinary server-backed use available.
    const restricted = await browser.newPage({ serviceWorkers: 'block' })
    await restricted.addInitScript(() => Object.defineProperty(window, 'indexedDB', { value: undefined }))
    await restricted.goto(url + '#settings')
    await restricted.getByText(/Local storage unavailable/).waitFor()
    await restricted.getByLabel('Daily goal').fill('15')
    await restricted.getByRole('button', { name: 'Save settings' }).click()
    await restricted.getByText('Saved', { exact: true }).waitFor()
    assert.equal(db.state().settings.goal, 15)
    await restricted.close()
    assert.deepEqual(errors, [])
    console.log('Offline launch, lessons, challenge, reconnect and settings conflicts passed')
  } catch (error) {
    if (!page.isClosed()) console.error(await page.locator('body').innerText(), errors)
    throw error
  } finally {
    await context.close()
    server.close()
    db.close()
    await rm(next, { recursive: true, force: true })
  }
}
