import { once } from 'node:events'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { openStore } from '../server/store.mjs'
import { app } from '../server/app.mjs'
import { offlineChecks } from './offline.mjs'

const executablePath =
  process.env.CHROME_PATH ||
  ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(existsSync)
const browser = await chromium.launch({ executablePath })
const store = openStore(':memory:')
const server = app(store).listen(0, '127.0.0.1')
await once(server, 'listening')
const url = 'http://127.0.0.1:' + server.address().port
const context = await browser.newContext({ viewport: { width: 1350, height: 900 } })
const page = await context.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.setDefaultTimeout(4500)
const button = (name) => page.getByRole('button', { name, exact: true })
const link = (name) => page.getByRole('link', { name, exact: true })
const heading = (name) => page.getByRole('heading', { name, exact: true }).waitFor()
const draft = () => page.evaluate(() => JSON.parse(localStorage.getItem('school.draft.v1')))
const pulses = () => page.evaluate(() => window.pulses)
const view = async (route) => {
  await page.goto(url + '/#' + route)
  await page.waitForSelector('.content')
  await page.evaluate(() => document.fonts.ready)
}
async function checkIcons() {
  const href = (selector) => page.locator('link' + selector).getAttribute('href')
  const response = await page.request.get(url + (await href('[rel="manifest"]')))
  const { icons } = await response.json()
  const pngs = icons.filter((icon) => icon.type === 'image/png')
  assert.deepEqual(pngs.map((icon) => icon.sizes).sort(), ['192x192', '512x512'])
  const linkedIcons = [
    { src: await href('[rel="apple-touch-icon"][sizes="180x180"]'), type: 'image/png', sizes: '180x180' },
    { src: await href('[rel="icon"][href$=".svg"]'), type: 'image/svg+xml' },
    { src: await href('[rel="icon"][href$=".ico"]'), type: 'image/x-icon' }
  ]
  for (const { src, type, sizes } of [...pngs, ...linkedIcons]) {
    const asset = await page.request.head(url + src)
    assert.equal(asset.headers()['content-type'], type, src)
    const dimensions = await page.evaluate(async (src) => {
      const image = new Image()
      image.src = src
      await image.decode()
      return image.naturalWidth + 'x' + image.naturalHeight
    }, src)
    if (sizes) assert.equal(dimensions, sizes, src)
  }
}
async function endlessChecks() {
  const total = store.state().sessions.length
  const saved = () => store.state().sessions.slice(total)
  const answer = async (count) => {
    for (let i = 0; i < count; i++) {
      await button('Replay').waitFor()
      const { questions, rows } = await draft()
      await page.keyboard.press(questions[rows.length])
      await heading('Correct')
      await page.keyboard.press('Enter')
    }
  }
  await view('practice')
  await page.locator('.drill', { hasText: 'Endless' }).click()
  await page.getByLabel('Activity').selectOption('Listening')
  await button('Start practice').click()
  await button('Skip').click()
  await button('Next').click()
  await answer(21)
  await page.getByText('22 answered · 21 in a row').waitFor()
  // The first 20 are saved while practice carries on.
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('school.draft.v1')).rows.length === 2)
  assert.deepEqual(
    saved().map((s) => s.rounds),
    [20]
  )
  // Close and reopen part-way through the second batch.
  await page.reload()
  await view('dashboard')
  await page.getByText('22 answered in endless practice').waitFor()
  await button('Resume').click()
  await answer(1)
  await page.setViewportSize({ width: 320, height: 820 })
  await page.getByText('23 answered · 22 in a row').waitFor()
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 320)
  await page.setViewportSize({ width: 1350, height: 900 })
  await button('Finish').click()
  await page.getByText(/^Listening · 22 of 23 correct/).waitFor()
  assert.equal(await page.locator('.miss').count(), 1)
  assert.equal(await draft(), null)
  await page.locator('.sync-status').waitFor({ state: 'hidden' })
  assert.deepEqual(
    saved().map((s) => [s.rounds, s.best]),
    [
      [20, 19],
      [3, 22]
    ]
  )
  await view('progress')
  const row = page.locator('tbody tr').first()
  assert.match(await row.innerText(), /Listening · Endless[\s\S]*95%/)
  assert.equal(await page.locator('tbody tr', { hasText: 'Endless' }).count(), 1)
  // Leaving without finishing keeps the answers when another session starts.
  await view('practice/endless/send')
  assert.equal(await page.getByLabel('Activity').inputValue(), 'send')
  await page.getByLabel('Character set').selectOption('Custom')
  await page.getByPlaceholder('e.g. KMURS').fill('E')
  await button('Start practice').click()
  await page.keyboard.press('Space', { delay: 55 })
  await button('Check answer').click()
  await heading('Correct')
  await view('practice/endless')
  await button('Start practice').click()
  await button('Replay').waitFor()
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('school.draft.v1')).mode === 'listen')
  await page.waitForTimeout(200)
  assert.deepEqual([saved().length, saved().at(-1).mode, saved().at(-1).rounds], [3, 'send', 1])
  // Nothing answered, so there is nothing to score.
  await button('Finish').click()
  await heading('Dashboard')
  assert.equal(await draft(), null)
  assert.equal(saved().length, 3)
}
// Chromium has no audio session. Safari needs one set to play in silent mode.
await page.addInitScript(() => {
  Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' } })
  window.pulses = []
  navigator.vibrate = (pattern) => {
    window.pulses.push(pattern)
    return true
  }
})
// Spy on a real Web Audio oscillator, keeping the clock and audio graph intact.
await page.addInitScript(() => {
  const start = OscillatorNode.prototype.start
  window.notesPlayed = 0
  OscillatorNode.prototype.start = function (...args) {
    window.notesPlayed++
    return start.apply(this, args)
  }
})
try {
  await view('dashboard')
  await checkIcons()
  // Nothing in the word list uses only K and M.
  assert.equal(await page.locator('.drill', { hasText: 'Word copy' }).count(), 0)
  await view('practice/words')
  assert.ok(await button('Start practice').isDisabled())
  await link('Lesson 1').waitFor()
  await view('dashboard')
  await link('Start lesson').click()
  await button('Hear K').click()
  await page.waitForFunction(() => window.pulses.length)
  assert.deepEqual((await pulses())[0], [180, 60, 60, 60, 180])
  assert.ok(await page.evaluate(() => window.notesPlayed > 0))
  assert.equal(await page.evaluate(() => navigator.audioSession.type), 'playback')
  await button('Start listening').click()
  await button('Replay').click()
  await page.waitForFunction(() => Array.isArray(window.pulses.at(-1)))
  const { questions } = await draft()
  await page.keyboard.press(questions[0])
  await heading('Correct')
  assert.equal((await pulses()).at(-1), 0)
  await button('Pause').click()
  await button('Save and exit').click()
  await page.reload()
  await button('Resume').click()
  assert.equal((await draft()).rows.length, 1)
  await button('Skip').click()
  await heading('Skipped')
  await button('Next').click()
  for (const q of questions.slice(2)) {
    await button('Replay').waitFor()
    for (const c of q) await button(c).click()
    if (q.length > 1) await button('Check answer').click()
    await heading('Correct')
  }
  // Simulate loss of the response after SQLite has committed the score.
  await page.route(
    '**/api/sessions',
    async (route) => {
      await route.fetch()
      await route.abort()
    },
    { times: 1 }
  )
  await button('See results').click()
  await button('Retry save').click()
  await heading('Lesson passed')
  await page.locator('.sync-status').waitFor({ state: 'hidden' })
  await page.getByText(/13 of 14 characters correct/).waitFor()
  assert.equal(store.state().sessions.length, 1)
  assert.equal(store.state().sessions[0].hits, 9)
  assert.equal(await draft(), null)
  await button('Next lesson').click()
  await heading('Lesson 2')
  await view('practice/review')
  await button('Start practice').click()
  await button('K').waitFor()
  await button('M').waitFor()
  assert.deepEqual(new Set((await draft()).questions), new Set(['K', 'M']))
  await button('Pause').click()
  page.once('dialog', (d) => d.accept())
  await button('Discard').click()
  await heading('Dashboard')
  await view('settings')
  const vibration = page.getByLabel('Morse vibration on this device')
  assert.ok(await vibration.isChecked())
  await button('Test sound').click()
  await page.waitForFunction(() => window.pulses.at(-1)?.length === 9)
  await vibration.uncheck()
  assert.equal((await pulses()).at(-1), 0)
  await page.getByRole('slider', { name: 'Daily goal' }).fill('10')
  await button('Save settings').click()
  await page.getByText('Saved', { exact: true }).waitFor()
  assert.equal(store.state().settings.goal, 10)
  await page.reload()
  assert.equal(await vibration.isChecked(), false)
  await view('lessons/1')
  await button('Hear K').click()
  await page.waitForFunction(() => window.notesPlayed > 0)
  await page.getByRole('button', { name: 'Hear K', pressed: false }).waitFor()
  assert.deepEqual(await pulses(), [])
  await view('settings')
  await vibration.check()

  await view('practice/send')
  await page.getByLabel('Character set').selectOption('Custom')
  await page.getByPlaceholder('e.g. KMURS').fill('E')
  await button('Start practice').click()
  await button('Straight key').waitFor()
  await page.keyboard.press('Space', { delay: 55 })
  assert.deepEqual((await pulses()).slice(-2), [2000, 0])
  await button('Check answer').click()
  await heading('Correct')
  await button('Straight key').waitFor()
  await button('Straight key').click({ delay: 55 })
  assert.deepEqual((await pulses()).slice(-2), [2000, 0])
  await button('Check answer').click()
  await heading('Correct')
  await button('Pause').click()
  page.once('dialog', (d) => d.accept())
  await button('Discard').click()
  await heading('Dashboard')
  assert.equal(await draft(), null)
  // Scored one-play modes are by ear alone. Let a whole signal finish without a pulse.
  await page.evaluate(() => (window.pulses = []))
  await view('practice/survival')
  await button('Start practice').click()
  await page.locator('.sound.playing').waitFor()
  await page.locator('.sound:not(.playing)').waitFor()
  for (let i = 0; i < 3; i++) {
    await button('Skip').click()
    await button(i === 2 ? 'See results' : 'Next').click()
  }
  await heading('Out of lives')
  assert.deepEqual(await pulses(), [])
  await button('Practise misses').click()
  await page.waitForFunction(() => window.pulses.some(Array.isArray))
  assert.equal((await draft()).questions.length, 3)
  await button('Pause').click()
  page.once('dialog', (d) => d.accept())
  await button('Discard').click()
  await heading('Dashboard')
  await view('practice/benchmark')
  assert.equal(await page.getByLabel('Character set').inputValue(), 'Course')
  assert.equal(await page.locator('.set-preview b').innerText(), 'K M')
  await page.getByLabel('Character set').selectOption('Custom')
  await page.getByPlaceholder('e.g. KMURS').fill('ET')
  await page.getByRole('slider', { name: 'Character speed' }).fill('40')
  await page.getByRole('slider', { name: 'Effective speed' }).fill('40')
  await page.evaluate(() => (window.pulses = []))
  await button('Start test').click()
  await page.getByLabel('Your answer').fill('EEE')
  assert.equal(await button('Replay').count(), 0)
  await button('Check answer').click({ timeout: 10000 })
  await heading('Try again at a slower speed')
  assert.deepEqual(await pulses(), [])
  // The local result appears before the server confirms the score.
  await page.locator('.sync-status').waitFor({ state: 'hidden' })
  assert.equal(store.state().sessions.at(-1).pool, 'ET')
  const sample = 'KMKMK MKMKM KMKMK MKMKM KMKMK'
  store.finish({
    id: 'b'.repeat(32),
    mode: 'benchmark',
    pool: 'MK',
    seconds: 30,
    speed: 20,
    spacing: 15,
    rows: [{ target: sample, answer: sample }]
  })
  await page.reload()
  await page.getByText('Best with this set · 15 WPM').waitFor()
  const spacing = page.getByRole('slider', { name: 'Effective speed' })
  assert.equal(await spacing.inputValue(), '16')
  await page.getByLabel('Character set').selectOption('Letters')
  assert.equal(await spacing.inputValue(), '8')
  await page.getByLabel('Character set').selectOption('Course')
  assert.equal(await spacing.inputValue(), '16')
  await view('practice/words')
  await page.getByLabel('Character set').selectOption('Letters')
  await button('Start practice').click()
  const answer = (await draft()).questions[0]
  await page.getByLabel('Your answer').fill(answer.toLowerCase())
  await page.keyboard.press('Enter')
  await heading('Correct')
  await button('Pause').click()
  page.once('dialog', (d) => d.accept())
  await button('Discard').click()
  await heading('Dashboard')
  await endlessChecks()
  await view('reference')
  await page.getByLabel('Input format').selectOption('morse')
  await page.getByLabel('Message').fill('... --- ...')
  await page.getByText('SOS', { exact: true }).waitFor()
  for (const width of [320, 390, 800, 1366]) {
    await page.setViewportSize({ width, height: 820 })
    const brand = page.locator('img[src="/mark.svg"]:visible')
    await brand.evaluate((image) => image.decode())
    await brand.click()
    await heading('Dashboard')
    for (const route of [
      'dashboard',
      'lessons',
      'lessons/2',
      'practice',
      'practice/listen',
      'practice/words',
      'practice/endless',
      'practice/benchmark',
      'reference',
      'progress',
      'settings'
    ]) {
      await view(route)
      await page.waitForFunction((r) => location.hash === '#' + r, route)
      await page.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      )
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
        route + ' overflows at ' + width
      )
    }
  }
  // Answering time survives a pause and a reload. The pause itself doesn't count.
  const timed = await browser.newPage()
  timed.on('pageerror', (e) => errors.push(e.message))
  await timed.clock.install()
  const press = (name) => timed.getByRole('button', { name, exact: true }).click()
  const seconds = () => timed.evaluate(() => JSON.parse(localStorage.getItem('school.draft.v1')).seconds)
  await timed.goto(url + '/#practice/listen')
  await press('Start practice')
  await timed.getByRole('button', { name: 'Replay', exact: true }).waitFor()
  await timed.clock.fastForward(20000)
  await press('Pause')
  await timed.clock.fastForward(300000)
  await press('Resume')
  await timed.clock.fastForward(20000)
  await press('Pause')
  await press('Save and exit')
  await timed.clock.fastForward(300000)
  await timed.reload()
  await press('Resume')
  await timed.clock.fastForward(20000)
  await press('Skip')
  await timed.getByRole('heading', { name: 'Skipped' }).waitFor()
  const answering = await seconds()
  assert.ok(answering >= 60 && answering < 90, answering + ' seconds counted')
  await press('Pause')
  await timed.clock.fastForward(60000)
  await press('Resume')
  await timed.clock.fastForward(60000)
  await press('Next')
  await press('Skip')
  await timed.getByRole('heading', { name: 'Skipped' }).waitFor()
  assert.ok((await seconds()) < answering + 30, 'feedback and pauses counted as answering time')
  await timed.close()
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true
  })
  phone.on('pageerror', (e) => errors.push(e.message))
  // Browsers without vibration and with read-only audio sessions still play audio.
  await phone.addInitScript(() => {
    Object.defineProperty(navigator, 'audioSession', { value: Object.freeze({ type: 'auto' }) })
    Object.defineProperty(navigator, 'vibrate', { value: undefined })
  })
  await phone.goto(url + '/#settings')
  await phone.getByRole('button', { name: 'Test sound' }).tap()
  await phone.locator('button[aria-pressed="true"]').waitFor()
  assert.equal(await phone.getByLabel('Morse vibration on this device').count(), 0)
  await phone.goto(url + '/#practice/send')
  await phone.getByLabel('Character set').selectOption('Custom')
  await phone.getByPlaceholder('e.g. KMURS').fill('E')
  await phone.getByRole('button', { name: 'Start practice' }).tap()
  await phone.getByRole('button', { name: 'Straight key' }).tap()
  await phone.getByRole('button', { name: 'Check answer' }).tap()
  await phone.getByRole('heading', { name: 'Correct' }).waitFor()
  await phone.close()
  assert.deepEqual(errors, [])
  await offlineChecks(browser)
  console.log('Browser checks passed')
} catch (error) {
  console.error(await page.locator('body').innerText(), errors)
  throw error
} finally {
  await browser.close()
  server.close()
  store.close()
}
