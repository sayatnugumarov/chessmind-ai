import { Chess } from 'chess.js'
import { translate, type UiLanguage } from './locale'

export type Analysis = 'mate' | 'draw' | 'check' | 'open'

// Local demo hints for the practice board. Real game review uses api.ts.
export async function analyzePosition(fen: string): Promise<Analysis> {
  const game = new Chess(fen)
  await new Promise(resolve => setTimeout(resolve, 850))
  if (game.isCheckmate()) return 'mate'
  if (game.isDraw()) return 'draw'
  return game.isCheck() ? 'check' : 'open'
}

export function practiceAdvice(analysis: Analysis, language: UiLanguage) {
  const t = translate(language)
  if (analysis === 'mate' || analysis === 'draw') return {
    title: analysis === 'mate' ? t('Мат. Партия завершена', 'Мат. Партия аяқталды', "Checkmate. Game over") : t('Ничья. Партия завершена', 'Тең ойын. Партия аяқталды', "Draw. Game over"),
    explanation: t('Отмените последний ход, чтобы исследовать другой вариант, или начните новую партию.', 'Басқа нұсқаны көру үшін соңғы жүрісті қайтарыңыз немесе жаңа партия бастаңыз.', "Undo the last move to explore another line, or start a new game."),
    tips: [t('Вернитесь к критическому моменту партии.', 'Партияның шешуші сәтіне оралыңыз.', "Return to a critical moment in the game."), t('Попробуйте другой план.', 'Басқа жоспарды байқап көріңіз.', "Try a different plan.")]
  }
  return {
    title: analysis === 'check' ? t('Сначала защитите короля', 'Алдымен патшаны қорғаңыз', "Protect your king first") : t('Найдите план перед следующим ходом', 'Келесі жүрістің жоспарын табыңыз', "Find a plan for the next move"),
    explanation: analysis === 'check'
      ? t('Король под шахом. Уйдите от атаки, закройте её линию или возьмите атакующую фигуру.', 'Патшаға шах берілді. Патшаны қауіпсіз шаршыға жылжытыңыз, шабуыл жолын жабыңыз немесе шабуылдаған фигураны алыңыз.', "Your king is in check. Move it to safety, block the line of attack, or capture the attacking piece.")
      : t('Проверьте угрозы соперника, безопасность короля и активность фигур. Эти ориентиры помогут выбрать осмысленный ход.', 'Қарсыластың қауіптерін, патшаның қауіпсіздігі мен фигуралардың белсенділігін бағалаңыз. Бұл дұрыс жүріс таңдауға көмектеседі.', "Look at the opponent’s threats, king safety, and piece activity before choosing a move."),
    tips: [t('Проверьте шахи, взятия и угрозы.', 'Шахтарды, алуларды және қауіптерді тексеріңіз.', "Check for checks, captures, and threats."), t('Развивайте фигуры и боритесь за центр.', 'Фигураларды дамытып, орталық үшін күресіңіз.', "Develop your pieces and control the center."), t('Не оставляйте фигуры без защиты.', 'Фигураларды қорғаныссыз қалдырмаңыз.', "Keep your pieces protected.")]
  }
}
