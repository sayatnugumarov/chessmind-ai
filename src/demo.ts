import { Chess } from 'chess.js'
import type { Game } from './api'

export const demoPgn = '[White "Student"]\n[Black "Friend"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1'
const board = new Chess()
const start = board.fen()
board.loadPgn(demoPgn)
export const demoGame: Game = {
  game_id: 'local-demo',
  headers: board.getHeaders(),
  start_fen: start,
  moves: board.history({ verbose: true }).map((move, index) => ({
    ply: index + 1, move_number: Math.floor(index / 2) + 1,
    color: move.color === 'w' ? 'white' : 'black',
    san: move.san, uci: move.from + move.to, fen_before: move.before, fen_after: move.after
  }))
}
const russian = [
  '',
  'Пешка ушла с f2 и открыла диагональ к белому королю на e1.',
  'Чёрные заняли центр пешкой и открыли ферзю путь с d8 на h4.',
  'После g4 белые уже не могут перекрыть диагональ ходом g3. Чёрные играют ферзём на h4 и ставят мат.',
  'Ферзь с h4 даёт шах по диагонали h4–g3–f2–e1. У короля нет свободного поля, а белые не могут взять ферзя или закрыться.'
]

const kazakh = [
  '',
  'Пешке f2 шаршысынан кетіп, e1-дегі ақ патшаға баратын диагональды ашты.',
  'Қаралар пешкемен ортаны иеленіп, уәзірге d8-ден h4-ке жол ашты.',
  'g4 жүрісінен кейін ақтар диагональды g3 жүрісімен жаба алмайды. Қара уәзір h4 шаршысына барып, мат қояды.',
  'Уәзір h4-тен h4–g3–f2–e1 диагоналімен шах береді. Патшаның барар бос шаршысы жоқ. Ақтар уәзірді ала алмайды және шахтың жолын жаба алмайды.'
]

const english = [
  '',
  'Moving the f-pawn opened the diagonal to the white king on e1.',
  'Black took a stake in the center and opened the queen’s path from d8 to h4.',
  'After g4, White cannot block the diagonal with g3. Black plays Qh4# to deliver checkmate.',
  'The queen on h4 checks along h4–g3–f2–e1. The king has no escape square, and White cannot capture the queen or block the check.'
]

export const demoNotes = { ru: russian, kk: kazakh, en: english }
