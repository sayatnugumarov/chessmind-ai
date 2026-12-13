import { formatEvaluation, type Evaluation } from './api'
import { whiteEvaluationShare } from './evaluation'

export function describePositionEvaluation(value: Evaluation): string {
  if (value.mate === 0) return value.cp > 0 ? 'Мат. Победа белых' : 'Мат. Победа чёрных'
  return formatEvaluation(value)
}

export function EvaluationBar({ value, flipped }: { value?: Evaluation; flipped: boolean }) {
  if (!value) return <div className="position-evaluation position-evaluation--empty" aria-hidden="true"/>
  const share = whiteEvaluationShare(value)
  const description = describePositionEvaluation(value)

  return <div className="position-evaluation" data-flipped={flipped} role="meter" title={description}
    aria-label="Оценка позиции" aria-valuemin={0} aria-valuemax={100}
    aria-valuenow={Math.round(share * 10) / 10} aria-valuetext={description}>
    <div className="position-evaluation-white" style={{ blockSize: share + '%' }} aria-hidden="true"/>
  </div>
}
