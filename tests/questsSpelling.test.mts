// The game's spelling and the wiki's spelling of one item count as one in the Quests tab (owner,
// 2026-12-03: the bank's "Torn, Frost-Covered Book", looted from Lady Vox, read as still needed for
// the wiki's "Torn, Frost covered book"). `questCountKey` is the tab's own join key; the Sky
// reconcile and everything stored keep `itemCountKey`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestEvidence, heldFromRows, inventoryExportFrom, questCountKey } from '../src/shared/quests/questEvidence'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { detailWith, entry, input, step } from './questsGraphFixtures.mts'

const lower = (n: string): string => n.replace(/ \+\d+$/, '').toLowerCase()

test('hyphen, comma, full stop, quote style and case are one spelling; a +N variant folds as before', () => {
  assert.equal(questCountKey('Torn, Frost-Covered Book'), questCountKey('Torn, Frost covered book'))
  assert.equal(questCountKey('Slime Blood of Cazic-Thule'), questCountKey('Slime Blood of Cazic Thule'))
  assert.equal(questCountKey('Falchion of the Koada`Vie'), questCountKey("Falchion of the Koada'vie"))
  assert.equal(questCountKey("Velishoul's Tome Pg.17"), questCountKey("Velishoul's Tome Pg. 17"))
  assert.equal(questCountKey('Sphinx Claw +1'), questCountKey('Sphinx Claw'))
})

test('different words never join: a plural, words run together, another rank, another item', () => {
  assert.notEqual(questCountKey('Bone Chip'), questCountKey('Bone Chips'))
  assert.notEqual(questCountKey('Frostcovered Book'), questCountKey('Frost covered Book'))
  assert.notEqual(questCountKey('Rune of Fortune'), questCountKey('Rune of Fortune II'))
  assert.notEqual(questCountKey('Torn, burnt book'), questCountKey('Torn, Frost covered book'))
})

test('the held rows are filed under the tab key; two spellings of one item sum', () => {
  const rows = [
    { key: 'slime blood of cazic-thule', log: 1, inv: 0, net: 1 },
    { key: 'slime blood of cazic thule', log: 2, inv: 0, net: 2 },
    { key: 'torn, frost-covered book', log: 1, inv: 1, net: 1 }
  ]
  const { held, heldFrom } = heldFromRows(rows, true, { handIns: [], itemKey: lower, fold: questCountKey })
  assert.equal(held[questCountKey('Slime Blood of Cazic Thule')], 3)
  assert.equal(heldFrom[questCountKey('Torn, Frost covered book')], 'inventory')
  const plain = heldFromRows(rows, true, { handIns: [], itemKey: lower })
  assert.equal(plain.held['torn, frost-covered book'], 1, 'without a fold the reconcile keys stand')
  assert.deepEqual(inventoryExportFrom(rows, { generatedAt: 5 }, true, questCountKey)?.counts, { [questCountKey('Torn, Frost covered book')]: 1 })
})

test("the owner's case: the bank's Torn, Frost-Covered Book satisfies the step needing Torn, Frost covered book", () => {
  const steps = [
    step({ id: 'burnt', part: 'Tome', kind: 'loot', text: 'Loot the burnt book', receives: ['Torn, burnt book'] }),
    step({ id: 'vox', part: 'Tome', kind: 'kill', text: 'Kill Lady Vox', npc: 'Lady Vox', receives: ['Torn, Frost covered book'] }),
    step({ id: 'rysva', part: 'Tome', kind: 'give', text: 'Turn in the books', npc: 'Rysva To`Biath', gives: [{ item: 'Torn, burnt book' }, { item: 'Torn, Frost covered book' }], receives: ['Book of Scale'] })
  ]
  const q = entry('Tome', { rewards: [{ name: 'Book of Scale' }] })
  const rows = [{ key: 'torn, frost-covered book', log: 1, inv: 1, net: 1 }]
  const { held, heldFrom } = heldFromRows(rows, true, { handIns: [], itemKey: lower, fold: questCountKey })
  const loot = [{ ts: 10, item: 'Torn, Frost-Covered Book', source: 'Lady Vox' }]
  const evidence = buildQuestEvidence({ held, heldFrom, turnIns: [], handIns: [], loot, standings: {}, itemKey: questCountKey })
  const g = buildQuestGraph(input([q], { details: { Tome: detailWith(steps) }, evidence, options: { countKey: questCountKey } }))
  const book = must(g.byKey, 'i:torn, frost covered book')
  assert.equal(book.state, 'held')
  assert.equal(book.have, 1)
  assert.equal(book.evidence?.source, 'inventory', 'the export stands behind it')
  assert.equal(evidence.looted[questCountKey('Torn, Frost covered book')]?.source, 'Lady Vox', "the log's loot line is filed under the same key")
  // a hand-in the log wrote in the game's spelling counts for the step written in the wiki's
  const handed = buildQuestEvidence({ held: {}, turnIns: [], handIns: [{ ts: 20, npc: 'rysva to`biath', item: 'Torn, Frost-Covered Book', count: 1 }, { ts: 20, npc: 'rysva to`biath', item: 'Torn, Burnt Book', count: 1 }], loot: [], standings: {}, itemKey: questCountKey })
  const done = buildQuestGraph(input([q], { details: { Tome: detailWith(steps) }, evidence: handed, options: { countKey: questCountKey } }))
  assert.equal(must(done.byKey, 'r:Tome').state, 'done')
})
