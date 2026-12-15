const files = 'abcdefgh'
const russian = {
  files: ['а', 'бэ', 'цэ', 'дэ', 'е', 'эф', 'гэ', 'аш'],
  ranks: ['один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь'],
  pieces: { K: 'король', Q: 'ферзь', R: 'ладья', B: 'слон', N: 'конь' },
  promotions: { Q: 'ферзя', R: 'ладью', B: 'слона', N: 'коня' },
  take: 'берёт', from: 'с', promote: 'с превращением в',
  short: 'короткая рокировка', long: 'длинная рокировка', check: 'шах', mate: 'мат'
}
const english = {
  files: ['ay', 'bee', 'cee', 'dee', 'ee', 'eff', 'gee', 'aitch'],
  ranks: ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'],
  pieces: { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' },
  promotions: { Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' },
  take: 'takes', from: 'from', promote: 'promoting to',
  short: 'castles kingside', long: 'castles queenside', check: 'check', mate: 'checkmate'
}
const kazakh = {
  files: ['а', 'бэ', 'цэ', 'дэ', 'е', 'эф', 'гэ', 'аш'],
  ranks: ['бір', 'екі', 'үш', 'төрт', 'бес', 'алты', 'жеті', 'сегіз'],
  pieces: { K: 'патша', Q: 'уәзір', R: 'тура', B: 'піл', N: 'ат' },
  promotions: { Q: 'уәзірге', R: 'тураға', B: 'пілге', N: 'атқа' },
  take: 'алады', from: '', promote: 'айналады',
  short: 'қысқа рокировка', long: 'ұзын рокировка', check: 'шах', mate: 'мат'
}

const san = String.raw`(?:O-O(?:-O)?|Kx?[a-h][1-8]|[QRBN](?:[a-h][1-8]|[a-h]|[1-8])?x?[a-h][1-8]|(?:[a-h]x)?[a-h](?:[18]=[QRBN]|[1-8]))[+#]?`
const token = new RegExp(String.raw`(?<![\p{L}\p{N}_/])(?:[a-h][1-8][a-h][1-8]|${san})(?![\p{L}\p{N}_/+=#])`, 'gu')
const leadingMove = new RegExp(String.raw`^\s*${san}(?![\p{L}\p{N}_])`, 'u')
const spokenMateFollows = /^[\s,—–-]+(?:и\s+)?(?:(?:поставил(?:а|и)?|ставит|поставить|это)\s+)?мат(?![\p{L}\p{N}_])/iu
const stripMarkdown = (text: string) => text.replace(/[*\x60]/g, '')

export function toSpeech(text: string, lang: string): string {
  const language = lang.toLowerCase()
  const wording = language.startsWith('ru') ? russian : language.startsWith('kk') ? kazakh : english
  const file = (letter: string) => wording.files[files.indexOf(letter)]
  const rank = (digit: string) => wording.ranks[Number(digit) - 1]
  const square = (value: string) => [file(value[0]), rank(value[1])].join(' ')

  return stripMarkdown(text).replace(token, (notation: string, offset: number, plainText: string) => {
    if (/^[a-h][1-8][a-h][1-8]$/.test(notation)) {
      return square(notation.slice(0, 2)) + ' — ' + square(notation.slice(2))
    }
    const explicitMate = notation.endsWith('#') && wording === russian &&
      spokenMateFollows.test(plainText.slice(offset + notation.length))
    let suffix = ''
    if (notation.endsWith('#') && !explicitMate) suffix = wording.mate
    if (notation.endsWith('+')) suffix = wording.check
    const clean = notation.replace(/[+#]$/, '')
    if (clean === 'O-O' || clean === 'O-O-O') {
      return (clean === 'O-O' ? wording.short : wording.long) + (suffix ? ', ' + suffix : '')
    }

    const [move, promotion] = clean.split('=')
    const parts: string[] = []
    let source = move.slice(0, -2)
    const piece = source[0] as keyof typeof wording.pieces
    if (piece && Object.hasOwn(wording.pieces, piece)) {
      parts.push(wording.pieces[piece])
      source = source.slice(1)
    }
    const takes = source.endsWith('x')
    if (takes) source = source.slice(0, -1)
    if (source) {
      if (wording.from && piece && Object.hasOwn(wording.pieces, piece)) parts.push(wording.from)
      parts.push(source.length === 2 ? square(source) : (/^[1-8]$/.test(source) ? rank(source) : file(source)))
    }
    if (takes && wording !== kazakh) parts.push(wording.take)
    parts.push(square(move.slice(-2)))
    if (takes && wording === kazakh) parts.push(wording.take)
    if (promotion) {
      const target = wording.promotions[promotion as keyof typeof wording.promotions]
      if (wording === kazakh) parts.push(target, wording.promote)
      else parts.push(wording.promote, target)
    }
    return parts.join(' ') + (suffix ? ', ' + suffix : '')
  }).replace(/[ \t]*→[ \t]*/g, ' — ')
}

export function speechSentences(text: string, lang: string): string[] {
  const clean = stripMarkdown(text)
  const sentences: string[] = []
  let start = 0
  for (const match of clean.matchAll(/[.!?;]+/g)) {
    const index = match.index
    const end = index + match[0].length
    if (/^\.+$/.test(match[0]) && /\d/.test(clean[index - 1] ?? '')) {
      if (match[0] === '.' && /\d/.test(clean[end] ?? '')) continue
      if (leadingMove.test(clean.slice(end))) continue
    }
    const sentence = clean.slice(start, end).trim()
    if (sentence) sentences.push(toSpeech(sentence, lang))
    start = end
  }
  const tail = clean.slice(start).trim()
  if (tail) sentences.push(toSpeech(tail, lang))
  return sentences
}
