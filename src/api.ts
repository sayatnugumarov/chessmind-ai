import type { UiLanguage } from './locale'

export type Evaluation = { cp: number; mate: number | null }
export type Classification = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'
export type GameMove = { ply: number; move_number: number; color: 'white' | 'black'; san: string; uci: string; fen_before: string; fen_after: string }
export type Game = { game_id: string; headers: Record<string, string>; start_fen: string; moves: GameMove[] }
export type ReviewedMove = { ply: number; color: 'white' | 'black'; san: string; uci: string; eval_before: Evaluation; eval_after: Evaluation; best_move_uci: string | null; best_move_san: string | null; cp_loss: number; classification: Classification }
export type Review = { game_id: string; time_limit: number; moves: ReviewedMove[]; critical_moments: number[] }
type Line = { eval: Evaluation; moves_san: string[] }
export type EngineFacts = Explanation['facts']
export type Explanation = { game_id: string; ply: number; explanation: string; llm_used: boolean; error: string | null; facts: { fen_before: string; played_san: string; classification: Classification; cp_loss: number; eval_before: Evaluation; eval_after: Evaluation; best_lines: Line[]; reply_line: Line | null } }
// The coach writes in Russian or English; the Kazakh interface gets Russian explanations.
export type CoachLanguage = 'ru' | 'en'
export const coachLanguage = (language: UiLanguage): CoachLanguage => language === 'en' ? 'en' : 'ru'
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) { super(message); this.status = status }
}
async function request<T>(path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  let response: Response
  try { response = await fetch(`/api${path}`, body === undefined ? { signal } : { signal, method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) }
  catch (error) { if (signal?.aborted) throw error; throw new ApiError(0, 'Нет соединения с сервером. Проверьте, запущен ли бэкенд на localhost:8000.') }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = typeof data?.detail === 'string' ? data.detail : 'Сервер не смог обработать запрос.'
    throw new ApiError(response.status, response.status === 404 ? 'Партия не найдена. Возможно, сервер перезапущен. Загрузите PGN повторно.' : response.status === 503 ? `Шахматный движок недоступен. ${detail}` : detail)
  }
  if (!data) throw new ApiError(response.status, 'Сервер вернул пустой ответ.')
  return data as T
}
export const api = {
  health: () => request<{ status: string; engine: boolean; llm_configured: boolean }>('/health', undefined, AbortSignal.timeout(4000)),
  upload: (pgn: string, signal?: AbortSignal) => request<Game>('/games', { pgn }, signal),
  analyze: (id: string, signal?: AbortSignal) => request<Review>(`/games/${encodeURIComponent(id)}/analyze`, { time_limit: 0.1 }, signal),
  explain: (id: string, ply: number, language: CoachLanguage, signal?: AbortSignal) => request<Explanation>('/explain', { game_id: id, ply, language }, signal),
  // Engine variations for one move without the AI text: loaded automatically when a move is selected.
  lines: (id: string, ply: number, signal?: AbortSignal) => request<EngineFacts>('/lines', { game_id: id, ply }, signal),
}
export const classifications: Record<Classification, string> = { best: 'Лучший', good: 'Хороший', inaccuracy: 'Неточность', mistake: 'Ошибка', blunder: 'Грубая ошибка' }
const kazakhClassifications: Record<Classification, string> = {
  best: 'Үздік жүріс', good: 'Жақсы жүріс', inaccuracy: 'Дәлсіздік', mistake: 'Қате', blunder: 'Өрескел қате'
}

const englishClassifications: Record<Classification, string> = {
  best: 'Best', good: 'Good', inaccuracy: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder'
}
const classificationsByLanguage = { ru: classifications, kk: kazakhClassifications, en: englishClassifications }

export function classificationLabel(value: Classification, language: UiLanguage) {
  return classificationsByLanguage[language][value]
}

export function apiErrorMessage(error: unknown, language: UiLanguage) {
  if (language === 'ru') return error instanceof Error ? error.message : 'Не удалось выполнить запрос.'
  if (language === 'en') {
    if (error instanceof ApiError) {
      if (error.status === 0) return 'Cannot connect to the server. Check that the backend is running.'
      if (error.status === 404) return 'Game not found. Load the PGN again.'
      if (error.status === 422) return 'Invalid input. Check the PGN.'
      if (error.status === 503) return 'The chess engine is unavailable.'
      if (error.status === 429) return 'Too many explanations in one hour. Please try again later.'
    }
    return 'The request could not be completed.'
  }
  if (error instanceof ApiError) {
    if (error.status === 0) return 'Сервермен байланыс жоқ. Сервердің іске қосылғанын тексеріңіз.'
    if (error.status === 404) return 'Партия табылмады. PGN файлын қайта жүктеңіз.'
    if (error.status === 422) return 'Сұраудағы деректер жарамсыз. PGN жазбасын тексеріңіз.'
    if (error.status === 503) return 'Шахмат қозғалтқышы қолжетімсіз.'
  }
  return 'Сұрауды орындау мүмкін болмады.'
}

export function formatEvaluation(value: Evaluation, language: UiLanguage = 'ru'): string {
  if (value.mate === 0) return language === 'en' ? 'Checkmate' : 'Мат'
  if (value.mate !== null) {
    const moves = Math.abs(value.mate)
    if (language === 'kk') return `${value.mate > 0 ? 'Ақтар' : 'Қаралар'}: ${moves} жүрісте мат`
    if (language === 'en') return `${value.mate > 0 ? 'White' : 'Black'}: mate in ${moves}`
    return `${value.mate > 0 ? 'Белые' : 'Чёрные'}: мат в ${moves}`
  }
  return `${value.cp > 0 ? '+' : ''}${(value.cp / 100).toFixed(2)}`
}
