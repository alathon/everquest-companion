// An "Obtain X" checklist line followed by the hand-in of X is ONE need of X, under the hand-in that
// takes it. Found on the real Zimel's Blades page (2026-12-02): Bog Juice read x2 and hung under
// Tykar Renlin, who takes only the champagne.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import type { QuestEntry } from '../src/shared/types'
import type { QuestDetailIndex, QuestStep } from '../src/shared/quests/types'

const step = (order: number, s: Partial<QuestStep>): QuestStep => ({ id: `s${String(order)}`, order, kind: 'give', text: '', part: 'A Sealed Note', ...s })

const quest: QuestEntry = { name: 'Blades', page: 'Blades', giver: 'Kiolna', rewards: [{ name: 'H. K. 102' }] }
const details: QuestDetailIndex = {
  Blades: {
    stepsFrom: 'checklist',
    steps: [
      step(0, { kind: 'get', needs: [{ item: 'Bog Juice' }] }),
      step(1, { kind: 'get', needs: [{ item: 'Loose Thing' }] }),
      step(2, { npc: 'Tykar Renlin', gives: [{ item: "Drom's Champagne", count: 4 }], receives: ['Bunker Cell #1'] }),
      step(3, { npc: 'a prisoner', gives: [{ item: 'Bog Juice' }, { item: 'Bunker Cell #1' }], receives: ['H. K. 102'] })
    ]
  }
}

test('an obtained item a later step hands over is needed once, under that hand-in', () => {
  const g = buildQuestGraph({ quests: [quest], catalog: () => quest, details, items: {}, npcs: {} })
  const juice = must(g.byKey, 'i:bog juice')
  assert.equal(juice.need, 1)
  assert.deepEqual(juice.parents.map((k) => must(g.byKey, k).npc), ['a prisoner'])
})

test('an obtained item no step hands over still feeds the next hand-in of its part', () => {
  const g = buildQuestGraph({ quests: [quest], catalog: () => quest, details, items: {}, npcs: {} })
  const loose = must(g.byKey, 'i:loose thing')
  assert.deepEqual(loose.parents.map((k) => must(g.byKey, k).npc), ['Tykar Renlin'])
})
