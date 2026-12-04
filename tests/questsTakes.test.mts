// A step that takes several things says how many are in hand and names them (owner, 2026-12-03, on the
// Graph with Hide complete on: "it was not obvious that i had to turn in 3"). Hide complete still
// hides the held Torn, burnt book; Rysva To`Biath's hand-in says "1 of 3 in hand" on the node, the List
// row and the overlay row, and its hover and panel name all three, the book ticked.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { questHideable, questHideGraph } from '../src/shared/quests/questHide'
import { buildQuestOverlayPayload, parseQuestOverlay, questOverlayRows } from '../src/shared/quests/questOverlay'
import { questInHand, questTakesLines } from '../src/shared/quests/questTakes'
import { EMPTY_QUEST_EVIDENCE } from '../src/shared/quests/types'
import { detailWith, entry, input, step } from './questsGraphFixtures.mts'

const steps = [
  step({ id: 'burnt', part: 'Tome', kind: 'loot', text: 'Loot the burnt book', receives: ['Torn, burnt book'] }),
  step({ id: 'vox', part: 'Tome', kind: 'kill', text: 'Kill Lady Vox', npc: 'Lady Vox', receives: ['Torn, Frost covered book'] }),
  step({ id: 'rysva', part: 'Tome', kind: 'give', text: 'Turn in 1000pp and the books', npc: 'Rysva To`Biath', gives: [{ item: 'Torn, burnt book' }, { item: 'Torn, Frost covered book' }], coin: '1000 platinum', receives: ['Book of Scale'] }),
  step({ id: 'end', part: 'Final', kind: 'give', text: 'Final', npc: 'Inte Akera', gives: [{ item: 'Book of Scale' }], receives: ['Avenger'] })
]
const q = entry('Avenger Q', { rewards: [{ name: 'Avenger' }] })
const build = (held: Record<string, number>, ticks: Record<string, boolean> = {}) =>
  buildQuestGraph(input([q], { details: { 'Avenger Q': detailWith(steps) }, progress: { ticks, plan: [], pins: [] }, evidence: { ...EMPTY_QUEST_EVIDENCE, held } }))
const RYSVA = 'i:book of scale'

test('Rysva: "1 of 3 in hand", every input named, the held book ticked', () => {
  const g = build({ 'torn, burnt book': 1 })
  const n = must(g.byKey, RYSVA)
  assert.deepEqual(n.takes?.map((t) => [t.label, t.done]), [['1000 platinum', false], ['Torn, burnt book', true], ['Torn, Frost covered book', false]])
  assert.equal(questInHand(n), '1 of 3 in hand')
  assert.deepEqual(questTakesLines(n), ['Takes, 1 of 3 in hand:', '○ 1000 platinum', '✓ Torn, burnt book', '○ Torn, Frost covered book'])
})

test('with Hide complete on, the held book hides as before and the hand-in still counts it', () => {
  const g = build({ 'torn, burnt book': 1 })
  const hidden = questHideable(g)
  assert.ok(hidden.has('i:torn, burnt book'), 'the held feeder is hidden')
  const shown = questHideGraph(g, hidden)
  assert.equal(shown.byKey.get('i:torn, burnt book'), undefined)
  const n = must(shown.byKey, RYSVA)
  assert.ok(!n.kids.includes('i:torn, burnt book'), 'its edge is gone')
  assert.equal(questInHand(n), '1 of 3 in hand', 'the count comes from the full graph')
})

test('the overlay row carries the count, through the payload', () => {
  const g = build({ 'torn, burnt book': 1 })
  const rows = questOverlayRows({ graph: g, standings: {}, ticks: {}, full: false, loading: false, npcs: {}, recent: [] })
  const row = rows.find((r) => r.key === RYSVA)
  assert.equal(row?.inHand, '1 of 3 in hand')
  assert.equal(row?.verb, 'Give 1000 platinum + Torn, burnt book + Torn, Frost covered book to Rysva To`Biath')
  const back = parseQuestOverlay(JSON.stringify(buildQuestOverlayPayload({ loaded: true, plan: 1, rows })))
  assert.equal(back.rows.find((r) => r.key === RYSVA)?.inHand, '1 of 3 in hand')
})

test('a step taking one thing, or one already done, says nothing; a ticked coin counts', () => {
  const g = build({ 'torn, burnt book': 1, 'torn, frost covered book': 1 }, { 'Avenger Q|c:Avenger Q:1000 platinum': true })
  assert.equal(must(g.byKey, 'r:Avenger Q').takes, undefined, 'the final hand-in takes one thing')
  assert.equal(questInHand(must(g.byKey, RYSVA)), '3 of 3 in hand')
  const done = build({}, { 'Avenger Q|i:book of scale': true })
  assert.equal(questInHand(must(done.byKey, RYSVA)), '', 'a finished step needs no count')
})
