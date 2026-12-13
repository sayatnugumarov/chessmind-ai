import './review-layout.css'
import { downloadReview } from './reviewReport'
import { MoveHistory } from './MoveHistory'
import { EvaluationTimeline } from './EvaluationTimeline'
import { VoiceCoach } from './VoiceCoach'
import { ImportGame } from './ImportGame'
import { PositionCheck } from './PositionCheck'
import { ReviewBoard, type ReviewVariation } from './ReviewBoard'
import { Narration } from './Narration'
import { demoGame, demoNotes } from './demo'
import { useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { LoaderCircle, Sparkles } from 'lucide-react'
import { api, ApiError, classifications, formatEvaluation, type Game, type Review, type Explanation } from './api'


export default function GameReview({ visible, pgn, onPgnChange, onPractice }: {
  visible: boolean
  pgn: string
  onPgnChange: (pgn: string) => void
  onPractice: (fen: string) => void
}) {
  const [game, setGame] = useState<Game | null>(null)
  const [review, setReview] = useState<Review | null>(null)
  const [explanation, setExplanation] = useState<Explanation | null>(null)
  const [hypothetical, setHypothetical] = useState<ReviewVariation | null>(null)
  const [ply, setPly] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [busy, setBusy] = useState<'upload' | 'analyze' | 'explain' | null>(null)
  const [error, setError] = useState('')
  const [uploadedPgn, setUploadedPgn] = useState('')
  const [expired, setExpired] = useState(false)
  const [healthCheck, setHealthCheck] = useState(0)
  const [health, setHealth] = useState('Проверяем соединение…')
  const generation = useRef(0)
  const activeRequest = useRef<AbortController | null>(null)
  useEffect(() => () => {
    generation.current++
    activeRequest.current?.abort()
  }, [])

  function startRequest() {
    activeRequest.current?.abort()
    const controller = new AbortController()
    activeRequest.current = controller
    return { id: ++generation.current, signal: controller.signal }
  }

  function cancelRequest() {
    generation.current++
    activeRequest.current?.abort()
    activeRequest.current = null
    setBusy(null)
  }
  useEffect(() => {
    let active = true
    setHealth('Проверяем соединение…')
    api.health()
      .then(status => {
        if (active) setHealth(status.engine ? 'Stockfish готов' : 'Сервер доступен · движок не настроен')
      })
      .catch(() => { if (active) setHealth('Бэкенд недоступен · запустите сервер') })
    return () => { active = false }
  }, [healthCheck])

  function fail(e: unknown, checkSession = false) {
    setError(e instanceof Error ? e.message : 'Не удалось выполнить запрос.')
    if (checkSession && e instanceof ApiError && e.status === 404) setExpired(true)
  }

  async function upload(source: string, restorePly = 0) {
    const submitted = source.trim()
    if (!submitted) { setError('Вставьте PGN партии.'); return }
    const { id, signal } = startRequest()
    setBusy('upload'); setError('')
    try {
      const result = await api.upload(submitted, signal)
      if (id !== generation.current) return
      new Chess(result.start_fen)
      result.moves.forEach(move => new Chess(move.fen_after))
      setUploadedPgn(submitted)
      setExpired(false)
      setHypothetical(null)
      setGame(result)
      setReview(null)
      setExplanation(null)
      setPly(Math.min(restorePly, result.moves.length))
    } catch (e) { if (id === generation.current) fail(e) }
    finally { if (id === generation.current) { activeRequest.current = null; setBusy(null) } }
  }
  async function analyze() {
    if (!game || expired) return
    const { id, signal } = startRequest()
    setBusy('analyze'); setError('')
    try { const result = await api.analyze(game.game_id, signal); if (id === generation.current) setReview(result) }
    catch (e) { if (id === generation.current) fail(e, true) }
    finally { if (id === generation.current) { activeRequest.current = null; setBusy(null) } }
  }
  async function explain() {
    if (!game || !ply || expired) return
    const { id, signal } = startRequest()
    setBusy('explain'); setError(''); setExplanation(null)
    try { const result = await api.explain(game.game_id, ply, signal); if (id === generation.current) setExplanation(result) }
    catch (e) { if (id === generation.current) fail(e, true) }
    finally { if (id === generation.current) { activeRequest.current = null; setBusy(null) } }
  }
  function select(next: number) {
    if (!game || next < 0 || next > game.moves.length) return
    // Selection cancels a stale explanation, but keeps a game-wide analysis running.
    if (next === ply) return
    if (busy === 'explain') cancelRequest()
    setHypothetical(null); setPly(next); setExplanation(null); setError('')
  }
  const demo = game === demoGame
  const current = game?.moves.find(m => m.ply === ply)
  const move = review?.moves.find(m => m.ply === ply)
  return <div className="review-layout">
    <ImportGame pgn={pgn} onPgnChange={onPgnChange} onUpload={() => upload(pgn)} busy={busy} health={health} onCheckHealth={() => setHealthCheck(check => check + 1)}
      onDemo={() => {
        setExpired(false); setHypothetical(null); setGame(demoGame); setReview(null); setExplanation(null); setPly(3); setError('')
      }}/>
    {busy && <button type="button" className="secondary" onClick={cancelRequest}>Перестать ждать</button>}
    {error && !expired && <p className="review-error" role="alert">{error}</p>}
    {expired && <div className="review-error">
      <p role="alert">{error || 'Сервер потерял сессию партии. Загрузите её повторно, чтобы продолжить анализ.'}</p>
      <button className="secondary" disabled={!!busy || !uploadedPgn} onClick={() => upload(uploadedPgn, ply)}>
        Восстановить партию
      </button>
    </div>}
    <div className="workspace review-workspace"><div className="review-position"><ReviewBoard game={game} move={current} reviewed={move} initialEvaluation={review?.moves[0]?.eval_before} ply={ply} explanation={explanation} hypothetical={hypothetical} disabled={busy === 'upload'} flipped={flipped} onFlip={() => setFlipped(!flipped)} onSelect={select} onPractice={onPractice}/>

    </div><aside className="right-panel"><section className="analysis-card"><div className="card-top"><span><Sparkles size={21}/></span><small>РАЗБОР ПАРТИИ</small></div><h2>Найдите важный момент.</h2><p className="description">Stockfish оценит ходы, а тренер объяснит выбранный ход.</p>{!demo && <button className="analyze review-analyze" disabled={!game?.moves.length || !!busy || expired} onClick={analyze}>{busy==='analyze' && <LoaderCircle className="spin" size={18}/>} {busy==='analyze'?'Анализируем партию…':'Анализировать партию'}</button>}
      {busy==='analyze'&&<p className="hint" role="status">Обычно 5–10 секунд; длинная партия потребует больше времени.</p>}
      {review&&<div className="critical"><strong>Критические моменты</strong><div>{review.critical_moments.length?review.critical_moments.map(p=>{const m=game?.moves.find(m=>m.ply===p);return <button key={p} disabled={busy==='upload'} className="secondary" onClick={()=>select(p)}>{m?`${m.move_number}${m.color==='white'?'.':'…'} ${m.san}`:`Полуход ${p}`}</button>}):<p>Ошибок и грубых ошибок не найдено.</p>}</div></div>}
      {game && review && <button type="button" className="secondary start-position" onClick={() => downloadReview(game, review, explanation)}>Скачать разбор</button>}
      {move&&<div className="move-facts"><span className={`classification ${move.classification}`}>{classifications[move.classification]}</span><h3>{move.san} <span>→ {formatEvaluation(move.eval_after)}</span></h3><p>Оценка со стороны белых · потеря: {(move.cp_loss/100).toFixed(2)} пешки</p><p>Лучший ход: <strong>{move.best_move_san ?? '—'}</strong></p></div>}
      {!demo && <button className="secondary explain-button" disabled={!game || ply===0 || !!busy || expired} onClick={explain}>{busy==='explain'?<><LoaderCircle className="spin" size={16}/>Готовим объяснение…</>:'Объяснить выбранный ход'}</button>}
      {ply===0&&<p className="hint">Выберите ход, чтобы получить объяснение.</p>}
      {demo && ply > 0 && <div className="result"><div className="result-label">ДЕМОНСТРАЦИОННЫЙ РАЗБОР</div><p>{demoNotes[ply]}</p>{visible && <Narration key={ply} text={demoNotes[ply]}/>}</div>}
      {explanation&&<div className="result" aria-live="polite"><div className="result-label">{explanation.llm_used?'ОБЪЯСНЕНИЕ ИИ':'ОБЪЯСНЕНИЕ ПО ДАННЫМ ДВИЖКА'}</div><p className="coach-text">{explanation.explanation}</p>{visible && <Narration key={explanation.ply} text={explanation.explanation}/>}{!explanation.llm_used&&<p className="fallback-note">ИИ недоступен. Показано шаблонное объяснение.{explanation.error && ` Причина: ${explanation.error}`}</p>}{explanation.facts.best_lines[0]&&<p><strong>Лучший вариант:</strong> {explanation.facts.best_lines[0].moves_san.join(' → ')}</p>}<p><strong>Продолжение после хода:</strong> {explanation.facts.reply_line?.moves_san.join(' → ') || 'Партия завершена'}</p></div>}
    </section>
      {game && review && <EvaluationTimeline game={game} review={review} ply={ply} disabled={busy === 'upload'} onSelect={select}/>}
    {visible && game && <VoiceCoach key={`voice-${game.game_id}-${ply}`} game={game} ply={ply} review={review} explanation={explanation} onSelect={select} onVariation={variation => { setHypothetical({ ...variation }); document.getElementById('review-board')?.scrollIntoView({ block: 'nearest' }) }} disabled={!!busy || expired}/>}
    {current && <PositionCheck key={`check-${game?.game_id}-${ply}`} move={current}/>}
    <MoveHistory key={game?.game_id ?? 'no-game'} game={game} review={review} ply={ply} disabled={busy === 'upload'} onSelect={select}/></aside></div>
  </div>
}


