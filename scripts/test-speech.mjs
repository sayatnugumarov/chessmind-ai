import assert from 'node:assert/strict'
import { speechSentences, toSpeech } from '../src/speech.ts'

const ru = text => toSpeech(text, 'ru-RU')
assert.equal(ru('Qh4#'), 'ферзь аш четыре, мат')
assert.equal(ru('**Qh4#** и поставили мат.'), 'ферзь аш четыре и поставили мат.')
assert.equal(ru('Qh4#. Мат завершил партию.'), 'ферзь аш четыре, мат. Мат завершил партию.')
assert.equal(ru('Qh4# и материал уже не важен.'), 'ферзь аш четыре, мат и материал уже не важен.')
assert.equal(ru('Nxf7'), 'конь берёт эф семь')
assert.equal(ru('e4'), 'е четыре')
assert.equal(ru('g2→g4'), 'гэ два — гэ четыре')
assert.equal(ru('g2g4'), 'гэ два — гэ четыре')
assert.equal(ru('O-O и O-O-O+'), 'короткая рокировка и длинная рокировка, шах')
assert.equal(ru('e8=Q+'), 'е восемь с превращением в ферзя, шах')
assert.equal(ru('exd8=N'), 'е берёт дэ восемь с превращением в коня')
assert.equal(ru('Nbd2'), 'конь с бэ дэ два')
assert.equal(ru('**Сыграйте** `Nxf7`, и соперник *потеряет* ладью.'), 'Сыграйте конь берёт эф семь, и соперник потеряет ладью.')
assert.equal(ru('Обычный русский текст. Король защищён, всё в порядке.'), 'Обычный русский текст. Король защищён, всё в порядке.')
assert.equal(ru('Метка тестe4 и Qh9 и e4=Q остались в тексте.'), 'Метка тестe4 и Qh9 и e4=Q остались в тексте.')
assert.equal(toSpeech('Qh4#', 'en-US'), 'queen aitch four, checkmate')
assert.equal(toSpeech('Qh4#', 'kk-KZ'), 'уәзір аш төрт, мат')
assert.equal(toSpeech('Nxf7', 'kk-KZ'), 'ат эф жеті алады')
assert.deepEqual(speechSentences('Сначала 1. f3. Оценка −1.25; затем Qh4#? Да!', 'ru'), [
  'Сначала 1. эф три.', 'Оценка −1.25;', 'затем ферзь аш четыре, мат?', 'Да!'
])
console.log('PASS: SAN, squares, promotion, castling, plain text and sentence playback')
