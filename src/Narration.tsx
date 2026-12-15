import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Square, Volume2 } from 'lucide-react'
import { speechSentences } from './speech'
import { useLanguage, type UiLanguage } from './locale'
import './narration.css'

type Language = UiLanguage
const speechLocale = { ru: 'ru-RU', kk: 'kk-KZ', en: 'en-US' }
type Settings = { rate: number; voices: Partial<Record<Language, string>> }
type Playback = {
  utterances: SpeechSynthesisUtterance[]
  finish: (failed?: boolean) => void
}

const settingsKey = 'chessmind.narration'
let settings: Settings = { rate: 0.95, voices: {} }
try {
  const saved = JSON.parse(localStorage.getItem(settingsKey) ?? '{}')
  if (typeof saved.rate === 'number' && saved.rate >= 0.8 && saved.rate <= 1.2) settings.rate = saved.rate
  for (const language of ['ru', 'kk', 'en'] as const) {
    if (typeof saved.voices?.[language] === 'string') settings.voices[language] = saved.voices[language]
  }
} catch {
  // Storage can be unavailable in private or restricted browser contexts.
}

const subscribers = new Set<() => void>()
function subscribe(callback: () => void) {
  subscribers.add(callback)
  return () => { subscribers.delete(callback) }
}
function getSettings() { return settings }
function saveSettings(next: Settings) {
  settings = next
  try { localStorage.setItem(settingsKey, JSON.stringify(next)) } catch { /* settings still work in this tab */ }
  subscribers.forEach(callback => callback())
}

function preferredVoice(voices: SpeechSynthesisVoice[]) {
  return voices.find(voice => /natural|online/i.test(voice.name))
    ?? voices.find(voice => /google/i.test(voice.name))
    ?? voices[0]
}

let current: Playback | null = null

function stopCurrent(failed = false) {
  if (!current) return
  const playback = current
  // Release ownership before cancel(), which can dispatch an error synchronously.
  playback.finish(failed)
  window.speechSynthesis.cancel()
}

export function Narration({ text, textLanguage }: { text: string; textLanguage?: UiLanguage }) {
  const { t } = useLanguage()
  const [playing, setPlaying] = useState(false)
  const [error, setError] = useState(false)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const options = useSyncExternalStore(subscribe, getSettings)
  const own = useRef<Playback | null>(null)
  const language: Language = textLanguage ?? (/[әғқңөұүіһ]/i.test(text) ? 'kk' : /[а-яё]/i.test(text) ? 'ru' : 'en')
  const available = voices.filter(voice => voice.lang.toLowerCase().startsWith(language))
  const selected = available.find(voice => voice.voiceURI === options.voices[language])

  useEffect(() => {
    const synth = window.speechSynthesis
    if (!synth) return
    const refresh = () => setVoices(synth.getVoices())
    synth.addEventListener('voiceschanged', refresh)
    refresh()
    return () => synth.removeEventListener('voiceschanged', refresh)
  }, [])

  useEffect(() => {
    setError(false)
    return () => {
      if (own.current && current === own.current) stopCurrent()
    }
  }, [text, language])

  if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) {
    return <p className="hint">{t("Озвучивание недоступно в этом браузере.", "Бұл браузер мәтінді дыбыстай алмайды.", "This browser does not support speech playback.")}</p>
  }

  function toggle() {
    const wasPlaying = !!own.current && current === own.current
    stopCurrent()
    if (wasPlaying) return

    setError(false)
    const voice = selected ?? preferredVoice(available)
    const utterances = speechSentences(text, language).map(sentence => {
      const utterance = new SpeechSynthesisUtterance(sentence)
      if (voice) utterance.voice = voice
      utterance.lang = voice?.lang ?? speechLocale[language]
      utterance.rate = options.rate
      return utterance
    })
    const last = utterances.at(-1)
    if (!last) return
    const playback: Playback = {
      utterances,
      finish(failed = false) {
        if (current !== playback) return
        current = null
        own.current = null
        setPlaying(false)
        if (failed) setError(true)
      }
    }
    last.onend = () => playback.finish()
    for (const utterance of utterances) {
      utterance.onerror = event => {
        if (current === playback) stopCurrent(event.error !== 'interrupted' && event.error !== 'canceled')
      }
    }
    current = playback
    own.current = playback
    setPlaying(true)
    try {
      for (const utterance of playback.utterances) window.speechSynthesis.speak(utterance)
    } catch {
      stopCurrent(true)
    }
  }

  return <>
    <button type="button" className="secondary" aria-pressed={playing} onClick={toggle}>
      {playing ? <Square size={16}/> : <Volume2 size={16}/>}
      {playing ? t("Остановить", "Тоқтату", "Stop") : t("Озвучить объяснение", "Түсіндірмені дыбыстау", "Read explanation aloud")}
    </button>
    <details className="narration-settings">
      <summary>{t("Настройки озвучки", "Дыбыстау баптаулары", "Speech settings")}</summary>
      <label>{t('Голос', 'Дауыс', "Voice")} <select value={selected?.voiceURI ?? ''} onChange={event => saveSettings({
        ...options, voices: { ...options.voices, [language]: event.target.value }
      })}>
        <option value="">{t("Авто", "Авто", "Auto")}</option>
        {available.map(voice => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name}</option>)}
      </select></label>
      <label>{t('Скорость', 'Жылдамдық', "Speed")} <input type="range" min={0.8} max={1.2} step={0.05} value={options.rate}
        onChange={event => saveSettings({ ...options, rate: event.target.valueAsNumber })}/>
        <span aria-hidden="true">{options.rate.toFixed(2)}×</span>
      </label>
    </details>
    {error && <p role="status">{t('Не удалось воспроизвести речь. Проверьте доступные голоса браузера.', 'Мәтін дыбысталмады. Браузерде қолжетімді дауыстарды тексеріңіз.', "Speech playback failed. Check the voices available in your browser.")}</p>}
  </>
}
