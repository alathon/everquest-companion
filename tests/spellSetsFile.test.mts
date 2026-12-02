// THE GAME'S SAVED SPELL SETS (src/shared/spellSetsFile.ts; fork #13 P0, read only).
//
// The fixture is written here from the format measured on 2026-11-29
// (docs/community/plans/BASICALLY_DONE/2026-11-29-spell-sets.md), not copied from a player's file: the inuse lines
// for every slot first, then each used slot's name and fourteen gems, CRLF, other sections around.

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseSpellSets, similarSets, spellSetRows, SPELL_SET_SLOTS } from '../src/shared/spellSetsFile'

function fixture(): string {
  const lines = ['[HotButtons]', 'Page1Button1=B0,@-1,0000000000000000,0,,', '[SpellLoadouts]']
  for (let n = 1; n <= SPELL_SET_SLOTS; n++) lines.push(`SpellLoadout${String(n)}.inuse=${n <= 4 ? '1' : '0'}`)
  const sets: [string, number[]][] = [
    ['Buffs', [158, 170, 61, 60, 154, -1, -1, -1, -1, -1, -1, -1, -1, -1]],
    ['Buffs copy', [170, 158, 154, 61, 60, -1, -1, -1, -1, -1, -1, -1, -1, -1]],
    ['Group: Nukes', [93, 94, 95, 96, 97, 98, -1, -1, -1, -1, -1, -1, -1, -1]],
    ['raid nukes', [93, 94, 95, 96, 74012, 74067, -1, -1, -1, -1, -1, -1, -1, -1]]
  ]
  sets.forEach(([name, gems], i) => {
    lines.push(`SpellLoadout${String(i + 1)}.name=${name}`)
    gems.forEach((g, k) => lines.push(`SpellLoadout${String(i + 1)}.slot${String(k + 1)}=${String(g)}`))
  })
  lines.push('[Socials]', 'Page2Button1Name=Assist', '')
  return lines.join('\r\n')
}

test('reads every used, named slot with its gems as spell ids, empty gems as null', () => {
  const sets = parseSpellSets(fixture())
  assert.deepEqual(
    sets.map((s) => s.name),
    ['Buffs', 'Buffs copy', 'Group: Nukes', 'raid nukes']
  )
  assert.equal(sets[0].slot, 1)
  assert.equal(sets[0].gems.length, 14)
  assert.deepEqual(sets[0].gems.slice(0, 6), [158, 170, 61, 60, 154, null])
  assert.equal(sets[3].gems[5], 74067)
})

test('names keep spaces, colons and case; nothing outside the section is read', () => {
  const sets = parseSpellSets(fixture())
  assert.ok(sets.some((s) => s.name === 'Group: Nukes'))
  const none = parseSpellSets('[Socials]\r\nSpellLoadout1.inuse=1\r\nSpellLoadout1.name=Nope\r\n')
  assert.deepEqual(none, [])
})

test('a slot marked not in use, or with no name, is not a set; junk lines are skipped', () => {
  const text = [
    '[SpellLoadouts]',
    'SpellLoadout1.inuse=0',
    'SpellLoadout1.name=Old',
    'SpellLoadout2.inuse=1',
    'SpellLoadout3.inuse=1',
    'SpellLoadout3.name=Kept',
    'SpellLoadout3.slot2=12',
    'SpellLoadout3.slot3=abc',
    'SpellLoadout61.inuse=1',
    'SpellLoadout61.name=Past the limit'
  ].join('\n')
  const sets = parseSpellSets(text)
  assert.deepEqual(sets, [{ slot: 3, name: 'Kept', gems: [null, 12] }])
})

test('similar sets: same spells in other gems are a duplicate, one or two apart are near', () => {
  const pairs = similarSets(parseSpellSets(fixture()))
  assert.deepEqual(pairs, [
    { a: 'Buffs', b: 'Buffs copy', apart: 0 },
    { a: 'Group: Nukes', b: 'raid nukes', apart: 2 }
  ])
  assert.deepEqual(similarSets(parseSpellSets(fixture()), 0), [{ a: 'Buffs', b: 'Buffs copy', apart: 0 }])
})

test('rows name the spells from the lookup and fall back to the id', () => {
  const sets = parseSpellSets(fixture())
  const file = { file: 'A_b_LO1.ini', character: 'A', server: 'b', loadout: 1, mtimeMs: 0, sets }
  const rows = spellSetRows(file, { '158': 'Stamina', '170': 'Alacrity' })
  assert.deepEqual(rows[0].spells.slice(0, 3), ['Stamina', 'Alacrity', 'spell #61'])
  assert.equal(rows[0].emptyGems, 9)
})
