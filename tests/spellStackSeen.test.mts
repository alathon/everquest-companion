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
import { conflictsAsSeen, stacksAsSeen } from '../src/shared/spellStackSeen'
import { suggestSpellSet } from '../src/shared/spellSetSuggest'
import { stackView } from '../src/shared/spellStack'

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

test('the Spirit combination line blocks Strength, Dexterity and the Talisman line, not Stamina (owner, measured 2026-11-30)', () => {
  const spirit = (name: string) => ({ name, line: 'Spirit combination line (Infusion / Harnessing of Spirit)' })
  for (const s of [spirit('Infusion of Spirit'), spirit('Harnessing of Spirit')]) {
    for (const line of ['Strength line (primary)', 'Dexterity line (primary)', 'Talisman line (max HP)']) {
      assert.equal(conflictsAsSeen(s, { name: 'x', line }), true, `${s.name} x ${line}`)
      assert.equal(conflictsAsSeen({ name: 'x', line }, s), true)
    }
    assert.equal(conflictsAsSeen(s, { name: 'Agility', line: 'Agility line (primary)' }), false)
    assert.equal(conflictsAsSeen(s, { name: 'Stamina', line: 'Stamina line (primary)' }), false)
  }
})

test('the Buff set never holds Infusion of Spirit beside Strength, Dexterity or Talisman of Altuna, even when the client views say they stack', () => {
  const real = buildLevelUnlocks()
  // Every candidate carries a view, so the engine's partition would run; a view with no effect slots
  // conflicts with nothing and stands in for the client file's "stacks" verdict.
  const views = new Map(real.spells.map((s, i) => [s.name, stackView({ id: i + 1, name: s.name, goodEffect: true, targetType: 5, durationFormula: 3, durationValue: 100, slots: [] })]))
  const set = suggestSpellSet(real, ['WAR', 'SHM', 'MNK'] as never, 50, { kind: 'buff', views } as never)
  const names = set?.gems.map((g) => g.name) ?? []
  const stat = names.filter((n) => ['Strength', 'Dexterity', 'Talisman of Altuna'].includes(n))
  assert.ok(!(names.includes('Infusion of Spirit') && stat.length > 0), names.join(', '))
})
