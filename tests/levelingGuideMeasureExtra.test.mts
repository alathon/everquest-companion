// levelingGuideMeasureExtra.test.mts — the extra x8/7 some Refined kills carried (src/shared/
// levelingGuideMeasure.ts `extraRatio`, `plainKills`; 2026-12-06, MEASURED.md "Reincarnation penalty
// proven on a 0/3-class loadout"). Synthetic kills at the measured percents: Befallen 4 (Refined) at
// level 25 with no penalty, Soldier of V`Zher 2.954% and, on the days with the extra, 3.376% (2.954 x
// 8/7); a +10% climb paying the same divided by 1.1, with and without the extra.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extraRatio, measureFactor, plainKills, type Kill } from '../src/shared/levelingGuideMeasure'

const ZONE = 'Befallen 4 (Refined)'
const EXTRA = 8 / 7
/** Usual percents at 25 with no penalty (Soldier, Baron, rogue, ranger as measured; two more mobs). */
const USUAL: [string, number][] = [
  ['Soldier of V`Zher', 2.954],
  ['Baron Telyx V`Zher', 3.251],
  ['a Teir`Dal rogue', 1.895],
  ['a Teir`Dal ranger', 2.38],
  ['Korven Nisere', 1.672],
  ['Knight V`Tal', 1.718]
]
const kill = (mob: string, pct: number): Kill => ({ key: `${mob}|25|${ZONE}`, pct: Math.round(pct * 1000) / 1000 })
const times = (n: number, k: Kill): Kill[] => Array.from({ length: n }, () => k)

/** Per mob: `plain` kills at the usual percent, `extra` at 8/7 of it, all divided by `penalty`. */
function side(plain: number, extra: number, penalty: number): Kill[] {
  return USUAL.flatMap(([mob, pct]) => [...times(plain, kill(mob, pct / penalty)), ...times(extra, kill(mob, (pct * EXTRA) / penalty))])
}

test('the extra is read from the kills with no penalty: one key paying its percent and 8/7 of it, over keys', () => {
  const ratio = extraRatio(side(4, 2, 1))
  assert.ok(ratio !== null && Math.abs(ratio - EXTRA) < 0.001, String(ratio))
  // where the extra was the more common, the plain kills read 7/8: folded to the same 8/7
  const flipped = extraRatio(side(2, 4, 1))
  assert.ok(flipped !== null && Math.abs(flipped - EXTRA) < 0.001, String(flipped))
  // one name over two mob levels (a ratio in one key) is not the game
  assert.equal(extraRatio([...times(4, kill('a Teir`Dal ranger', 1.7)), ...times(4, kill('a Teir`Dal ranger', 1.52))]), null)
  assert.equal(extraRatio(side(4, 0, 1)), null)
})

test('a kill whose key also paid its percent / 8/7 is taken back to it; a kill with no such partner is left', () => {
  const ks = [kill('Soldier of V`Zher', 2.954), kill('Soldier of V`Zher', 3.376), kill('Baron Telyx V`Zher', 3.715)]
  assert.deepEqual(
    plainKills(ks, EXTRA).map((k) => Math.round(k.pct * 1000) / 1000),
    [2.954, 2.954, 3.715]
  )
})

test('a +10% climb against a reference, each with and without the extra: every pair on x1.10 (before: x0.963 and x1.257 off the steps)', () => {
  const reference = side(4, 2, 1)
  const climb = side(1, 3, 1.1)
  const m = measureFactor(reference, climb)
  assert.equal(m.factor, 1.1)
  assert.ok(m.extra !== null && Math.abs(m.extra - EXTRA) < 0.001)
  assert.equal(m.matches, USUAL.length * 6 * 4, 'all 24 pairs of each mob')
  assert.equal(m.offStep, null)
})
