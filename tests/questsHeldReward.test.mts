// Holding a quest's reward is NOT proof the quest is done unless the reward cannot move and has no
// other way in (the Sky tab's rewardInference.ts rule). Found by the review (2026-12-02): one copy of
// Water Flask marked all of Crush the Undead done; 350 quests read 100% done on one held reward.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph, must } from '../src/shared/quests/questGraph'
import { questStepCount } from '../src/shared/quests/questGraphView'
import { rewardProvesQuest } from '../src/shared/quests/questItemTags'
import { questNodeLog } from '../src/shared/quests/questNodeLog'
import type { QuestEvidence, QuestItemIndex } from '../src/shared/quests/types'
import { detailWith, entry, input, step, zimel } from './questsGraphFixtures.mts'

const ev = (o: Partial<QuestEvidence>): QuestEvidence => ({ held: {}, handIns: [], looted: {}, standings: {}, ...o })

const crush = entry('Crush the Undead', { giver: 'Priest', rewards: [{ name: 'Water Flask' }] })
const crushDetail = {
  'Crush the Undead': detailWith([
    step({ id: 'k', kind: 'kill', text: 'Kill skeletons', npc: 'a skeleton', receives: ['Bone Chips'] }),
    step({ id: 'g', kind: 'give', text: 'Give the chips', npc: 'Priest', gives: [{ item: 'Bone Chips', count: 4 }], receives: ['Water Flask'] })
  ])
}

test('a held reward that can be bought does not mark the quest done', () => {
  const items: QuestItemIndex = { 'Water Flask': { sources: [{ kind: 'purchased', from: 'a merchant' }, { kind: 'questReward', from: 'Crush the Undead' }] } }
  const g = buildQuestGraph(input([crush], { details: crushDetail, items, evidence: ev({ held: { 'water flask': 1 } }) }))
  const root = must(g.byKey, g.questRoots['Crush the Undead'])
  assert.notEqual(root.state, 'held')
  assert.equal(root.have, 1)
  const c = questStepCount(g)
  assert.ok(c.done < c.total, 'not every step reads done')
})

test('a held NO DROP reward with this quest as its only source does prove it', () => {
  const items: QuestItemIndex = { 'Water Flask': { sources: [{ kind: 'questReward', from: 'Crush the Undead' }], flags: ['MAGIC ITEM', 'NO DROP'] } }
  const g = buildQuestGraph(input([crush], { details: crushDetail, items, evidence: ev({ held: { 'water flask': 1 } }) }))
  assert.equal(must(g.byKey, g.questRoots['Crush the Undead']).state, 'held')
  const c = questStepCount(g)
  assert.equal(c.done, c.total)
})

test('the proof rule: NO DROP or No Trade, no other source kind, no other quest', () => {
  const page = 'Q'
  assert.equal(rewardProvesQuest(undefined, page), false)
  assert.equal(rewardProvesQuest({ sources: [{ kind: 'questReward', from: page }] }, page), false)
  assert.equal(rewardProvesQuest({ sources: [{ kind: 'questReward', from: page }], flags: ['Lore Equipped, No Trade'] }, page), true)
  assert.equal(rewardProvesQuest({ sources: [{ kind: 'questReward', from: page }, { kind: 'dropped', from: 'x' }], flags: ['NO DROP'] }, page), false)
  assert.equal(rewardProvesQuest({ sources: [{ kind: 'questReward', from: 'Other' }], flags: ['NO DROP'] }, page), false)
  assert.equal(rewardProvesQuest({ sources: [{ kind: 'questReward', from: page }], counts: { questReward: 2 }, flags: ['NO DROP'] }, page), false)
  assert.equal(rewardProvesQuest({ sources: [], counts: { crafted: 1 }, flags: ['NO DROP'] }, page), false)
})

test('a held producer below the root still reads held; what it covers says so', () => {
  const g = buildQuestGraph(input([zimel], { evidence: ev({ held: { note: 1 } }) }))
  const note = must(g.byKey, 'i:note')
  assert.equal(note.state, 'held')
  const sealed = must(g.byKey, 'i:sealed note')
  assert.deepEqual([sealed.state, sealed.why], ['done', 'parent'])
  assert.equal(questNodeLog(sealed, undefined).text, 'Covered: you hold Note, which this step goes into')
})
