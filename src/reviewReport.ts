import { classificationLabel, formatEvaluation, type Explanation, type Game, type Review } from './api'
import { translate, type UiLanguage } from './locale'

export function reviewReport(game: Game, review: Review, explanation: Explanation | null, language: UiLanguage = 'ru') {
  const t = translate(language)
  const white = t('Белые', 'Ақтар', "White")
  const black = t('Чёрные', 'Қаралар', "Black")
  const moves = new Map(game.moves.map(move => [move.ply, move]))
  const analyzed = new Map(review.moves.map(move => [move.ply, move]))
  const header = [
    t("ChessMind AI — разбор партии", "ChessMind AI — партияны талдау", "ChessMind AI — game review"),
    `${white}: ${game.headers.White || white}`,
    `${black}: ${game.headers.Black || black}`,
    `${t('Результат', 'Нәтиже', "Result")}: ${game.headers.Result || '*'}`,
    '',
    t("Критические моменты по оценке Stockfish", "Stockfish бағалаған шешуші сәттер", "Critical moments according to Stockfish"),
    t("Оценка указана со стороны белых.", "Баға ақтардың тұрғысынан берілген.", "Scores are from White’s point of view.")
  ]
  for (const ply of review.critical_moments) {
    const move = moves.get(ply)
    const score = analyzed.get(ply)
    if (!move || !score) continue
    const number = `${move.move_number}${move.color === 'white' ? '.' : '…'}`
    header.push(`${number} ${move.san} — ${classificationLabel(score.classification, language)}, ${formatEvaluation(score.eval_before, language)} → ${formatEvaluation(score.eval_after, language)}`)
    if (score.best_move_san) header.push(`${t('Лучший ход', 'Үздік жүріс', "Best move")}: ${score.best_move_san}`)
  }
  if (!review.critical_moments.length) header.push(t("Критических моментов не найдено.", "Шешуші сәттер табылмады.", "No critical moments found."))
  if (explanation?.game_id === game.game_id) {
    const source = explanation.llm_used ? t("ИИ на данных Stockfish", "Stockfish деректеріне негізделген ЖИ", "AI grounded in Stockfish data") : t("Шаблон на данных Stockfish", "Stockfish деректеріне негізделген үлгі", "Template based on Stockfish data")
    header.push('', t(`Пояснение к ходу ${explanation.facts.played_san} (${source})`, `${explanation.facts.played_san} жүрісінің түсіндірмесі (${source})`, `Explanation for ${explanation.facts.played_san} (${source})`), explanation.explanation)
  }
  return header.join('\n') + '\n'
}

export function downloadReview(game: Game, review: Review, explanation: Explanation | null, language: UiLanguage) {
  const file = new Blob([reviewReport(game, review, explanation, language)], { type: 'text/plain;charset=utf-8' })
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = 'chessmind-review.txt'
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
