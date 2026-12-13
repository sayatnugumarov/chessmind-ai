import { classifications, formatEvaluation, type Explanation, type Game, type Review } from './api'

export function reviewReport(game: Game, review: Review, explanation: Explanation | null) {
  const moves = new Map(game.moves.map(move => [move.ply, move]))
  const analyzed = new Map(review.moves.map(move => [move.ply, move]))
  const header = [
    'ChessMind AI — разбор партии',
    `Белые: ${game.headers.White || 'Белые'}`,
    `Чёрные: ${game.headers.Black || 'Чёрные'}`,
    `Результат: ${game.headers.Result || '*'}`,
    '',
    'Критические моменты по оценке Stockfish',
    'Оценка указана со стороны белых.'
  ]
  for (const ply of review.critical_moments) {
    const move = moves.get(ply)
    const score = analyzed.get(ply)
    if (!move || !score) continue
    const number = `${move.move_number}${move.color === 'white' ? '.' : '…'}`
    header.push(`${number} ${move.san} — ${classifications[score.classification]}, ${formatEvaluation(score.eval_before)} → ${formatEvaluation(score.eval_after)}`)
    if (score.best_move_san) header.push(`Лучший ход: ${score.best_move_san}`)
  }
  if (!review.critical_moments.length) header.push('Критических моментов не найдено.')
  if (explanation?.game_id === game.game_id) {
    const source = explanation.llm_used ? 'ИИ на данных Stockfish' : 'Шаблон на данных Stockfish'
    header.push('', `Пояснение к ходу ${explanation.facts.played_san} (${source})`, explanation.explanation)
  }
  return header.join('\n') + '\n'
}

export function downloadReview(game: Game, review: Review, explanation: Explanation | null) {
  const file = new Blob([reviewReport(game, review, explanation)], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = 'chessmind-review.txt'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
