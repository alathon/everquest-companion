// lib/useViewHistory.ts — the React side of lib/viewHistory.ts: how a tab says what Back should put
// back, and gets it back. One import per tab, one line per remembered piece (RULES.md rule 21).
//
//   useHistoryState(view, part, initial)   a `useState` whose value rides the history entry
//   useFilterState(view, part, defaults)   a search or filter: rides the entry, AND is kept for the
//                                          next arrival by any door, AND the shared "Clear filters"
//                                          button (lib/ClearFilters.tsx) resets it
//   useHistoryScroll(view, part, ref)      a scroller's position, read as the tab is left
//   useRestored(view, part)                the restored value alone, for state kept elsewhere
//   useViewPart(view, part, read)          the reader alone, for state the hook does not own
//
// A `useHistoryState` part (an open page, an open row, a sub-tab, a scroll) is restored ONLY when Back
// or Forward is what brought the tab back (owner, 2026-12-05: "It should remember when i go back where
// i came from"). A filter is kept by every door (the owner, same day, on keeping searches and filters
// from the left menu too: "sure, as long as they have a clear or reset button so they don't have to
// manually do that"). A tab that already keeps a field in storage (the gear area's forms, the Quests
// filters, the Tradeskills workbench) keeps doing so; its field rides the entry per Back step.

import { type Dispatch, type RefObject, type SetStateAction, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { View } from '../appViews'
import { lastFilter, markDirty, registerReset, registerViewPart, rememberFilter, restoredPart, sameValue, spendPart } from './viewHistory'

/**
 * The value `part` of `view` had when Back or Forward last left it, read once as the component
 * mounts (React keeps the first initializer result, so StrictMode's second call changes nothing), or
 * `undefined` on every other arrival. Spent after the first commit, so a remount opens fresh. The
 * only writer of a part is the tab that reads it, so the cast is the tab's own shape.
 */
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- `T` is the part's shape, named by the tab that wrote it
export function useRestored<T>(view: View | undefined, part: string): T | undefined {
  const [value] = useState(() => (view === undefined ? undefined : (restoredPart(view, part) as T | undefined)))
  useEffect(() => {
    if (view !== undefined) spendPart(view, part)
  }, [view, part])
  return value
}

/**
 * `read` is this part's value for the history entry a navigation leaves behind. It is called while
 * the tab is still on screen (the router reads it as the link, Back or Forward fires), through a ref,
 * so a fresh closure per render costs no re-registration. An `undefined` view rides nothing (a
 * shared hook whose caller did not name its tab, `useRemembered`'s optional view).
 */
export function useViewPart(view: View | undefined, part: string, read: () => unknown): void {
  const latest = useRef(read)
  useEffect(() => {
    latest.current = read
  })
  useEffect(() => (view === undefined ? undefined : registerViewPart(view, part, () => latest.current())), [view, part])
}

/** `useState` that rides the history: Back or Forward to this tab restores it, any other arrival starts at `initial`. */
export function useHistoryState<T>(view: View, part: string, initial: T | (() => T)): [T, Dispatch<SetStateAction<T>>] {
  const restored = useRestored<T>(view, part)
  const [value, setValue] = useState<T>(() => {
    if (restored !== undefined) return restored
    return typeof initial === 'function' ? (initial as () => T)() : initial
  })
  useViewPart(view, part, () => value)
  return [value, setValue]
}

/**
 * A scroller's position as a part: read from the node as the tab is left, put back once after Back or
 * Forward, in a layout effect (before paint) on the first render where `ready` is true and the node is
 * mounted. `ready` is the caller's "the rows are drawn" (a list that loads its data first). Returns
 * whether this mount restores a position (a tab that scrolls a row into view on mount skips that then).
 */
export function useHistoryScroll(view: View, part: string, ref: RefObject<HTMLElement | null>, ready = true): boolean {
  const restored = useRestored<number>(view, part)
  const pending = useRef(restored)
  useViewPart(view, part, () => ref.current?.scrollTop)
  useLayoutEffect(() => {
    const el = ref.current
    if (!ready || pending.current === undefined || el === null) return
    el.scrollTop = pending.current
    pending.current = undefined
  })
  return restored !== undefined
}

/**
 * A filter that can be cleared: it reports whether `value` differs from `defaults` (for the shared
 * "Clear filters" button) and registers `reset` with it. For state the caller keeps elsewhere (the gear
 * area's storage); `useFilterState` is the usual way in.
 */
export function useResettable(view: View | undefined, part: string, filter: { value: unknown; defaults: unknown; reset: () => void }): void {
  const { value, defaults, reset } = filter
  const latest = useRef(reset)
  useEffect(() => {
    latest.current = reset
  })
  useEffect(() => (view === undefined ? undefined : registerReset(view, part, () => latest.current())), [view, part])
  const differs = !sameValue(value, defaults)
  useEffect(() => {
    if (view !== undefined) markDirty(view, part, differs)
  }, [view, part, differs])
  useEffect(
    () => () => {
      if (view !== undefined) markDirty(view, part, false)
    },
    [view, part]
  )
}

/**
 * A search or filter. Back or Forward put back that step's value; any other arrival (the nav row, a
 * link) opens on the value the tab was last left with, unless the door brought its own (`arrival`, an
 * Overview widget's saved search); the shared "Clear filters" button resets it to `defaults`.
 */
export function useFilterState<T>(view: View, part: string, defaults: T, arrival?: T): [T, Dispatch<SetStateAction<T>>] {
  const restored = useRestored<T>(view, part)
  const [value, setValue] = useState<T>(() => {
    if (restored !== undefined) return restored
    if (arrival !== undefined) return arrival
    const last = lastFilter(view, part) as T | undefined
    return last !== undefined ? last : defaults
  })
  useViewPart(view, part, () => value)
  const latest = useRef(value)
  useEffect(() => {
    latest.current = value
  })
  useEffect(() => () => rememberFilter(view, part, latest.current), [view, part])
  const [first] = useState(defaults)
  useResettable(view, part, { value, defaults: first, reset: () => setValue(first) })
  return [value, setValue]
}
