// THE NEWEST-IN-EACH-LINE REFERENCE (src/shared/spellLineRef.ts; fork #13, 2026-11-29: "a
// reference with the spell lines showing the most recent spells you can memorize").
//
// THE CLAIM UNDER TEST: for the classes and level asked, one row per line, the highest rung you can
// cast; classes merge (a rung one of your classes has outgrown is hidden for all of them); each row
// names the next rung and its level; an out-of-era successor hides nothing.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { UnlockSpell } from '../src/shared/levelUnlocks'
import type { UpgradeCategory } from '../src/shared/spellUpgrade'
import { spellLineReference } from '../src/shared/spellLineRef'

function row(
  name: string,
  at: { cls: string; level: number }[],
  category: UpgradeCategory,
  extra: Partial<UnlockSpell> = {}
): UnlockSpell {
  return { name, at, upgradeCategory: category, ...extra } as UnlockSpell
}

const CORPUS = [
  // A cleric heal ladder and a shaman one that share a rung.
  row('Minor Healing', [{ cls: 'CLR', level: 1 }, { cls: 'SHM', level: 1 }], 'heal', { line: 'Heal line' }),
  row('Light Healing', [{ cls: 'CLR', level: 4 }, { cls: 'SHM', level: 9 }], 'heal', {
    line: 'Heal line',
    replaces: [{ name: 'Minor Healing', cls: 'CLR' }, { name: 'Minor Healing', cls: 'SHM' }]
  }),
  row('Healing', [{ cls: 'CLR', level: 10 }, { cls: 'SHM', level: 19 }], 'heal', {
    line: 'Heal line',
    replaces: [{ name: 'Light Healing', cls: 'CLR' }, { name: 'Light Healing', cls: 'SHM' }]
  }),
  row('Greater Healing', [{ cls: 'CLR', level: 20 }, { cls: 'SHM', level: 29 }], 'heal', {
    line: 'Heal line',
    replaces: [{ name: 'Healing', cls: 'CLR' }, { name: 'Healing', cls: 'SHM' }]
  }),
  row('Superior Healing', [{ cls: 'CLR', level: 30 }], 'heal', {
    line: 'Heal line',
    replaces: [{ name: 'Greater Healing', cls: 'CLR' }]
  }),
  // A shaman buff ladder, and a successor the server has not opened.
  row('Spirit of Wolf', [{ cls: 'SHM', level: 9 }], 'buff', { line: 'Movement line' }),
  row('Spirit of the Wolf', [{ cls: 'SHM', level: 60 }], 'buff', {
    line: 'Movement line',
    outOfEra: true,
    replaces: [{ name: 'Spirit of Wolf', cls: 'SHM' }]
  }),
  // A damage ladder and a one-off.
  row('Burst of Flame', [{ cls: 'WIZ', level: 1 }], 'nuke', { line: 'Fire line' }),
  row('Flame Shock', [{ cls: 'WIZ', level: 16 }], 'nuke', {
    line: 'Fire line',
    replaces: [{ name: 'Burst of Flame', cls: 'WIZ' }]
  }),
  row('Gate', [{ cls: 'WIZ', level: 4 }, { cls: 'CLR', level: 5 }], 'other')
]

const names = (r: ReturnType<typeof spellLineReference>): string[] =>
  r.groups.flatMap((g) => g.picks.map((p) => p.name))

test('one class: the highest castable rung of each line, and the next rung with its level', () => {
  const ref = spellLineReference(CORPUS, ['CLR'], 15)
  assert.deepEqual(names(ref), ['Healing', 'Gate'])
  const healing = ref.groups[0].picks[0]
  assert.equal(ref.groups[0].label, 'Heals')
  assert.deepEqual(healing.next, { name: 'Greater Healing', level: 20, cls: 'CLR' })
  assert.deepEqual(healing.classes, ['CLR'])
})

test('reincarnation: classes merge, and a rung one class has outgrown is hidden for the other', () => {
  // A cleric / shaman at 30: the shaman's own top heal is Greater Healing (29), the cleric's is
  // Superior Healing (30), which replaces it. One character, one bar: only Superior Healing shows.
  const ref = spellLineReference(CORPUS, ['CLR', 'SHM'], 30)
  const heals = ref.groups.find((g) => g.role === 'heal')
  assert.deepEqual(heals?.picks.map((p) => p.name), ['Superior Healing'])
  // Gate is cast by the cleric only (no wizard here), so its classes are the cleric alone.
  const gate = ref.groups.flatMap((g) => g.picks).find((p) => p.name === 'Gate')
  assert.deepEqual(gate?.classes, ['CLR'])
  assert.equal(ref.casters, 2)
})

test('a successor out of era hides nothing and is not offered as next', () => {
  const ref = spellLineReference(CORPUS, ['SHM'], 60)
  const wolf = ref.groups.find((g) => g.role === 'buff')?.picks[0]
  assert.equal(wolf?.name, 'Spirit of Wolf')
  assert.equal(wolf?.next, undefined)
})

test('next is not offered above the cap', () => {
  const ref = spellLineReference(CORPUS, ['CLR'], 25, { cap: 25 })
  const greater = ref.groups[0].picks.find((p) => p.name === 'Greater Healing')
  assert.ok(greater)
  assert.equal(greater.next, undefined)
  const open = spellLineReference(CORPUS, ['CLR'], 25, { cap: 50 })
  assert.equal(open.groups[0].picks[0].next?.name, 'Superior Healing')
})

test('groups follow the role order; linesOnly drops one-offs; no classes gives nothing', () => {
  const ref = spellLineReference(CORPUS, ['WIZ', 'SHM'], 20)
  assert.deepEqual(ref.groups.map((g) => g.label), ['Buffs', 'Heals', 'Damage', 'Other'])
  assert.ok(names(ref).includes('Flame Shock') && !names(ref).includes('Burst of Flame'))
  const lined = spellLineReference(CORPUS, ['WIZ', 'SHM'], 20, { linesOnly: true })
  assert.ok(!names(lined).includes('Gate'))
  assert.deepEqual(spellLineReference(CORPUS, [], 20), { groups: [], count: 0, casters: 0 })
})

test('a name the catalog lists twice is one row', () => {
  const twice = [...CORPUS, row('Gate', [{ cls: 'WIZ', level: 4 }], 'other')]
  const ref = spellLineReference(twice, ['WIZ'], 10)
  assert.equal(names(ref).filter((n) => n === 'Gate').length, 1)
})

test('situational buffs (invis, levitate, vision, breath) sit under Utility, not Buffs, and never in the Buff set', async () => {
  const { buildLevelUnlocks } = await import('../src/main/data/levelUnlocks')
  const { suggestSpellSet } = await import('../src/shared/spellSetSuggest')
  const real = buildLevelUnlocks()
  const ref = spellLineReference(real.spells, ['WAR', 'SHM', 'MNK'] as never, 50)
  const names = (role: string): string[] => ref.groups.find((g) => g.role === role)?.picks.map((p) => p.name) ?? []
  // The owner's own list (2026-11-30).
  for (const n of ['Levitate', 'Invisibility', 'Invisibility versus Animals', 'Assiduous Vision', 'Ultravision', 'Enduring Breath', 'Spirit Sight']) {
    assert.ok(names('utility').includes(n), `${n} is utility`)
    assert.ok(!names('buff').includes(n), `${n} is not under Buffs`)
  }
  // A run-speed buff whose line note says "ultravision" stays a buff.
  assert.ok(names('buff').includes('Pack Shrew'))
  assert.equal(ref.groups.at(-1)?.role, 'utility')
  const set = suggestSpellSet(real, ['WAR', 'SHM', 'MNK'] as never, 50, { kind: 'buff' })
  assert.ok(set !== null && set.gems.every((g) => !names('utility').includes(g.name)))
})
