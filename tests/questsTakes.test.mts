// A step that takes several things says how many are in hand and names them (owner, 2026-12-03, on the
// Graph with Hide complete on: "it was not obvious that i had to turn in 3"). Hide complete still
// hides the held Torn, burnt book; Rysva To`Biath's hand-in says "1 of 3 in hand" on the node, the List
// row and the overlay row, and its hover and panel name all three, the book ticked.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { questHideable, questHideGraph } from '../src/shared/quests/questHide'
import { buildQuestOverlayPayload, parseQuestOverlay, questOverlayRows } from '../src/shared/quests/questOverlay'
import { questInHand, questStepGives, questTakesLines } from '../src/shared/quests/questTakes'
import { questOpenSteps, questStepReady } from '../src/shared/quests/questReady'
import { questOverlayRowReady } from '../src/shared/quests/questOverlayView'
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

// The Oracle of K`Arnon case (owner, 2026-12-03, overlay Ready + This zone: "is this correct? is it missing
// some information?"). The final hand-in takes the Book of Scale Rysva's step makes. The intermediate item's
// node IS Rysva's step (keyed by what it yields), so while that step is open and the book is not held the
// final step lacks it; once the book is held the final step is ready though Rysva's step was never ticked.
const FINAL = 'r:Avenger Q'
const rowsOf = (g: ReturnType<typeof build>) => questOverlayRows({ graph: g, standings: {}, ticks: {}, full: false, loading: false, npcs: {}, recent: [] })

test('a step whose input an open earlier step makes, not held: not ready, lacks it (overlay Ready hides it)', () => {
  // Rysva's inputs all in hand and the coin ticked: Rysva's step is ready, still open
  const g = build({ 'torn, burnt book': 1, 'torn, frost covered book': 1 }, { 'Avenger Q|c:Avenger Q:1000 platinum': true })
  assert.equal(must(g.byKey, RYSVA).state, 'ready')
  const fin = questOpenSteps(g, {}).find((s) => s.key === FINAL)
  assert.equal(fin?.state, 'todo')
  assert.deepEqual(fin?.lacks, [{ kind: 'item', label: 'Book of Scale 0 / 1' }])
  assert.equal(questStepReady(fin?.lacks ?? [], false), false)
  const row = rowsOf(g).find((r) => r.key === FINAL)
  assert.ok(row !== undefined && !questOverlayRowReady(row), 'Ready hides it')
  // nothing at all in hand: the same
  assert.deepEqual(questOpenSteps(build({}), {}).find((s) => s.key === FINAL)?.lacks, [{ kind: 'item', label: 'Book of Scale 0 / 1' }])
})

test('the intermediate item held: the step is ready though the step that makes it was never ticked', () => {
  const g = build({ 'book of scale': 1 })
  assert.equal(must(g.byKey, RYSVA).state, 'held')
  const fin = questOpenSteps(g, {}).find((s) => s.key === FINAL)
  assert.equal(fin?.state, 'ready')
  assert.deepEqual(fin?.lacks, [])
  const row = rowsOf(g).find((r) => r.key === FINAL)
  assert.ok(row !== undefined && questOverlayRowReady(row))
})

test('the hover card: what the step takes (have / need, the maker of an unmet one) and what it gives, in one focus line', () => {
  const open = rowsOf(build({ 'torn, burnt book': 1 })).find((r) => r.key === FINAL)
  assert.deepEqual(open?.focus, { inVerb: 'Turn in', inputs: [{ label: 'Book of Scale (0 of 1; from: Give … to Rysva To`Biath)', done: false }], outVerb: 'Reward', outputs: ['Avenger'] })
  const held = rowsOf(build({ 'book of scale': 1 })).find((r) => r.key === FINAL)
  assert.deepEqual(held?.focus?.inputs, [{ label: 'Book of Scale (1 of 1)', done: true }])
  // Rysva's own row: the coin (no count; "ticked" once ticked), each book with its count (the unmet one
  // names the kill that drops it), then the book it gives
  const rysva = rowsOf(build({ 'torn, burnt book': 1 }, { 'Avenger Q|c:Avenger Q:1000 platinum': true })).find((r) => r.key === RYSVA)
  assert.deepEqual(rysva?.focus?.inputs, [
    { label: '1000 platinum (ticked)', done: true },
    { label: 'Torn, burnt book (1 of 1)', done: true },
    { label: 'Torn, Frost covered book (0 of 1; from: Kill Lady Vox)', done: false }
  ])
  assert.equal(rysva?.focus?.inHand, '2 of 3 in hand')
  assert.equal(rysva?.inHand, '2 of 3 in hand')
  assert.deepEqual(rysva?.focus?.outputs, ['Book of Scale'])
})

test('the focus line: a step done by the log reads done, and the line crosses the payload whole or not at all', () => {
  const rysva = rowsOf(build({ 'torn, burnt book': 1 }, { 'Avenger Q|c:Avenger Q:1000 platinum': true })).find((r) => r.key === RYSVA)
  // a step done by the log (a hand-in) whose item no export counts yet says done, not 0 of 1
  const viaLog = build({}, { 'Avenger Q|i:book of scale': true })
  assert.deepEqual(rowsOf(viaLog).find((r) => r.key === FINAL)?.focus?.inputs, [{ label: 'Book of Scale (done)', done: true }])
  // a plain item row gives nothing
  const loot = must(viaLog.byKey, 'i:torn, burnt book')
  assert.deepEqual(questStepGives(loot), [])
  // the line crosses the payload
  const back = parseQuestOverlay(JSON.stringify(buildQuestOverlayPayload({ loaded: true, plan: 1, rows: rysva === undefined ? [] : [rysva] })))
  assert.deepEqual(back.rows[0]?.focus, rysva?.focus)
  // a broken entry is dropped, not trusted
  const bad = parseQuestOverlay(JSON.stringify({ loaded: true, plan: 1, rows: [{ key: 'k', verb: 'v', focus: { inVerb: 'Turn in', inputs: [{ label: 1, done: true }, { label: 'X (1 of 1)' }], outVerb: 'Reward', outputs: [3, ''] } }] }))
  assert.deepEqual(bad.rows[0]?.focus, { inVerb: 'Turn in', inputs: [] })
  assert.equal(parseQuestOverlay(JSON.stringify({ loaded: true, plan: 1, rows: [{ key: 'k', verb: 'v', focus: { inputs: [] } }] })).rows[0]?.focus, undefined)
})
