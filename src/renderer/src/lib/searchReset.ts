// lib/searchReset.ts — A RESTART STARTS EVERY SEARCH FRESH (owner, 2026-12-05: "on a restart of the
// app, it should NOT be retaining search criteria"; the World map's search box still held a word from
// an earlier session and hid every Plan quest step).
//
// THE RULE, ONCE FOR THE WHOLE APP: what is typed into a search box, and the picks of a tab's filters
// (what its Clear filters button clears), last the session. The display choices beside them (layers,
// switches no Clear filters touches, sort, columns, widths, sub-tabs, class pins) and the player's
// data outlive a restart. Within a session nothing changes: Back/Forward, a tab switch, the left menu
// and a reload all find the search as it was left. One owner exception: Gear's "Current era" and
// "Owned or looted" chips are cleared by Clear filters but outlive a restart (2026-12-05, "no keep
// those as they were").
//
// Where a search lives:
//   - memory: every `useFilterState` filter (lib/viewHistory.ts `lastFilter`), gone with the process
//   - sessionStorage: the gear area's search boxes and narrowings (gear/areaMemory.ts session tier),
//     the Tradeskills search and pick (tradeskillMemory.ts, plannerMemory.ts), gone with the window
//   - localStorage, in one stored value beside choices that stay: the rows of STORED_SEARCHES. They
//     keep their one store for the session, and `resetSearchesOncePerLaunch` takes the search part
//     out once, as the main window first loads (lib/launchSearchReset.ts, main.tsx's first import).
//
// ONCE PER LAUNCH: the main window's sessionStorage carries the mark. A new process opens a new window
// with an empty sessionStorage (the gear e2e's relaunch proves that tier); a reload of the same window
// keeps it, so a dev reload or a crash recovery clears nothing mid-session. The overlays load another
// page and never run this, so an overlay opened later cannot clear the main window's search.
//
// A NEW STORED SEARCH: keep it in memory (`useFilterState`) and it needs nothing here. One kept in
// localStorage beside lasting choices gets a row below and a case in tests/searchReset.test.mts that
// reads the cleared value back through the store's own reader.
//
// Pure: no React, no window. The keys are spelled here because the stores' modules pull in catalogs
// this first-loaded module must not; the test pins each to its store's own constant.

/** The slice of `Storage` this module uses, so a test can hand it a plain object. */
export interface KeyStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

/** One stored object holding search criteria beside choices that stay. */
export interface StoredSearch {
  key: string
  /** where the player sees it */
  what: string
  /** the fields that are search criteria (the rest stay), or */
  drop?: readonly string[]
  /** the only fields that stay (the rest are search criteria) */
  keep?: readonly string[]
}

export const STORED_SEARCHES: readonly StoredSearch[] = [
  // shared/worldMap/viewPrefs.ts WORLD_VIEW_KEY: the style, Plan quests and the other layers, the route and the line settings stay
  { key: 'eq.maps.world', what: 'World map: the search box and the Filters popover', drop: ['filter'] },
  // shared/quests/questBrowse.ts QUEST_FILTERS_KEY: "Show not in game" is a view choice its Clear filters leaves alone
  { key: 'eq.quests.filters', what: 'Quests list: the search box and the filters', keep: ['showWikiDeleted'] },
  // gear/areaMemory.ts GearFormMemory: "Ignore haste" changes the scores, it narrows nothing; "Current era" and
  // "Owned or looted" outlive a restart as they did before this rule (owner, 2026-12-05: "no keep those as they were")
  { key: 'eq.gear.filters', what: 'Gear: slot, weapon type, zone and effect picks', drop: ['slots', 'weaponTypes', 'zones', 'effect'] },
  // gear/areaMemory.ts BrowseFormMemory: the socket is the Exaltations sub-tab
  { key: 'eq.planner.filters', what: 'Exaltations: the donor slot and "usable by these classes"', drop: ['slot', 'trioOnly'] }
]

/** Does field `k` of `s`'s object stay across a launch? */
const stays = (s: StoredSearch, k: string): boolean => (s.keep !== undefined ? s.keep.includes(k) : !(s.drop ?? []).includes(k))

/**
 * The stored text with its search criteria taken out: `null` to remove the key (nothing left, or text
 * no reader could use anyway), the same text when it holds no search criteria.
 */
export function withoutSearch(raw: string, s: StoredSearch): string | null {
  let v: unknown
  try {
    v = JSON.parse(raw)
  } catch {
    return null
  }
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return null
  const all = Object.entries(v as Record<string, unknown>)
  const left = all.filter(([k]) => stays(s, k))
  if (left.length === all.length) return raw
  return left.length === 0 ? null : JSON.stringify(Object.fromEntries(left))
}

/** Take every stored search out of `store`; the keys it changed. Never throws: a key it cannot reach keeps its value. */
export function dropStoredSearches(store: KeyStore, list: readonly StoredSearch[] = STORED_SEARCHES): string[] {
  const changed: string[] = []
  for (const s of list) {
    try {
      const raw = store.getItem(s.key)
      if (raw === null) continue
      const next = withoutSearch(raw, s)
      if (next === raw) continue
      if (next === null) store.removeItem(s.key)
      else store.setItem(s.key, next)
      changed.push(s.key)
    } catch {
      // storage refused this key; the others still go
    }
  }
  return changed
}

/** The main window's sessionStorage mark: this launch's stored searches are already cleared. */
export const SEARCH_RESET_MARK = 'eq.searchReset.done'

/**
 * Once per launch: clear the stored searches in `local` unless `session` says this window already did.
 * Either storage missing: nothing (a launch cannot be told from a reload). True when it cleared.
 */
export function resetSearchesOncePerLaunch(session: KeyStore | null, local: KeyStore | null): boolean {
  if (session === null || local === null) return false
  try {
    if (session.getItem(SEARCH_RESET_MARK) !== null) return false
    session.setItem(SEARCH_RESET_MARK, '1')
  } catch {
    return false
  }
  dropStoredSearches(local)
  return true
}
