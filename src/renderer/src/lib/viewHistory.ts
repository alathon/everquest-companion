// lib/viewHistory.ts — WHAT A TAB WAS SHOWING, kept with the history entry a link leaves behind, so
// Back (and Forward) put the tab back exactly as it was.
//
// THE ASK (owner, 2026-12-05; requirements/back-navigation.md): "i went from a quest to a faction to
// an item reward and when i pressed back to the factions, my query filter was gone and i couldn't
// remember which faction i was looking at. It should remember when i go back where i came from
// always right?" A tab is UNMOUNTED on every tab switch (App draws one view), so its `useState` was
// gone by the time Back brought the tab back: the origin stack (navOrigin.ts) returned to the VIEW
// and nothing else.
//
// THE ONE MECHANISM (RULES.md rule 21). Each piece of a tab's view state that Back should restore is
// a PART: a mounted component registers how to read it (`registerViewPart`). When the router leaves a
// view by a link, Back or Forward, it reads every registered part of that view (`snapshotView`) and
// stores the record ON THE HISTORY ENTRY it pushes (`NavOrigin.state`). When Back or Forward returns
// to an entry, the router hands that record over (`arriveWith`) and the tab's parts read their own
// values as they mount (`restoredPart`), each spending its value after its first commit
// (`spendPart`). Every other arrival (the nav row, a fresh link, a bare opener) clears the hand-over,
// so a tab opened any other way opens as it always did. The React side is `useViewHistory.ts`.
//
// It replaced `lib/navReturn.ts`, the one-slot park that only a few tabs used and that a second tab's
// park overwrote (BRANCH_NOTES "TRAP: lib/navReturn is ONE slot"): the state now rides each entry, so
// a chain of links (Quests -> Factions -> Loot) unwinds with every tab as it was.
//
// SESSION-LIFETIME, IN MEMORY: no storage, no IPC, no JSON. A part's value is whatever the tab keeps
// (an object, a Set); the only reader of a part is the component that wrote it.
//
// TYPE-ONLY import of `View`, the navOrigin.ts reason: `appViews` reads `import.meta.env`, and an
// erased import is what lets `node --test` load this file (tests/viewHistory.test.mts).

import type { View } from '../appViews'

/** One view's parts, by name: what a history entry carries for the tab it left. */
export type ViewState = Readonly<Record<string, unknown>>

/** The mounted parts of each view: how to read each one's current value. */
const readers = new Map<View, Map<string, () => unknown>>()

/** What Back or Forward just brought back, until the next navigation or until each part takes it. */
let arrival: { view: View; parts: Map<string, unknown> } | null = null

/**
 * A mounted part of `view` says how to read its value. Returns the unregister. The newest
 * registration of a name wins, and an unregister only removes its own (React's StrictMode mounts,
 * unmounts and mounts again; a part that moved between two components hands over cleanly).
 */
export function registerViewPart(view: View, part: string, read: () => unknown): () => void {
  let parts = readers.get(view)
  if (parts === undefined) {
    parts = new Map()
    readers.set(view, parts)
  }
  parts.set(part, read)
  return () => {
    const now = readers.get(view)
    if (now?.get(part) === read) now.delete(part)
  }
}

/**
 * Every mounted part of `view`, read now, or `null` when the view registered none (or every part
 * read `undefined`). The router calls it as a link, Back or Forward leaves the view, while the view
 * is still on screen.
 */
export function snapshotView(view: View): ViewState | null {
  const parts = readers.get(view)
  if (parts === undefined || parts.size === 0) return null
  const out: Record<string, unknown> = {}
  let any = false
  for (const [name, read] of parts) {
    const value = read()
    if (value === undefined) continue
    out[name] = value
    any = true
  }
  return any ? out : null
}

/**
 * The router, on every navigation: Back or Forward passes the entry it returned to (its view and
 * the state it carried); every other navigation passes `null`, so nothing is restored.
 */
export function arriveWith(view: View | null, state: ViewState | null): void {
  arrival = view === null || state === null ? null : { view, parts: new Map(Object.entries(state)) }
}

/**
 * The value `part` had when `view` was left, if Back or Forward is what brought `view` back and the
 * part has not taken it yet; else `undefined`. Reading does not spend it (a render can be thrown
 * away before it commits); `spendPart` does, after the part's first commit.
 */
export function restoredPart(view: View, part: string): unknown {
  if (arrival?.view !== view) return undefined
  return arrival.parts.get(part)
}

/** A part has committed with its restored value: a later mount of it (a remount) opens fresh. */
export function spendPart(view: View, part: string): void {
  if (arrival?.view !== view) return
  arrival.parts.delete(part)
  if (arrival.parts.size === 0) arrival = null
}

// ---- FILTERS: kept by any door, cleared by one button (owner, 2026-12-05: "sure, as long as they have
// a clear or reset button so they don't have to manually do that") ----------------------------------
//
// A FILTER part (a search, a switch, a chip) is also remembered for the session as the tab unmounts, so
// the nav row and a fresh link open the tab with the filters it was left with; Back and Forward still
// put back that step's own value. Each filter says whether it differs from its default, and the one
// shared "Clear filters" button (lib/ClearFilters.tsx) shows while any does and resets them all.

const lastFilters = new Map<string, unknown>()
const resets = new Map<View, Map<string, () => void>>()
const dirty = new Map<View, Set<string>>()
const listeners = new Set<() => void>()

/** A filter's value as its tab unmounted, for the next arrival by any door. */
export function rememberFilter(view: View, part: string, value: unknown): void {
  lastFilters.set(`${view}.${part}`, value)
}

/** The value a filter had when its tab last unmounted, or `undefined`. */
export function lastFilter(view: View, part: string): unknown {
  return lastFilters.get(`${view}.${part}`)
}

/** A mounted filter says how to go back to its default. Returns the unregister (its own only). */
export function registerReset(view: View, part: string, reset: () => void): () => void {
  let parts = resets.get(view)
  if (parts === undefined) {
    parts = new Map()
    resets.set(view, parts)
  }
  parts.set(part, reset)
  return () => {
    const now = resets.get(view)
    if (now?.get(part) === reset) now.delete(part)
  }
}

/** A filter reports whether it differs from its default; listeners hear only real changes. */
export function markDirty(view: View, part: string, on: boolean): void {
  let parts = dirty.get(view)
  if (parts === undefined) {
    parts = new Set()
    dirty.set(view, parts)
  }
  if (parts.has(part) === on) return
  if (on) parts.add(part)
  else parts.delete(part)
  for (const l of listeners) l()
}

/** Does any filter of `view` differ from its default? */
export function isDirty(view: View): boolean {
  return (dirty.get(view)?.size ?? 0) > 0
}

export function subscribeDirty(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** The button: every mounted filter of `view` back to its default. */
export function resetFilters(view: View): void {
  for (const reset of [...(resets.get(view)?.values() ?? [])]) reset()
}

/** What kind of collection a value is, so two of different kinds are never equal. */
function kindOf(v: object): 'set' | 'map' | 'array' | 'object' {
  if (v instanceof Set) return 'set'
  if (v instanceof Map) return 'map'
  return Array.isArray(v) ? 'array' : 'object'
}

/** Two collections, compared entry by entry. */
function sameEntries(a: object, b: object): boolean {
  const kind = kindOf(a)
  if (kind !== kindOf(b)) return false
  if (kind === 'set') return (a as Set<unknown>).size === (b as Set<unknown>).size && [...(a as Set<unknown>)].every((v) => (b as Set<unknown>).has(v))
  if (kind === 'map') {
    const ma = a as Map<unknown, unknown>
    const mb = b as Map<unknown, unknown>
    return ma.size === mb.size && [...ma].every(([k, v]) => mb.has(k) && sameValue(v, mb.get(k)))
  }
  const ra = a as Record<string, unknown>
  const rb = b as Record<string, unknown>
  const ka = Object.keys(ra)
  return ka.length === Object.keys(rb).length && ka.every((k) => sameValue(ra[k], rb[k]))
}

/** Value equality for what filters hold: primitives, arrays, Sets, Maps and plain objects. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  return sameEntries(a, b)
}

/** Test seam: the module is window-lifetime state, and a test wants a clean one. */
export function resetViewHistory(): void {
  readers.clear()
  arrival = null
  lastFilters.clear()
  resets.clear()
  dirty.clear()
  listeners.clear()
}
