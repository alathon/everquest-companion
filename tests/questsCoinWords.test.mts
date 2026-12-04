// A hand-in that takes coin says so in its own words (owner, 2026-12-03: "the graph sounds like i need
// to turn [1000 platinum] plus a book into someone, whereas the list and overlay do NOT make this
// obvious at all"). The step's verb (List rows, overlay rows) names the coin first; the coin's own row
// says whom it is for and, grouped by zone, sits with that hand-in; the panel hands it over too.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { questBringSplit } from '../src/shared/quests/questGraphView'
import { questGroupZone, questZoneGroups } from '../src/shared/quests/questPlan'
import { detailWith, entry, input, step } from './questsGraphFixtures.mts'

const npcs = { 'Rysva To`Biath': { zones: ['Neriak - Commons'] }, 'Dason Goldblade': { zones: ['Plane of Sky'] } }
const steps = [
  step({ id: 'burnt', part: 'Tome', kind: 'loot', text: 'Loot the burnt book', receives: ['Torn, burnt book'] }),
  step({ id: 'frost', part: 'Tome', kind: 'loot', text: 'Loot the frost book', receives: ['Torn, Frost covered book'] }),
  step({ id: 'rysva', part: 'Tome', kind: 'give', text: 'Turn in 1000pp and the books', npc: 'Rysva To`Biath', gives: [{ item: 'Torn, burnt book' }, { item: 'Torn, Frost covered book' }], coin: '1000 platinum', receives: ['Book of Scale'] }),
  step({ id: 'dason', part: 'Spawn', kind: 'give', text: 'Give Dason Goldblade 500pp', npc: 'Dason Goldblade', coin: '500 platinum' }),
  step({ id: 'end', part: 'Final', kind: 'give', text: 'Final', npc: 'Inte Akera', gives: [{ item: 'Book of Scale' }], receives: ['Avenger'] })
]
const q = entry('Avenger Q', { rewards: [{ name: 'Avenger' }] })
const g = buildQuestGraph(input([q], { details: { 'Avenger Q': detailWith(steps) }, npcs }))

test('a give that takes coin names it first, then its items', () => {
  assert.equal(must(g.byKey, 'i:book of scale').verb, 'Give 1000 platinum + Torn, burnt book + Torn, Frost covered book to Rysva To`Biath')
  assert.equal(must(g.byKey, 's:Avenger Q:dason').verb, 'Give 500 platinum to Dason Goldblade', 'coin only: no longer "Talk to Dason Goldblade"')
})

test('a coin-only final hand-in keeps its reward; a give with no coin reads as before', () => {
  const chain = [step({ id: 'end', part: 'End', kind: 'give', text: 'Give the coin', npc: 'Gus', coin: '5 gold', receives: ['Hat'] })]
  const cg = buildQuestGraph(input([entry('Chain', { rewards: [{ name: 'Hat' }] })], { details: { Chain: detailWith(chain) } }))
  assert.equal(must(cg.byKey, 'r:Chain').verb, 'Give 5 gold to Gus for Hat')
  assert.equal(must(g.byKey, 'r:Avenger Q').verb, 'Give Book of Scale to Inte Akera')
})

test('the coin row says whom it is for, and groups with that hand-in, not under No fixed zone', () => {
  const coin = must(g.byKey, 'c:Avenger Q:1000 platinum')
  assert.equal(coin.verb, 'Bring 1000 platinum for Rysva To`Biath')
  assert.equal(coin.zone, undefined, 'the node itself keeps no zone: the graph draws it as before')
  assert.equal(questGroupZone(coin, g), 'Neriak - Commons')
  const group = questZoneGroups(g).find((z) => z.keys.includes(coin.key))
  assert.equal(group?.zone, 'Neriak - Commons')
  assert.ok(group?.keys.includes('i:book of scale'))
  assert.equal(must(g.byKey, 'c:Avenger Q:500 platinum').verb, 'Bring 500 platinum for Dason Goldblade')
})

test('a coin feeding several steps names the first, "+N more"; a step with no NPC or item leaves it bare', () => {
  const two = [
    step({ id: 'a', part: 'P', kind: 'give', text: 'Pay Gus', npc: 'Gus', coin: '5 gold' }),
    step({ id: 'b', part: 'Q', kind: 'give', text: 'Pay Bob', npc: 'Bob', coin: '5 gold' }),
    step({ id: 'end', part: 'R', kind: 'give', text: 'Done', npc: 'Gus', gives: [{ item: 'Shell' }], receives: ['Hat'] })
  ]
  const tg = buildQuestGraph(input([entry('Two', { rewards: [{ name: 'Hat' }] })], { details: { Two: detailWith(two) } }))
  assert.equal(must(tg.byKey, 'c:Two:5 gold').verb, 'Bring 5 gold for Gus +1 more')
  const bare = [step({ id: 'go', part: 'P', kind: 'travel', text: 'Take the boat', coin: '42 platinum' }), step({ id: 'end', part: 'P', kind: 'give', text: 'Done', npc: 'Gus', gives: [{ item: 'Shell' }], receives: ['Hat'] })]
  const bg = buildQuestGraph(input([entry('Bare', { rewards: [{ name: 'Hat' }] })], { details: { Bare: detailWith(bare) } }))
  assert.equal(must(bg.byKey, 'c:Bare:42 platinum').verb, 'Bring 42 platinum')
})

test("the panel hands the coin over with the step's items, coin first", () => {
  const split = questBringSplit(must(g.byKey, 'i:book of scale'), g.byKey)
  assert.deepEqual(split.bring.map(([k]) => k.coin ?? k.item), ['1000 platinum', 'Torn, burnt book', 'Torn, Frost covered book'])
  assert.ok(!split.first.some(([k]) => k.kind === 'coin'))
})
