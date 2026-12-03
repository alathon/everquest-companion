// questsWikiDeleted — quest pages the wiki tags {{Delete}} (QuestDetail.wikiDeleted): the mark's words
// (shared/quests/questWikiDeleted.ts), hidden from the browse list, its counts and facets unless
// "Show not in game" is on (questBrowse.ts `showWikiDeleted`), never offered under "Used by"
// (questGraphView.ts `questUsedBy`). Owner, 2026-12-02: hide by default, with a toggle to show them.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { EMPTY_QUEST_FILTERS, browseQuests, questFacets, questFiltersActive, sanitizeQuestFilters, type QuestFilters } from '../src/shared/quests/questBrowse'
import { questUsedBy } from '../src/shared/quests/questGraphView'
import { QUEST_WIKI_DELETED_DEFAULT, questIsWikiDeleted, questWikiDeletedLabel, questWikiDeletedReason } from '../src/shared/quests/questWikiDeleted'
import type { QuestDetailIndex, QuestItemIndex } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'

const quest = (page: string, over: Partial<QuestEntry> = {}): QuestEntry => ({ name: page, page, eraTag: 'Classic', startZone: 'Qeynos Hills', ...over })

const QUESTS: QuestEntry[] = [
  quest('Live Quest', { rewards: [{ name: 'Token' }], factions: [{ name: 'Guards of Qeynos', up: true }] }),
  quest('Become PvP (Qeynos)', { startZone: 'Qeynos Catacombs', factions: [{ name: 'Priests of Life', up: false }], requiredItems: ['Token'] }),
  quest('Heretic Toy', { requiredItems: ['Token'] }),
  quest('Next Quest', { requiredItems: ['Token'] }),
  quest('Kunark Gone', { eraTag: 'Kunark' })
]

const DETAILS: QuestDetailIndex = {
  'Become PvP (Qeynos)': { wikiDeleted: 'No longer in game' },
  'Heretic Toy': { wikiDeleted: 'Duplicate page and wrong spelling' },
  'Kunark Gone': { wikiDeleted: QUEST_WIKI_DELETED_DEFAULT }
}

const OUT = (q: QuestEntry): boolean => q.eraTag === 'Kunark'
const ctx = { details: DETAILS, pins: [] as string[], myClasses: [] as never[], outOfEra: OUT, now: new Date(2026, 11, 2) }
const f = (over: Partial<QuestFilters>): QuestFilters => ({ ...EMPTY_QUEST_FILTERS, ...over })
const pages = (r: ReturnType<typeof browseQuests>): string[] => r.rows.map((x) => x.quest.page).sort()

test('the mark: "No longer in game" when the reason says so, else "Marked for deletion on the wiki"; the reason is the hover', () => {
  const label = (wikiDeleted: string): string | undefined => questWikiDeletedLabel({ wikiDeleted })
  assert.equal(label('No longer in game'), 'No longer in game')
  assert.equal(label('not present in game'), 'No longer in game')
  assert.equal(label('Not in game anymore'), 'No longer in game')
  assert.equal(label('Removed in the revamp'), 'No longer in game')
  assert.equal(label('Duplicate page and wrong spelling'), 'Marked for deletion on the wiki')
  assert.equal(label('quest was revamped, and this one is no longer valid a new page has been made for the updated quest'), 'Marked for deletion on the wiki')
  assert.equal(label(QUEST_WIKI_DELETED_DEFAULT), 'Marked for deletion on the wiki')
  assert.equal(questWikiDeletedLabel({}), undefined)
  assert.equal(questWikiDeletedLabel(undefined), undefined)
  assert.equal(questWikiDeletedReason(DETAILS['Heretic Toy']), 'Duplicate page and wrong spelling')
  assert.equal(questWikiDeletedReason(undefined), undefined)
  assert.equal(questIsWikiDeleted(DETAILS['Heretic Toy']), true)
  assert.equal(questIsWikiDeleted({}), false)
})

test('by default the list, its count and a search leave tagged pages out, and say how many hid', () => {
  const r = browseQuests(QUESTS, EMPTY_QUEST_FILTERS, ctx)
  assert.deepEqual(pages(r), ['Live Quest', 'Next Quest'])
  assert.equal(r.scope, 2)
  assert.equal(r.notInGame, 2)
  const searched = browseQuests(QUESTS, f({ query: 'pvp' }), ctx)
  assert.deepEqual(pages(searched), [])
  assert.equal(searched.notInGame, 1, 'the search hit is hidden, and counted for the chip')
  assert.equal(searched.later, undefined, 'an out-of-era tagged page is not "arriving later"')
  assert.equal(browseQuests(QUESTS, f({ query: 'live' }), ctx).notInGame, undefined, 'absent when none hid')
})

test('"Show not in game" lists them, counts them, and the era rule still holds', () => {
  const r = browseQuests(QUESTS, f({ showWikiDeleted: true }), ctx)
  assert.deepEqual(pages(r), ['Become PvP (Qeynos)', 'Heretic Toy', 'Live Quest', 'Next Quest'])
  assert.equal(r.scope, 4)
  assert.equal(r.notInGame, undefined)
})

test('a pinned tagged page stays listed: the player chose it', () => {
  const r = browseQuests(QUESTS, EMPTY_QUEST_FILTERS, { ...ctx, pins: ['Heretic Toy'] })
  assert.deepEqual(pages(r), ['Heretic Toy', 'Live Quest', 'Next Quest'])
  assert.equal(r.rows[0].quest.page, 'Heretic Toy')
})

test('facets count tagged pages only with the toggle; without the details they cannot tell', () => {
  const zones = (show: boolean): string[] => questFacets(QUESTS, OUT, { details: DETAILS, showWikiDeleted: show }).zones.map((z) => `${z.value} ${String(z.count)}`)
  assert.deepEqual(zones(false), ['Qeynos Hills 2'])
  assert.deepEqual(zones(true), ['Qeynos Catacombs 1', 'Qeynos Hills 3'])
  assert.deepEqual(questFacets(QUESTS, OUT, { details: DETAILS }).factions.map((x) => x.value), ['Guards of Qeynos'])
  assert.equal(questFacets(QUESTS, OUT).zones.length, 2, 'no details: every in-era quest, as before')
})

test('the toggle is stored, defaults off, is cleared with the filters, and widens rather than narrows', () => {
  assert.equal(EMPTY_QUEST_FILTERS.showWikiDeleted, false)
  assert.equal(sanitizeQuestFilters({}).showWikiDeleted, false)
  assert.equal(sanitizeQuestFilters({ showWikiDeleted: 'yes' }).showWikiDeleted, false)
  assert.equal(sanitizeQuestFilters({ showWikiDeleted: true }).showWikiDeleted, true)
  assert.equal(questFiltersActive(f({ showWikiDeleted: true })), false)
})

test('"Used by" never offers a tagged page as the next quest', () => {
  const items: QuestItemIndex = { Token: { sources: [], usedBy: ['Become PvP (Qeynos)', 'Heretic Toy', 'Next Quest'] } }
  assert.deepEqual(questUsedBy(QUESTS[0], items, QUESTS, DETAILS), ['Next Quest'])
  assert.deepEqual(questUsedBy(QUESTS[0], {}, QUESTS, DETAILS), ['Next Quest'], 'the catalog fallback too')
  assert.deepEqual(questUsedBy(QUESTS[0], items, QUESTS), ['Become PvP (Qeynos)', 'Heretic Toy', 'Next Quest'], 'no details: as before')
})
