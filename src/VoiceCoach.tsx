import type { ReviewVariation } from './ReviewBoard'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Mic, MicOff } from 'lucide-react'
import { api, coachLanguage, apiErrorMessage, formatEvaluation, type Explanation, type Game, type Review } from './api'
import { coachAction } from './coachCommands'
import { demoGame, demoNotes } from './demo'
import { Narration } from './Narration'
import { speechLocale, useLanguage, type UiLanguage } from './locale'
import './voice-coach.css'

interface Recognition {
  lang: string
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((event: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  abort(): void
}

type Props = {
  game: Game
  ply: number
  review: Review | null
  explanation: Explanation | null
  onSelect: (ply: number) => void
  onVariation: (variation: ReviewVariation) => void
  disabled: boolean
}

type Answer = { text: string; language: UiLanguage; russianExplanation?: string }

export function VoiceCoach({ game, ply, review, explanation, onSelect, onVariation, disabled }: Props) {
  const { language, t } = useLanguage()
  const [input, setInput] = useState('')
  const [answer, setAnswer] = useState<Answer | null>(null)
  const visibleAnswer = answer?.language === language ? answer : null
  const [variation, setVariation] = useState<ReviewVariation | null>(null)
  const [pending, setPending] = useState(false)
  const [listening, setListening] = useState(false)
  const [micError, setMicError] = useState('')
  const generation = useRef(0)
  const activeRequest = useRef<AbortController | null>(null)
  const recording = useRef<Recognition | null>(null)
  const browser = window as Window & {
    SpeechRecognition?: new () => Recognition
    webkitSpeechRecognition?: new () => Recognition
  }
  const SpeechInput = browser.SpeechRecognition ?? browser.webkitSpeechRecognition
  useEffect(() => () => {
    generation.current++
    activeRequest.current?.abort()
    const mic = recording.current
    if (mic) {
      mic.onend = mic.onerror = mic.onresult = null
      mic.abort()
    }
  }, [])

  useEffect(() => {
    const mic = recording.current
    if (mic) {
      recording.current = null
      mic.onend = mic.onerror = mic.onresult = null
      mic.abort()
      setListening(false)
    }
    setMicError('')
  }, [language])

  function dictate() {
    if (recording.current) { recording.current.abort(); return }
    if (!SpeechInput) return
    setMicError('')
    const mic = new SpeechInput()
    mic.lang = speechLocale[language]
    mic.onresult = event => { const text = event.results[0]?.[0]?.transcript; if (text) setInput(text) }
    mic.onend = () => { recording.current = null; setListening(false) }
    mic.onerror = e => {
      if (e.error === 'aborted') return
      setMicError(e.error === 'not-allowed' ? t("Браузер не разрешил доступ к микрофону. Введите команду с клавиатуры.", "Браузер микрофонға рұқсат бермеді. Пәрменді пернетақтамен енгізіңіз.", "The browser blocked microphone access. Type the command instead.") : t("Не удалось распознать речь. Повторите запись или введите команду.", "Сөз танылмады. Қайта айтып көріңіз немесе пәрменді теріңіз.", "Speech could not be recognized. Try again or type the command."))
    }
    recording.current = mic
    try { mic.start(); setListening(true) }
    catch { recording.current = null; setMicError(t("Не удалось включить микрофон. Введите команду с клавиатуры.", "Микрофон қосылмады. Пәрменді пернетақтамен енгізіңіз.", "Could not start the microphone. Type the command instead.")) }
  }

  async function ask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!input.trim() || disabled || pending || listening) return
    const request = ++generation.current
    const controller = new AbortController()
    activeRequest.current = controller
    setAnswer(null)
    setVariation(null)
    setPending(true)
    const respond = (text: string, russianExplanation?: string) => setAnswer({ text, language, russianExplanation })
    try {
      const action = coachAction(input, game, ply, review, language)
      if (action.kind === 'navigate') { onSelect(action.ply); return }
      if (action.kind === 'answer') { respond(action.text); return }
      if (action.kind === 'variation') {
        const alternative = { fen: action.fen, moves: [action.san] }
        if (game === demoGame) {
          setVariation(alternative)
          respond(t(`Ход ${action.san} легален. Чтобы получить оценку Stockfish, загрузите PGN на сервер и задайте вопрос ещё раз.`, `${action.san} жүрісі ережеге сай. Stockfish бағасын алу үшін PGN файлын серверге жүктеп, сұрақты қайталаңыз.`, `${action.san} is legal. Load a PGN on the server and ask again to get a Stockfish evaluation.`))
          return
        }
        const scenario = await api.upload(action.pgn, controller.signal)
        if (request !== generation.current) return
        const result = await api.explain(scenario.game_id, 1, coachLanguage(language), controller.signal)
        if (request !== generation.current) return
        const reply = result.facts.reply_line?.moves_san ?? []
        setVariation({ ...alternative, moves: [action.san, ...reply], evaluation: result.facts.eval_after })
        const line = reply.join(' → ')
        const summary = `${t('Вариант', 'Нұсқа', 'Variation')} ${action.san}. ${t('Оценка для белых', 'Ақтардың бағасы', 'Evaluation for White')}: ${formatEvaluation(result.facts.eval_after, language)}.`
        const continuation = line ? ` ${t('Продолжение', 'Жалғасы', 'Continuation')}: ${line}.` : ''
        if (language === 'kk') respond(`${summary}${continuation} Түсіндірме орыс тілінде беріледі.`, result.explanation)
        else respond(`${summary} ${result.explanation}${continuation}`)
        return
      }
      if (!ply) { respond(t("Выберите сыгранный ход для объяснения.", "Түсіндіру үшін жасалған жүрісті таңдаңыз.", "Select a played move to explain it.")); return }
      if (game === demoGame) {
        respond(action.kind === 'explain' ? demoNotes[language][ply] : t("Демо содержит готовые пояснения. Лучший ход определяет Stockfish после загрузки PGN на сервер.", "Демонстрацияда дайын түсіндірмелер бар. Үздік жүрісті PGN серверге жүктелген соң Stockfish анықтайды.", "The demo has prepared explanations. Stockfish can suggest a best move after you upload a PGN."))
        return
      }
      const best = review?.moves.find(move => move.ply === ply)?.best_move_san
      if (action.kind === 'best' && best) { respond(t(`Лучший ход по анализу Stockfish: ${best}.`, `Stockfish ұсынған үздік жүріс: ${best}.`, `Stockfish best move: ${best}.`)); return }
      const data = explanation ?? await api.explain(game.game_id, ply, coachLanguage(language), controller.signal)
      if (request !== generation.current) return
      if (action.kind === 'explain') {
        if (language === 'kk') respond('Түсіндірме орыс тілінде беріледі.', data.explanation)
        else respond(data.explanation)
      } else {
        const line = data.facts.best_lines[0]?.moves_san.join(' → ')
        respond(line ? t(`Лучший вариант по анализу Stockfish: ${line}.`, `Stockfish ұсынған үздік нұсқа: ${line}.`, `Stockfish best line: ${line}.`) : t("Движок не вернул вариант для этой позиции.", "Қозғалтқыш бұл позицияға нұсқа ұсынбады.", "The engine returned no line for this position."))
      }
    } catch (error) {
      if (request === generation.current) respond(error instanceof Error || language !== 'ru' ? apiErrorMessage(error, language) : 'Не удалось получить ответ.')
    } finally {
      if (request === generation.current) { activeRequest.current = null; setPending(false) }
    }
  }

  return <section className="history-card voice-coach">
    <h3>{t("Спросить о ходе", "Жүріс туралы сұрау", "Ask about a move")}</h3>
    <form onSubmit={ask}>
      <label htmlFor="coach-question">{t("Команда или вопрос", "Пәрмен немесе сұрақ", "Command or question")}</label>
      <input id="coach-question" value={input} onChange={event => setInput(event.target.value)} maxLength={300}
        placeholder={t('Что если Nf3?', 'Nf3 жүрсем не болады?', 'What if Nf3?')} autoComplete="off"/>
      <div className="pgn-actions">
        {SpeechInput && <button type="button" className="secondary" onClick={dictate} disabled={disabled || pending} aria-pressed={listening}>{listening ? <MicOff size={16}/> : <Mic size={16}/>} {listening ? t("Отменить запись", "Жазуды тоқтату", "Stop recording") : t("Диктовать", "Дауыспен енгізу", "Dictate")}</button>}
        <button className="analyze" type="submit" disabled={disabled || pending || listening || !input.trim()}>{pending ? t("Проверяем…", "Тексеріп жатырмыз…", "Checking…") : t("Выполнить", "Орындау", "Run")}</button>
      </div>
      {listening && <p role="status">{t("Слушаю… После распознавания проверьте текст и нажмите «Выполнить».", "Тыңдап тұрмын… Мәтінді тексеріп, «Орындау» батырмасын басыңыз.", "Listening… Check the transcript, then select Run.")}</p>}
      {micError && <p role="status">{micError}</p>}
    </form>
    <details><summary>{t("Какие команды доступны?", "Қандай пәрмендер бар?", "Which commands are supported?")}</summary>
      <p>{t(
        '«Назад», «вперёд», «ход 2 чёрных», «где я потерял ферзя?», «следующая ошибка», «объясни ход», «лучший ход». Чтобы проверить позицию после хода, спросите «кто защищает e4?» или «кто атакует e4?».',
        '«Артқа», «алға», «2-жүріс қаралар», «уәзірді қайда жоғалттым?», «келесі қате», «жүрісті түсіндір», «үздік жүріс». Жүрістен кейінгі позицияны тексеру үшін «e4 шаршысын кім қорғайды?» немесе «e4 шаршысына кім шабуылдайды?» деп сұраңыз.',
        'Try “back”, “next move”, “move 2 black”, “where did I lose my queen?”, “next mistake”, “explain the move”, or “best move”. Ask “who defends e4?” or “who attacks e4?” to check the position after the move.'
      )}</p>
      <p>{t(
        '«Что если Nf3?» проверяет альтернативу из позиции перед выбранным ходом. Можно ввести координаты, например g1f3.',
        '«Nf3 жүрсем не болады?» деген пәрмен таңдалған жүріске дейінгі позицияда баламаны тексереді. g1f3 сияқты координаттарды да енгізуге болады.',
        '“What if Nf3?” tests an alternative from before the selected move. You can also enter coordinates such as g1f3.'
      )}</p>
    </details>
    {visibleAnswer && <div className="result" aria-live="polite">
      <p>{visibleAnswer.text}</p>
      {visibleAnswer.russianExplanation && <p lang="ru">{visibleAnswer.russianExplanation}</p>}
      {variation && <button type="button" className="secondary" onClick={() => onVariation(variation)}>{t("Показать вариант на доске", "Нұсқаны тақтада көрсету", "Show variation on board")}</button>}
      <Narration text={visibleAnswer.russianExplanation ?? visibleAnswer.text} textLanguage={visibleAnswer.russianExplanation ? 'ru' : language}/>
    </div>}
  </section>
}
