// One name per zone, one rule for how an item is got. Found by the review (2026-12-02): Warrior Epic
// drew "Plane of Air" and Plane of Sky as two bubbles (18 quests); and by the tester: Zimel's graph
// said Cloth Shirt "Dropped, A bandit" while the zone list said "Buy Cloth Shirt from Loric Weaver".

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { questNextSteps } from '../src/shared/quests/questNext'
import { zoneDisplay } from '../src/shared/quests/questZone'
import { detailWith, entry, input, step } from './questsGraphFixtures.mts'

test('zones go through the app zone table: two spellings, one zone', () => {
  assert.equal(zoneDisplay('Plane of Air'), zoneDisplay('The Plane of Sky'))
  assert.equal(zoneDisplay('East Karana'), zoneDisplay('Eastern Plains of Karana'))
  assert.equal(zoneDisplay('Nowhere Real'), 'Nowhere Real')
  const steps = [
    step({ id: 'a', kind: 'kill', text: 'Kill a', npc: 'A', zone: 'Plane of Air', receives: ['Feather'] }),
    step({ id: 'b', kind: 'give', text: 'Give', npc: 'B', zone: 'the island by the windmill', gives: [{ item: 'Feather' }], receives: ['Hat'] })
  ]
  const q = entry('Sky', { giver: 'B', rewards: [{ name: 'Hat' }] })
  const g = buildQuestGraph(input([q], { details: { Sky: detailWith(steps) }, items: {}, npcs: { B: { zones: ['The Plane of Sky'] } } }))
  assert.equal(must(g.byKey, 'i:feather').zone, zoneDisplay('The Plane of Sky'))
  // a step zone the table does not know gives way to the NPC's zone
  assert.equal(must(g.byKey, 'r:Sky').zone, zoneDisplay('The Plane of Sky'))
})

test('the node, its Next tile and its list verb use the same pick for how to get an item', () => {
  const items = {
    'Cloth Shirt': {
      sources: [
        { kind: 'dropped' as const, from: 'A bandit', zone: 'Western Karana' },
        { kind: 'dropped' as const, from: 'A thief', zone: 'Qeynos Hills' },
        { kind: 'purchased' as const, from: 'Loric Weaver', zone: 'East Commonlands' }
      ]
    }
  }
  const steps = [step({ id: 'g', kind: 'give', text: 'Give the shirt', npc: 'Altunic', gives: [{ item: 'Cloth Shirt' }], receives: ['Hat'] })]
  const q = entry('Shirt', { giver: 'Altunic', rewards: [{ name: 'Hat' }] })
  const g = buildQuestGraph(input([q], { details: { Shirt: detailWith(steps) }, items, npcs: { Altunic: { zones: ['East Commonlands'] } } }))
  const shirt = must(g.byKey, 'i:cloth shirt')
  assert.equal(shirt.verb, 'Buy Cloth Shirt from Loric Weaver')
  assert.equal(shirt.lines[0], 'Purchased')
  assert.ok(shirt.lines[2].startsWith('Loric Weaver'))
  const tile = questNextSteps(g, { items, npcs: {} }, 5).find((t) => t.key === 'i:cloth shirt')
  assert.equal(tile?.where, 'Purchased · Loric Weaver')
})
