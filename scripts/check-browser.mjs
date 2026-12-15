import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const url = process.env.FRONTEND_URL ?? 'http://localhost:5173/'
const executablePath = process.env.CHROME_PATH
if (!executablePath) throw new Error('Set CHROME_PATH to your Chrome or Edge executable.')

const browser = await chromium.launch({ executablePath, headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    window.testSpeechCalls = []
    window.testSpeechOptions = []
    window.testRecognitionLocales = []
    window.testRecognitionAborts = 0
    window.holdTestRecognition = false
    const synth = Object.assign(new EventTarget(), {
      voices: [],
      getVoices() { return this.voices },
      speak(utterance) {
        window.testSpeechCalls.push('speak')
        window.testSpeechOptions.push({ voice: utterance.voice?.voiceURI, rate: utterance.rate, text: utterance.text })
      },
      cancel: () => window.testSpeechCalls.push('cancel')
    })
    Object.defineProperty(window, 'speechSynthesis', { value: synth })
    Object.defineProperty(window, 'SpeechSynthesisUtterance', {
      value: class { constructor(text) { this.text = text } }
    })
    Object.defineProperty(window, 'SpeechRecognition', {
      value: class {
        start() {
          window.testRecognitionLocales.push(this.lang)
          if (window.holdTestRecognition) return
          const transcript = { 'ru-RU': 'ход 2 чёрных', 'kk-KZ': '2-жүріс қаралар', 'en-US': 'explain the move' }[this.lang]
          setTimeout(() => {
            this.onresult?.({ results: [[{ transcript }]] })
            this.onend?.()
          }, 0)
        }
        abort() { window.testRecognitionAborts++; this.onend?.() }
      }
    })
  })
  await page.goto(url)
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: 'Перейти к содержимому' })
  assert.equal(await skip.evaluate(link => document.activeElement === link), true)
  await page.keyboard.press('Enter')
  await page.waitForFunction(() => document.activeElement?.id === 'practice-heading')
  const button = name => page.getByRole('button', { name, exact: true })
  const review = page.locator('.review-layout')
  const board = review.locator('.board')
  const boardSquare = name => board.getByRole('img', { name, exact: true })
  const moves = review.locator('.review-move')
  const question = page.getByLabel('Команда или вопрос')

  await button('Открыть демо без сервера').click()
  assert.equal(await board.locator('.square').count(), 64)
  assert.equal(await moves.count(), 4)
  await page.getByText('Настройки озвучки', { exact: true }).click()
  const voiceSelect = page.getByLabel('Голос')
  assert.equal(await voiceSelect.locator('option').count(), 1)
  const loadVoices = () => page.evaluate(() => {
    speechSynthesis.voices = [
      { name: 'Default Russian', lang: 'ru-RU', voiceURI: 'default' },
      { name: 'Google Russian', lang: 'ru-RU', voiceURI: 'google' },
      { name: 'Russian Natural', lang: 'ru-RU', voiceURI: 'natural' },
      { name: 'English Online', lang: 'en-US', voiceURI: 'english' }
    ]
    speechSynthesis.dispatchEvent(new Event('voiceschanged'))
  })
  await loadVoices()
  await voiceSelect.getByRole('option', { name: 'Russian Natural' }).waitFor({ state: 'attached' })
  assert.equal(await voiceSelect.locator('option').count(), 4)
  await button('Озвучить объяснение').click()
  assert.deepEqual(await page.evaluate(() => {
    const { voice, rate } = window.testSpeechOptions[0]
    return { voice, rate }
  }), { voice: 'natural', rate: 0.95 })
  await moves.last().click()
  assert.deepEqual(await page.evaluate(() => window.testSpeechCalls), ['speak', 'speak', 'cancel'])
  const demoSentences = await page.evaluate(() => window.testSpeechOptions.map(item => item.text))
  assert.equal(demoSentences.length, 2)
  assert.match(demoSentences[0], /гэ четыре/)
  await button('Озвучить объяснение').click()
  await button('Остановить').click()
  assert.equal(await page.evaluate(() => window.testSpeechCalls.at(-1)), 'cancel')
  await page.getByText('Настройки озвучки', { exact: true }).click()
  await voiceSelect.selectOption('google')
  const speed = page.getByRole('slider', { name: 'Скорость' })
  await speed.press('ArrowRight')
  await speed.press('ArrowRight')
  assert.equal(await speed.inputValue(), '1.05')

  await boardSquare('h4, чёрные, ферзь').waitFor()

  await button('Загрузить другую партию').click()
  await page.locator('input[type="file"]').setInputFiles({
    name: 'sample.pgn',
    mimeType: 'application/x-chess-pgn',
    buffer: Buffer.from('1. f3 e5 2. g4 Qh4# 0-1')
  })
  await page.getByText('Выбран файл: sample.pgn').waitFor()
  const upload = page.waitForResponse(response => response.url().endsWith('/api/games') && response.status() === 201)
  await button('Загрузить PGN').click()
  await upload
  await button('Загрузить другую партию').waitFor()
  assert.equal(await page.locator('.import-game').count(), 0)
  const analysis = page.waitForResponse(response => response.url().endsWith('/analyze') && response.ok())
  await button('Анализировать партию').click()
  const analyzed = await (await analysis).json()
  const timeline = page.getByRole('region', { name: 'Оценка партии' })
  await timeline.waitFor()
  assert.equal(await timeline.getByRole('button').count(), 5)
  const graphBox = await timeline.boundingBox()
  const boardBox = await board.boundingBox()
  assert.ok(graphBox.x >= boardBox.x + boardBox.width, 'The chart belongs in the right analysis column')
  assert.ok(graphBox.height < 90, 'Game evaluation should fit in a compact strip')
  await page.setViewportSize({ width: 1280, height: 620 })
  const desktopLayout = await review.evaluate(node => {
    const position = node.querySelector('.review-position')
    const board = position.querySelector('.board')
    const right = node.querySelector('.right-panel')
    right.style.minHeight = '1600px'
    const anchor = scrollY + position.getBoundingClientRect().top - 16
    scrollTo(0, anchor + 180)
    const paneTop = position.getBoundingClientRect().top
    const boardBox = board.getBoundingClientRect()
    const model = getComputedStyle(position).position
    right.style.removeProperty('min-height')
    scrollTo(0, 0)
    return { paneTop, boardHeight: boardBox.height, boardBottom: boardBox.bottom, model }
  })
  assert.equal(desktopLayout.model, 'sticky')
  assert.ok(Math.abs(desktopLayout.paneTop - 16) <= 1)
  assert.ok(desktopLayout.boardHeight <= 620 - 176)
  assert.ok(desktopLayout.boardBottom <= 620)
  await page.setViewportSize({ width: 1400, height: 900 })
  const history = review.getByRole('region', { name: 'История партии' })
  await history.getByRole('button', { name: 'Критические', exact: true }).click()
  assert.ok(await history.locator('.review-move').count() < 4)
  await history.getByRole('button', { name: /g4/ }).waitFor()
  await history.getByRole('button', { name: 'Все ходы', exact: true }).click()
  assert.equal(await history.locator('.review-move').count(), 4)
  await timeline.getByRole('button', { name: /^2\. g4,/ }).click()
  assert.match(await timeline.locator('output').innerText(), /2\. g4/)
  await boardSquare('g4, белые, пешка').waitFor()
  await button('До хода').click()
  await boardSquare('g2, белые, пешка').waitFor()
  const best = analyzed.moves.find(move => move.ply === 3)
  const green = board.locator('svg[data-kind="best"]')
  await green.waitFor()
  const meter = review.getByRole('meter', { name: 'Оценка позиции' })
  await meter.waitFor()
  const edgeGaps = () => meter.evaluate(node => {
    const rail = node.getBoundingClientRect()
    const white = node.firstElementChild.getBoundingClientRect()
    return { top: white.top - rail.top, bottom: rail.bottom - white.bottom, share: white.height / (rail.height - 2) }
  })
  const normal = await edgeGaps()
  assert.ok(normal.bottom <= 2 && normal.top > 2)
  const whiteShare = await meter.getAttribute('aria-valuenow')
  assert.ok(Math.abs(normal.share * 100 - Number(whiteShare)) <= 0.2)
  await button('Перевернуть').click()
  const flipped = await edgeGaps()
  assert.ok(flipped.top <= 2 && flipped.bottom > 2)
  assert.equal(await meter.getAttribute('aria-valuenow'), whiteShare)
  await button('Перевернуть').click()
  assert.equal(await green.getAttribute('data-from'), best.best_move_uci.slice(0, 2))
  assert.equal(await green.getAttribute('data-to'), best.best_move_uci.slice(2, 4))
  await review.getByText('Зелёная стрелка: лучший ход ' + best.best_move_san, { exact: true }).waitFor()
  await page.getByRole('checkbox', { name: 'Стрелки' }).uncheck()
  assert.equal(await green.count(), 0)
  await page.getByRole('checkbox', { name: 'Стрелки' }).check()
  await green.waitFor()
  await board.press('ArrowRight')
  await boardSquare('h4, чёрные, ферзь').waitFor()
  await board.press('ArrowLeft')
  await boardSquare('g4, белые, пешка').waitFor()
  await page.getByText('Проверить свою оценку позиции', { exact: true }).click()
  await page.getByLabel('Моё утверждение').selectOption('empty')
  await button('Проверить').click()
  await page.getByText('Да. Поле g4 свободно.').waitFor()
  await page.getByText('Проверить свою оценку позиции', { exact: true }).click()
  // Variations load as soon as a move is selected (POST /api/lines, no AI), before "Объяснить".
  await page.locator('.line-preview > div').filter({ hasText: 'Ответ на сыгранный ход' })
    .getByRole('button', { name: 'Qh4#', exact: true }).waitFor()
  assert.equal(await review.locator('.coach-text').count(), 0)
  await page.locator('.line-preview > div').filter({ hasText: 'Ответ на сыгранный ход' })
    .getByRole('button', { name: 'Qh4#', exact: true }).click()
  await board.locator('svg[data-kind="variation"]').waitFor()
  await page.setViewportSize({ width: 1366, height: 768 })
  await page.evaluate(() => scrollTo(0, 0))
  await button('Объяснить выбранный ход').click()
  await review.locator('.coach-text').waitFor()
  // The explanation carries the same lines, so the open variation preview must stay open.
  assert.equal(await board.locator('svg[data-kind="variation"]').count(), 1)
  await button('После хода').click()
  const reply = page.locator('.line-preview > div').filter({ hasText: 'Ответ на сыгранный ход' })
  await reply.waitFor()
  const aboveFold = await review.evaluate(node => {
    const selectors = ['#review-board .board', '.coach-text', '.right-panel .line-preview']
    return {
      scroll: scrollY,
      board: selectors.map(selector => {
        const area = node.querySelector(selector).getBoundingClientRect()
        return { top: area.top, bottom: area.bottom, inside: area.top >= 0 && area.bottom <= innerHeight }
      })
    }
  })
  assert.equal(aboveFold.scroll, 0)
  assert.ok(aboveFold.board.every(area => area.inside), JSON.stringify(aboveFold.board))
  assert.ok(aboveFold.board[1].bottom <= aboveFold.board[2].top)
  const red = board.locator('svg[data-kind="reply"]')
  await red.waitFor()
  assert.equal(await meter.getAttribute('aria-valuenow'), '0')
  assert.equal(await meter.locator('.position-evaluation-score').innerText(), 'M1')
  assert.equal(await red.getAttribute('data-from'), 'd8')
  assert.equal(await red.getAttribute('data-to'), 'h4')
  assert.equal(await red.locator('line').getAttribute('x1'), '3.5')
  assert.equal(await red.locator('line').getAttribute('y1'), '0.5')
  await review.getByText('Красная стрелка: ответ Qh4#', { exact: true }).waitFor()
  await button('Перевернуть').click()
  assert.equal(await red.locator('line').getAttribute('x1'), '4.5')
  assert.equal(await red.locator('line').getAttribute('y1'), '7.5')
  await button('Перевернуть').click()
  await reply.getByRole('button', { name: 'Qh4#', exact: true }).click()
  const blue = board.locator('svg[data-kind="variation"]')
  await blue.waitFor()
  // Previewing a line shows its score; Qh4# itself is checkmate, so the bar shows the result.
  assert.equal(await meter.count(), 1)
  assert.equal(await meter.locator('.position-evaluation-score').innerText(), '0-1')
  assert.equal(await meter.getAttribute('aria-valuetext'), 'Мат. Победа чёрных')
  assert.equal(await blue.getAttribute('data-from'), 'd8')
  assert.equal(await blue.getAttribute('data-to'), 'h4')
  await button('После хода').click()
  await red.waitFor()
  await page.setViewportSize({ width: 375, height: 812 })
  const smallArrow = await red.boundingBox()
  assert.ok(smallArrow && smallArrow.width > 240 && smallArrow.width < 375)
  const phone = await review.evaluate(node => {
    const rect = selector => node.querySelector(selector).getBoundingClientRect()
    const board = rect('#review-board .board')
    const meter = rect('.position-evaluation')
    const coach = rect('.coach-text')
    const variations = rect('.right-panel .line-preview')
    const graph = rect('.evaluation-timeline')
    return board.bottom <= meter.top && meter.width > meter.height
      && meter.bottom <= coach.top && coach.bottom <= variations.top && variations.bottom <= graph.top
  })
  assert.ok(phone, 'Phone order should be board, evaluation bar, explanation and variations')
  assert.equal(await red.evaluate(svg => getComputedStyle(svg).pointerEvents), 'none')
  await page.setViewportSize({ width: 1400, height: 900 })
  const report = page.waitForEvent('download')
  await button('Скачать разбор').click()
  const downloaded = await report
  assert.equal(downloaded.suggestedFilename(), 'chessmind-review.txt')
  const reportText = await readFile(await downloaded.path(), 'utf8')
  assert.match(reportText, /2\. g4/)
  assert.match(reportText, /Stockfish/)

  assert.equal(await review.locator('.voice-coach').count(), 1)
  assert.equal(await question.isVisible(), false)
  await page.getByText('Спросить о ходе голосом или текстом', { exact: true }).click()
  await question.fill('Что если Nc3?')
  await button('Выполнить').click()
  await page.locator('.voice-coach .result').getByText(/Вариант Nc3.+Оценка для белых/s).waitFor()
  const coachScore = (await page.locator('.voice-coach .result').innerText()).match(/Оценка для белых: ([+−-]?\d+\.\d+)/)[1]
  await button('Показать вариант на доске').click()
  await boardSquare('c3, белые, конь').waitFor()
  // The bar shows the same engine score as the coach's answer for the hypothetical move.
  assert.equal(Number((await meter.getAttribute('aria-valuetext')).replace('−', '-')), Number(coachScore.replace('−', '-')))
  assert.equal(await moves.count(), 4)
  await button('После хода').click()
  await boardSquare('g4, белые, пешка').waitFor()
  await button('Диктовать').click()
  await page.waitForFunction(() => document.querySelector('#coach-question').value === 'ход 2 чёрных')
  await button('Выполнить').click()
  await boardSquare('h4, чёрные, ферзь').waitFor()

  await page.route('**/api/explain', route => route.fulfill({
    status: 404, json: { detail: 'Unknown game' }
  }), { times: 1 })
  await button('Объяснить выбранный ход').click()
  await button('Восстановить партию').click()
  await button('Анализировать партию').waitFor()
  await boardSquare('h4, чёрные, ферзь').waitFor()
  assert.equal(await moves.count(), 4)
  await button('Объяснить выбранный ход').click()
  await review.locator('.coach-text').waitFor()

  const explainPath = '**/api/explain'
  let release
  const hold = new Promise(resolve => { release = resolve })
  await page.route(explainPath, async route => {
    await hold
    await route.abort().catch(() => {})
  }, { times: 1 })
  const requesting = page.waitForRequest(request => request.url().endsWith('/api/explain'))
  await button('Объяснить выбранный ход').click()
  await requesting
  await button('Перестать ждать').click()
  release()
  await boardSquare('h4, чёрные, ферзь').waitFor()
  assert.equal(await moves.count(), 4)

  const reviewFen = await board.getByRole('img', { name: 'h4, чёрные, ферзь' }).count()
  assert.equal(reviewFen, 1)
  await button('Разыграть эту позицию').click()
  assert.match(await page.locator('.workspace:visible .player').first().innerText(), /Мат/)
  await button('Новая партия').click()
  const practice = page.locator('.workspace:visible')
  await practice.getByRole('button', { name: /^e2 / }).click()
  await practice.getByRole('button', { name: 'e4', exact: true }).click()
  assert.match(await practice.locator('.move-list').innerText(), /e4/)
  await button('Перенести партию в разбор PGN').click()
  assert.match(await page.getByLabel('Текст партии (PGN)').inputValue(), /1\. e4/)
  await button('Свободная доска').click()
  await page.getByText('Загрузить позицию по FEN', { exact: true }).click()
  const customFen = '7k/P7/8/8/8/8/8/7K w - - 0 1'
  await page.getByLabel('Запись позиции').fill(customFen)
  await button('Загрузить позицию').click()
  await practice.getByRole('button', { name: /^a7 / }).click()
  await practice.getByRole('button', { name: 'a8', exact: true }).click()
  await button('Конь').click()
  assert.match(await practice.locator('.move-list').innerText(), /a8=N/)
  await button('Отменить').click()
  assert.equal(await page.getByLabel('Текущая позиция FEN').inputValue(), customFen)
  await page.setViewportSize({ width: 375, height: 812 })
  await button('Разбор PGN').click()
  assert.equal(await review.locator('.review-position').evaluate(node => getComputedStyle(node).position), 'static')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Horizontal overflow on mobile')
  await page.getByRole('checkbox', { name: 'Стрелки' }).uncheck()
  await page.reload()
  await button('Открыть демо без сервера').click()
  assert.equal(await page.getByRole('checkbox', { name: 'Стрелки' }).isChecked(), false)
  await page.getByText('Настройки озвучки', { exact: true }).click()
  await loadVoices()
  await voiceSelect.getByRole('option', { name: 'Google Russian' }).waitFor({ state: 'attached' })
  assert.equal(await voiceSelect.inputValue(), 'google')
  assert.equal(await speed.inputValue(), '1.05')
  await page.getByRole('checkbox', { name: 'Стрелки' }).check()

  await page.getByRole('combobox', { name: 'Язык сайта' }).selectOption('kk')
  await page.getByRole('heading', { name: 'Партияны талдау', level: 1 }).waitFor()
  await board.getByRole('img', { name: 'g4, ақтар, пешке', exact: true }).waitFor()
  await page.getByText(/g4 жүрісінен кейін ақтар/).waitFor()
  assert.equal(await page.locator('html').getAttribute('lang'), 'kk')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Horizontal overflow in Kazakh')
  await page.getByText('Жүріс туралы дауыспен немесе мәтінмен сұрау', { exact: true }).click()
  await button('Дауыспен енгізу').click()
  await page.waitForFunction(() => document.getElementById('coach-question').value === '2-жүріс қаралар')
  assert.equal(await page.evaluate(() => window.testRecognitionLocales.at(-1)), 'kk-KZ')
  await button('Орындау').click()
  await board.getByRole('img', { name: 'h4, қаралар, уәзір', exact: true }).waitFor()

  await page.evaluate(() => { window.holdTestRecognition = true })
  await button('Дауыспен енгізу').click()
  await page.getByRole('combobox', { name: 'Сайт тілі' }).selectOption('en')
  await button('Dictate').waitFor()
  assert.equal(await page.evaluate(() => window.testRecognitionAborts), 1)
  await page.getByRole('combobox', { name: 'Site language' }).selectOption('kk')

  await button('Еркін тақта').click()
  await practice.getByRole('button', { name: 'e2 ақтар пешке', exact: true }).waitFor()
  await button('Позицияны талдау').click()
  await page.getByRole('heading', { name: 'Келесі жүрістің жоспарын табыңыз' }).waitFor()
  await page.reload()
  const languageSelect = page.getByRole('combobox', { name: 'Сайт тілі' })
  assert.equal(await languageSelect.inputValue(), 'kk')
  await page.getByRole('heading', { name: 'Партияны талдау', level: 1 }).waitFor()
  await languageSelect.selectOption('en')
  await page.getByRole('heading', { name: 'Game review', level: 1 }).waitFor()
  await button('Open offline demo').click()
  await page.getByText(/After g4, White cannot block the diagonal/).waitFor()
  await page.reload()
  const englishLanguageSelect = page.getByRole('combobox', { name: 'Site language' })
  assert.equal(await englishLanguageSelect.inputValue(), 'en')
  assert.equal(await page.locator('html').getAttribute('lang'), 'en')

  await button('Paste example').click()
  await button('Load PGN').click()
  await button('Analyze game').click()
  const englishChart = page.getByRole('region', { name: 'Game evaluation' })
  await englishChart.getByRole('button', { name: /^2\. g4,/ }).click()
  const englishVariations = page.getByRole('region', { name: 'Variations' })
  await englishVariations.getByText('Reply to the played move', { exact: true }).locator('..')
    .getByRole('button', { name: 'Qh4#', exact: true }).click()
  await board.getByRole('img', { name: 'h4, black, queen', exact: true }).waitFor()
  assert.equal(await review.getByRole('meter', { name: 'Position evaluation' }).getAttribute('aria-valuetext'), 'Checkmate. Black wins')
  const asked = []
  await page.route('**/api/explain', route => {
    const body = route.request().postDataJSON()
    asked.push(body.language)
    return route.fulfill({ json: {
      game_id: body.game_id, ply: body.ply, llm_used: true, error: null,
      explanation: body.language === 'en' ? 'Stub explanation in English.' : 'Учебное объяснение.',
      facts: { fen_before: '', played_san: 'g4', classification: 'blunder', cp_loss: 900,
        eval_before: { cp: -80, mate: null }, eval_after: { cp: -10000, mate: -1 }, best_lines: [], reply_line: null },
    } })
  })
  await button('Explain selected move').click()
  await review.getByText('Stub explanation in English.').waitFor()
  await page.getByText('Ask about a move by voice or text', { exact: true }).click()
  await button('Dictate').click()
  await page.waitForFunction(() => document.getElementById('coach-question').value === 'explain the move')
  assert.equal(await page.evaluate(() => window.testRecognitionLocales.at(-1)), 'en-US')
  await button('Run').click()
  const voiceAnswer = review.locator('.voice-coach .result[aria-live] > p:first-child')
  assert.equal(await voiceAnswer.innerText(), 'Stub explanation in English.')
  await englishLanguageSelect.selectOption('ru')
  await page.getByRole('heading', { name: 'Разбор партии', level: 1 }).waitFor()
  // The English text is hidden in the Russian interface; "Объяснить" asks for Russian.
  assert.equal(await review.locator('.coach-text').count(), 0)
  assert.equal(await voiceAnswer.count(), 0)
  assert.equal(await page.getByLabel('Команда или вопрос').inputValue(), 'explain the move')
  await page.getByRole('combobox', { name: 'Язык сайта' }).selectOption('en')
  assert.equal(await voiceAnswer.innerText(), 'Stub explanation in English.')
  await englishLanguageSelect.selectOption('ru')
  await button('Объяснить выбранный ход').click()
  await review.getByText('Учебное объяснение.').waitFor()
  await page.getByRole('combobox', { name: 'Язык сайта' }).selectOption('kk')
  assert.equal(await review.locator('.coach-text').getAttribute('lang'), 'ru')
  await page.getByLabel('Пәрмен немесе сұрақ').fill('жүрісті түсіндір')
  await button('Орындау').click()
  assert.equal(await review.locator('.voice-coach .result p[lang="ru"]').innerText(), 'Учебное объяснение.')
  await page.getByRole('combobox', { name: 'Сайт тілі' }).selectOption('ru')
  assert.deepEqual(asked, ['en', 'ru'])
  await page.unroute('**/api/explain')
  await board.getByRole('img', { name: 'h4, чёрные, ферзь', exact: true }).waitFor()
  assert.deepEqual(errors, [])
  console.log('PASS: demo, real Stockfish, timeline, multilingual voice controls, keyboard entry, board arrows, compact review, evaluation bar, hypothetical board preview, session recovery, request cancellation, history filters, report export, FEN, promotions and mobile layout')
} finally {
  await browser.close()
}
