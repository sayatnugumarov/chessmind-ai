import assert from 'node:assert/strict'
import { whiteEvaluationShare } from '../src/evaluation.ts'

const score = cp => whiteEvaluationShare({ cp, mate: null })
assert.equal(score(0), 50)
assert.ok(score(100) > 50 && score(100) < 75)
assert.ok(score(400) > score(100) && score(400) < 100)
assert.equal(score(400) + score(-400), 100)
assert.ok(score(1000) > score(400) && score(1000) < 100)
assert.equal(whiteEvaluationShare({ cp: 10000, mate: 2 }), 100)
assert.equal(whiteEvaluationShare({ cp: -10000, mate: -1 }), 0)
assert.equal(whiteEvaluationShare({ cp: 10000, mate: 0 }), 100)
assert.equal(whiteEvaluationShare({ cp: -10000, mate: 0 }), 0)
console.log('PASS: White-relative tanh mapping and forced/terminal mate scores')
