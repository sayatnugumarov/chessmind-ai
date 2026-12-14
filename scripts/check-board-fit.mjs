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

// Kasparov - Topalov, Wijk aan Zee 1999: 44 moves / 88 half-moves (same game as backend/scripts/bench_engine.py).
const LONG_GAME = `1. e4 d6 2. d4 Nf6 3. Nc3 g6 4. Be3 Bg7 5. Qd2 c6 6. f3 b5 7. Nge2 Nbd7 8. Bh6
Bxh6 9. Qxh6 Bb7 10. a3 e5 11. O-O-O Qe7 12. Kb1 a6 13. Nc1 O-O-O 14. Nb3 exd4
15. Rxd4 c5 16. Rd1 Nb6 17. g3 Kb8 18. Na5 Ba8 19. Bh3 d5 20. Qf4+ Ka7 21. Rhe1
d4 22. Nd5 Nbxd5 23. exd5 Qd6 24. Rxd4 cxd4 25. Re7+ Kb6 26. Qxd4+ Kxa5 27. b4+
Ka4 28. Qc3 Qxd5 29. Ra7 Bb7 30. Rxb7 Qc4 31. Qxf6 Kxa3 32. Qxa6+ Kxb4 33. c3+
Kxc3 34. Qa1+ Kd2 35. Qb2+ Kd1 36. Bf1 Rd2 37. Rd7 Rxd7 38. Bxc4 bxc4 39. Qxh8
Rd3 40. Qa8 c3 41. Qa4+ Ke1 42. f4 f5 43. Kc1 Rd2 44. Qa7 1-0`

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

  // Long games: the evaluation chart once made the whole page ~4400px wide (88 half-moves).
  // Needs the backend (analysis); skipped with a note if it is not running.
  const health = await page.evaluate(() => fetch('/api/health').then(r => r.ok ? r.json() : null).catch(() => null))
  if (!health?.engine) {
    console.log('SKIP: long-game check needs the backend with Stockfish on :8000')
  } else {
    await page.setViewportSize({ width: 1536, height: 730 })
    await page.goto(url)
    await page.locator('#pgn').fill(LONG_GAME)
    await page.getByRole('button', { name: 'Загрузить PGN' }).click()
    await page.getByRole('button', { name: 'Анализировать партию' }).click()
    await page.locator('.evaluation-step').nth(80).waitFor({ timeout: 60000 })
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(150)
      const m = await page.evaluate(() => {
        const track = document.querySelector('.evaluation-track')
        const board = document.querySelector('.review-layout .board').getBoundingClientRect()
        return {
          pageWidth: document.documentElement.scrollWidth, viewport: innerWidth,
          chartOverflow: track.scrollWidth - track.clientWidth,
          boardLeft: board.left, boardRight: board.right,
        }
      })
      const at = `${width}x${height}`
      assert.ok(m.pageWidth <= m.viewport, `${at}: long game makes the page ${m.pageWidth}px wide (screen ${m.viewport}px)`)
      assert.ok(m.boardLeft >= 0 && m.boardRight <= m.viewport + 0.5, `${at}: board pushed off screen by a long game`)
      // Laptops and desktops show the whole game; smaller screens may scroll inside the chart card.
      if (width >= 1280) assert.equal(m.chartOverflow, 0, `${at}: evaluation chart does not show the whole game`)
    }
    console.log(`PASS: 88 half-move game fits at ${sizes.length} screen sizes (no sideways page scroll, whole chart visible at 1280px and wider)`)
  }
} finally {
  await browser.close()
}
