// Counts. Found by the review (2026-12-02): an item handed back and handed in again read x2 (Burning
// Soul of the Pious; 15 quests); the same item asked for twice kept only the first count (Galvanized
// Platinum Bar 1 of 3; 34 nodes); a plan did not multiply counts down a chain (SoulFire x2, yet Drom's
// Champagne x4 instead of 8).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { RZ, detailWith, entry, fiery, input, step, torrid, zimel } from './questsGraphFixtures.mts'

test('an item handed in, handed back and handed in again is needed once', () => {
  const steps = [
    step({ id: 'k', kind: 'kill', text: 'Kill Hayle', npc: 'Brother Hayle' }),
    step({ id: 'grim', kind: 'give', text: 'Give the soul to Grimrot', npc: 'Lord Grimrot', gives: [{ item: 'Dark Reaver' }, { item: 'Burning Soul of the Pious' }] }),
    step({ id: 'lux', kind: 'give', text: 'Give the souls to Luxio', npc: 'Luxio Nulsis', gives: [{ item: 'Burning Soul of the Pious' }, { item: 'SoulFire' }] })
  ]
  const q = entry('Souls', { giver: 'Luxio Nulsis', rewards: [{ name: 'Torrid Corruptor' }] })
  const g = buildQuestGraph(input([q], { details: { Souls: detailWith(steps) }, items: {} }))
  assert.equal(must(g.byKey, 'i:burning soul of the pious').need, 1)
  const root = must(g.byKey, 'r:Souls')
  assert.equal(root.item, 'Torrid Corruptor', 'the last hand-in that names no yield is the final turn-in')
  assert.ok(root.kids.includes('s:Souls:grim'), 'the earlier hand-in feeds the later one')
})

test('the same item asked for twice in one step sums its counts', () => {
  const steps = [
    step({ id: 'a', kind: 'give', text: 'Give bars', npc: 'Smith', gives: [{ item: 'Galvanized Platinum Bar' }, { item: 'Galvanized Platinum Bar', count: 2 }], receives: ['Blade'] })
  ]
  const q = entry('Bars', { giver: 'Smith', rewards: [{ name: 'Blade' }] })
  const g = buildQuestGraph(input([q], { details: { Bars: detailWith(steps) }, items: {} }))
  assert.equal(must(g.byKey, 'i:galvanized platinum bar').need, 3)
  // an item a step both needs and gives is one need, not two
  const twice = [step({ id: 'b', kind: 'give', text: 'x', npc: 'Smith', gives: [{ item: 'Ore' }], needs: [{ item: 'Ore' }], receives: ['Blade'] })]
  const g2 = buildQuestGraph(input([q], { details: { Bars: detailWith(twice) }, items: {} }))
  assert.equal(must(g2.byKey, 'i:ore').need, 1)
})

test('a plan multiplies counts down the chain', () => {
  const plan = [zimel, fiery, torrid]
  const g = buildQuestGraph(input(plan, { inPlan: new Set(plan.map((q) => q.page)) }))
  assert.equal(must(g.byKey, RZ).need, 2)
  assert.equal(must(g.byKey, "i:drom's champagne").need, 8)
  assert.equal(must(g.byKey, 'i:bunker cell #1').need, 2)
  // one quest alone: x4
  assert.equal(must(buildQuestGraph(input([zimel])).byKey, "i:drom's champagne").need, 4)
})

test('an item looted, handed over, handed back and handed in again is needed once', () => {
  const steps = [
    step({ id: 'loot', kind: 'loot', text: 'Loot the soul', receives: ['Burning Soul of the Pestilent'] }),
    step({ id: 'jot', kind: 'give', text: 'Give to Jotayi', npc: 'Jotayi Ibupran', gives: [{ item: 'Burning Soul of the Pestilent' }] }),
    step({ id: 'lux', kind: 'give', text: 'Give to Luxio', npc: 'Luxio Nulsis', gives: [{ item: 'Burning Soul of the Pestilent' }], receives: ['Torrid Corruptor'] })
  ]
  const q = entry('Pest', { giver: 'Luxio Nulsis', rewards: [{ name: 'Torrid Corruptor' }] })
  const g = buildQuestGraph(input([q], { details: { Pest: detailWith(steps) }, items: {} }))
  assert.equal(must(g.byKey, 'i:burning soul of the pestilent').need, 1)
  assert.ok(must(g.byKey, 'r:Pest').kids.includes('s:Pest:jot'))
})
