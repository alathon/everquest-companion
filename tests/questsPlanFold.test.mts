// The Plan page tidy (owner, relayed 2026-12-02, on a screenshot of the Plan page with three quests:
// "there is a BARRAGE of information here, can we clean this up somehow?"): the one-line summaries the
// two folds show while shut (questPlanFold.ts): how many order notes and who goes before whom; how many
// factions the plan lowers (an ignored one not counted), needs, and does not meet; and the two folds'
// remembered choices. Also the item a quest's name shows the card of (owner, relayed 2026-12-02: "Hovering
// over these should maybe show the item?").

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { questFactionSummary } from '../src/shared/quests/questMarks'
import { questPlanConflicts, type QuestConflict } from '../src/shared/quests/questPlan'
import { questFactionFold, questNeedText, questOrderFold } from '../src/shared/quests/questPlanFold'
import { questRewardItem } from '../src/shared/quests/questItemCard'
import { DEFAULT_QUEST_VIEW_PREFS, readQuestViewPrefs, withPanelOpen, writeQuestViewPrefs } from '../src/shared/quests/questViewPrefs'
import { factionNameKey } from '../src/shared/outputs/factions'
import { EMPTY_QUEST_EVIDENCE, type QuestDetailIndex, type QuestStep } from '../src/shared/quests/types'
import { details as baseDetails, input, torrid, zimel, zimelSteps, ZIMEL, TORRID } from './questsGraphFixtures.mts'

const name = (page: string): string => ({ a: 'Alpha', b: 'Beta', c: 'Gamma' })[page] ?? page
const conflict = (a: string, b: string, o: Partial<QuestConflict> = {}): QuestConflict => ({ a, b, faction: 'F', standing: 'Warmly', minor: false, bNeedsA: false, text: `${a} vs ${b}`, ...o })

test('the order line: how many notes, each "do B before A" once, grouped by the later quest, then the losses to budget', () => {
  const f = questOrderFold([conflict('c', 'a'), conflict('c', 'b'), conflict('c', 'a', { faction: 'G' }), conflict('a', 'c', { bNeedsA: true, minor: true })], name)
  assert.equal(f.count, 4)
  assert.deepEqual(f.before, [
    { first: 'Alpha', then: 'Gamma' },
    { first: 'Beta', then: 'Gamma' }
  ])
  assert.equal(f.budget, 1)
  assert.equal(f.text, '4 notes · do Alpha and Beta before Gamma · 1 loss to budget')
  assert.equal(questOrderFold([conflict('a', 'b')], name).text, '1 note · do Beta before Alpha')
  assert.equal(questOrderFold([conflict('a', 'b', { bNeedsA: true }), conflict('c', 'b', { bNeedsA: true })], name).text, '2 notes · 2 losses to budget')
  assert.deepEqual(questOrderFold([], name), { count: 0, before: [], budget: 0, text: '' })
})

test('the order line over a real plan: SoulFire before The Torrid Corruptor', () => {
  const g = buildQuestGraph(input([zimel, torrid], { evidence: EMPTY_QUEST_EVIDENCE }))
  const c = questPlanConflicts(g, [zimel, torrid])
  const f = questOrderFold(c, (p) => p)
  assert.equal(f.count, c.length)
  assert.ok(f.count > 0)
  assert.ok(f.text.includes(`do ${ZIMEL} before ${TORRID}`), f.text)
})

const marked: QuestStep[] = zimelSteps.map((s) => (s.id === 'willia' ? { ...s, factions: [{ faction: 'Knights of Truth', up: false, amount: -5 }, { faction: 'Lady Vox', up: false, amount: -2 }] } : s))
const details: QuestDetailIndex = { ...baseDetails, [ZIMEL]: { steps: marked, stepsFrom: 'checklist' } }
const plan = [zimel, torrid]
const g = buildQuestGraph(input(plan, { details, evidence: EMPTY_QUEST_EVIDENCE }))
const standings = { 'Knights of Truth': 'Amiable', 'Priests of Life': 'Warmly' }

test('the faction line: lowered, needs, not met, and the quests with hits tied to no step', () => {
  const s = questFactionSummary({ g, quests: plan, details, standings, who: 'This plan' })
  const f = questFactionFold(s)
  assert.equal(f.lowers, s.lowers.length)
  assert.equal(f.lowers, 3, s.lowers.join(', '))
  assert.equal(f.needs, 3, 'Knights of Truth Warmly, Priests of Life Warmly, Dismal Rage Kindly')
  // Knights Warmly against Amiable: not met; Priests met; Dismal Rage unknown (no standing): not "not met"
  assert.deepEqual(f.unmet.map(questNeedText), ['Knights of Truth Warmly (you: Amiable)'])
  assert.equal(f.unpinned, 2, 'both quests state catalog hits no step carries')
  assert.equal(f.text, 'Lowers 3 · Needs 3, 1 not met · 2 quests with hits not tied to a step')
})

test('an ignored faction is not counted in "Lowers", is counted apart, and a need on it still counts', () => {
  const ignored = new Set([factionNameKey('Lady Vox'), factionNameKey('Knights of Truth')])
  const f = questFactionFold(questFactionSummary({ g, quests: plan, details, standings, who: 'This plan', ignored }))
  assert.equal(f.lowers, 1, 'Priests of Life only')
  assert.equal(f.ignored, 2)
  assert.equal(f.unmet.length, 1, 'a need is never ignored')
  assert.equal(f.text, 'Lowers 1 · Needs 3, 1 not met · 2 ignored · 2 quests with hits not tied to a step')
})

test('nothing to say: an empty line', () => {
  assert.equal(questFactionFold({ lowers: [], ignoredLowers: [], needs: [], unpinned: [] }).text, '')
  assert.equal(questFactionFold({ lowers: [], ignoredLowers: [], needs: [{ faction: 'X', standing: 'Kindly', mine: 'Kindly', state: 'met' }], unpinned: [] }).text, 'Needs 1')
})

test('the two plan folds: folded by default, each remembered on its own, an older store reads folded', () => {
  assert.equal(DEFAULT_QUEST_VIEW_PREFS.open.planOrder, false)
  assert.equal(DEFAULT_QUEST_VIEW_PREFS.open.planFactions, false)
  const p = readQuestViewPrefs(writeQuestViewPrefs(withPanelOpen(DEFAULT_QUEST_VIEW_PREFS, 'planOrder', true)))
  assert.equal(p.open.planOrder, true)
  assert.equal(p.open.planFactions, false)
  assert.equal(p.open.factions, false, "the quest page's panels untouched")
  assert.equal(readQuestViewPrefs('{"open":{"factions":true}}').open.planFactions, false)
})

test("a quest name's card is its first reward; none without a reward item", () => {
  assert.equal(questRewardItem(zimel), 'SoulFire')
  assert.equal(questRewardItem({ rewards: [{ name: ' ' }, { name: 'Fiery Avenger' }] }), 'Fiery Avenger')
  assert.equal(questRewardItem({ rewards: [] }), undefined)
  assert.equal(questRewardItem({}), undefined)
  assert.equal(questRewardItem(undefined), undefined)
})
