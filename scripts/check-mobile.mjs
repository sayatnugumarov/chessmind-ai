// Regression check for phones: tap targets are large enough, picking a move brings the board back
// into view, a sideways phone shows the whole board, and no page scrolls sideways.
//
// Run with the backend (Stockfish) on :8000 and Vite on :5173:
//   CHROME_PATH="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" node scripts/check-mobile.mjs
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const url = process.env.FRONTEND_URL ?? 'http://localhost:5173/'
const executablePath = process.env.CHROME_PATH
if (!executablePath) throw new Error('Set CHROME_PATH to your Chrome or Edge executable.')

const browser = await chromium.launch({ executablePath, headless: true })
try {
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' })
  const page = await context.newPage()
  await page.goto(url)
  const button = name => page.getByRole('button', { name, exact: true })

  const smallTargets = () => page.evaluate(() => [...document.querySelectorAll('.app button:not(.square):not(.evaluation-step), .app select, .app summary')]
    .map(element => ({ name: element.textContent.trim().slice(0, 30), box: element.getBoundingClientRect() }))
    .filter(({ box }) => box.width > 0 && box.height < 43.5)
    .map(({ name, box }) => `${name} ${Math.round(box.height)}px`))
  const noSideScroll = async where => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, `${where}: page scrolls sideways`)
  const boardShare = () => page.locator('#review-board .review-board').evaluate(board => {
    const box = board.getBoundingClientRect()
    return Math.max(0, Math.min(box.bottom, innerHeight) - Math.max(box.top, 0)) / box.height
  })

  await button('Вставить пример').tap()
  await button('Загрузить PGN').tap()
  await button('Анализировать партию').tap()
  await page.locator('.history-card').getByRole('button', { name: 'g4' }).first().tap()
  const lines = page.locator('.line-preview')
  await lines.waitFor()
  assert.deepEqual(await smallTargets(), [], 'review: tap targets smaller than 44px')
  await noSideScroll('review')
  assert.equal(await page.getByText('На доске используйте').isVisible(), false)

  // A variation move far below the board: tapping it must bring the board into view.
  const reply = lines.getByRole('button', { name: 'Qh4#', exact: true })
  await reply.evaluate(element => element.scrollIntoView({ block: 'start' }))
  assert.ok(await boardShare() < 0.5, 'expected the board to start off screen')
  await reply.tap()
  await page.waitForTimeout(200)
  assert.ok(await boardShare() > 0.99, 'tapping a variation move did not show the board')

  // So must picking another move from the history list.
  const history = page.locator('.history-card').getByRole('button', { name: 'f3' }).first()
  await history.evaluate(element => element.scrollIntoView({ block: 'start' }))
  assert.ok(await boardShare() < 0.5)
  await history.tap()
  await page.waitForTimeout(200)
  assert.ok(await boardShare() > 0.99, 'picking a move from the history did not show the board')

  for (const [width, height] of [[812, 375], [667, 375], [915, 412]]) {
    await page.setViewportSize({ width, height })
    await page.locator('#review-board .review-board-frame').evaluate(frame => frame.scrollIntoView({ block: 'start' }))
    await page.waitForTimeout(150)
    assert.ok(await boardShare() > 0.99, `${width}x${height}: board does not fit the screen`)
    await noSideScroll(`${width}x${height}`)
  }

  await page.setViewportSize({ width: 360, height: 640 })
  await noSideScroll('360x640')
  await button('Свободная доска').tap()
  await noSideScroll('free board')
  assert.deepEqual(await smallTargets(), [], 'free board: tap targets smaller than 44px')
  console.log('PASS: phone layout — tap targets, board shown on move pick, sideways phone, no sideways scroll')
} finally {
  await browser.close()
}
