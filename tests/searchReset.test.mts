// A RESTART STARTS EVERY SEARCH FRESH (owner, 2026-12-05: "on a restart of the app, it should NOT be
// retaining search criteria"). lib/searchReset.ts is the one rule: the stored searches lose their
// search part once per launch, the choices stored beside them stay, and a reload of the same window
// clears nothing. Each store's case reads the cleared value back through that store's own reader, so
// a renamed field fails here rather than quietly surviving a restart.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  SEARCH_RESET_MARK,
  STORED_SEARCHES,
  dropStoredSearches,
  resetSearchesOncePerLaunch,
  withoutSearch,
  type KeyStore,
  type StoredSearch
} from '../src/renderer/src/lib/searchReset'
import { WORLD_VIEW_KEY, readWorldViewPrefs } from '../src/shared/worldMap/viewPrefs'
import { NO_WORLD_FILTER } from '../src/shared/worldMap/filters'
import { EMPTY_QUEST_FILTERS, QUEST_FILTERS_KEY, sanitizeQuestFilters } from '../src/shared/quests/questBrowse'
import { AREA_FORM_TIER, DEFAULT_GEAR_FORM, sanitizeBrowseForm, sanitizeGearForm, type BrowseFormMemory } from '../src/renderer/src/features/gear/areaMemory'
import { GEAR_ZONE_STEMS } from '../src/renderer/src/features/gear/gearZones'

/** A Storage stand-in over a Map; `refuse` makes every call on that key throw. */
function memoryStore(init: Record<string, string> = {}, refuse = ''): KeyStore & { map: Map<string, string> } {
  const map = new Map(Object.entries(init))
  const guard = (k: string): void => {
    if (k === refuse) throw new Error('storage refused')
  }
  return {
    map,
    getItem: (k) => (guard(k), map.get(k) ?? null),
    setItem: (k, v) => (guard(k), void map.set(k, v)),
    removeItem: (k) => (guard(k), void map.delete(k))
  }
}

const row = (key: string): StoredSearch => {
  const r = STORED_SEARCHES.find((s) => s.key === key)
  assert.ok(r, `no row for ${key}`)
  return r
}

test('the keys are the stores` own: the World map, Quests and two gear-area forms', () => {
  assert.deepEqual(
    STORED_SEARCHES.map((s) => s.key),
    [WORLD_VIEW_KEY, QUEST_FILTERS_KEY, 'eq.gear.filters', 'eq.planner.filters']
  )
  // the gear rows name keys the area actually remembers, on the tier that outlives a restart
  assert.equal(AREA_FORM_TIER['eq.gear.filters'], 'restart')
  assert.equal(AREA_FORM_TIER['eq.planner.filters'], 'restart')
  for (const s of STORED_SEARCHES) assert.ok((s.drop === undefined) !== (s.keep === undefined), `${s.key}: drop or keep, one of them`)
})

test('withoutSearch: drops the named fields, keeps the rest; nothing to drop is the same text', () => {
  const s: StoredSearch = { key: 'k', what: '', drop: ['q'] }
  assert.equal(withoutSearch(JSON.stringify({ q: 'warrens', on: true }), s), JSON.stringify({ on: true }))
  const clean = JSON.stringify({ on: true })
  assert.equal(withoutSearch(clean, s), clean)
  assert.equal(withoutSearch(JSON.stringify({ q: 'x' }), s), null, 'nothing left: the key goes')
  const k: StoredSearch = { key: 'k', what: '', keep: ['view'] }
  assert.equal(withoutSearch(JSON.stringify({ view: 1, a: 2, b: 3 }), k), JSON.stringify({ view: 1 }))
  for (const junk of ['{', 'null', '[1,2]', '"text"', '7']) assert.equal(withoutSearch(junk, s), null, junk)
})

test('dropStoredSearches: only the listed keys change, and a refusing key does not stop the rest', () => {
  const store = memoryStore({ 'eq.maps.world': JSON.stringify({ plan: true, filter: { q: 'warrens' } }), 'eq.gear.sort': '{"key":"hp","dir":"desc"}' })
  assert.deepEqual(dropStoredSearches(store), ['eq.maps.world'])
  assert.equal(store.map.get('eq.maps.world'), JSON.stringify({ plan: true }))
  assert.equal(store.map.get('eq.gear.sort'), '{"key":"hp","dir":"desc"}', 'the sort is not a search')
  assert.deepEqual(dropStoredSearches(store), [], 'a second pass finds nothing')

  const refusing = memoryStore({ [QUEST_FILTERS_KEY]: JSON.stringify({ query: 'avenger' }), 'eq.gear.filters': JSON.stringify({ slots: ['head'] }) }, 'eq.maps.world')
  assert.deepEqual(dropStoredSearches(refusing), [QUEST_FILTERS_KEY, 'eq.gear.filters'])
})

test('once per launch: a fresh window clears, a reload of it does not, the next launch clears again', () => {
  const local = memoryStore({ 'eq.maps.world': JSON.stringify({ plan: true, filter: { q: 'warrens' } }) })
  const session = memoryStore()
  assert.equal(resetSearchesOncePerLaunch(session, local), true)
  assert.equal(session.map.get(SEARCH_RESET_MARK), '1')
  assert.equal(local.map.get('eq.maps.world'), JSON.stringify({ plan: true }))

  // the session types a new search, then the window reloads: the mark is still there
  local.map.set('eq.maps.world', JSON.stringify({ plan: true, filter: { q: 'kithicor' } }))
  assert.equal(resetSearchesOncePerLaunch(session, local), false)
  assert.equal(readWorldViewPrefs(local.map.get('eq.maps.world') ?? null).filter.q, 'kithicor', 'kept within the session')

  // a new process: a new window, an empty sessionStorage
  assert.equal(resetSearchesOncePerLaunch(memoryStore(), local), true)
  assert.equal(readWorldViewPrefs(local.map.get('eq.maps.world') ?? null).filter.q, '')

  assert.equal(resetSearchesOncePerLaunch(null, local), false, 'no sessionStorage: a launch cannot be told from a reload')
  assert.equal(resetSearchesOncePerLaunch(memoryStore({}, SEARCH_RESET_MARK), local), false)
})

test('World map: the search and every filter go; Plan quests, the style, the layers and the lines stay', () => {
  const stored = {
    style: 'ink',
    plan: true,
    mode: 'short',
    route: false,
    myPorts: false,
    wish: true,
    level: true,
    ports: true,
    clicks: true,
    consumables: true,
    lines: { ink: { route: { width: 5 } } },
    filter: { q: 'warrens', kinds: ['kill'], ready: true, quests: ['The Fiery Avenger'], lo: 20, hi: 30, types: ['dungeon'], eras: ['classic'], wish: true, good: true, ports: ['druid'] }
  }
  const before = readWorldViewPrefs(JSON.stringify(stored))
  assert.equal(before.filter.q, 'warrens', 'the fixture really holds a search')
  assert.equal(before.style, 'ink')
  assert.deepEqual(Object.keys(before.lines), ['ink'], 'and a line setting')
  const after = readWorldViewPrefs(withoutSearch(JSON.stringify(stored), row(WORLD_VIEW_KEY)))
  assert.deepEqual(after.filter, NO_WORLD_FILTER)
  assert.deepEqual({ ...after, filter: null }, { ...before, filter: null })
  assert.equal(after.plan, true)
})

test('Quests list: the search and the filters go; "Show not in game" stays', () => {
  const stored = { query: 'avenger', zone: 'Qeynos', cls: 'PAL', mine: true, faction: 'Guards of Qeynos', era: 'classic', minLevel: 20, maxLevel: 50, epic: true, repeatable: true, exp: true, steps: true, hereOnly: true, favorites: true, showWikiDeleted: true }
  assert.equal(sanitizeQuestFilters(stored).query, 'avenger')
  const left = withoutSearch(JSON.stringify(stored), row(QUEST_FILTERS_KEY))
  assert.deepEqual(sanitizeQuestFilters(JSON.parse(left ?? 'null')), { ...EMPTY_QUEST_FILTERS, showWikiDeleted: true })
  assert.equal(withoutSearch(JSON.stringify({ ...stored, showWikiDeleted: false }), row(QUEST_FILTERS_KEY)), JSON.stringify({ showWikiDeleted: false }))
})

test('Gear: the slot, weapon, zone and effect picks go back to their defaults; Current era, Owned or looted and Ignore haste stay', () => {
  // owner, 2026-12-05, on the era and owned chips: "no keep those as they were"
  const stored = { slots: ['HEAD'], weaponTypes: ['1HS'], zones: [GEAR_ZONE_STEMS[0]], effect: 'proc', eraOnly: false, ownedOnly: true, ignoreHaste: true }
  const before = sanitizeGearForm(stored)
  assert.deepEqual(before.slots, ['HEAD'], 'the fixture really holds a pick')
  assert.equal(before.eraOnly === DEFAULT_GEAR_FORM.eraOnly || before.ownedOnly === DEFAULT_GEAR_FORM.ownedOnly, false, 'and both chips off their defaults')
  const left = withoutSearch(JSON.stringify(stored), row('eq.gear.filters'))
  assert.deepEqual(sanitizeGearForm(JSON.parse(left ?? 'null')), { ...DEFAULT_GEAR_FORM, eraOnly: false, ownedOnly: true, ignoreHaste: true })
  // chips alone are no search: the stored text is left as it was
  const chips = JSON.stringify({ eraOnly: false, ownedOnly: true })
  assert.equal(withoutSearch(chips, row('eq.gear.filters')), chips)
})

test('Exaltations: the donor slot and "usable by these classes" go back to their defaults; the socket tab stays', () => {
  const fallback: BrowseFormMemory = { socket: 'proc', slot: null, trioOnly: true }
  const stored = { socket: 'focus', slot: 'HEAD', trioOnly: false }
  assert.equal(sanitizeBrowseForm(stored, fallback).slot, 'HEAD', 'the fixture really holds a pick')
  const left = withoutSearch(JSON.stringify(stored), row('eq.planner.filters'))
  assert.deepEqual(sanitizeBrowseForm(JSON.parse(left ?? 'null'), fallback), { socket: 'focus', slot: null, trioOnly: true })
})

test('the main window clears first, before anything else loads; the overlays never do', () => {
  const firstImport = /^import\s[^\r\n]*/m.exec(readFileSync('src/renderer/src/main.tsx', 'utf8'))?.[0]
  assert.equal(firstImport, "import './lib/launchSearchReset'")
  assert.ok(!readFileSync('src/renderer/src/overlay/main.tsx', 'utf8').includes('launchSearchReset'), 'an overlay must not clear the main window`s searches')
})
