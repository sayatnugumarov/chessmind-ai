// Regression check: the review board must never be cut off, on any screen.
// Bug it guards against: on laptops with 125-150% display scaling (e.g. 1536x730 CSS px) the board
// shrank to fit the height while pieces kept a width-based size, so the h-file and rank 1 were hidden.
//
// Run with Vite on :5173 (no backend needed, it uses the offline demo):
//   CHROME_PATH="C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" node scripts/check-board-fit.mjs
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const url = process.env.FRONTEND_URL ?? 'http://localhost:5173/'
const executablePath = process.env.CHROME_PATH
if (!executablePath) throw new Error('Set CHROME_PATH to your Chrome or Edge executable.')

const sizes = [
  [1280, 600], [1280, 720], [1366, 768], [1440, 900], [1536, 730], [1536, 864],
  [1903, 912], [2560, 1300], [1024, 768], [768, 1024], [375, 812], [360, 640],
]

const browser = await chromium.launch({ executablePath, headless: true })
try {
  const page = await browser.newPage()
  await page.goto(url)
  await page.getByRole('button', { name: 'Открыть демо без сервера' }).click()
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height })
    await page.waitForTimeout(150)
    const m = await page.locator('.review-layout .board').evaluate(board => {
      const box = board.getBoundingClientRect()
      const square = board.querySelector('.square').getBoundingClientRect()
      const piece = board.querySelector('.piece').getBoundingClientRect()
      return {
        hiddenX: board.scrollWidth - board.clientWidth,
        hiddenY: board.scrollHeight - board.clientHeight,
        left: box.left, right: box.right, viewport: innerWidth,
        square: square.width, piece: piece.height,
      }
    })
    const at = `${width}x${height}`
    assert.equal(m.hiddenX, 0, `${at}: ${m.hiddenX}px of the board hidden on the right`)
    assert.equal(m.hiddenY, 0, `${at}: ${m.hiddenY}px of the board hidden at the bottom`)
    assert.ok(m.left >= 0 && m.right <= m.viewport + 0.5, `${at}: board sticks out of the screen`)
    assert.ok(m.piece <= m.square, `${at}: piece (${m.piece}px) larger than its square (${m.square}px)`)
  }
  console.log(`PASS: review board fully visible at ${sizes.length} screen sizes`)
} finally {
  await browser.close()
}
