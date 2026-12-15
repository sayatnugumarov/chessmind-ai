import type { CSSProperties } from 'react'
import { formatEvaluation, type Evaluation } from './api'
import { whiteEvaluationShare } from './evaluation'

import { useLanguage } from './locale'

export function EvaluationBar({ value, flipped }: { value?: Evaluation; flipped: boolean }) {
  const { language, t } = useLanguage()
  if (!value) return <div className="position-evaluation position-evaluation--empty" aria-hidden="true"/>
  const share = whiteEvaluationShare(value)
  const description = value.mate === 0
    ? value.cp > 0 ? t('Мат. Победа белых', 'Мат. Ақтар жеңді', "Checkmate. White wins") : t('Мат. Победа чёрных', 'Мат. Қаралар жеңді', "Checkmate. Black wins")
    : formatEvaluation(value, language)
  const pawns = Math.round(value.cp / 10) / 10
  // A finished mate shows the game result (as on chess sites) instead of "M0".
  const score = value.mate === null ? `${pawns > 0 ? '+' : ''}${pawns.toFixed(1)}`
    : value.mate === 0 ? (value.cp > 0 ? '1-0' : '0-1') : `M${Math.abs(value.mate)}`

  return <div className="position-evaluation" data-flipped={flipped} role="meter" title={description}
    aria-label={t("Оценка позиции", "Позиция бағасы", "Position evaluation")} aria-valuemin={0} aria-valuemax={100}
    aria-valuenow={Math.round(share * 10) / 10} aria-valuetext={description}>
    <div className="position-evaluation-white" style={{ '--white-share': share + '%' } as CSSProperties} aria-hidden="true"/>
    <span className="position-evaluation-score" aria-hidden="true">{score}</span>
  </div>
}
