import { useEffect, useRef, useState } from 'react'
import { classifications, type Game, type Review } from './api'
import './move-history.css'

type Filter = 'all' | 'critical' | 'white' | 'black'

const filters: { label: string; value: Filter }[] = [
  { label: 'Все ходы', value: 'all' },
  { label: 'Критические', value: 'critical' },
  { label: 'Белые', value: 'white' },
  { label: 'Чёрные', value: 'black' }
]

export function MoveHistory({ game, review, ply, disabled, onSelect }: {
  game: Game | null
  review: Review | null
  ply: number
  disabled: boolean
  onSelect: (ply: number) => void
}) {
  const [filter, setFilter] = useState<Filter>('all')
  const entry = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const analyzed = new Map(review?.moves.map(move => [move.ply, move.classification]))
  const critical = new Set(review?.critical_moments)
  const currentFilter = filter === 'critical' && !review ? 'all' : filter
  const moves = game?.moves.filter(move => (
    currentFilter === 'all' || move.color === currentFilter ||
    (currentFilter === 'critical' && critical.has(move.ply))
  )) ?? []
  useEffect(() => {
    if (!list.current || !entry.current) return
    const view = list.current.getBoundingClientRect()
    const item = entry.current.getBoundingClientRect()
    if (item.top < view.top || item.bottom > view.bottom) {
      list.current.scrollTop += item.top - view.top - (view.height - item.height) / 2
    }
  }, [ply, currentFilter])

  return <section className="history-card" aria-label="История партии">
    <div className="section-title"><h3>История партии</h3>
      {game && <span role="status">{moves.length} из {game.moves.length} ходов</span>}
    </div>
    {game && <>
      <div className="move-filters" role="group" aria-label="Фильтр ходов">
        {filters.filter(filter => filter.value !== 'critical' || review).map(filter =>
          <button type="button" className="secondary" key={filter.value}
            onClick={() => setFilter(filter.value)} aria-pressed={currentFilter === filter.value}>
            {filter.label}
          </button>
        )}
      </div>
      <button type="button" className="secondary start-position" aria-pressed={ply === 0}
        onClick={() => onSelect(0)} disabled={disabled}>Начальная позиция</button>
    </>}
    {moves.length > 0 ? <div className="review-moves" ref={list}>
      {moves.map(move => {
        const classification = analyzed.get(move.ply)
        return <button type="button" className={`review-move ${ply === move.ply ? 'active' : ''}`}
          key={move.ply} ref={ply === move.ply ? entry : null} aria-pressed={ply === move.ply}
          disabled={disabled} onClick={() => onSelect(move.ply)}>
          <span>{move.move_number}{move.color === 'white' ? '.' : '…'} {move.san}</span>
          {classification && <span className={`classification ${classification}`}>{classifications[classification]}</span>}
        </button>
      })}
    </div> : <p className="history-empty">{game ? 'В этой категории нет ходов.' : 'Загрузите PGN, чтобы увидеть ходы.'}</p>}
  </section>
}
