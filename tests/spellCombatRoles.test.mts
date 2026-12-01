// THE SUGGESTED COMBAT SET (src/shared/spellCombatRoles.ts, wired in src/shared/spellSetSuggest.ts;
// fork #13). The owner, 2026-11-30: "Damage is really combat mode where I put direct damage, dots,
// aoe, debuff, dispell, cures, haste, regen, heals", "You can't switch spell sets in combat.", "for
// DOT's you want to put all the highest ones you have from different lines, like i do (disease,
// poison, curse)" and "yes odium is a DOT".
//
// THE CLAIM UNDER TEST: the Combat set is damage round 1 (the best DD, the best DoT of each kind,
// the best AE), then one gem per role in the order slow, malo, cripple, dispel, cure, haste, regen,
// heal, pet (skipping what the classes cannot cast), then the later damage rounds, then the other
// cure kinds. The DoT kinds take only the room the roles leave, so a class with many damage spells
// still gets every role before any later damage pick. Checked against the owner's own WAR/SHM/MNK
// sets at 50 and 33.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { UnlockSpell } from '../src/shared/levelUnlocks'
import type { SpellResistTable } from '../src/shared/resistTypes'
import type { LineRefPick } from '../src/shared/spellLineRef'
import { buildLevelUnlocks, resetLevelUnlocksCache } from '../src/main/data/levelUnlocks'
import { combatGemOrder, combatRoles, dotKind } from '../src/shared/spellCombatRoles'
import { spellCanonKey } from '../src/shared/spellKey'
import { suggestSpellSet } from '../src/shared/spellSetSuggest'

const REAL = buildLevelUnlocks()
const combatOf = (data: typeof REAL, classes: string[], level: number): { name: string; why: string; line?: string }[] =>
  suggestSpellSet(data, classes as never, level, { kind: 'damage' }).gems.map((g) => ({ name: g.name, why: g.why, ...(g.line === undefined ? {} : { line: g.line }) }))
const combat = (classes: string[], level: number): { name: string; why: string; line?: string }[] => combatOf(REAL, classes, level)

/**
 * Odium's row as the client's spells_us.txt states it (spell 4093, read off the owner's install
 * 2026-11-30): `2|0|-217|0|103|325`, 217 plus twice the level capped at 325, every tick for five
 * ticks, checked against magic. The wiki page lists only `Increase Curse Counter by 8`, so without
 * this row the catalog has no figure for it (shared/spellMetrics.ts, JOS-396).
 */
const ODIUM_CLIENT: SpellResistTable = {
  [spellCanonKey('Odium')]: {
    id: 4093,
    axis: 'magic',
    resistAdj: 0,
    castMs: 3000,
    recastMs: 6000,
    mana: 409,
    targetType: 5,
    goodEffect: false,
    durationFormula: 7,
    durationValue: 5,
    hp: [{ base: -217, max: 325, calc: 103, perTick: true }],
    hpDuration: { formula: 7, value: 5 }
  }
}

/** The catalog folded with Odium's client row, the way the app folds it on a machine with the game. */
function withOdiumRow(): typeof REAL {
  try {
    return buildLevelUnlocks(ODIUM_CLIENT)
  } finally {
    resetLevelUnlocksCache()
  }
}

test("the owner's WAR/SHM/MNK at 50, catalog alone: one DoT per kind, the roles in order, then damage round 2", () => {
  assert.deepEqual(
    combat(['WAR', 'SHM', 'MNK'], 50).map((g) => `${g.name}: ${g.why}`),
    [
      'Shock of Venom: DD #1',
      'Envenomed Bolt: DoT #1, poison',
      'Plague: DoT #2, disease',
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
      'Blizzard Blast: DD #2'
    ]
  )
})

test('Odium is a DoT wherever the client row is read: in the DoT table, the curse DoT of the Combat set', () => {
  const data = withOdiumRow()
  const odium = data.spells.find((s) => s.name === 'Odium')
  assert.equal(odium?.upgradeCategory, 'dot')
  assert.equal(odium?.resist, 'magic')
  assert.ok((odium?.metrics?.damage ?? 0) > 0 && odium?.metrics?.dot === true, 'a per-tick damage figure')
  // His "Damage" set at 50 holds Envenomed Bolt, Odium and Plague: poison, curse, disease.
  assert.deepEqual(
    combatOf(data, ['WAR', 'SHM', 'MNK'], 50).map((g) => `${g.name}: ${g.why}`),
    [
      'Shock of Venom: DD #1',
      'Envenomed Bolt: DoT #1, poison',
      'Odium: DoT #2, curse',
      'Plague: DoT #3, disease',
      'Gale of Poison: AOE #1',
      "Togor's Insects: Slow",
      'Malosi: Malo',
      'Incapacitate: Cripple',
      'Nullify Magic: Dispel',
      'Counteract Poison: Cure poison',
      'Alacrity: Haste',
      'Chloroplast: Regen',
      "Kragg's Salve: Heal",
      'Frenzied Spirit: Pet'
    ]
  )
})

test("the owner's WAR/SHM/MNK at 33: a disease and a poison DoT, the strongest malo and the cripple", () => {
  const gems = combat(['WAR', 'SHM', 'MNK'], 33)
  assert.deepEqual(
    gems.filter((g) => g.why.startsWith('DoT')).map((g) => `${g.name}: ${g.why}`),
    ['Scourge: DoT #1, disease', 'Envenomed Breath: DoT #2, poison']
  )
  assert.deepEqual(
    gems.filter((g) => !g.why.includes('#')).map((g) => g.name),
    ["Tagar's Insects", 'Malaisement', 'Listless Power', 'Cancel Magic', 'Counteract Poison', 'Quickness', 'Regeneration', 'Greater Healing', 'Companion Spirit']
  )
})

for (const [label, data] of [
  ['catalog alone', REAL],
  ['with the client row', withOdiumRow()]
] as const) {
  test(`a damage-heavy combo (${label}): one DoT per kind and line in round 1, every role before any later damage pick`, () => {
    const gems = combatOf(data, ['WIZ', 'NEC', 'SHM'], 50)
    assert.equal(gems.length, 14)
    const isRole = (g: { why: string }): boolean => !g.why.includes('#')
    const firstRole = gems.findIndex(isRole)
    const round1 = gems.slice(0, firstRole)
    const dots = round1.filter((g) => g.why.startsWith('DoT'))
    assert.ok(dots.length >= 3, round1.map((g) => g.why).join(', '))
    const kinds = dots.map((g) => g.why.split(', ')[1])
    assert.equal(new Set(kinds).size, kinds.length, `one DoT per kind: ${kinds.join(', ')}`)
    const lines = dots.flatMap((g) => (g.line === undefined ? [] : [g.line]))
    assert.equal(new Set(lines).size, lines.length, 'one DoT per line')
    assert.deepEqual(round1.filter((g) => !g.why.startsWith('DoT')).map((g) => g.why), ['DD #1', 'AOE #1'])
    // The roles are one block straight after round 1, and none was crowded out.
    const roles = gems.filter(isRole)
    assert.deepEqual(gems.slice(firstRole, firstRole + roles.length), roles)
    for (const why of ['Slow', 'Malo', 'Cripple', 'Cure poison', 'Heal', 'Pet']) assert.ok(roles.some((g) => g.why === why), `${why} is in the set`)
  })
}

test('the Heals set gets no role gems and names no DoT kind', () => {
  const s = suggestSpellSet(REAL, ['WAR', 'SHM', 'MNK'] as never, 50, { kind: 'heal' })
  assert.ok(s.gems.every((g) => g.why.includes('#') && !g.why.includes(',')), s.gems.map((g) => g.why).join(', '))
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

test("the regen rule's minute is spellMetrics' one copy: a minute or more, or no known length, is a regen", () => {
  // A HoT row is filed only with a duration or `Permanent`, so no known length is the permanent
  // case: a rate with no end, which spellMetrics' rider rule already counted as lasting.
  const spells = [spell('Minute HoT', { durationMs: 60_000 }), spell('Permanent HoT', {}), spell('Short HoT', { durationMs: 54_000 })]
  for (const s of spells) {
    const rows = new Map([row(s.name, 'hot')])
    const r = combatRoles([s], rows, { heal: [], hot: [] }, new Set())
    assert.deepEqual(r.first.map((g) => g.why), s.name === 'Short HoT' ? [] : ['Regen'], s.name)
  }
})

test("a DoT's kind: its counter, else the client's resist, else its line's word, else none", () => {
  // Odium: a curse counter, checked against magic. The counter is the kind.
  assert.equal(dotKind({ grants: [grant('CURSE_COUNTER', 8)], resist: 'magic', line: 'Curse line' }), 'curse')
  assert.equal(dotKind({ grants: [grant('DISEASE_COUNTER', 9), grant('HP_ON_CAST', -60)] }), 'disease')
  assert.equal(dotKind({ resist: 'fire', line: 'Arrow line (fire DD + DoT)' }), 'fire')
  assert.equal(dotKind({ line: 'Fire DoT (Heat Blood line)' }), 'fire')
  assert.equal(dotKind({ line: 'Darkness (magic DoT + snare)' }), 'magic')
  // "Curse" in a line name is not a curse counter: Vampiric Curse is a magic drain.
  assert.equal(dotKind({ line: 'Life Drain (Leach / Vampiric Curse line)' }), undefined)
  assert.equal(dotKind({ resist: 'magic', line: 'Life Drain (Leach / Vampiric Curse line)' }), 'magic')
  // A cure lowers a counter; only a counter laid on is a kind.
  assert.equal(dotKind({ grants: [grant('POISON_COUNTER', -4)] }), undefined)
})

test('the gem order: round 1 (one DoT per kind), the roles, the later rounds, the other cures', () => {
  const damage = [
    { gem: 'DD1', tab: 'dd', place: 1 },
    { gem: 'Poison1', tab: 'dot', place: 1, kind: 'poison' as const },
    { gem: 'AE1', tab: 'aoe', place: 1 },
    { gem: 'DD2', tab: 'dd', place: 2 },
    { gem: 'Poison2', tab: 'dot', place: 2, kind: 'poison' as const },
    { gem: 'Curse', tab: 'dot', place: 3, kind: 'curse' as const },
    { gem: 'Unnamed1', tab: 'dot', place: 4 },
    { gem: 'Unnamed2', tab: 'dot', place: 5 }
  ]
  const roles = { first: ['Slow', 'Heal'], later: ['Cure disease'] }
  assert.deepEqual(combatGemOrder(damage, roles), ['DD1', 'Poison1', 'Curse', 'Unnamed1', 'AE1', 'Slow', 'Heal', 'DD2', 'Poison2', 'Unnamed2', 'Cure disease'])
  // Seven gems: DD, AE and the two roles leave room for three DoTs; with six, two.
  assert.deepEqual(combatGemOrder(damage, roles, 7).slice(0, 7), ['DD1', 'Poison1', 'Curse', 'Unnamed1', 'AE1', 'Slow', 'Heal'])
  assert.deepEqual(combatGemOrder(damage, roles, 6), ['DD1', 'Poison1', 'Curse', 'AE1', 'Slow', 'Heal', 'Unnamed1', 'DD2', 'Poison2', 'Unnamed2', 'Cure disease'])
  // No room at all still keeps the best DoT in round 1, as before.
  assert.deepEqual(combatGemOrder(damage, roles, 2).slice(0, 3), ['DD1', 'Poison1', 'AE1'])
})
