import { useState, type FormEvent } from 'react'
import { Chess, type Square } from 'chess.js'
import type { GameMove } from './api'
import { useLanguage } from './locale'

type Claim = 'attacked' | 'defended' | 'empty'
const squares: Square[] = []
for (const file of 'abcdefgh') {
  for (const rank of '12345678') squares.push((file + rank) as Square)
}

export function PositionCheck({ move }: { move: GameMove }) {
  const { t } = useLanguage()
  const [square, setSquare] = useState(move.uci.slice(2, 4) as Square)
  const [claim, setClaim] = useState<Claim>('attacked')
  const [result, setResult] = useState<{ occupied: boolean } | { attackers: Square[] } | null>(null)
  function check(event: FormEvent) {
    event.preventDefault()
    const board = new Chess(move.fen_before)
    const player = board.turn()
    const enemy = player === 'w' ? 'b' : 'w'
    const piece = board.get(square)
    if (claim === 'empty') {
      setResult({ occupied: Boolean(piece) })
      return
    }
    const attackers = board.attackers(square, claim === 'attacked' ? enemy : player)
    setResult({ attackers })
  }

  const message = result && ('occupied' in result
    ? result.occupied ? t(`Нет. Поле ${square} занято.`, `Жоқ. ${square} шаршысы бос емес.`, `No. ${square} is occupied.`)
      : t(`Да. Поле ${square} свободно.`, `Иә. ${square} шаршысы бос.`, `Yes. ${square} is empty.`)
    : result.attackers.length
      ? t(`Да. Поле ${square} атаковано с ${result.attackers.join(', ')}.`, `Иә. ${square} шаршысына ${result.attackers.join(', ')} шаршыларынан шабуыл жасалып тұр.`, `Yes. ${square} is attacked from ${result.attackers.join(', ')}.`)
      : t(`Нет. Ни одна фигура выбранной стороны не атакует ${square}.`, `Жоқ. Таңдалған жақтың ешбір фигурасы ${square} шаршысына шабуыл жасап тұрған жоқ.`, `No piece on the selected side attacks ${square}.`))

  return <details className="position-check history-card">
    <summary>{t("Проверить свою оценку позиции", "Позиция туралы болжамды тексеру", "Check your reading of the position")}</summary>
    <p>{t(`Вспомните, что вы предполагали перед ходом ${move.san}. Проверьте одно утверждение на доске до хода.`, `${move.san} жүрісіне дейін не ойлағаныңызды еске түсіріңіз. Болжамыңызды тақтада тексеріңіз.`, `Recall what you expected before ${move.san}. Check one claim about the position before the move.`)}</p>
    <form onSubmit={check}>
      <label>{t('Поле', 'Шаршы', "Square")} <select value={square} onChange={event => { setSquare(event.target.value as Square); setResult(null) }}>
        {squares.map(s => <option key={s}>{s}</option>)}
      </select></label>
      <label>{t('Моё утверждение', 'Менің болжамым', "My claim")} <select value={claim} onChange={event => { setClaim(event.target.value as Claim); setResult(null) }}>
        <option value="attacked">{t("Соперник атакует это поле", "Қарсылас осы шаршыға шабуыл жасап тұр", "The opponent attacks this square")}</option>
        <option value="defended">{t("Мои фигуры атакуют это поле", "Менің фигураларым осы шаршыға шабуыл жасап тұр", "My pieces attack this square")}</option>
        <option value="empty">{t("Поле свободно", "Шаршы бос", "The square is empty")}</option>
      </select></label>
      <button className="secondary">{t("Проверить", "Тексеру", "Check")}</button>
    </form>
    <p role="status">{message}</p>
  </details>
}
