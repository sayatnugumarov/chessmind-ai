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
import { LoaderCircle } from 'lucide-react'
import { api, ApiError, apiErrorMessage, classificationLabel, coachLanguage, formatEvaluation, type CoachLanguage, type Game, type Review, type Explanation, type EngineFacts } from './api'
import { useLanguage } from './locale'


export default function GameReview({ visible, pgn, onPgnChange, importOpen, onImportOpenChange, onPractice }: {
  visible: boolean
  pgn: string
  onPgnChange: (pgn: string) => void
  importOpen: boolean
  onImportOpenChange: (open: boolean) => void
  onPractice: (fen: string) => void
}) {
  const { language, t } = useLanguage()
  const [variationSlot, setVariationSlot] = useState<HTMLDivElement | null>(null)
  const [game, setGame] = useState<Game | null>(null)
  const [review, setReview] = useState<Review | null>(null)
  const [explanation, setExplanation] = useState<(Explanation & { language: CoachLanguage }) | null>(null)
  const [lines, setLines] = useState<{ gameId: string; ply: number; facts: EngineFacts } | null>(null)
  const [hypothetical, setHypothetical] = useState<ReviewVariation | null>(null)
  const [ply, setPly] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [busy, setBusy] = useState<'upload' | 'analyze' | 'explain' | null>(null)
  const [error, setError] = useState<{ cause: unknown } | 'empty' | null>(null)
  const errorMessage = error === 'empty' ? t('Вставьте PGN партии.', 'Партияның PGN жазбасын қойыңыз.', "Paste the game PGN.") : error && apiErrorMessage(error.cause, language)
  const [uploadedPgn, setUploadedPgn] = useState('')
  const [expired, setExpired] = useState(false)
  const [healthCheck, setHealthCheck] = useState(0)
  const [health, setHealth] = useState<'loading' | 'ready' | 'noEngine' | 'offline'>('loading')
  const healthMessages = {
    loading: t('Проверяем соединение…', 'Байланыс тексеріліп жатыр…', "Checking connection…"),
    ready: t('Stockfish готов', 'Stockfish дайын', "Stockfish is ready"),
    noEngine: t('Сервер доступен · движок не настроен', 'Сервер қолжетімді · қозғалтқыш бапталмаған', "Server online · engine unconfigured"),
    offline: t('Бэкенд недоступен · запустите сервер', 'Сервер қолжетімсіз · оны іске қосыңыз', "Server offline · start the backend")
  }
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
    setHealth('loading')
    api.health()
      .then(status => {
        if (active) setHealth(status.engine ? 'ready' : 'noEngine')
      })
      .catch(() => { if (active) setHealth('offline') })
    return () => { active = false }
  }, [healthCheck])

  function fail(e: unknown, checkSession = false) {
    setError({ cause: e })
    if (checkSession && e instanceof ApiError && e.status === 404) setExpired(true)
  }

  async function upload(source: string, restorePly = 0) {
    const submitted = source.trim()
    if (!submitted) { setError('empty'); return }
    const { id, signal } = startRequest()
    setBusy('upload'); setError(null)
    try {
      const result = await api.upload(submitted, signal)
      if (id !== generation.current) return
      new Chess(result.start_fen)
      result.moves.forEach(move => new Chess(move.fen_after))
      setUploadedPgn(submitted)
      setExpired(false)
      setHypothetical(null)
      setGame(result)
      onImportOpenChange(false)
      setReview(null)
      setExplanation(null)
      setPly(Math.min(restorePly, result.moves.length))
    } catch (e) { if (id === generation.current) fail(e) }
    finally { if (id === generation.current) { activeRequest.current = null; setBusy(null) } }
  }
  async function analyze() {
    if (!game || expired) return
    const { id, signal } = startRequest()
    setBusy('analyze'); setError(null)
    try { const result = await api.analyze(game.game_id, signal); if (id === generation.current) setReview(result) }
    catch (e) { if (id === generation.current) fail(e, true) }
    finally { if (id === generation.current) { activeRequest.current = null; setBusy(null) } }
  }
  async function explain() {
    if (!game || !ply || expired) return
    const { id, signal } = startRequest()
    setBusy('explain'); setError(null); setExplanation(null)
    const requested = coachLanguage(language)
    try { const result = await api.explain(game.game_id, ply, requested, signal); if (id === generation.current) setExplanation({ ...result, language: requested }) }
    catch (e) { if (id === generation.current) fail(e, true) }
    finally { if (id === generation.current) { activeRequest.current = null; setBusy(null) } }
  }
  function select(next: number) {
    if (!game || next < 0 || next > game.moves.length) return
    // Selection cancels a stale explanation, but keeps a game-wide analysis running.
    if (next === ply) return
    if (busy === 'explain') cancelRequest()
    setHypothetical(null); setPly(next); setExplanation(null); setError(null)
  }
  const demo = game === demoGame

  // Load the engine variations for the selected move as soon as the game is analysed, without
  // the AI (POST /api/lines, cached per ply on the server). "Объяснить" only adds the text.
  // Failures are ignored: the explain flow still works and reports errors itself.
  useEffect(() => {
    if (!game || !review || demo || expired || ply === 0) return
    const controller = new AbortController()
    api.lines(game.game_id, ply, controller.signal)
      .then(facts => setLines({ gameId: game.game_id, ply, facts }))
      .catch(() => {})
    return () => controller.abort()
  }, [game, review, demo, expired, ply])

  const current = game?.moves.find(m => m.ply === ply)
  const move = review?.moves.find(m => m.ply === ply)
  const loadedLines = lines && game && lines.gameId === game.game_id && lines.ply === ply ? lines.facts : null
  // Prefer the already-loaded lines: the explanation carries the same facts (one server cache) but as a
  // new object, and a new object would make the board reset an open variation preview.
  const facts = loadedLines ?? explanation?.facts ?? null
  // After switching the interface language, an explanation written in the other one is hidden;
  // "Explain" fetches the new one, and switching back shows the old one again.
  const written = explanation?.language === coachLanguage(language) ? explanation : null
  const players = game && `${game.headers.White || t("Белые", "Ақтар", "White")} — ${game.headers.Black || t("Чёрные", "Қаралар", "Black")}`

  function openImporter() {
    onImportOpenChange(true)
    requestAnimationFrame(() => document.getElementById('pgn')?.focus())
  }

  function openDemo() {
    setExpired(false)
    setHypothetical(null)
    setGame(demoGame)
    setReview(null)
    setExplanation(null)
    setPly(3)
    setError(null)
    onImportOpenChange(false)
  }

  return <div className="review-layout">
    {game && !importOpen ? <div className="pgn-card loaded-game">
      <strong>{players}</strong>
      <button type="button" className="secondary" disabled={!!busy} onClick={openImporter}>{t("Загрузить другую партию", "Басқа партия жүктеу", "Load another game")}</button>
    </div> : <>
      {game && <button type="button" className="secondary close-import" disabled={!!busy}
        onClick={() => onImportOpenChange(false)}>{t("Свернуть загрузку", "Жүктеу бөлімін жинау", "Hide upload form")}</button>}
      <ImportGame pgn={pgn} onPgnChange={onPgnChange} onUpload={() => upload(pgn)}
        busy={busy} health={healthMessages[health]} onCheckHealth={() => setHealthCheck(check => check + 1)} onDemo={openDemo}/>
    </>}
    {busy && <button type="button" className="secondary" onClick={cancelRequest}>{t("Перестать ждать", "Күтуді тоқтату", "Stop waiting")}</button>}
    {error && !expired && <p className="review-error" role="alert">{errorMessage}</p>}
    {expired && <div className="review-error">
      <p role="alert">{errorMessage || t("Сервер потерял сессию партии. Загрузите её повторно, чтобы продолжить анализ.", "Сервер партияны жадынан жоғалтты. Талдауды жалғастыру үшін партияны қайта жүктеңіз.", "The server lost this game session. Reload the PGN to continue.")}</p>
      <button className="secondary" disabled={!!busy || !uploadedPgn} onClick={() => upload(uploadedPgn, ply)}>
        {t('Восстановить партию', 'Партияны қалпына келтіру', "Restore game")}
      </button>
    </div>}
    <div className="workspace review-workspace">
      <div className="review-position">
        <ReviewBoard game={game} move={current} reviewed={move} initialEvaluation={review?.moves[0]?.eval_before}
          ply={ply} facts={facts} hypothetical={hypothetical} variationSlot={variationSlot} disabled={busy === 'upload'}
          flipped={flipped} onFlip={() => setFlipped(!flipped)} onSelect={select} onPractice={onPractice}/>
      </div>
      <aside className="right-panel">
        <section className="analysis-card review-coach" aria-label={t("Разбор хода", "Жүрісті талдау", "Move review")}>
          <div className="review-verdict">
            <h2>{current ? current.san : t("Разбор партии", "Партияны талдау", "Game review")}</h2>
            {move && <span className={`classification ${move.classification}`}>{classificationLabel(move.classification, language)}</span>}
            {move && <span className="verdict-score">{formatEvaluation(move.eval_after, language)}</span>}
          </div>
          {move && <p className="review-facts">
            {t('Лучший ход', 'Үздік жүріс', "Best move")} <strong>{move.best_move_san ?? '—'}</strong>{' · '}
            {t(`потеря ${(move.cp_loss / 100).toFixed(2)} пешки`, `жоғалту: ${(move.cp_loss / 100).toFixed(2)} пешке`, `lost ${(move.cp_loss / 100).toFixed(2)} pawns`)}
          </p>}
          {!demo && <div className="review-actions">
            <button type="button" className="secondary" disabled={!game?.moves.length || !!busy || expired} onClick={analyze}>
              {busy === 'analyze' && <LoaderCircle className="spin" size={15}/>}
              {busy === 'analyze' ? t("Анализируем партию…", "Партияны талдап жатырмыз…", "Analyzing game…") : t("Анализировать партию", "Партияны талдау", "Analyze game")}
            </button>
            <button type="button" className="secondary" disabled={!game || !ply || !!busy || expired} onClick={explain}>
              {busy === 'explain' && <LoaderCircle className="spin" size={15}/>}
              {busy === 'explain' ? t("Готовим объяснение…", "Түсіндірмені дайындап жатырмыз…", "Preparing explanation…") : t("Объяснить выбранный ход", "Таңдалған жүрісті түсіндіру", "Explain selected move")}
            </button>
          </div>}
          {game && ply === 0 && <p className="hint">{t("Выберите ход, чтобы получить объяснение.", "Түсіндірме алу үшін жүрісті таңдаңыз.", "Select a move to see its explanation.")}</p>}
          {demo && ply > 0 && <div className="result">
            <div className="result-label">{t("ДЕМОНСТРАЦИОННЫЙ РАЗБОР", "ДЕМОНСТРАЦИЯЛЫҚ ТАЛДАУ", "DEMO ANALYSIS")}</div>
            <p>{demoNotes[language][ply]}</p>
            {visible && <Narration key={ply} text={demoNotes[language][ply]} textLanguage={language}/>}
          </div>}
          {written && <div className="result" aria-live="polite">
            <div className="result-label">{written.llm_used ? t("ОБЪЯСНЕНИЕ ИИ", "ЖИ ТҮСІНДІРМЕСІ", "AI EXPLANATION") : t("ОБЪЯСНЕНИЕ ПО ДАННЫМ ДВИЖКА", "ҚОЗҒАЛТҚЫШ ДЕРЕКТЕРІНЕ НЕГІЗДЕЛГЕН ТҮСІНДІРМЕ", "ENGINE-BASED EXPLANATION")}</div>
            {language === 'kk' && <p className="hint">Түсіндірме орыс тілінде беріледі.</p>}
            <p className="coach-text" lang={written.language}>{written.explanation}</p>
            {visible && <Narration key={written.ply} text={written.explanation} textLanguage={written.language}/>}
            {!written.llm_used && written.error && <details className="fallback-note">
              <summary>{t("Почему показан шаблон?", "Неге дайын үлгі көрсетілді?", "Why is a template shown?")}</summary><p>{written.error}</p>
            </details>}
          </div>}
        </section>
        <div className="variation-slot" ref={setVariationSlot}/>
        {game && review && <EvaluationTimeline game={game} review={review} ply={ply} disabled={busy === 'upload'} onSelect={select}/>}
        {game && review && <section className="history-card review-critical critical" aria-label={t("Критические моменты", "Шешуші сәттер", "Critical moments")}>
          <div className="section-title">
            <h3>{t("Критические моменты", "Шешуші сәттер", "Critical moments")}</h3>
            <button type="button" className="secondary" onClick={() => downloadReview(game, review, written, language)}>{t("Скачать разбор", "Талдауды жүктеп алу", "Download analysis")}</button>
          </div>
          <div>{review.critical_moments.length ? review.critical_moments.map(p => {
            const critical = game.moves.find(m => m.ply === p)
            return <button type="button" key={p} disabled={busy === 'upload'} className="secondary" onClick={() => select(p)}>
              {critical ? `${critical.move_number}${critical.color === 'white' ? '.' : '…'} ${critical.san}` : t(`Полуход ${p}`, `Жарты жүріс ${p}`, `Half-move ${p}`)}
            </button>
          }) : <p>{t("Ошибок и грубых ошибок не найдено.", "Қате немесе өрескел қате табылмады.", "No mistakes or blunders found.")}</p>}</div>
        </section>}
        {visible && game && <details className="history-card review-voice">
          <summary>{t("Спросить о ходе голосом или текстом", "Жүріс туралы дауыспен немесе мәтінмен сұрау", "Ask about a move by voice or text")}</summary>
          <VoiceCoach key={`voice-${game.game_id}-${ply}`} game={game} ply={ply} review={review} explanation={written}
            onSelect={select} onVariation={variation => {
              setHypothetical({ ...variation })
              document.getElementById('review-board')?.scrollIntoView({ block: 'nearest' })
            }} disabled={!!busy || expired}/>
        </details>}
        {current && <PositionCheck key={`check-${game?.game_id}-${ply}`} move={current}/>}
        <MoveHistory key={game?.game_id ?? 'no-game'} game={game} review={review} ply={ply} disabled={busy === 'upload'} onSelect={select}/>
      </aside>
    </div>
  </div>
}
