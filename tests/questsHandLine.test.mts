// The hand-in line names only what the step hands over (its `gives`); other kids are things to do
// first. Found by the review (2026-12-02): Torrid's final read "... + Right-click the Burning Soul... +
// Find Luxio...", This Means Warrr asked for a ring that is never handed in (96 quests). And a root
// always names the quest's reward (the tester: This Means Warrr never showed its Talisman).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { detailWith, entry, input, step } from './questsGraphFixtures.mts'

const steps = [
  step({ id: 'ring', part: 'A', kind: 'loot', text: "Loot Hamed's Ring of Tears", receives: ["Hamed's Ring of Tears"] }),
  step({ id: 'find', part: 'A', kind: 'other', text: 'Find Luxio in the tunnels' }),
  step({ id: 'orders', part: 'A', kind: 'give', text: 'Give the papers', npc: 'Kerra Elder', gives: [{ item: 'Torn Papers', count: 2 }], needs: [{ item: "Hamed's Ring of Tears" }], receives: ['Talisman of Kejaar Kerrath'] })
]
const q = entry('Warrr', { giver: 'Kerra Elder', rewards: [{ name: 'Talisman of Kejaar Kerrath' }, { name: 'Gold Coins' }] })

test('the hand-in line and verb list only the items the step gives', () => {
  const g = buildQuestGraph(input([q], { details: { Warrr: detailWith(steps) } }))
  const root = must(g.byKey, 'r:Warrr')
  assert.equal(root.verb, 'Give Torn Papers ×2 to Kerra Elder')
  assert.ok(!root.verb.includes('Ring'))
  assert.ok(!root.verb.includes('Luxio'))
  assert.deepEqual(root.gives, [{ item: 'Torn Papers', count: 2 }])
})

test('a root names the quest reward, +N more when there are several, under "Final: <NPC>"', () => {
  const g = buildQuestGraph(input([q], { details: { Warrr: detailWith(steps) } }))
  const root = must(g.byKey, 'r:Warrr')
  assert.deepEqual(root.lines.slice(0, 2), ['Final: Kerra Elder', 'Talisman of Kejaar Kerrath +1 more'])
  const long = entry('Long', { giver: 'Heretic Insurrection Commander Vyl', rewards: [{ name: 'Hat' }] })
  const lg = buildQuestGraph(input([long], { details: {} }))
  assert.equal(must(lg.byKey, 'r:Long').lines[0], 'Final hand-in')
})

test('the panel splits a step\'s kids into what it hands over and what comes first', async () => {
  const { questBringSplit } = await import('../src/shared/quests/questGraphView')
  const g = buildQuestGraph(input([q], { details: { Warrr: detailWith(steps) } }))
  const root = must(g.byKey, 'r:Warrr')
  const split = questBringSplit(root, g.byKey)
  assert.deepEqual(split.bring.map(([k, c]) => [k.item, c]), [['Torn Papers', 2]])
  assert.ok(split.first.some(([k]) => k.item === "Hamed's Ring of Tears"))
})
