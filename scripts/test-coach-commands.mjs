import assert from 'node:assert/strict'
import { Chess } from 'chess.js'
import { coachAction } from '../src/coachCommands.ts'
import { demoGame } from '../src/demo.ts'

const ask = (question, ply = 0, review = null, language = 'ru') => coachAction(question, demoGame, ply, review, language)
assert.deepEqual(ask('ход два чёрных'), { kind: 'navigate', ply: 4 })
assert.equal(ask('назад').kind, 'answer')
assert.deepEqual(ask('следующая ошибка', 1, { critical_moments: [3, 1] }), { kind: 'navigate', ply: 3 })
assert.deepEqual(ask('Лучший ход?'), { kind: 'best' })
assert.equal(ask('Кто защищает e2?').text.includes('d1'), true)
assert.equal(ask('Кто защищает e4?', 1).text.includes('После выбранного хода'), true)
assert.match(ask('Где я потерял ферзя?').text, /нет/)
const simple = new Chess('4k3/8/8/8/8/8/q7/R3K3 w - - 0 18')
const move = simple.move('Rxa2')
const capture = { ...demoGame, moves: [{ ply: 1, san: move.san, uci: move.lan, fen_before: move.before }] }
assert.deepEqual(coachAction('Где взяли чёрного ферзя?', capture, 1, null), { kind: 'navigate', ply: 1 })
for (const phrase of ['что если Nf3?', 'а что было бы, если я сыграл конем на эф три?', 'что если g1f3?']) {
  const action = ask(phrase, 1)
  assert.equal(action.kind, 'variation', phrase)
  assert.equal(action.san, 'Nf3')
}
const alternative = ask('что если d5?', 2)
const board = new Chess()
board.loadPgn(alternative.pgn)
assert.deepEqual(board.history(), ['d5'])
assert.equal(board.history({verbose: true})[0].before, demoGame.moves[1].fen_before)
assert.match(ask('Что если Qh4?', 1).text, /легальный ход/)
for (const [language, numbered, next, mistake, best, explain, defend, attack, variation, invalid] of [
  ['en', 'move two black', 'next move', 'next mistake', 'best move', 'explain the move',
    'who defends e2?', 'who attacks e4?', 'what if I play knight to eff three?', 'what if Qh4?'],
  ['kk', 'қаралардың екі жүрісі', 'келесі жүріс', 'келесі қате', 'үздік жүріс', 'жүрісті түсіндір',
    'e2 шаршысын кім қорғайды?', 'e4 шаршысына кім шабуылдайды?', 'атпен эф үш жүрсем не болады?', 'Qh4 жүрсем не болады?']
]) {
  assert.deepEqual(ask(numbered, 0, null, language), { kind: 'navigate', ply: 4 })
  assert.deepEqual(ask(next, 1, null, language), { kind: 'navigate', ply: 2 })
  assert.deepEqual(ask(mistake, 1, { critical_moments: [3] }, language), { kind: 'navigate', ply: 3 })
  assert.deepEqual(ask(best, 1, null, language), { kind: 'best' })
  assert.deepEqual(ask(explain, 1, null, language), { kind: 'explain' })
  assert.match(ask(defend, 0, null, language).text, /d1/)
  assert.match(ask(attack, 1, null, language).text, language === 'en' ? /After the selected move/ : /Таңдалған жүрістен кейін/)
  assert.equal(ask(variation, 1, null, language).san, 'Nf3')
  assert.match(ask(invalid, 1, null, language).text, language === 'en' ? /legal move/ : /Ережеге сай/)
}
assert.deepEqual(ask('2-жүріс қаралар', 0, null, 'kk'), { kind: 'navigate', ply: 4 })
assert.deepEqual(ask('объясни ход', 1, null, 'en'), { kind: 'explain' })
assert.deepEqual(coachAction('Where was the black queen captured?', capture, 1, null, 'en'), { kind: 'navigate', ply: 1 })
const castling = { ...demoGame, start_fen: '4k3/8/8/8/8/8/8/4K2R w K - 0 1', moves: [] }
assert.equal(coachAction('what if O-O?', castling, 0, null, 'en').san, 'O-O')
assert.deepEqual(demoGame.moves.map(m => m.san), ['f3','e5','g4','Qh4#'])
console.log('PASS: Russian, Kazakh and English review commands, square facts, queen capture and legal variations')
