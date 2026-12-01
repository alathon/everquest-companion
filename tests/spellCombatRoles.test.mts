// THE SUGGESTED COMBAT SET (src/shared/spellCombatRoles.ts, wired in src/shared/spellSetSuggest.ts;
// fork #13). The owner, 2026-11-30: "Damage is really combat mode where I put direct damage, dots,
// aoe, debuff, dispell, cures, haste, regen, heals", and "You can't switch spell sets in combat."
//
// THE CLAIM UNDER TEST: the Combat set is damage round 1 (the best DD, DoT and AE), then one gem
// per role in the order slow, malo, cripple, dispel, cure, haste, regen, heal, pet (skipping what
// the classes cannot cast), then the later damage rounds, then the other cure kinds. A class with
// many damage spells still gets its slow, cure and heal before any second damage pick. Checked
// against the owner's own WAR/SHM/MNK sets at 50 and 33.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { UnlockSpell } from '../src/shared/levelUnlocks'
import type { LineRefPick } from '../src/shared/spellLineRef'
import { buildLevelUnlocks } from '../src/main/data/levelUnlocks'
import { combatGemOrder, combatRoles } from '../src/shared/spellCombatRoles'
import { suggestSpellSet } from '../src/shared/spellSetSuggest'

const REAL = buildLevelUnlocks()
const combat = (classes: string[], level: number): { name: string; why: string }[] =>
  suggestSpellSet(REAL, classes as never, level, { kind: 'damage' }).gems.map((g) => ({ name: g.name, why: g.why }))

test("the owner's WAR/SHM/MNK at 50: damage round 1, the roles in order, then damage round 2", () => {
  assert.deepEqual(
    combat(['WAR', 'SHM', 'MNK'], 50).map((g) => `${g.name}: ${g.why}`),
    [
      'Shock of Venom: DD #1',
      'Envenomed Bolt: DoT #1',
      'Gale of Poison: AOE #1',
      "Togor's Insects: Slow",
      'Malosi: Malo',
      'Incapacitate: Cripple',
      'Nullify Magic: Dispel',
      'Counteract Poison: Cure poison',
      'Alacrity: Haste',
      'Chloroplast: Regen',
      "Kragg's Salve: Heal",
      'Frenzied Spirit: Pet',
      'Blizzard Blast: DD #2',
      'Plague: DoT #2'
    ]
  )
})

test("the owner's WAR/SHM/MNK at 33: the strongest malo (Malaisement over Malaise) and the cripple", () => {
  const roles = combat(['WAR', 'SHM', 'MNK'], 33).filter((g) => !g.why.includes('#'))
  assert.deepEqual(
    roles.map((g) => g.name),
    ["Tagar's Insects", 'Malaisement', 'Listless Power', 'Cancel Magic', 'Counteract Poison', 'Quickness', 'Regeneration', 'Greater Healing', 'Companion Spirit']
  )
})

test('a damage-heavy combo still gets its slow, cure and heal before any second damage pick', () => {
  const gems = combat(['WIZ', 'NEC', 'SHM'], 50)
  const at = (why: string): number => gems.findIndex((g) => g.why === why)
  const second = gems.findIndex((g) => /#[2-9]/.test(g.why))
  for (const why of ['Slow', 'Cure poison', 'Heal']) {
    assert.ok(at(why) >= 0, `${why} is in the set`)
    assert.ok(second < 0 || at(why) < second, `${why} comes before the second damage round`)
  }
  assert.equal(gems.length, 14)
})

test('the Heals set gets no role gems', () => {
  const s = suggestSpellSet(REAL, ['WAR', 'SHM', 'MNK'] as never, 50, { kind: 'heal' })
  assert.ok(s.gems.every((g) => g.why.includes('#')), s.gems.map((g) => g.why).join(', '))
})

// ---- the rule on made-up rows -------------------------------------------------------------------

const spell = (name: string, extra: Partial<UnlockSpell>): UnlockSpell => ({ name, at: [{ cls: 'SHM', level: 10 }], ...extra })
const row = (name: string, category: LineRefPick['category'], gainedAt = 10, line?: string): [string, LineRefPick] => [
  name,
  { name, category, gainedAt, classes: ['SHM'], ...(line === undefined ? {} : { line }) }
]
const grant = (key: string, amount: number): NonNullable<UnlockSpell['grants']>[number] =>
  ({ key, amount, percent: false, line: '' }) as never

test('one cure gem prefers poison; the other cure kinds come after every damage pick', () => {
  const spells = [
    spell('Cure Disease', { grants: [grant('DISEASE_COUNTER', -9)] }),
    spell('Cure Poison', { grants: [grant('POISON_COUNTER', -4)] }),
    spell('Remove Curse', { grants: [grant('CURSE_COUNTER', -4)] })
  ]
  const rows = new Map([row('Cure Disease', 'other'), row('Cure Poison', 'other'), row('Remove Curse', 'other')])
  const r = combatRoles(spells, rows, { heal: [], hot: [] }, new Set())
  assert.deepEqual(r.first.map((g) => `${g.name}: ${g.why}`), ['Cure Poison: Cure poison'])
  assert.deepEqual(r.later.map((g) => g.why), ['Cure disease', 'Remove curse'])
})

test('no role for a blind, a short heal over time, a pet buff or a damage spell already taken', () => {
  const spells = [
    spell('Flash', { line: 'Flash of Light line (blind)', grants: [grant('ATTACK', -5)] }),
    spell('Snare HoT', { durationMs: 24_000 }),
    spell('Pet Haste', { targetType: 'Pet', grants: [grant('HASTE', 20)] }),
    spell('Bug Slow', { grants: [grant('HASTE', -30)] })
  ]
  const rows = new Map([row('Flash', 'debuff'), row('Snare HoT', 'hot'), row('Pet Haste', 'buff'), row('Bug Slow', 'debuff')])
  assert.deepEqual(combatRoles(spells, rows, { heal: [], hot: [] }, new Set(['Bug Slow'])), { first: [], later: [] })
})

test('the gem order: round 1, the roles, the later rounds, the other cures', () => {
  const damage = [
    { gem: 'DD1', place: 1 },
    { gem: 'DoT1', place: 1 },
    { gem: 'DD2', place: 2 }
  ]
  assert.deepEqual(combatGemOrder(damage, { first: ['Slow', 'Heal'], later: ['Cure disease'] }), ['DD1', 'DoT1', 'Slow', 'Heal', 'DD2', 'Cure disease'])
})
