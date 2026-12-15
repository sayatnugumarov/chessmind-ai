import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Chess, type Square } from 'chess.js'
import { ArrowDownUp, ChevronLeft, ChevronRight } from 'lucide-react'
import { formatEvaluation, type Evaluation, type EngineFacts, type Game, type GameMove, type ReviewedMove } from './api'
import { EvaluationBar } from './EvaluationBar'
import { useLanguage } from './locale'
import './review-board.css'

const glyphs: Record<string, string> = { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
export type ReviewVariation = { fen: string; moves: string[]; evaluation?: Evaluation }
type BoardVariation = ReviewVariation & { id: string; label: string }
type Preview = { lineId: string; index: number; fen: string; uci: string; san: string; evaluation?: Evaluation }

// In the one-column (phone) layout the moves are listed far below the board, so picking one has to
// bring the board back into view. Does nothing when the whole board is already visible.
function revealBoard() {
  if (!window.matchMedia('(max-width: 950px)').matches) return
  const frame = document.querySelector('#review-board .review-board-frame')
  if (!frame) return
  const { top, bottom } = frame.getBoundingClientRect()
  if (top >= 0 && bottom <= window.innerHeight) return
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  frame.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' })
}

function replay(line: ReviewVariation, lineId: string): Preview[] {
  const board = new Chess(line.fen)
  const steps: Preview[] = []
  for (const san of line.moves) {
    try {
      const move = board.move(san)
      steps.push({ lineId, index: steps.length, fen: board.fen(), uci: move.from + move.to, san: move.san, evaluation: line.evaluation })
    } catch { break }
  }
  return steps
}

type BoardArrow = { kind: 'best' | 'reply' | 'variation'; uci: string; description: string }
const arrowPreference = 'chessmind.board-arrows'

function squareCenter(square: string, flipped: boolean) {
  const x = square.charCodeAt(0) - 'a'.charCodeAt(0)
  const y = 8 - Number(square[1])
  return { x: (flipped ? 7 - x : x) + 0.5, y: (flipped ? 7 - y : y) + 0.5 }
}

function ArrowOverlay({ arrow, flipped }: { arrow: BoardArrow; flipped: boolean }) {
  const head = useId()
  const from = arrow.uci.slice(0, 2)
  const to = arrow.uci.slice(2, 4)
  const start = squareCenter(from, flipped)
  const end = squareCenter(to, flipped)
  return <svg className={`board-arrow board-arrow--${arrow.kind}`} viewBox="0 0 8 8" aria-hidden="true"
    data-kind={arrow.kind} data-from={from} data-to={to}>
    <defs>
      <marker id={head} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="0.66" markerHeight="0.66" markerUnits="userSpaceOnUse" orient="auto">
        <path d="M 0 0 L 10 5 L 0 10 L 2 5 Z" fill="currentColor"/>
      </marker>
    </defs>
    <line x1={start.x} y1={start.y} x2={end.x} y2={end.y} stroke="currentColor" strokeWidth="0.14"
      strokeLinecap="round" markerEnd={`url(#${head})`}/>
  </svg>
}

interface Props {
  hypothetical: ReviewVariation | null
  variationSlot: HTMLDivElement | null
  game: Game | null
  move?: GameMove
  reviewed?: ReviewedMove
  initialEvaluation?: Evaluation
  ply: number
  facts: EngineFacts | null
  disabled: boolean
  flipped: boolean
  onPractice: (fen: string) => void
  onFlip: () => void
  onSelect: (ply: number) => void
}

export function ReviewBoard({ game, move, reviewed, initialEvaluation, ply, facts, hypothetical, variationSlot, disabled, flipped, onFlip, onSelect, onPractice }: Props) {
  const { language, t } = useLanguage()
  const names = {
    k: t('король', 'патша', "king"), q: t('ферзь', 'уәзір', "queen"), r: t('ладья', 'тура', "rook"),
    b: t('слон', 'піл', "bishop"), n: t('конь', 'ат', "knight"), p: t('пешка', 'пешке', "pawn")
  }
  const [showArrows, setShowArrows] = useState(() => {
    try { return localStorage.getItem(arrowPreference) !== 'off' } catch { return true }
  })
  const [before, setBefore] = useState(false)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [context, setContext] = useState({ move, facts, hypothetical })
  if (context.move !== move || context.facts !== facts || context.hypothetical !== hypothetical) {
    setContext({ move, facts, hypothetical })
    if (context.move !== move) setBefore(false)
    setPreview(hypothetical && context.hypothetical !== hypothetical ? replay(hypothetical, 'hypothetical')[0] ?? null : null)
  }
  // A move picked from the history, the chart or the critical moments, or a voice "what if" line.
  const shown = useRef({ ply, hypothetical })
  useEffect(() => {
    const last = shown.current
    if (last.ply === ply && last.hypothetical === hypothetical) return
    shown.current = { ply, hypothetical }
    if (last.ply !== ply || hypothetical) revealBoard()
  }, [ply, hypothetical])
  const lines: BoardVariation[] = []
  if (facts && move) {
    facts.best_lines.forEach((line, index) => lines.push({
      id: `best-${index}`, fen: move.fen_before, moves: line.moves_san, evaluation: line.eval,
      label: `${t('Вариант', 'Нұсқа', "Variation")} ${index + 1} · ${formatEvaluation(line.eval, language)}`
    }))
    if (facts.reply_line) lines.push({
      id: 'reply', fen: move.fen_after, moves: facts.reply_line.moves_san, evaluation: facts.reply_line.eval,
      label: t('Ответ на сыгранный ход', 'Жасалған жүріске жауап', "Reply to the played move")
    })
  }
  if (hypothetical) lines.push({ ...hypothetical, id: 'hypothetical', label: t('Альтернативный ход', 'Баламалы жүріс', "Alternative move") })
  const board = new Chess(preview?.fen ?? (before ? move?.fen_before : move?.fen_after) ?? game?.start_fen)
  const files = flipped ? 'hgfedcba' : 'abcdefgh'
  const ranks = flipped ? '12345678' : '87654321'
  const uci = preview?.uci ?? (before ? '' : move?.uci)
  const moveLabel = move && `${move.move_number}${move.color === 'white' ? '.' : '…'} ${move.san}`
  const previewLine = preview && lines.find(line => line.id === preview.lineId)
  const label = preview && previewLine ? `${previewLine.label} · ${preview.san}` : move
    ? before ? t(`До хода ${moveLabel}`, `${moveLabel} жүрісіне дейін`, `Before ${moveLabel}`)
      : t(`После хода ${moveLabel}`, `${moveLabel} жүрісінен кейін`, `After ${moveLabel}`)
    : t('Начальная позиция', 'Бастапқы позиция', "Starting position")

  const positionEvaluation = move
    ? (before ? reviewed?.eval_before ?? facts?.eval_before : reviewed?.eval_after ?? facts?.eval_after)
    : initialEvaluation
  // While previewing a line: a finished position (mate, draw) is scored from the board itself, otherwise
  // the line's engine score is shown. Without a score (e.g. a hypothetical move still being analysed) the
  // bar stays empty rather than showing the previous position's score, which would be misleading.
  const finished: Evaluation | undefined = board.isCheckmate()
    ? { cp: board.turn() === 'w' ? -10000 : 10000, mate: 0 }
    : board.isDraw() ? { cp: 0, mate: null } : undefined
  const displayedEvaluation = preview ? finished ?? preview.evaluation : positionEvaluation

  function visibleArrow(): BoardArrow | null {
    if (!showArrows) return null
    if (preview) {
      return { kind: 'variation', uci: preview.uci, description: t(`Синяя стрелка: ход в варианте ${preview.san}`, `Көк жебе: нұсқадағы ${preview.san} жүрісі`, `Blue arrow: variation move ${preview.san}`) }
    }
    if (before) {
      const best = reviewed?.best_move_uci
      return best
        ? { kind: 'best', uci: best, description: t(`Зелёная стрелка: лучший ход ${reviewed.best_move_san ?? best}`, `Жасыл жебе: үздік жүріс ${reviewed.best_move_san ?? best}`, `Green arrow: best move ${reviewed.best_move_san ?? best}`) }
        : null
    }

    const replySan = facts?.reply_line?.moves_san[0]
    if (!move || !replySan) return null
    try {
      const reply = new Chess(move.fen_after).move(replySan)
      return { kind: 'reply', uci: reply.from + reply.to, description: t(`Красная стрелка: ответ ${reply.san}`, `Қызыл жебе: жауап ${reply.san}`, `Red arrow: reply ${reply.san}`) }
    } catch {
      return null
    }
  }
  const arrow = visibleArrow()

  function side(value: boolean) {
    setBefore(value)
    setPreview(null)
  }

  return <section id="review-board" className="board-panel" aria-label={t('Просмотр позиции', 'Позицияны қарау', 'Board position')}>
    <div className="player"><b aria-hidden="true">♚</b><div>
      {game ? `${game.headers.White || t('Белые', 'Ақтар', 'White')} — ${game.headers.Black || t('Чёрные', 'Қаралар', 'Black')}`
        : t('Ваша партия', 'Сіздің партияңыз', 'Your game')}
      <small role="status">{label}</small>
    </div></div>
    {(move || preview) && <div className="board-switch" aria-label={t('Позиция хода', 'Жүріс позициясы', 'Move position')}>
      {move && <button aria-pressed={before && !preview} onClick={() => side(true)}>{t('До хода', 'Жүріске дейін', 'Before move')}</button>}
      <button aria-pressed={!before && !preview} onClick={() => side(false)}>{move ? t('После хода', 'Жүрістен кейін', 'After move') : t('Начальная позиция', 'Бастапқы позиция', 'Starting position')}</button>
    </div>}
    <div className="review-board-frame">
      <div className="board review-board" role="group" aria-label={label} tabIndex={game ? 0 : -1}
        onKeyDown={e => {
          if (!game || disabled || e.altKey || e.metaKey || e.ctrlKey) return
          const target: Record<string, number> = { ArrowLeft: ply - 1, ArrowRight: ply + 1, Home: 0, End: game.moves.length }
          if (e.key in target) { e.preventDefault(); onSelect(target[e.key]) }
        }}>
        {[...ranks].flatMap((rank, ri) => [...files].map((file, fi) => {
          const square = (file + rank) as Square
          const piece = board.get(square)
          const light = (file.charCodeAt(0) - 97 + Number(rank)) % 2 === 0
          const last = uci?.slice(0, 2) === square || uci?.slice(2, 4) === square
          const occupant = piece ? (piece.color === 'w' ? t('белые, ', 'ақтар, ', "white, ") : t('чёрные, ', 'қаралар, ', "black, ")) + names[piece.type] : t("пусто", "бос", "empty")
          return <div key={square} className={`square ${light ? 'light' : 'dark'} ${last ? 'last' : ''}`} role="img" aria-label={square + ', ' + occupant}>
            {fi === 0 && <span className="rank">{rank}</span>}{ri === 7 && <span className="file">{file}</span>}
            {piece && <span className={`piece ${piece.color === 'w' ? 'white' : 'black'}`}>{glyphs[piece.type]}</span>}
          </div>
        }))}
        {arrow && <ArrowOverlay arrow={arrow} flipped={flipped}/>}
      </div>
      <EvaluationBar value={displayedEvaluation} flipped={flipped}/>
    </div>
    <p className="board-arrow-description" role="status">{arrow?.description}</p>
    <div className="tools">
      <button disabled={disabled || !game || ply === 0} onClick={() => onSelect(ply - 1)}><ChevronLeft size={17}/>{t("Назад", "Артқа", "Back")}</button>
      <button onClick={onFlip}><ArrowDownUp size={16}/>{t("Перевернуть", "Тақтаны аудару", "Flip board")}</button>
      {game && <label className="arrow-toggle">
        <input type="checkbox" checked={showArrows} onChange={event => {
          const enabled = event.target.checked
          setShowArrows(enabled)
          try { localStorage.setItem(arrowPreference, enabled ? 'on' : 'off') } catch { /* arrows still work in this tab */ }
        }}/>{t('Стрелки', 'Жебелер', "Arrows")}
      </label>}
      <button disabled={disabled || !game || ply === game.moves.length} onClick={() => onSelect(ply + 1)}>{t("Вперёд", "Алға", "Next")}<ChevronRight size={17}/></button>
    </div>
    {game && <button className="secondary start-position" onClick={() => onPractice(board.fen())}>{t("Разыграть эту позицию", "Осы позицияны ойнау", "Play this position")}</button>}
    {game && <p className="hint">{t("На доске используйте ← и → для перехода между ходами.", "Жүрістер арасында ауысу үшін тақтада ← және → пернелерін басыңыз.", "Use ← and → on the board to navigate between moves.")}</p>}
    {variationSlot && lines.some(line => line.moves.length) && createPortal(
      <section className="history-card line-preview" aria-label={t("Варианты", "Нұсқалар", "Variations")}>
        <h3>{t("Варианты", "Нұсқалар", "Variations")}</h3>
      {lines.map(line => {
        const steps = replay(line, line.id)
        if (!steps.length) return null
        return <div key={line.id}><strong>{line.label}</strong>
          <div>{steps.map(step => <button type="button" className="secondary" key={step.index}
            onClick={() => { setPreview(step); revealBoard() }} aria-pressed={preview?.lineId === step.lineId && preview.index === step.index}>
            {step.san}
          </button>)}</div>
        </div>
      })}
      </section>, variationSlot)}
  </section>
}
