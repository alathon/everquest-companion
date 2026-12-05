// The unknown-source switch's app half (fork PR #23): on by default, off only on a literal false,
// never flipped by another edit, and never turned back by the Preferences card's stale copy. The
// engine half (the rule, the switch in the define, the rows it retires) is proven in
// engine/crates/fold/tests/potion_buffs.rs.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  addExternalCaster,
  applyCardWrite,
  DEFAULT_BUFF_TRUST_PREFS,
  normalizeBuffTrustPrefs,
  setDurationOverride,
  setProcDebuffs,
  setUnknownSource
} from '../src/shared/buffTrust'

test('the switch ships on, and only a literal false turns it off', () => {
  assert.equal(DEFAULT_BUFF_TRUST_PREFS.unknownSource, true)
  assert.equal(normalizeBuffTrustPrefs(undefined).unknownSource, true)
  // A store from before the switch reads as the shipped default.
  assert.equal(normalizeBuffTrustPrefs({ externals: [] }).unknownSource, true)
  assert.equal(normalizeBuffTrustPrefs({ externals: [], unknownSource: false }).unknownSource, false)
  for (const handEdit of ['no', 0, null, 'false']) {
    assert.equal(normalizeBuffTrustPrefs({ externals: [], unknownSource: handEdit }).unknownSource, true, String(handEdit))
  }
  // A broken caster list keeps the switch: independent answers.
  assert.equal(normalizeBuffTrustPrefs({ externals: 'Faelin', unknownSource: false }).unknownSource, false)
})

test('the setter is identity when nothing changes, and no other edit flips the switch', () => {
  const off = setUnknownSource(DEFAULT_BUFF_TRUST_PREFS, false)
  assert.equal(off.unknownSource, false)
  assert.equal(setUnknownSource(off, false), off)
  assert.equal(setUnknownSource(off, true).unknownSource, true)
  assert.equal(addExternalCaster(off, 'Faelin').unknownSource, false)
  assert.equal(setProcDebuffs(off, true).unknownSource, false)
  assert.equal(setDurationOverride(off, 'color skew', { mode: 'log' }).unknownSource, false)
})

test("a Preferences card save keeps the stored switch and durations, whatever its copy says", () => {
  const stored = setDurationOverride(setUnknownSource(DEFAULT_BUFF_TRUST_PREFS, false), 'color skew', { mode: 'log' })
  // The card was opened before the Buffs tab turned the switch off, and it adds a caster.
  const sent = addExternalCaster(DEFAULT_BUFF_TRUST_PREFS, 'Faelin')
  const next = applyCardWrite(stored, sent)
  assert.deepEqual(next.externals, ['Faelin'])
  assert.equal(next.unknownSource, false)
  assert.deepEqual(next.durations, { 'color skew': { mode: 'log' } })
  // And the other way round: switched back on, a card copy saying off does not turn it off.
  assert.equal(applyCardWrite(DEFAULT_BUFF_TRUST_PREFS, { externals: [], unknownSource: false }).unknownSource, true)
})
