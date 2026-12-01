// BUFF PAIRS THAT SHARE A STAT AND STILL STAND TOGETHER (src/shared/spellStackSeen.ts; fork #13).
// The owner, 2026-11-30: his WAR/SHM/MNK buff sets keep Fury / Rage beside Strength, Dexterity and
// Agility, and Inner Fire beside Shifting Shield; the suggestion without the client spell file
// dropped one side as if they shared a slot. His log and the client's own stacking say they stand.
//
// THE CLAIM UNDER TEST: the flagged tier (no client file) no longer calls those pairs conflicting,
// and still calls the look-alikes the log and the engine show blocking (Protect x Shifting Shield,
// Inner Fire x Skin like Steel, two rungs of one stat line) conflicting.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import { stacksAsSeen } from '../src/shared/spellStackSeen'
import { suggestSpellSet } from '../src/shared/spellSetSuggest'

const REAL = buildLevelUnlocks()
const spell = (name: string): { name: string; line?: string } => {
  // Skin like Steel is a client-file row the committed catalog does not place on a line.
  if (name === 'Skin like Steel') return { name }
  const s = REAL.spells.find((x) => x.name === name)
  assert.ok(s !== undefined, name)
  return { name, ...(s.line === undefined ? {} : { line: s.line }) }
}

test('the measured pairs stand together, either way round', () => {
  for (const [a, b] of [
    ['Rage', 'Strength'],
    ['Fury', 'Raging Strength'],
    ['Fury', 'Rising Dexterity'],
    ['Nimble', 'Fury'],
    ['Rage', 'Guardian'],
    ['Inner Fire', 'Shifting Shield'],
    ['Shifting Shield', 'Inner Fire']
  ]) {
    assert.equal(stacksAsSeen(spell(a), spell(b)), true, `${a} x ${b}`)
  }
})

test('the look-alikes the log and the engine show blocking are not listed', () => {
  for (const [a, b] of [
    ['Protect', 'Shifting Shield'],
    ['Inner Fire', 'Skin like Steel'],
    ['Strength', 'Raging Strength'],
    ['Strength', 'Harnessing of Spirit']
  ]) {
    assert.equal(stacksAsSeen(spell(a), spell(b)), false, `${a} x ${b}`)
  }
})

test("without the client file, the owner's WAR/SHM/MNK buff sets keep the frenzy beside the stat buffs", () => {
  const at = (level: number): string[] => suggestSpellSet(REAL, ['WAR', 'SHM', 'MNK'] as never, level, { kind: 'buff' }).gems.map((g) => g.name)
  const fifty = at(50)
  for (const n of ['Rage', 'Strength', 'Dexterity', 'Agility']) assert.ok(fifty.includes(n), `${n} at 50: ${fifty.join(', ')}`)
  const thirty3 = at(33)
  for (const n of ['Fury', 'Raging Strength', 'Rising Dexterity', 'Nimble', 'Shifting Shield']) assert.ok(thirty3.includes(n), `${n} at 33: ${thirty3.join(', ')}`)
})
