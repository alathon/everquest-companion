import { test } from 'node:test'
import assert from 'node:assert/strict'
import { questFilterWarnings } from '../src/shared/quests/questFilterWarnings'
import { questCountKey } from '../src/shared/quests/questEvidence'
import { questPlanItemNeeds } from '../src/shared/quests/questLootWarn'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { EMPTY_QUEST_EVIDENCE, EMPTY_QUEST_PROGRESS } from '../src/shared/quests/types'
import { input, zimel, torrid } from './questsGraphFixtures.mts'

const filter = (name: string, filterId = 4) => ({ name, filterId, itemId: 1 })

test('Sell joins punctuation and merged-item spellings, once per needed item, even when held', () => {
  const needs = new Map([[questCountKey('Torn, Frost-Covered Book'), {
    item: 'Torn, Frost-Covered Book', need: 1, have: 2, quests: ['Quest A', 'Quest B']
  }]])
  assert.deepEqual(questFilterWarnings(needs, [filter('Torn, Frost covered book +2'), filter('Torn, Frost-Covered Book')]), [
    { item: 'Torn, Frost-Covered Book', quests: ['Quest A', 'Quest B'] }
  ])
  for (const id of [1, 2, 3, 5]) assert.deepEqual(questFilterWarnings(needs, [filter('Torn, Frost-Covered Book', id)]), [])
  assert.deepEqual(questFilterWarnings(needs, [filter('Unrelated Item')]), [])
})

test('the existing plan needs exclude finished steps and unplanned quests, but retain held requirements', () => {
  const graph = buildQuestGraph(input([zimel, torrid], {
    progress: { ...EMPTY_QUEST_PROGRESS, plan: [zimel.page] },
    evidence: { ...EMPTY_QUEST_EVIDENCE, held: { [questCountKey("Drom's Champagne")]: 4 } },
    options: { countKey: questCountKey }
  }))
  const entries = [filter('Drom’s Champagne +1'), filter('Burning Soul of the Pious')]
  const needs = questPlanItemNeeds(graph, [zimel.page], {}, questCountKey)
  assert.deepEqual(questFilterWarnings(needs, entries), [{ item: "Drom's Champagne", quests: [zimel.page] }])
  const done = buildQuestGraph(input([zimel], {
    progress: { ...EMPTY_QUEST_PROGRESS, plan: [zimel.page] },
    evidence: { ...EMPTY_QUEST_EVIDENCE, handIns: [{ ts: 1, npc: 'tykar renlin', item: "Drom's Champagne", count: 4 }] }
  }))
  assert.deepEqual(questFilterWarnings(questPlanItemNeeds(done, [zimel.page], {}, questCountKey), entries), [])
  assert.deepEqual(questFilterWarnings(questPlanItemNeeds(graph, [], {}, questCountKey), entries), [])
})
