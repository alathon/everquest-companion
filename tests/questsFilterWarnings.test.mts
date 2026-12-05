import { test } from 'node:test'
import assert from 'node:assert/strict'
import { questFilterWarnings } from '../src/shared/quests/questFilterWarnings'
import { questCountKey } from '../src/shared/quests/questEvidence'
import { questPlanItemNeeds } from '../src/shared/quests/questLootWarn'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { EMPTY_QUEST_EVIDENCE, EMPTY_QUEST_PROGRESS } from '../src/shared/quests/types'
import { input, zimel, torrid } from './questsGraphFixtures.mts'

test('Sell names join punctuation and merged-item spellings, once per needed item, even when held', () => {
  const needs = new Map([[questCountKey('Torn, Frost-Covered Book'), {
    item: 'Torn, Frost-Covered Book', need: 1, have: 2, quests: ['Quest A', 'Quest B']
  }]])
  assert.deepEqual(questFilterWarnings(needs, ['Torn, Frost covered book +2', 'Torn, Frost-Covered Book']), [
    { item: 'Torn, Frost-Covered Book', quests: ['Quest A', 'Quest B'] }
  ])
  assert.deepEqual(questFilterWarnings(needs, []), [])
  assert.deepEqual(questFilterWarnings(needs, ['Unrelated Item']), [])
})

test('the existing plan needs exclude finished steps and unplanned quests, but retain held requirements', () => {
  const graph = buildQuestGraph(input([zimel, torrid], {
    progress: { ...EMPTY_QUEST_PROGRESS, plan: [zimel.page] },
    evidence: { ...EMPTY_QUEST_EVIDENCE, held: { [questCountKey("Drom's Champagne")]: 4 } },
    options: { countKey: questCountKey }
  }))
  const entries = ['Drom’s Champagne +1', 'Burning Soul of the Pious']
  const needs = questPlanItemNeeds(graph, [zimel.page], {}, questCountKey)
  assert.deepEqual(questFilterWarnings(needs, entries), [{ item: "Drom's Champagne", quests: [zimel.page] }])
  const done = buildQuestGraph(input([zimel], {
    progress: { ...EMPTY_QUEST_PROGRESS, plan: [zimel.page] },
    evidence: { ...EMPTY_QUEST_EVIDENCE, handIns: [{ ts: 1, npc: 'tykar renlin', item: "Drom's Champagne", count: 4 }] }
  }))
  assert.deepEqual(questFilterWarnings(questPlanItemNeeds(done, [zimel.page], {}, questCountKey), entries), [])
  assert.deepEqual(questFilterWarnings(questPlanItemNeeds(graph, [], {}, questCountKey), entries), [])
})
