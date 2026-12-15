import { createContext, useContext } from 'react'

export type UiLanguage = 'ru' | 'kk' | 'en'
export const languageKey = 'chessmind.language'
export const LanguageContext = createContext<UiLanguage>('ru')
export const speechLocale = { ru: 'ru-RU', kk: 'kk-KZ', en: 'en-US' }
export const pieceNames = {
  ru: { k: 'король', q: 'ферзь', r: 'ладья', b: 'слон', n: 'конь', p: 'пешка' },
  kk: { k: 'патша', q: 'уәзір', r: 'тура', b: 'піл', n: 'ат', p: 'пешке' },
  en: { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }
}

export function savedLanguage(): UiLanguage {
  try {
    const value = localStorage.getItem(languageKey)
    return value === 'kk' || value === 'en' ? value : 'ru'
  } catch {
    return 'ru'
  }
}

export function translate(language: UiLanguage) {
  return (russian: string, kazakh: string, english: string) =>
    language === 'kk' ? kazakh : language === 'en' ? english : russian
}

export function useLanguage() {
  const language = useContext(LanguageContext)
  return { language, t: translate(language) }
}
