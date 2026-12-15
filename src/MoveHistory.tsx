import { useEffect, useRef, useState } from 'react'
import { classificationLabel, type Game, type Review } from './api'
import { useLanguage } from './locale'
import './move-history.css'

type Filter = 'all' | 'critical' | 'white' | 'black'

const filters = ['all', 'critical', 'white', 'black'] as const

export function MoveHistory({ game, review, ply, disabled, onSelect }: {
  game: Game | null
  review: Review | null
  ply: number
  disabled: boolean
  onSelect: (ply: number) => void
}) {
  const { t, language } = useLanguage()
  const labels = { all: t('Все ходы', 'Барлық жүріс', "All moves"), critical: t('Критические', 'Шешуші', "Critical"), white: t('Белые', 'Ақтар', "White"), black: t('Чёрные', 'Қаралар', "Black") }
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

  return <section className="history-card" aria-label={t("История партии", "Партия тарихы", "Game history")}>
    <div className="section-title"><h3>{t("История партии", "Партия тарихы", "Game history")}</h3>
      {game && <span role="status">{t(`${moves.length} из ${game.moves.length} ходов`, `${game.moves.length} жүрістің ${moves.length}-і`, `${moves.length} of ${game.moves.length} moves`)}</span>}
    </div>
    {game && <>
      <div className="move-filters" role="group" aria-label={t("Фильтр ходов", "Жүрістерді сүзу", "Move filter")}>
        {filters.filter(filter => filter !== 'critical' || review).map(filter =>
          <button type="button" className="secondary" key={filter}
            onClick={() => setFilter(filter)} aria-pressed={currentFilter === filter}>
            {labels[filter]}
          </button>
        )}
      </div>
      <button type="button" className="secondary start-position" aria-pressed={ply === 0}
        onClick={() => onSelect(0)} disabled={disabled}>{t("Начальная позиция", "Бастапқы позиция", "Starting position")}</button>
    </>}
    {moves.length > 0 ? <div className="review-moves" ref={list}>
      {moves.map(move => {
        const classification = analyzed.get(move.ply)
        return <button type="button" className={`review-move ${ply === move.ply ? 'active' : ''}`}
          key={move.ply} ref={ply === move.ply ? entry : null} aria-pressed={ply === move.ply}
          disabled={disabled} onClick={() => onSelect(move.ply)}>
          <span>{move.move_number}{move.color === 'white' ? '.' : '…'} {move.san}</span>
          {classification && <span className={`classification ${classification}`}>{classificationLabel(classification, language)}</span>}
        </button>
      })}
    </div> : <p className="history-empty">{game ? t("В этой категории нет ходов.", "Бұл санатта жүріс жоқ.", "No moves in this category.") : t("Загрузите PGN, чтобы увидеть ходы.", "Жүрістерді көру үшін PGN жүктеңіз.", "Load a PGN to see the moves.")}</p>}
  </section>
}
