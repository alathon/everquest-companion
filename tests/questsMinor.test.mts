// The review's small findings (2026-12-02): a quest pointing at itself or a sibling as its reward
// source, a kill dropping two items naming one, "Kill " with no name, and an empty root name line.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import type { QuestEntry } from '../src/shared/types'
import { detailWith, entry, input, step } from './questsGraphFixtures.mts'

test('a quest is never its own reward quest, nor a sibling page with the same reward', () => {
  const a = entry('Become PvP A', { giver: 'Priest', rewards: [{ name: 'Mark' }], requiredItems: ['Mark'] })
  const b = entry('Become PvP B', { giver: 'Priest', rewards: [{ name: 'Mark' }], requiredItems: ['Mark'] })
  const byPage = new Map<string, QuestEntry>([a, b].map((q) => [q.page, q]))
  const items = { Mark: { sources: [{ kind: 'questReward' as const, from: 'Become PvP B' }] } }
  const g = buildQuestGraph(input([a], { details: {}, items, catalog: (p) => byPage.get(p) }))
  assert.ok(!g.nodes.some((n) => n.kind === 'quest'), 'no quest node pointing at a sibling')
  const self = { Mark: { sources: [{ kind: 'questReward' as const, from: 'Become PvP A' }] } }
  const g2 = buildQuestGraph(input([a], { details: {}, items: self, catalog: (p) => byPage.get(p) }))
  assert.ok(!g2.nodes.some((n) => n.kind === 'quest'))
})

test('a kill dropping two items names both; a kill with no NPC reads Kill; a bare root names its giver', () => {
  const steps = [
    step({ id: 'k', kind: 'kill', text: 'Kill Miragul', npc: 'Miragul', receives: ["Miragul's Robe", "Miragul's Head"] }),
    step({ id: 'k2', kind: 'kill', text: 'Slay the beasts' }),
    step({ id: 'g', kind: 'give', text: 'Give', npc: 'Gus', gives: [{ item: "Miragul's Robe" }, { item: "Miragul's Head" }], receives: ['Hat'] })
  ]
  const q = entry('Miragul', { giver: 'Gus', rewards: [{ name: 'Hat' }] })
  // combined ("One step per source" on): one node names both
  const g = buildQuestGraph(input([q], { details: { Miragul: detailWith(steps) }, items: {}, options: { combineYields: true } }))
  const kill = must(g.byKey, "i:miragul's robe")
  assert.equal(kill.lines[1], "Miragul's Robe + Miragul's Head")
  assert.equal(kill.verb, "Kill Miragul for Miragul's Robe + Miragul's Head")
  assert.equal(must(g.byKey, 's:Miragul:k2').lines[0], 'Kill')
  // split (the default): one kill node per item, each named by its item
  const split = buildQuestGraph(input([q], { details: { Miragul: detailWith(steps) }, items: {} }))
  assert.deepEqual(["i:miragul's robe", "i:miragul's head"].map((k) => [must(split.byKey, k).lines[0], must(split.byKey, k).lines[1], must(split.byKey, k).verb]), [
    ['Kill Miragul', "Miragul's Robe", "Kill Miragul for Miragul's Robe"],
    ['Kill Miragul', "Miragul's Head", "Kill Miragul for Miragul's Head"]
  ])
  const bare = buildQuestGraph(input([entry('Talky', { giver: 'Old Man' })], { details: {} }))
  assert.equal(must(bare.byKey, 'r:Talky').lines[1], 'Talk to Old Man')
})
