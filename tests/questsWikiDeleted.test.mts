// Pages the wiki tags {{Delete}} (owner, relayed 2026-12-02: OK to hide them by default, "as long as
// there is a (show not in game) or something so they can toggle them on"): the two helpers, the browse
// list hiding them out of scope by default and listing them marked under "Show not in game", the choice
// read back from storage and kept by "Clear filters", and the overlay row's mark for a planned one.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { browseQuests, EMPTY_QUEST_FILTERS, questFiltersActive, sanitizeQuestFilters } from '../src/shared/quests/questBrowse'
import { questIsWikiDeleted, questWikiDeletedLabel, questWikiDeletedPages } from '../src/shared/quests/questWikiDeleted'
import { buildQuestGraph } from '../src/shared/quests/questGraph'
import { questOverlayRows, parseQuestOverlay, buildQuestOverlayPayload } from '../src/shared/quests/questOverlay'
import { EMPTY_QUEST_EVIDENCE, EMPTY_QUEST_PROGRESS, type QuestDetailIndex } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'
import { details as baseDetails, input, npcs, zimel, ZIMEL } from './questsGraphFixtures.mts'

const q = (page: string): QuestEntry => ({ name: page, page })
const quests = [q('Become PvP (Erudin)'), q('Old Thing'), q('Bat Wing Soup')]
const details: QuestDetailIndex = { 'Become PvP (Erudin)': { wikiDeleted: 'No longer in game' }, 'Old Thing': { wikiDeleted: 'Marked for deletion on the wiki' } }
const ctx = { details, pins: [], myClasses: [], outOfEra: (): boolean => false }

test('the helpers: the mark\'s words from the page\'s reason', () => {
  assert.equal(questIsWikiDeleted(details['Become PvP (Erudin)']), true)
  assert.equal(questIsWikiDeleted(undefined), false)
  assert.equal(questIsWikiDeleted({ wikiDeleted: '' }), false)
  assert.equal(questWikiDeletedLabel(details['Become PvP (Erudin)']), 'No longer in game')
  assert.equal(questWikiDeletedLabel(details['Old Thing']), 'Marked for deletion on the wiki')
  assert.equal(questWikiDeletedLabel({ wikiDeleted: 'This quest is no longer in the game since 2025' }), 'No longer in game')
  assert.equal(questWikiDeletedLabel(undefined), '')
})

test('hidden by default, out of scope: the header count follows', () => {
  const off = browseQuests(quests, EMPTY_QUEST_FILTERS, ctx)
  assert.deepEqual(off.rows.map((r) => r.quest.page), ['Bat Wing Soup'])
  assert.equal(off.scope, 1, '"1 of 1 quests"')
  const on = browseQuests(quests, { ...EMPTY_QUEST_FILTERS, showWikiDeleted: true }, ctx)
  assert.equal(on.scope, 3)
  assert.deepEqual(on.rows.find((r) => r.quest.page === 'Become PvP (Erudin)')?.gone, { label: 'No longer in game', reason: 'No longer in game' })
  assert.equal(on.rows.find((r) => r.quest.page === 'Bat Wing Soup')?.gone, undefined)
})

test('the choice: read back from storage, never counted as narrowing, kept by Clear filters', () => {
  assert.equal(sanitizeQuestFilters({ showWikiDeleted: true }).showWikiDeleted, true)
  assert.equal('showWikiDeleted' in sanitizeQuestFilters({ showWikiDeleted: 'yes' }), false)
  assert.equal(questFiltersActive({ ...EMPTY_QUEST_FILTERS, showWikiDeleted: true }), false)
})

test('a planned quest the wiki marks is never hidden: its overlay rows wear the mark', () => {
  const d: QuestDetailIndex = { ...baseDetails, [ZIMEL]: { ...baseDetails[ZIMEL], wikiDeleted: 'No longer in game' } }
  const g = buildQuestGraph(input([zimel], { details: d, progress: { ...EMPTY_QUEST_PROGRESS, plan: [zimel.page] }, evidence: EMPTY_QUEST_EVIDENCE }))
  const gone = questWikiDeletedPages([zimel.page], d)
  assert.deepEqual([...gone], [ZIMEL])
  const rows = questOverlayRows({ graph: g, standings: {}, ticks: {}, full: false, loading: false, npcs, recent: [], gone })
  assert.ok(rows.length > 0 && rows.every((r) => r.gone === true))
  const back = parseQuestOverlay(JSON.stringify(buildQuestOverlayPayload({ loaded: true, plan: 1, rows })))
  assert.ok(back.rows.every((r) => r.gone === true))
  assert.ok(questOverlayRows({ graph: g, standings: {}, ticks: {}, full: false, loading: false, npcs, recent: [] }).every((r) => r.gone === undefined))
})
