// lib/useViewHistory.ts — the React side of lib/viewHistory.ts: how a tab says what Back should put
// back, and gets it back. One import per tab, one line per remembered piece (RULES.md rule 21).
//
//   useHistoryState(view, part, initial)   a `useState` whose value rides the history entry
//   useHistoryScroll(view, part, ref)      a scroller's position, read as the tab is left
//   useRestored(view, part)                the restored value alone, for state kept elsewhere
//   useViewPart(view, part, read)          the reader alone, for state the hook does not own
//
// A part is restored ONLY when Back or Forward is what brought the tab back; the nav row, a fresh link
// and a bare opener open the tab as before (owner, 2026-12-05: "It should remember when i go back
// where i came from"). A tab that already remembers a field for the session (the gear area's forms,
// the Quests filters, the Tradeskills workbench) keeps doing so; a part carries what it would forget.

import { type Dispatch, type RefObject, type SetStateAction, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { View } from '../appViews'
import { registerViewPart, restoredPart, spendPart } from './viewHistory'

/**
 * The value `part` of `view` had when Back or Forward last left it, read once as the component
 * mounts (React keeps the first initializer result, so StrictMode's second call changes nothing), or
 * `undefined` on every other arrival. Spent after the first commit, so a remount opens fresh. The
 * only writer of a part is the tab that reads it, so the cast is the tab's own shape.
 */
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- `T` is the part's shape, named by the tab that wrote it
export function useRestored<T>(view: View, part: string): T | undefined {
  const [value] = useState(() => restoredPart(view, part) as T | undefined)
  useEffect(() => {
    spendPart(view, part)
  }, [view, part])
  return value
}

/**
 * `read` is this part's value for the history entry a navigation leaves behind. It is called while
 * the tab is still on screen (the router reads it as the link, Back or Forward fires), through a ref,
 * so a fresh closure per render costs no re-registration.
 */
export function useViewPart(view: View, part: string, read: () => unknown): void {
  const latest = useRef(read)
  useEffect(() => {
    latest.current = read
  })
  useEffect(() => registerViewPart(view, part, () => latest.current()), [view, part])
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
