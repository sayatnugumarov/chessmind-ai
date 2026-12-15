import { useEffect, useRef, useState } from 'react'
import { FileUp, LoaderCircle } from 'lucide-react'
import { demoPgn } from './demo'
import { useLanguage } from './locale'
import './import-game.css'

interface ImportGameProps {
  pgn: string
  onPgnChange: (value: string) => void
  onUpload: () => void
  onDemo: () => void
  busy: 'upload' | 'analyze' | 'explain' | null
  health: string
  onCheckHealth: () => void
}

export function ImportGame({ pgn, onPgnChange, onUpload, onDemo, busy, health, onCheckHealth }: ImportGameProps) {
  const { t } = useLanguage()
  const fileInput = useRef<HTMLInputElement>(null)
  const readVersion = useRef(0)
  const [reading, setReading] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [fileName, setFileName] = useState('')
  const [fileError, setFileError] = useState<'' | 'type' | 'empty' | 'read'>('')
  const errors = {
    type: t('Выберите один файл с расширением .pgn или .txt.', '.pgn немесе .txt кеңейтімі бар бір файл таңдаңыз.', "Choose one .pgn or .txt file."),
    empty: t('Файл пуст. Выберите файл с записью партии.', 'Файл бос. Партия жазбасы бар файлды таңдаңыз.', "The file is empty. Choose a file with a recorded game."),
    read: t('Не удалось прочитать файл. Выберите его снова или вставьте текст партии.', 'Файл оқылмады. Оны қайта таңдаңыз немесе партия мәтінін қойыңыз.', "Could not read the file. Choose it again or paste the game text.")
  }

  useEffect(() => () => { readVersion.current++ }, [])

  function changeText(value: string) {
    readVersion.current++
    setReading(false)
    setFileName('')
    setFileError('')
    onPgnChange(value)
  }

  async function readFiles(files: FileList | null) {
    if (busy || !files?.length) return
    const version = ++readVersion.current
    const file = files[0]
    setReading(false)
    setFileError('')
    if (files.length !== 1 || !/\.(pgn|txt)$/i.test(file.name)) {
      setFileError('type')
      return
    }
    setReading(true)
    try {
      const contents = (await file.text()).replace(/^\uFEFF/, '').trim()
      if (version !== readVersion.current) return
      if (!contents) {
        setFileError('empty')
        return
      }
      onPgnChange(contents)
      setFileName(file.name)
    } catch {
      if (version === readVersion.current) setFileError('read')
    } finally {
      if (version === readVersion.current) setReading(false)
    }
  }

  return <section className="pgn-card import-game" aria-labelledby="import-title">
    <div className="section-title"><h3 id="import-title">{t("Загрузить партию", "Партияны жүктеу", "Load game")}</h3></div>
    <div className="import-connection">
      <span role="status">{health}</span>
      <button type="button" className="secondary" onClick={onCheckHealth}>{t("Проверить соединение", "Байланысты тексеру", "Check connection")}</button>
    </div>
    <button
      type="button"
      className={'pgn-drop' + (dragging ? ' pgn-drop-active' : '')}
      disabled={!!busy}
      onClick={() => fileInput.current?.click()}
      onDragOver={event => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
        setDragging(true)
      }}
      onDragLeave={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragging(false)
      }}
      onDrop={event => {
        event.preventDefault()
        setDragging(false)
        void readFiles(event.dataTransfer.files)
      }}
    >
      <FileUp size={20} aria-hidden="true"/> {t("Выберите или перетащите файл партии", "Партия файлын таңдаңыз немесе осында сүйреңіз", "Choose or drop a game file")}
    </button>
    <input
      ref={fileInput}
      type="file"
      accept=".pgn,.txt"
      hidden
      onChange={event => {
        void readFiles(event.currentTarget.files)
        event.currentTarget.value = ''
      }}
    />
    {fileError && <p className="review-error" role="alert">{errors[fileError]}</p>}
    <label htmlFor="pgn">{t("Текст партии (PGN)", "Партия мәтіні (PGN)", "Game text (PGN)")}</label>
    <textarea id="pgn" rows={4} value={pgn} disabled={!!busy} spellCheck={false}
      onChange={event => changeText(event.target.value)} placeholder="1. e4 e5 2. Nf3 Nc6…"/>
    <div className="import-file-status" role="status">
      {reading ? t("Читаем файл…", "Файл оқылып жатыр…", "Reading file…") : fileName && t(`Выбран файл: ${fileName}`, `Таңдалған файл: ${fileName}`, `Selected file: ${fileName}`)}
    </div>
    <div className="pgn-actions">
      <button className="secondary" disabled={!!busy} onClick={() => changeText(demoPgn)}>{t("Вставить пример", "Мысалды қою", "Paste example")}</button>
      <button className="secondary" disabled={!!busy || reading} onClick={() => { setFileError(''); onDemo() }}>{t("Открыть демо без сервера", "Демонстрацияны серверсіз ашу", "Open offline demo")}</button>
      <button className="analyze" disabled={!!busy || reading || !pgn.trim()} onClick={onUpload}>
        {busy === 'upload' && <LoaderCircle className="spin" size={16}/>}{t("Загрузить PGN", "PGN жүктеу", "Load PGN")}
      </button>
    </div>
    <p className="hint">{t("Партия хранится до перезапуска сервера.", "Партия сервер қайта іске қосылғанға дейін сақталады.", "The game is stored until the server restarts.")}</p>
  </section>
}
