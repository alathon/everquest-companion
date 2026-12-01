// THE NEWEST RUNG OF A LINE (src/shared/spellRungs.ts): the app's one rule, read by the Lines list,
// the suggested sets and the Spellbook's Newest only.
//
// THE CLAIM UNDER TEST: a row is superseded for a class when a rung of that class's ladder that the
// class can CAST at the level replaces it, or when the class casts a higher rung of the same shipped
// line; judged per class. The forward ladder is the same edges read the other way, built once per
// catalog, with out-of-era rungs replacing nothing.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { UnlockSpell } from '../src/shared/levelUnlocks'
import type { UpgradeCategory } from '../src/shared/spellUpgrade'
import { forwardLadder, rungsAbove, supersededKeys } from '../src/shared/spellRungs'

/** One row as the unlock dataset carries it: who gains it, what it is, what it replaces. */
function row(
  name: string,
  at: { cls: string; level: number }[],
  category: UpgradeCategory,
  extra: Partial<UnlockSpell> = {}
): UnlockSpell {
  return { name, at, upgradeCategory: category, ...extra } as UnlockSpell
}

/** The owner's enchanter ladders, the rungs around his level. */
const ENC = [
  row('Tashan', [{ cls: 'ENC', level: 4 }], 'debuff', { line: 'Tash line' }),
  row('Tashani', [{ cls: 'ENC', level: 18 }], 'debuff', { line: 'Tash line', replaces: [{ name: 'Tashan', cls: 'ENC' }] }),
  row('Tashania', [{ cls: 'ENC', level: 41 }], 'debuff', { line: 'Tash line', replaces: [{ name: 'Tashani', cls: 'ENC' }] })
]

test('a successor you cannot cast yet supersedes nothing', () => {
  // Tashani tops the Tash line at 24 - Tashan is behind it, Tashania is seventeen levels away.
  assert.deepEqual([...supersededKeys(ENC, ['ENC'], 24)], ['Tashan|ENC'])
  // At 41 the ladder moves up one rung.
  assert.deepEqual(new Set(supersededKeys(ENC, ['ENC'], 41)), new Set(['Tashan|ENC', 'Tashani|ENC']))
})

test('superseded is judged PER CLASS: a rung an enchanter has outgrown can still be a shaman`s best', () => {
  const corpus = [
    row('Weaken', [{ cls: 'ENC', level: 1 }, { cls: 'SHM', level: 9 }], 'debuff'),
    row('Enfeeblement', [{ cls: 'ENC', level: 4 }], 'debuff', { replaces: [{ name: 'Weaken', cls: 'ENC' }] })
  ]
  assert.deepEqual([...supersededKeys(corpus, ['ENC', 'SHM'], 24)], ['Weaken|ENC'])
  assert.deepEqual([...supersededKeys(corpus, ['SHM'], 24)], [], 'a class not asked about supersedes nothing')
})

test('the successor must be castable by THAT class: Resist Cold at druid 20 hides nothing from a cleric at 30', () => {
  const corpus = [
    row('Endure Cold', [{ cls: 'CLR', level: 14 }, { cls: 'DRU', level: 9 }], 'buff'),
    row('Resist Cold', [{ cls: 'CLR', level: 38 }, { cls: 'DRU', level: 20 }], 'buff', {
      replaces: [{ name: 'Endure Cold', cls: 'CLR' }, { name: 'Endure Cold', cls: 'DRU' }]
    })
  ]
  assert.deepEqual([...supersededKeys(corpus, ['CLR'], 30)], [])
  assert.deepEqual([...supersededKeys(corpus, ['CLR', 'DRU'], 30)], ['Endure Cold|DRU'])
  assert.deepEqual([...supersededKeys(corpus, ['CLR'], 38)], ['Endure Cold|CLR'])
})

test('a same-level pair that `replaces` cannot order is still outranked by a higher rung of its line', () => {
  // Illusion: Erudite and Illusion: Halfling both come at 12, so neither replaces the other and the
  // next rung replaces only one of them; without the line rule Erudite drew beside Iksar.
  const line = 'Racial illusion line'
  const corpus = [
    row('Illusion: Erudite', [{ cls: 'ENC', level: 12 }], 'buff', { line }),
    row('Illusion: Halfling', [{ cls: 'ENC', level: 12 }], 'buff', { line }),
    row('Illusion: Barbarian', [{ cls: 'ENC', level: 15 }], 'buff', { line, replaces: [{ name: 'Illusion: Halfling', cls: 'ENC' }] }),
    row('Illusion: Iksar', [{ cls: 'ENC', level: 20 }], 'buff', { line, replaces: [{ name: 'Illusion: Barbarian', cls: 'ENC' }] })
  ]
  const at24 = supersededKeys(corpus, ['ENC'], 24)
  assert.ok(at24.has('Illusion: Erudite|ENC') && at24.has('Illusion: Halfling|ENC') && at24.has('Illusion: Barbarian|ENC'))
  assert.ok(!at24.has('Illusion: Iksar|ENC'))
  // Under the top rung, the two at 12 are still a pair: at level 13 both are the line's best.
  assert.deepEqual([...supersededKeys(corpus, ['ENC'], 13)], [])
})

test('a line the shipped file marks a SET holds different spells: Ring of Ro does not hide Ring of Toxxulia', () => {
  const set = { line: 'Ring line (self teleport to a fixed destination)', lineSet: true as const }
  const corpus = [
    row('Ring of Toxxulia', [{ cls: 'DRU', level: 17 }], 'other', set),
    row('Ring of Ro', [{ cls: 'DRU', level: 24 }], 'other', set),
    row('Enchant Clay', [{ cls: 'ENC', level: 7 }], 'other', { line: 'Enchant metal line', lineSet: true }),
    row('Enchant Gold', [{ cls: 'ENC', level: 24 }], 'other', { line: 'Enchant metal line', lineSet: true })
  ]
  assert.deepEqual([...supersededKeys(corpus, ['DRU', 'ENC'], 50)], [])
})

test('the forward ladder: case folded, per class, built once per catalog, out-of-era rungs replace nothing', () => {
  const corpus = [
    ...ENC,
    row('Tashanian', [{ cls: 'ENC', level: 57 }], 'debuff', { replaces: [{ name: 'Tashania', cls: 'ENC' }], outOfEra: true })
  ]
  const ladder = forwardLadder(corpus)
  assert.equal(forwardLadder(corpus), ladder, 'the same catalog reads the same ladder')
  assert.deepEqual(rungsAbove(ladder, 'TASHAN').map((r) => [r.spell.name, r.cls]), [['Tashani', 'ENC']])
  assert.deepEqual(rungsAbove(ladder, 'Tashania'), [], 'the out-of-era Tashanian replaces nothing')
  assert.deepEqual(rungsAbove(ladder, 'Unknown'), [])
})
