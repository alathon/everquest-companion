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

/** Test seam: the module is window-lifetime state, and a test wants a clean one. */
export function resetViewHistory(): void {
  readers.clear()
  arrival = null
}
