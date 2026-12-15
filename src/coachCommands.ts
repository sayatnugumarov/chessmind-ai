import { Chess, type Square } from 'chess.js'
import type { Game, Review } from './api'
import type { UiLanguage } from './locale'

type Action =
  | { kind: 'navigate'; ply: number }
  | { kind: 'answer'; text: string }
  | { kind: 'explain' | 'best' }
  | { kind: 'variation'; pgn: string; san: string; fen: string }

const numbers = [
  ['ноль', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь'],
  ['нөл', 'бір', 'екі', 'үш', 'төрт', 'бес', 'алты', 'жеті', 'сегіз'],
  ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']
]
const files: Record<string, string> = {
  а: 'a', б: 'b', бэ: 'b', ц: 'c', цэ: 'c', д: 'd', дэ: 'd', е: 'e', э: 'e', ф: 'f', эф: 'f', ж: 'g', жэ: 'g', гэ: 'g', аш: 'h',
  ay: 'a', bee: 'b', cee: 'c', dee: 'd', ee: 'e', eff: 'f', gee: 'g', aitch: 'h'
}
const pieces: Record<string, string> = {
  конь: 'N', конем: 'N', ат: 'N', атпен: 'N', knight: 'N',
  ферзь: 'Q', ферзем: 'Q', уәзір: 'Q', уәзірмен: 'Q', queen: 'Q',
  король: 'K', королем: 'K', патша: 'K', патшамен: 'K', king: 'K',
  слон: 'B', слоном: 'B', піл: 'B', пілмен: 'B', bishop: 'B',
  ладья: 'R', ладьей: 'R', тура: 'R', турамен: 'R', rook: 'R',
  пешка: '', пешкой: '', пешке: '', пешкемен: '', pawn: ''
}

function moveNumber(value: string) {
  if (/^\d+$/.test(value)) return Number(value)
  for (const words of numbers) {
    const index = words.indexOf(value)
    if (index !== -1) return index
  }
  return -1
}

function namedMove(query: string) {
  const beforeNumber = query.match(/^(?:перейди на |перейти на |покажи )?ход\s+(\d+|[а-я]+)(?:\s+(белых|черных))?$/)
    ?? query.match(/^(?:(?:go to|show) )?move (\d+|[a-z]+)(?:[ ,]+(white|black))?$/)
  const kazakh = query.match(/^(?:(ақтардың|қаралардың) )?(\d+|\p{L}+)[ -]жүріс(?:і)?(?: (ақтар|қаралар))?$/u)
  const number = beforeNumber?.[1] ?? kazakh?.[2]
  if (!number) return null

  const parsed = moveNumber(number)
  if (kazakh && parsed < 0) return null
  const side = beforeNumber?.[2] ?? kazakh?.[1] ?? kazakh?.[3]
  const color = !side ? undefined : /^(черных|black|қаралар)/.test(side) ? 'black' : 'white'
  return { number: parsed, color }
}

function squareQuestion(query: string): { square: Square; defend: boolean } | null {
  const beforeSquare = query.match(/^(?:кто (защищает|атакует)|чем (защищено|атаковано)) (?:поле )?([a-h][1-8])$/)
  if (beforeSquare) return { square: beforeSquare[3] as Square, defend: (beforeSquare[1] || beforeSquare[2]).startsWith('защищ') }
  const english = query.match(/^(?:who |what )?(defends|attacks) (?:the square )?([a-h][1-8])$/)
  if (english) return { square: english[2] as Square, defend: english[1] === 'defends' }
  const kazakh = query.match(/^([a-h][1-8])(?: шаршысын(?:а)?|-\p{L}+)? кім (қорғайды|шабуылдайды)$/u)
  return kazakh ? { square: kazakh[1] as Square, defend: kazakh[2] === 'қорғайды' } : null
}

function candidateNotation(raw: string) {
  let words = raw.replace(/^(?:пойти|сыграть|сыграл[аи]?|play|move)\s+/, '').replace(/[?!.,]+$/, '').trim()
  const tokens = words.split(/[\s-]+/)
  const piece = pieces[tokens[0]]
  if (piece !== undefined) {
    tokens.shift()
    if (tokens[0] === 'на' || tokens[0] === 'to') tokens.shift()
    words = tokens.join(' ')
  }
  const square = words.match(/^(\p{L}+)(?:\s+|\s*-\s*)([1-8]|\p{L}+)$/u)
    ?? words.match(/^(\p{L}+)([1-8])$/u)
  if (square) {
    const file = files[square[1]] ?? square[1]
    const rank = moveNumber(square[2])
    if (/^[a-h]$/.test(file) && rank >= 1 && rank <= 8) words = file + rank
  }
  return (piece ?? '') + words
}

export function coachAction(input: string, game: Game, ply: number, review: Review | null, language: UiLanguage = 'ru'): Action {
  const query = input.toLowerCase().replace(/ё/g, 'е').trim().replace(/[?.!]+$/, '').trim().replace(/\s+/g, ' ')
  const t = (ru: string, kk: string, en: string) => ({ ru, kk, en })[language]
  const answer = (text: string): Action => ({ kind: 'answer', text })
  const navigate = (next: number): Action => next >= 0 && next <= game.moves.length
    ? { kind: 'navigate', ply: next }
    : answer(t('Вы на границе партии.', 'Осы бағытта басқа жүріс жоқ.', 'There is no move in that direction.'))
  if (/^(назад|предыдущий ход|артқа|алдыңғы жүріс|back|previous move)$/.test(query)) return navigate(ply - 1)
  if (/^(вперед|дальше|следующий ход|алға|келесі жүріс|forward|next|next move)$/.test(query)) return navigate(ply + 1)
  if (/^(в начало|начало|начальная позиция|басына|бастапқы позиция|start|go to start|starting position)$/.test(query)) return navigate(0)
  if (/^(в конец|конец|конец партии|соңына|партияның соңы|end|go to end|end of game)$/.test(query)) return navigate(game.moves.length)
  const numbered = namedMove(query)
  if (numbered) {
    const found = game.moves.find(m => m.move_number === numbered.number && (!numbered.color || m.color === numbered.color))
    return found ? navigate(found.ply) : answer(t('Такого хода в партии нет.', 'Бұл партияда мұндай жүріс жоқ.', 'That move number is not in this game.'))
  }
  if (/ферз[ья]|уәзір|\bqueen\b/.test(query) && /потер|взял|взят|съел|жоғалт|алын|алды|\b(lost|lose|capture[ds]?|took|taken)\b/.test(query)) {
    const side = /бел|ақтың|ақтар|\bwhite\b/.test(query) ? 'w' : /черн|қараның|қаралар|\bblack\b/.test(query) ? 'b' : null
    const captures = game.moves.filter(m => {
      if (!m.san.includes('x')) return false
      const victim = new Chess(m.fen_before).get(m.uci.slice(2, 4) as Square)
      return victim?.type === 'q' && (!side || side === victim.color)
    })
    if (captures.length === 1) return navigate(captures[0].ply)
    if (captures.length > 1) {
      const moves = captures.map(m => m.move_number + (m.color === 'white' ? '. ' : '… ') + m.san).join(', ')
      return answer(t(`В партии несколько взятий ферзя: ${moves}. Укажите номер хода и цвет.`, `Партияда уәзір бірнеше рет алынған: ${moves}. Жүріс нөмірі мен түсін көрсетіңіз.`, `This game has several queen captures: ${moves}. Specify a move number and color.`))
    }
    return answer(t('В записи партии такого взятия ферзя нет.', 'Партия жазбасында уәзірдің мұндай алынуы жоқ.', 'This game has no matching queen capture.'))
  }
  if (/^(?:(?:следующая |первая )?(?:ошибка|критический момент)|(?:келесі |бірінші )?қате|(?:next |first )?(?:mistake|critical moment))$/.test(query)) {
    if (!review) return answer(t('Сначала запустите анализ партии для поиска ошибок.', 'Қателерді табу үшін алдымен партияны талдаңыз.', 'Analyze the game first to find mistakes.'))
    const moments = [...review.critical_moments].sort((a, b) => a - b)
    const next = /^(следующ|келесі |next )/.test(query)
    const found = moments.find(p => !next || p > ply)
    return found ? navigate(found) : answer(t('Подходящих критических моментов нет.', 'Сәйкес шешуші сәт табылмады.', 'No matching critical moment was found.'))
  }
  const square = squareQuestion(query)
  if (square) {
    const { square: target, defend } = square
    const board = new Chess(game.moves.find(m => m.ply === ply)?.fen_after ?? game.start_fen)
    const occupant = board.get(target)
    const position = ply ? t('После выбранного хода.', 'Таңдалған жүрістен кейін.', 'After the selected move.')
      : t('В начальной позиции.', 'Бастапқы позицияда.', 'In the starting position.')
    const none = t('нет', 'жоқ', 'none')
    if (!occupant) {
      const white = board.attackers(target, 'w').join(', ') || none
      const black = board.attackers(target, 'b').join(', ') || none
      return answer(position + ' ' + t(`Поле ${target} пусто. Белые контролируют его с полей: ${white}. Чёрные: ${black}.`, `${target} шаршысы бос. Ақтар бақылайтын бағыттар: ${white}. Қаралар: ${black}.`, `Square ${target} is empty. White controls it from ${white}. Black controls it from ${black}.`))
    }
    const enemy = occupant.color === 'w' ? 'b' : 'w'
    const sources = board.attackers(target, defend ? occupant.color : enemy).join(', ') || none
    const status = defend ? t('Фигуру защищают с полей', 'Фигураны қорғайды', 'Defended from')
      : t('Фигуру атакуют с полей', 'Фигураға шабуыл жасайды', 'Attacked from')
    return answer(`${position} ${target}. ${status}: ${sources}.`)
  }
  if (/лучший ход|как (?:было )?(?:лучше|надо) (?:пойти|сыграть)|үздік жүріс|\bbest move\b/.test(query)) return { kind: 'best' }
  if (/почему|объясни|түсіндір|^(?:неге|неліктен)(?: |$)|^(?:(?:please|can you) )?(?:explain|why)\b/.test(query)) return { kind: 'explain' }
  const variant = query.match(/^(?:(?:а )?что(?: будет| было бы)?[, ]+если(?: бы)?(?: я)?\s+)(.+)$/)
    ?? query.match(/^what if (?:i (?:play|played) )?(.+)$/)
    ?? query.match(/^(?:егер )?(.+?) (?:жүрсем|ойнасам)(?: не болады)?$/)
  if (!variant) return answer(t('Попробуйте «ход 2 чёрных», «объясни ход» или «что если Nf3».', '«2-жүріс қаралар», «жүрісті түсіндір» немесе «Nf3 жүрсем не болады?» деп көріңіз.', 'Try “move 2 black”, “explain the move”, or “what if Nf3?”'))
  const before = game.moves.find(m => m.ply === ply)?.fen_before ?? game.start_fen
  const board = new Chess(before)
  const candidate = candidateNotation(variant[1]).replace(/[+#]$/, '').toLowerCase().replace(/0/g, 'o')
  const matches = board.moves({ verbose: true }).filter(move =>
    [move.san.replace(/[+#]$/, '').toLowerCase(), move.lan].includes(candidate))
  if (matches.length !== 1) return answer(t('Не удалось определить легальный ход. Введите его в нотации SAN (Nf3) или координатами (g1f3).', 'Ережеге сай жүрісті анықтай алмадық. SAN нотациясын (Nf3) немесе координаттарды (g1f3) енгізіңіз.', 'No unique legal move matched. Use SAN (Nf3) or coordinates (g1f3).'))
  const move = board.move(matches[0].san)
  return { kind: 'variation', pgn: board.pgn(), san: move.san, fen: before }
}
