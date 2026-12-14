import type { Evaluation } from './api'

export function whiteEvaluationShare(value: Evaluation): number {
  if (value.mate !== null) {
    // A terminal mate has no signed move count. The centipawn sign gives the winner.
    const winner = value.mate === 0 ? value.cp : value.mate
    return 50 + 50 * Math.sign(winner)
  }
  return 50 + 50 * Math.tanh(value.cp / 400)
}
