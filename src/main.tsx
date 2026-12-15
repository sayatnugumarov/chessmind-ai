import React, { useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Chess, type Move, type Square } from 'chess.js'
import { ArrowDownUp, ArrowLeft, ArrowUpRight, BrainCircuit, Check, Copy, Flag, Languages, Lightbulb, LoaderCircle, RotateCcw, Sparkles } from 'lucide-react'
import { analyzePosition, practiceAdvice, type Analysis } from './analysis'
import './style.css'
import GameReview from './Review'
import './mobile.css'
import { languageKey, LanguageContext, pieceNames, savedLanguage, translate, useLanguage, type UiLanguage } from './locale'

const glyphs: Record<string,string> = {k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'}

function App(){
  const [language, setLanguage] = useState(savedLanguage)
  useEffect(() => {
    document.documentElement.lang = language
    document.title = translate(language)('ChessMind AI — за каждым ходом идея', 'ChessMind AI — шахмат жаттықтырушысы', 'ChessMind AI — chess coach')
    try { localStorage.setItem(languageKey, language) } catch { /* works without storage */ }
  }, [language])

  return <LanguageContext.Provider value={language}>
    <ChessMind onLanguageChange={setLanguage}/>
  </LanguageContext.Provider>
}

function ChessMind({ onLanguageChange }: { onLanguageChange: (language: UiLanguage) => void }) {
  const { language, t } = useLanguage()
  const promotionNames: Record<string, string> = {
    q: t('Ферзь', 'Уәзір', "Queen"), r: t('Ладья', 'Тура', "Rook"), b: t('Слон', 'Піл', "Bishop"), n: t('Конь', 'Ат', "Knight")
  }
  const [mode,setMode]=useState<'review'|'practice'>('review')
  const [reviewPgn, setReviewPgn] = useState('')
  const [importOpen, setImportOpen] = useState(true)
  const [game,setGame]=useState(new Chess())
  const [selected,setSelected]=useState<Square|null>(null)
  const [promotion, setPromotion] = useState<Move[]>([])
  const [flipped,setFlipped]=useState(false)
  const [analysis,setAnalysis]=useState<Analysis|null>(null)
  const advice = analysis && practiceAdvice(analysis, language)
  const [loading,setLoading]=useState(false)
  const [error,setError]=useState<'analysis' | 'copy' | null>(null)
  const errors = {
    analysis: t('Не удалось выполнить анализ. Попробуйте ещё раз.', 'Позицияны талдау мүмкін болмады. Қайталап көріңіз.', "Could not analyze the position. Try again."),
    copy: t('Не удалось скопировать FEN. Выделите его в поле под доской.', 'FEN көшірілмеді. Оны тақта астындағы өрістен белгілеңіз.', "Could not copy the FEN. Select it in the field below the board.")
  }
  const [copied,setCopied]=useState(false)
  const [fenInput, setFenInput] = useState('')
  const [fenError, setFenError] = useState(false)
  const request=useRef(0)
  const history=game.history(), last=game.history({verbose:true}).at(-1)
  const candidates = selected ? game.moves({ square: selected, verbose: true }) : []
  const targets = candidates.map(move => move.to)
  const files=flipped?'hgfedcba':'abcdefgh', ranks=flipped?[1,2,3,4,5,6,7,8]:[8,7,6,5,4,3,2,1]
  function update(next:Chess){request.current++;setGame(next);setSelected(null);setPromotion([]);setAnalysis(null);setLoading(false);setError(null);setCopied(false)}
  function replay(moves:string[]){const next=new Chess(game.getHeaders().FEN);moves.forEach(m=>next.move(m));return next}

  function play(move: Move) {
    const next = replay(history)
    next.move(move.san)
    update(next)
  }

  function click(square: Square) {
    if (game.isGameOver() || promotion.length) return
    const matches = candidates.filter(move => move.to === square)
    if (matches.length > 1) {
      setPromotion(matches)
    } else if (matches[0]) {
      play(matches[0])
    } else {
      setSelected(game.get(square)?.color === game.turn() && selected !== square ? square : null)
    }
  }

  function loadPosition(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    try {
      update(new Chess(fenInput.trim()))
      setFenError(false)
      setFenInput('')
    } catch {
      setFenError(true)
    }
  }
  function practicePosition(fen: string) {
    update(new Chess(fen))
    setMode('practice')
    requestAnimationFrame(() => document.getElementById('practice-heading')?.focus())
  }

  function reviewPracticeGame() {
    setReviewPgn(game.pgn())
    setImportOpen(true)
    setMode('review')
    requestAnimationFrame(() => document.getElementById('pgn')?.focus())
  }

  async function analyze(){const id=++request.current;setLoading(true);setError(null);try{const result=await analyzePosition(game.fen());if(id===request.current)setAnalysis(result)}catch{if(id===request.current)setError('analysis')}finally{if(id===request.current)setLoading(false)}}
  async function copy(){try{await navigator.clipboard.writeText(game.fen());setCopied(true)}catch{setError('copy')}}
  const status=game.isCheckmate()?t('Мат', 'Мат', 'Checkmate'):game.isDraw()?t("Ничья", "Тең ойын", "Draw"):game.isCheck()?t('Шах', 'Шах', 'Check'):t("Партия идёт", "Партия жалғасуда", "Game in progress")
  return <div className={mode === 'review' ? 'app app--review' : 'app'}>
    <a className="skip-link" href="#practice-heading">{t('Перейти к содержимому', 'Негізгі мазмұнға өту', 'Skip to content')}</a>
    <aside className="sidebar">
    <a className="brand" href="./" aria-label="ChessMind AI"><BrainCircuit size={27}/>chessmind<span>AI</span></a>
    <nav className="side-nav" aria-label={t("Разделы", "Бөлімдер", "Sections")}>
      <button aria-pressed={mode === 'review'} onClick={() => setMode('review')}><Sparkles size={18}/>{t("Разбор PGN", "PGN талдау", "PGN review")}</button>
      <button aria-pressed={mode === 'practice'} onClick={() => setMode('practice')}><Flag size={18}/>{t("Свободная доска", "Еркін тақта", "Practice board")}</button>
    </nav>
  </aside><main>
    <section className="heading"><div><h1 id="practice-heading" tabIndex={-1}>{mode === 'review' ? t("Разбор партии", "Партияны талдау", "Game review") : t("Свободная доска", "Еркін тақта", "Practice board")}</h1>
      <p>{mode === 'review' ? t('Загрузите свою партию или откройте демо, чтобы разобрать ходы с тренером.', 'Жүрістерді талдау үшін партия жүктеңіз немесе демонстрацияны ашыңыз.', "Load your game or open the demo to review moves.") : t('Выберите фигуру и поле, чтобы разыграть позицию.', 'Ойнау үшін фигураны және баратын шаршыны таңдаңыз.', "Choose a piece and its destination square to play a move.")}</p>
    </div>
      <label className="language-switch">
        <Languages size={16} aria-hidden="true"/>
        <select value={language} aria-label={t('Язык сайта', 'Сайт тілі', "Site language")}
          onChange={event => {
            const value = event.target.value
            onLanguageChange(value === 'kk' || value === 'en' ? value : 'ru')
          }}>
          <option value="ru" lang="ru">Русский</option>
          <option value="kk" lang="kk">Қазақша</option>
          <option value="en" lang="en">English</option>
        </select>
      </label>
    </section>
    <div hidden={mode!=='review'}><GameReview visible={mode==='review'} pgn={reviewPgn} onPgnChange={setReviewPgn} importOpen={importOpen} onImportOpenChange={setImportOpen} onPractice={practicePosition}/></div>
    <div className="workspace" hidden={mode!=='practice'}><section className="board-panel" aria-label={t("Шахматная доска", "Шахмат тақтасы", "Chessboard")}>
      <div className="player"><b>♚</b><div>{flipped?t("Белые фигуры", "Ақ фигуралар", "White pieces"):t("Чёрные фигуры", "Қара фигуралар", "Black pieces")}<small>{t('Игра на одной доске', 'Бір тақтадағы ойын', "Play on one board")}</small></div><span>{status}</span></div>
      <div className="board">{ranks.flatMap((rank,ri)=>[...files].map((file,fi)=>{const square=`${file}${rank}` as Square,piece=game.get(square);return <button key={square} aria-label={`${square}${piece?` ${piece.color==='w'?t("белые", "ақтар", "white"):t("чёрные", "қаралар", "black")} ${pieceNames[language][piece.type]}`:''}`} aria-pressed={selected===square} disabled={promotion.length > 0} onClick={()=>click(square)} className={`square ${(file.charCodeAt(0)-97+rank)%2===0?'light':'dark'} ${selected===square?'selected':''} ${last?.from===square||last?.to===square?'last':''}`}>
        {fi===0&&<span className="rank">{rank}</span>}{ri===7&&<span className="file">{file}</span>}{piece&&<span className={`piece ${piece.color==='w'?'white':'black'}`}>{glyphs[piece.type]}</span>}{targets.includes(square)&&<span className={piece?'capture':'target'}/>}</button>}))}</div>
      <div className="player bottom"><b className="white-icon">♚</b><div>{flipped?t("Чёрные фигуры", "Қара фигуралар", "Black pieces"):t("Белые фигуры", "Ақ фигуралар", "White pieces")}<small>{game.isGameOver()?t("Партия завершена", "Партия аяқталды", "Game over"):game.turn() === 'w' ? t('Ход белых', 'Ақтардың кезегі', "White to move") : t('Ход чёрных', 'Қаралардың кезегі', "Black to move")}</small></div><i/></div>
      <div className="tools"><button disabled={!history.length} onClick={()=>update(replay(history.slice(0,-1)))}><ArrowLeft size={16}/>{t("Отменить", "Болдырмау", "Undo")}</button><button onClick={()=>setFlipped(!flipped)}><ArrowDownUp size={16}/>{t("Перевернуть", "Тақтаны аудару", "Flip board")}</button><button onClick={()=>update(new Chess())}><RotateCcw size={16}/>{t("Новая партия", "Жаңа партия", "New game")}</button></div>
      {promotion.length > 0 && <fieldset className="promotion-options">
        <legend>{t("Превратить пешку в", "Пешкені алмастыру", "Promote pawn to")}</legend>
        {promotion.map(move => <button type="button" className="secondary" key={move.san}
          onClick={() => play(move)}>{promotionNames[move.promotion ?? '']}</button>)}
        <button type="button" className="secondary" onClick={() => setPromotion([])}>{t("Отменить выбор", "Таңдаудан бас тарту", "Cancel promotion")}</button>
      </fieldset>}
      <p className="hint">{t("Выберите фигуру, затем поле для хода.", "Фигураны, содан кейін баратын шаршыны таңдаңыз.", "Choose a piece, then its destination square.")}</p><div className="fen"><span>FEN</span><input aria-label={t("Текущая позиция FEN", "Қазіргі позицияның FEN жазбасы", "Current position FEN")} readOnly value={game.fen()}/><button aria-label={t("Скопировать FEN", "FEN көшіру", "Copy FEN")} onClick={copy}>{copied?<Check size={15}/>:<Copy size={15}/>}</button></div>
      <details className="practice-position">
        <summary>{t("Загрузить позицию по FEN", "FEN арқылы позиция жүктеу", "Load position from FEN")}</summary>
        <form onSubmit={loadPosition}>
          <label htmlFor="practice-fen">{t("Запись позиции", "Позиция жазбасы", "Position notation")}</label>
          <input id="practice-fen" value={fenInput} spellCheck={false}
            onChange={event => { setFenInput(event.target.value); setFenError(false) }}/>
          <button className="secondary" disabled={!fenInput.trim()}>{t("Загрузить позицию", "Позицияны жүктеу", "Load position")}</button>
          {fenError && <p role="alert">{t('Проверьте запись FEN. Нужны все шесть полей позиции.', 'FEN жазбасын тексеріңіз. Позицияның алты өрісі де қажет.', "Check the FEN. All six fields are required.")}</p>}
        </form>
      </details>
    </section><aside className="right-panel"><section className="analysis-card"><div className="card-top"><span><Sparkles size={21}/></span><small>{t("ВАШ ШАХМАТНЫЙ ПОМОЩНИК", "ШАХМАТ КӨМЕКШІСІ", "CHESS ASSISTANT")}</small></div><h2>{t("Поймите позицию.", "Позицияны түсіну", "Understand the position")}</h2><p className="description">{t("Учебные подсказки для текущей позиции.", "Осы позицияға арналған оқу кеңестері.", "Practice tips for this position.")}</p>
      <div className="analysis-content" aria-live="polite" aria-busy={loading}>{loading?<div className="empty"><LoaderCircle className="spin" size={32}/><h3>{t("Рассматриваем позицию…", "Позицияны қарап жатырмыз…", "Reviewing the position…")}</h3><p>{t("Готовим учебные подсказки.", "Оқу кеңестерін дайындап жатырмыз.", "Preparing practice tips.")}</p></div>:advice?<div className="result"><div className="result-label"><Lightbulb size={15}/>{t("НА ЧТО ОБРАТИТЬ ВНИМАНИЕ", "НЕГЕ НАЗАР АУДАРУ КЕРЕК", "WHAT TO LOOK FOR")}</div><h3>{advice.title}</h3><p>{advice.explanation}</p><ul>{advice.tips.map(tip=><li key={tip}>{tip}</li>)}</ul></div>:<div className="empty"><div className="orbit"><BrainCircuit size={32}/></div><h3>{t("Подсказка по позиции", "Позицияға қатысты кеңес", "Position tip")}</h3><p>{t("Сделайте ход или исследуйте начальную позицию с помощью подсказок.", "Жүріс жасаңыз немесе бастапқы позицияны кеңестер арқылы зерттеңіз.", "Play a move or use the tips to explore the starting position.")}</p></div>}</div>
      {error&&<p className="error" role="alert">{errors[error]}</p>}<button className="analyze" disabled={loading} onClick={analyze}>{loading?<LoaderCircle className="spin" size={18}/>:<Sparkles size={18}/>}<span>{loading?t("Анализируем…", "Талдап жатырмыз…", "Analyzing…"):t("Анализировать позицию", "Позицияны талдау", "Analyze position")}</span><ArrowUpRight size={18}/></button><p className="demo-note">{t("Демонстрационные подсказки · без подключения к ИИ", "Демонстрациялық кеңестер · ЖИ қолданылмайды", "Practice tips · no AI connection")}</p>
    </section><section className="history-card"><div className="section-title"><h3><Flag size={16}/>{t("История ходов", "Жүрістер тарихы", "Move history")}</h3><span>{t(`${history.length} полуходов`, `${history.length} жарты жүріс`, `${history.length} half-moves`)}</span></div><div className="move-head"><span>№</span><span>{t("Белые", "Ақтар", "White")}</span><span>{t("Чёрные", "Қаралар", "Black")}</span></div><div className="move-list">{history.length?Array.from({length:Math.ceil(history.length/2)},(_,i)=><div className="move-row" key={i}><span>{i+1}.</span><span>{history[i*2]}</span><span>{history[i*2+1]||'—'}</span></div>):<p className="history-empty">{t("Первый ход — начало истории.", "Тарих бірінші жүрістен басталады.", "The first move starts the history.")}<br/><span>{t("Сыграйте его на доске.", "Оны тақтада жасап көріңіз.", "Play it on the board.")}</span></p>}</div><button className="secondary start-position" disabled={!history.length} onClick={reviewPracticeGame}>{t("Перенести партию в разбор PGN", "Партияны PGN талдауына өткізу", "Open this game in PGN review")}</button></section></aside></div>
    <footer><span>CHESSMIND AI</span></footer>
  </main></div>
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>)

