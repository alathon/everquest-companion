// Which classes have each Archetype AA (src/shared/aaArchetypeClasses.ts), from the game's
// /alternateadv list runs of 2026-11-25, and the Archetype tab's My classes filter over it.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ARCHETYPE_BY_CLASS, IN_EVERY_RUN, WAR_OR_MNK_UNSPLIT, archetypeFit, archetypeRows } from '../src/shared/aaArchetypeClasses'
import { AA_TABLE } from '../src/shared/aaTable.generated'
import { aaSectionRows, rankAas } from '../src/shared/aaRanks'
import type { AASpendEvent } from '../src/shared/types'

const WIKI = new Set(AA_TABLE.filter((r) => r.section === 'archetype').map((r) => r.name))
const MAPPED = [...WAR_OR_MNK_UNSPLIT, ...IN_EVERY_RUN, ...Object.values(ARCHETYPE_BY_CLASS).flat()]

test('every name in the map is a wiki Archetype row, and every wiki Archetype row was in some run', () => {
  for (const name of MAPPED) assert.ok(WIKI.has(name), name)
  for (const name of WIKI) assert.ok(MAPPED.includes(name), name)
})

test("each class has exactly the run's list (MEASURED.md counts), no name twice", () => {
  const counts = Object.fromEntries(Object.entries(ARCHETYPE_BY_CLASS).map(([c, names]) => [c, names.length]))
  assert.deepEqual(counts, { WAR: 6, MNK: 6, SHM: 19, SHD: 13, WIZ: 14, NEC: 19, PAL: 13, RNG: 19, ROG: 2, DRU: 21, ENC: 17, MAG: 16, BRD: 12, BST: 17, BER: 2, CLR: 17 })
  for (const [c, names] of Object.entries(ARCHETYPE_BY_CLASS)) assert.equal(new Set(names).size, names.length, c)
  assert.equal(WAR_OR_MNK_UNSPLIT.length, 9)
  // The fresh character's ENC WAR and ENC MNK runs, less ENC WIZ.
  assert.deepEqual([...ARCHETYPE_BY_CLASS.WAR].sort(), ['Ambidexterity', 'Burst of Power', 'Double Riposte', 'Finishing Blow', 'Improved Bash', 'Rampage'])
  assert.deepEqual([...ARCHETYPE_BY_CLASS.MNK].sort(), ['Acrobatics', 'Ambidexterity', 'Double Riposte', 'Finishing Blow', 'Intimidation', 'Point Blank Fire'])
})

test("WAR and MNK split; the melee nine may apply only beside a class seen with them; Physical Enhancement is everyone's", () => {
  assert.equal(archetypeFit('Rampage', ['WAR', 'SHM']), 'mine')
  assert.equal(archetypeFit('Point Blank Fire', ['MNK']), 'mine')
  assert.equal(archetypeFit('Rampage', ['MNK']), 'other', 'Monk has no Rampage')
  assert.equal(archetypeFit('Acrobatics', ['WAR']), 'other', 'Warrior has no Acrobatics')
  assert.equal(archetypeFit('Rampage', ['BER']), 'mine', "Daybreak's 10-22 notes")
  assert.equal(archetypeFit('Rampage', ['SHM', 'CLR']), 'mayApply')
  assert.equal(archetypeFit('Rampage', ['WIZ', 'ENC']), 'other', 'measured without WAR and MNK')
  assert.equal(archetypeFit('Physical Enhancement', ['ENC']), 'mine')
  assert.equal(archetypeFit('Exodus', ['WIZ']), 'mine')
  assert.equal(archetypeFit('Exodus', ['SHM', 'WAR']), 'other')
  assert.equal(archetypeFit("Thiefs Intuition", ['ROG']), 'mine', 'apostrophes do not count')
  assert.equal(archetypeFit('A New Archetype AA', ['ROG']), 'mayApply', 'never measured')
})

test('My classes on the owner\'s WAR/SHM/MNK: the shaman list and the ten; a rank held always shows', () => {
  const spends: AASpendEvent[] = [{ ts: 1, ability: 'Exodus', cost: 9 }]
  const rows = aaSectionRows(rankAas(spends, {}), 'archetype')
  const mine = archetypeRows(rows, ['WAR', 'SHM', 'MNK'])
  assert.equal(mine.mayApply.length, 0)
  const names = new Set(mine.mine.map((r) => r.row.name))
  assert.equal(names.size, 10 + 19 + 1, 'the ten, the 19 shaman AAs, and Exodus (held)')
  assert.ok(names.has('Exodus') && !names.has('Innate Camouflage'))
  const rogue = archetypeRows(rows, ['ROG', 'BER'])
  assert.deepEqual(rogue.mine.map((r) => r.row.name).sort(), ['Exodus', 'Physical Enhancement', 'Point Blank Fire', 'Rampage', "Thief's Intuition"])
  assert.equal(rogue.mayApply.length, 7, 'the other seven of the melee nine, under May apply')
})

test("MALKIL'S RNG/WIZ/MAG window (2026-12-01): exactly its 27 Archetype rows are his, nothing left under May apply", () => {
  const window = [
    'Ambidexterity', "Companion's Discipline", 'Critical Affliction', 'Destructive Cascade', 'Destructive Fury', 'Double Riposte', 'Exodus', 'Finishing Blow',
    'Fury of Magic', 'Healing Adept', 'Healing Gift', 'Innate Camouflage', 'Mass Group Buff', 'Master of All', 'Mastery of the Past', 'Mend Companion',
    'Mental Clarity', 'Mnemonic Retention', 'Persistent Casting', 'Pet Affinity', 'Physical Enhancement', 'Point Blank Fire', 'Quick Damage',
    'Spell Casting Deftness', 'Spell Casting Mastery', 'Spell Casting Reinforcement', 'Spell Casting Subtlety'
  ]
  const rows = archetypeRows(aaSectionRows(rankAas([], {}), 'archetype'), ['RNG', 'WIZ', 'MAG'])
  assert.deepEqual(rows.mine.map((r) => r.row.name).sort(), [...window].sort())
  assert.equal(rows.mayApply.length, 0)
  for (const name of ['Acrobatics', 'Burst of Power', 'Improved Bash', 'Intimidation', 'Rampage']) assert.equal(archetypeFit(name, ['RNG']), 'other', name)
  assert.equal(archetypeFit('Rampage', ['RNG', 'SHM']), 'mayApply', 'the Shaman is still measured only beside WAR and MNK')
})
