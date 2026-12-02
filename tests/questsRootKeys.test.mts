// Every quest root is keyed by its page, never by its reward. Found by the review (2026-12-02): 48
// first-reward names are shared, and a plan of Blackburrow Stout Shipment + Moonstones Quest drew one
// root for both quests.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { FIERY, RZ, TORRID, ZIMEL, detailWith, entry, fiery, input, step, torrid, zimel } from './questsGraphFixtures.mts'

test('two plan quests with the same reward keep two roots', () => {
  const a = entry('Stout Shipment', { giver: 'Barkeep', rewards: [{ name: 'Black Burrow Stout' }] })
  const b = entry('Moonstones', { giver: 'Sage', rewards: [{ name: 'Black Burrow Stout' }] })
  const details = {
    'Stout Shipment': detailWith([step({ kind: 'give', text: 'a', npc: 'Barkeep', gives: [{ item: 'Crate' }], receives: ['Black Burrow Stout'] })]),
    Moonstones: detailWith([step({ kind: 'give', text: 'b', npc: 'Sage', gives: [{ item: 'Moonstone' }], receives: ['Black Burrow Stout'] })])
  }
  const g = buildQuestGraph(input([a, b], { details, items: {}, inPlan: new Set([a.page, b.page]), catalog: (p) => ({ [a.page]: a, [b.page]: b })[p] }))
  assert.deepEqual(g.roots, ['r:Stout Shipment', 'r:Moonstones'])
  assert.deepEqual(g.questRoots, { 'Stout Shipment': 'r:Stout Shipment', Moonstones: 'r:Moonstones' })
  assert.equal(must(g.byKey, 'r:Moonstones').item, 'Black Burrow Stout')
  assert.equal(must(g.byKey, 'r:Moonstones').npc, 'Sage')
})

test('a plan quest whose reward another plan quest needs still chains into it, once', () => {
  const plan = [zimel, fiery, torrid]
  const g = buildQuestGraph(input(plan, { inPlan: new Set(plan.map((q) => q.page)) }))
  const root = must(g.byKey, RZ)
  assert.equal(root.item, 'SoulFire')
  assert.equal(root.need, 2)
  assert.deepEqual(root.parents, ['r:' + FIERY, 'r:' + TORRID])
  assert.equal(g.questRoots[ZIMEL], RZ)
  assert.equal(g.nodes.filter((n) => n.item === 'SoulFire').length, 1)
})
