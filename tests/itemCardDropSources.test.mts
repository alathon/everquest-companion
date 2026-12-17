// The item card's "Dropped by" lines (PR #36, alathon): shared/planner/sourceText.ts cardDrops over both witnesses.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cardDrops } from '../src/shared/planner/sourceText.ts'
import type { ItemSource } from '../src/shared/itemSources.ts'

const source = (mob: string, zones: string[] = [], levelText?: string): ItemSource => ({ mob, zones, ...(levelText === undefined ? {} : { levelText }) })

test('an item page alone names its droppers, with the zone when it states one', () => {
  const drops = cardDrops([], [{ mob: 'a test keeper', zone: 'Test Zone' }, { mob: 'a wandering test keeper' }], 4)
  assert.deepEqual(drops.lines.map((l) => l.text), ['Test Zone · a test keeper', 'a wandering test keeper'])
  assert.equal(drops.total, 2)
})

test('the mob database alone names them too, with the level', () => {
  const drops = cardDrops([source('a test guard', ['Test Keep'], '47')], undefined, 4)
  assert.deepEqual(drops.lines, [{ text: 'Test Keep · a test guard (lvl 47)', mob: 'a test guard' }])
})

test('the expansion named is one still to come: a revamp of a Classic zone names none', () => {
  const revamp: ItemSource = { ...source('a test drake', ['Plane of Hate']), outOfEra: true, eraTag: 'FearHateRevamp' }
  assert.equal(cardDrops([revamp], undefined, 4).lines[0].text, 'Plane of Hate · a test drake (a later expansion)')
})

test('the droppers both pages name come first, and the one only a mob page names comes last', () => {
  const drops = cardDrops([source('a test succulent', ['Test Zone']), source('a test rhino', ['Test Zone'])], [{ mob: 'a test rhino' }, { mob: 'a test calf' }], 4)
  assert.deepEqual(drops.lines.map((l) => l.mob), ['a test rhino', 'a test calf', 'a test succulent'])
})

test('a dropper not in the game yet comes after those that are, with its expansion', () => {
  const kael: ItemSource = { ...source('a test protector', ['Kael Drakkel']), outOfEra: true, eraTag: 'Velious' }
  const drops = cardDrops([kael, source('a test rat', ['The Plane of Hate'])], [{ mob: 'a test protector' }], 4)
  assert.deepEqual(drops.lines.map((l) => l.text), ['The Plane of Hate · a test rat', 'Kael Drakkel · a test protector (Velious)'])
})

test('the list is cut at the cap and counts the rest; a mob of many zones names three', () => {
  const many = Array.from({ length: 7 }, (_, i) => source(`test dropper ${String(i)}`))
  assert.equal(cardDrops(many, undefined, 4).lines.length, 4)
  assert.equal(cardDrops(many, undefined, 4).total, 7)
  assert.equal(cardDrops([source('a test wolf', ['A', 'B', 'C', 'D', 'E'])], undefined, 4).lines[0].text, 'A, B, C +2 · a test wolf')
})

test('two pages of one mob are one line, and nothing known is nothing to draw', () => {
  assert.equal(cardDrops([source('a test wolf', ['A']), source('a test wolf', ['A'])], undefined, 4).total, 1)
  assert.equal(cardDrops([], undefined, 4).total, 0)
  assert.equal(cardDrops([], [], 4).total, 0)
})
