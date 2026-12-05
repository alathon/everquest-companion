// Favorite quests (owner, 2026-12-04, on the Factions tab: "make it so i can make a quest favorite").
// A favorite IS the Quests tab's pin: one stored list (shared/quests/questFavorites.ts). Pinned here: the
// store round trip in titles (the seam's encode / decode, a legacy title entry included), the star's words,
// favorites first, the Quests tab's "Favorites only" chip (questBrowse.ts) and the Factions tab's
// "Favorites only" switch (factionFilters.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FAVORITE_HOVER_OFF, FAVORITE_HOVER_ON, favoriteActionLabel, favoritesFirst, questFavoritePages } from '../src/shared/quests/questFavorites'
import { decodeQuestProgress, pinToggles, questIdMaps } from '../src/shared/quests/questProgressKeys'
import { togglePin } from '../src/shared/quests/questProgressStore'
import { EMPTY_QUEST_FILTERS, browseQuests, questFiltersActive, sanitizeQuestFilters } from '../src/shared/quests/questBrowse'
import { createQuestProgressStore, type QuestProgressBridge } from '../src/renderer/src/features/quests/useQuestProgress'
import { filterWork, filtersActive, type WorkFilters } from '../src/renderer/src/features/factions/factionFilters'
import type { FactionQuestRef, FactionWork } from '../src/renderer/src/features/factions/factionQuests'
import type { QuestDetailIndex, QuestProgressState } from '../src/shared/quests/types'
import type { QuestEntry } from '../src/shared/types'

// ---- the store: the Quests tab's pins, read and written in titles -----------------------------------

const DETAILS = { "Guard Shilster's Stout": { pageId: 12 }, 'Bone Chips Qeynos': { pageId: 34 } } as unknown as QuestDetailIndex
const MAPS = questIdMaps(DETAILS)

/** The bridge with only the pin write and the read wired (the rest are never called here). */
function pinBridge(initial: QuestProgressState): { b: QuestProgressBridge; state: () => QuestProgressState } {
  let state = initial
  const never = (): Promise<QuestProgressState> => Promise.reject(new Error('not used'))
  const b: QuestProgressBridge = {
    getQuestProgress: () => Promise.resolve(state),
    setQuestTick: never,
    setQuestTicks: never,
    toggleQuestPlan: never,
    addQuestToPlan: never,
    startQuestOver: never,
    removeQuestFromPlan: never,
    toggleQuestPin: (p) => Promise.resolve((state = togglePin(state, p))),
    rekeyQuestProgress: never,
    onQuestProgress: () => () => undefined,
    onCharacter: () => () => undefined
  }
  return { b, state: () => state }
}

/** The seam's favorite toggle (questProgressSeam.ts `pinWriter`): every stored form that is on comes off, else the id form goes on. */
async function toggleFavorite(store: ReturnType<typeof createQuestProgressStore>, page: string): Promise<void> {
  const stored = store.current()
  assert.ok(stored !== null, 'the store has answered')
  for (const f of pinToggles(page, stored, MAPS.pageToId)) await store.togglePin(f)
}

const favoritesOf = (stored: QuestProgressState | null): string[] => [...questFavoritePages(decodeQuestProgress(stored ?? { ticks: {}, plan: [], pins: [] }, MAPS.idToTitle))].sort()

test('a favorite is stored as the page id and read back as its title; off takes it out again', async () => {
  const fake = pinBridge({ ticks: {}, plan: [], pins: [] })
  const store = createQuestProgressStore(() => fake.b)
  store.subscribe(() => undefined)
  await new Promise((r) => setTimeout(r, 5))
  await toggleFavorite(store, "Guard Shilster's Stout")
  assert.deepEqual(fake.state().pins, ['#12'], 'stored by page id, so a renamed page keeps it')
  assert.deepEqual(favoritesOf(store.current()), ["Guard Shilster's Stout"])
  await toggleFavorite(store, 'A Page With No Id')
  assert.deepEqual(fake.state().pins, ['#12', 'A Page With No Id'], 'a page with no id is stored by its title')
  await toggleFavorite(store, "Guard Shilster's Stout")
  assert.deepEqual(favoritesOf(store.current()), ['A Page With No Id'])
})

test('a legacy title entry is a favorite too, and taking it off reaches both stored forms', async () => {
  const fake = pinBridge({ ticks: {}, plan: [], pins: ['Bone Chips Qeynos', '#34'] })
  const store = createQuestProgressStore(() => fake.b)
  store.subscribe(() => undefined)
  await new Promise((r) => setTimeout(r, 5))
  assert.deepEqual(favoritesOf(store.current()), ['Bone Chips Qeynos'], 'both forms read as one favorite')
  await toggleFavorite(store, 'Bone Chips Qeynos')
  assert.deepEqual(fake.state().pins, [], 'nothing left behind to keep the star lit')
})

test("the star's words: a hover per state, an accessible name that names the quest", () => {
  assert.equal(FAVORITE_HOVER_OFF, 'Favorite')
  assert.equal(FAVORITE_HOVER_ON, 'Remove from favorites')
  assert.equal(favoriteActionLabel("Guard Shilster's Stout", false), "Favorite Guard Shilster's Stout")
  assert.equal(favoriteActionLabel("Guard Shilster's Stout", true), "Remove Guard Shilster's Stout from favorites")
  for (const s of [FAVORITE_HOVER_OFF, FAVORITE_HOVER_ON, favoriteActionLabel('X', true)]) assert.ok(!s.includes('—'), 'no em dash')
})

test('favorites first: a stable partition over the list order, the list itself when none is a favorite', () => {
  const list = ['A', 'B', 'C', 'D'].map((page) => ({ page }))
  assert.deepEqual(favoritesFirst(list, new Set(['C', 'A'])).map((q) => q.page), ['A', 'C', 'B', 'D'], 'each half keeps its order')
  assert.equal(favoritesFirst(list, new Set(['Z'])), list, 'no favorite in the list: same array')
  assert.equal(favoritesFirst(list, new Set()), list)
})

// ---- the Quests tab: "Favorites only" ---------------------------------------------------------------

const quest = (name: string, extra: Partial<QuestEntry> = {}): QuestEntry => ({ name, page: name, ...extra }) as QuestEntry
const QUESTS = [quest('Alpha'), quest('Bravo', { repeatable: true }), quest('Charlie'), quest('Delta Later', { eraTag: 'Kunark' })]
const ctx = (pins: string[]) => ({ details: {}, pins, myClasses: [], outOfEra: (q: QuestEntry) => q.eraTag === 'Kunark' })
const listed = (r: ReturnType<typeof browseQuests>): string[] => r.rows.map((x) => x.quest.name)

test('Quests tab: Favorites only lists the favorites alone, with the other filters and the search', () => {
  const on = { ...EMPTY_QUEST_FILTERS, favorites: true }
  assert.deepEqual(listed(browseQuests(QUESTS, on, ctx(['Charlie', 'Bravo']))), ['Bravo', 'Charlie'])
  assert.deepEqual(listed(browseQuests(QUESTS, { ...on, repeatable: true }, ctx(['Charlie', 'Bravo']))), ['Bravo'])
  assert.deepEqual(listed(browseQuests(QUESTS, { ...on, query: 'char' }, ctx(['Charlie', 'Bravo']))), ['Charlie'])
  assert.deepEqual(listed(browseQuests(QUESTS, on, ctx([]))), [], 'no favorites: an empty list')
  assert.equal(browseQuests(QUESTS, on, ctx([])).scope, 3, '"of N" still counts every quest in scope')
  assert.deepEqual(listed(browseQuests(QUESTS, EMPTY_QUEST_FILTERS, ctx(['Charlie']))), ['Charlie', 'Alpha', 'Bravo'], 'off: favorites on top, the rest listed')
})

test('Quests tab: a search hit waiting for its era counts under Favorites only only when it is a favorite', () => {
  const on = { ...EMPTY_QUEST_FILTERS, favorites: true, query: 'delta' }
  assert.equal(browseQuests(QUESTS, on, ctx([])).later, undefined)
  assert.equal(browseQuests(QUESTS, on, ctx(['Delta Later'])).later?.count, 1)
})

test('Quests tab: the chip is remembered, sanitized, and counts as a filter Clear resets', () => {
  assert.equal(EMPTY_QUEST_FILTERS.favorites, false)
  assert.equal(sanitizeQuestFilters({ favorites: true }).favorites, true)
  assert.equal(sanitizeQuestFilters({ favorites: 'yes' }).favorites, false)
  assert.equal(sanitizeQuestFilters({}).favorites, false, 'a filter stored before the chip reads off')
  assert.equal(questFiltersActive({ ...EMPTY_QUEST_FILTERS, favorites: true }), true)
})

// ---- the Factions tab: "Favorites only" -------------------------------------------------------------

const ref = (name: string, extra: Partial<FactionQuestRef> = {}): FactionQuestRef => ({ name, page: name, items: [], rewards: [], hits: [], ...extra })
const WORK: FactionWork = {
  raise: [ref("Guard Shilster's Stout", { repeatable: true }), ref('Bone Chips Qeynos'), ref('Rat Whiskers', { repeatable: true })],
  lower: [ref('Costs Me'), ref('Costs Me Too')],
  homeZone: 'Qeynos',
  nearby: [ref('Silent One'), ref('Silent Two')]
}
const NO_SLOTS = new Map<string, never[]>()
const base: WorkFilters = { classes: [], slot: 'ANY', coinOnly: false, repeatableOnly: false, query: '', rewardsOnly: false, cleanOnly: false, care: () => ({ tone: 'loss', why: '' }) }
const names = (qs: readonly FactionQuestRef[]): string[] => qs.map((q) => q.name)

test('Factions tab: Favorites only narrows the raises, the costs and the home-zone candidates to the favorites', () => {
  const favorites = new Set(["Guard Shilster's Stout", 'Costs Me Too', 'Silent Two'])
  const w = filterWork(WORK, { ...base, favorites }, NO_SLOTS)
  assert.deepEqual(names(w.raise), ["Guard Shilster's Stout"])
  assert.deepEqual(names(w.lower), ['Costs Me Too'])
  assert.deepEqual(names(w.nearby), ['Silent Two'], 'a favorite is the player\'s own mark, stated receipt or not')
  assert.equal(w.homeZone, 'Qeynos')
  assert.equal(filtersActive({ ...base, favorites }), true, 'a faction with no favorite is no answer to it')
  assert.equal(filtersActive({ ...base, favorites: new Set() }), true, 'on with no favorites: nothing answers')
})

test('Factions tab: Favorites only off (or not loaded) narrows nothing; on, it combines with Repeatable only', () => {
  const all = filterWork(WORK, base, NO_SLOTS)
  assert.equal(all.raise.length, 3)
  assert.equal(all.lower.length, 2)
  assert.equal(all.nearby.length, 2)
  assert.equal(filtersActive(base), false)
  const both = filterWork(WORK, { ...base, repeatableOnly: true, favorites: new Set(["Guard Shilster's Stout", 'Bone Chips Qeynos']) }, NO_SLOTS)
  assert.deepEqual(names(both.raise), ["Guard Shilster's Stout"])
})
