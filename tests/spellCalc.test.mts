// THE CLIENT'S LEVEL FORMULAS, ONE READER (src/shared/spellCalc.ts; fork #13, 2026-11-30).
//
// THE CLAIM UNDER TEST: each `calc` code reads the way the catalog's own two-point level ramps say
// it does (the header of spellCalc.ts carries the counts against the owner's install), and the
// figures, the stacking check and the resist estimator all read through this one table. Every row
// below is a client slot written by hand from a spell the header names, with the page's stated
// points as the expectation; nothing derived from the client file is committed.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calcMagnitude, calcScales, calcSpellValue } from '../src/shared/spellCalc'
import { calcSpellValue as stackValue } from '../src/shared/spellStack'
import { clientHpMagnitudeAt } from '../src/shared/spellMetrics'

const at = (base: number, calc: number, max: number, level: number): number => calcMagnitude(base, calc, max, level).amount

test('codes below 100 are base + code x level (Force Strike, Renew Elements)', () => {
  // Force Strike: base -325, code 5, cap 625; the page states 530 (L41) to 575 (L50).
  assert.equal(at(-325, 5, 625, 41), 530)
  assert.equal(at(-325, 5, 625, 50), 575)
  // Renew Elements: base 15, code 1, cap 32; 22 (L7) to 32 (L17).
  assert.equal(at(15, 1, 32, 7), 22)
  assert.equal(at(15, 1, 32, 17), 32)
  assert.equal(at(60, 0, 0, 50), 60, 'code 0 is flat')
})

test('109 a quarter, 110 a fifth, 119 an eighth, 121 a third of the level', () => {
  assert.equal(at(1, 109, 14, 44), 12, 'Brilliance 12 (L44)')
  assert.equal(at(1, 109, 14, 52), 14, 'Brilliance 14 (L52)')
  assert.equal(at(-1, 110, 0, 25), 6, 'Psalm of Warmth damage shield 6 (L25)')
  assert.equal(at(-1, 110, 0, 60), 13, 'Psalm of Warmth damage shield 13 (L60)')
  assert.equal(at(16, 110, 0, 24), 20, 'Cannibalize 20 (L24)')
  assert.equal(at(16, 110, 0, 60), 28, 'Cannibalize 28 (L60)')
  assert.equal(at(1, 119, 7, 32), 5, "Cassindra's Chorus of Clarity 5 (L32)")
  assert.equal(at(1, 119, 7, 48), 7, "Cassindra's Chorus of Clarity 7 (L48)")
  assert.equal(at(1, 121, 0, 57), 20, 'Enlightenment 20 (L57)')
  assert.equal(at(1, 121, 0, 65), 22, 'Enlightenment 22 (L65)')
})

test('139 grows half a level above 30 (Chloroplast, and the owner measured 16 at 50)', () => {
  assert.equal(at(6, 139, 19, 30), 6)
  assert.equal(at(6, 139, 19, 39), 10)
  assert.equal(at(6, 139, 19, 50), 16)
  assert.equal(at(3, 139, 10, 39), 7, 'its endurance slot: 7 (L39)')
  assert.equal(at(3, 139, 10, 50), 10, 'and 10 (L50)')
})

test("111 to 114 are EQEmu's offsets, never below the base", () => {
  // Stifle: base -5151, cap 5673, code 111. The cap is reached at 103 under 6 x (level - 16).
  assert.equal(at(-5151, 111, 5673, 102), 5667)
  assert.equal(at(-5151, 111, 5673, 103), 5673)
  assert.equal(at(27, 111, 55, 13), 27, 'Rune I under its start level reads its base')
  assert.equal(at(305, 114, 394, 49), 380, 'Rune IV: 305 + 15 x 5')
})

test('107, 108 and every unmodelled code read as the base and say so', () => {
  for (const calc of [107, 108, 123, 144, 4005]) {
    assert.deepEqual(calcMagnitude(-60, calc, 0, 50), { amount: 60, formulaUnknown: true })
    assert.equal(calcScales(calc), null)
  }
  assert.equal(calcScales(100), false)
  assert.equal(calcScales(0), false)
  assert.equal(calcScales(139), true)
})

test('the sign is re-applied after the cap, and all three readers agree', () => {
  assert.equal(calcSpellValue(-10, 102, 25, 30), -25)
  assert.equal(calcSpellValue(-10, 110, 0, 50), -20)
  for (const [base, calc, max, level] of [[-1, 110, 0, 50], [6, 139, 19, 45], [-325, 5, 625, 45], [1, 119, 0, 50]]) {
    const value = calcSpellValue(base, calc, max, level)
    assert.equal(stackValue(base, calc, max, level), value, 'the stacking check reads this table')
    assert.equal(clientHpMagnitudeAt({ base, calc, max, perTick: false }, level).amount, Math.abs(value), 'and the figures do')
  }
})
