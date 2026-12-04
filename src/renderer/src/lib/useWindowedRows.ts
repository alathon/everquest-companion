// useWindowedRows — a dependency-free fixed-row-height windowing hook.
//
// The app's dense lists (loot rows, spell rows, pack rows) are fixed-height dense
// rows — the ideal case for simple windowing: we only render the slice of rows that
// intersects the scroll viewport, plus a small overscan, and reserve the total
// height with two spacer elements (top + bottom). This keeps the rendered DOM node
// count bounded (≈ viewport / rowHeight) no matter how long the list is, so a filter
// keystroke never has to mount hundreds of MUI rows synchronously.
//
// Why hand-rolled (not react-window): the lists are uniform-height and this is ~1
// screen of code with zero deps — see AGENTS.md "search pattern" note. For
// variable-height surfaces (Accordions) we cap+paginate instead of windowing.
//
// Usage:
//   const scrollRef = useRef<HTMLDivElement>(null)
//   const win = useWindowedRows({ count: rows.length, rowHeight: 33, scrollRef })
//   return (
//     <div ref={scrollRef} style={{ overflow: 'auto', height: '100%' }}>
//       <div style={{ height: win.topPad }} />
//       {rows.slice(win.start, win.end).map(...)}
//       <div style={{ height: win.bottomPad }} />
//     </div>
//   )
// For a <table>, render the spacers as rows with a single full-colspan <td> whose
// height is set (see LootView) so the browser's table layout keeps the geometry.
//
// THE LISTENERS BIND TO THE ELEMENT, NEVER TO THE REF (JOS-260). A ref object is stable for the
// life of the component, so an effect keyed on it runs ONCE — and a caller whose container node
// is replaced (unmounted and remounted under the same ref, as the Loot ledger's detail takeover
// does) stranded the scroll listener and the ResizeObserver on the DETACHED node. The window then
// froze at whatever slice it held: about thirty rows, the rest of the ledger blank on scroll —
// the 0.23.0 report this hook was root-caused from. The container is therefore held in STATE, and
// a layout effect with no dependency array re-reads the ref after every commit and adopts the
// node when its identity changes (the `setEl` bails on `Object.is`, so a steady container costs
// one ref read per commit and no render). Every consumer whose container mounts and unmounts with
// the hook was already immune; this makes the whole class impossible rather than conventional.
//
// A LIST THAT STARTS PARTWAY DOWN ITS SCROLLER (the Maps sidebar's three sections share one
// scroll box) passes `anchorRef`: the element the list's first row sits at. Its distance from the
// scroller's content top is read after every commit (the sections above it grow and shrink with
// the query) and subtracted from `scrollTop`, so the slice is counted from the list's own first
// row rather than the scroller's. A list at the top of its scroller passes nothing and pays nothing.
//
// A SCROLL RENDERS ONLY WHEN IT CROSSES A ROW (efficiency review, 2026-12-03). The scroll position
// used to be state written on every scroll event, so a wheel notch re-rendered the whole list ~40
// times to move the slice once. The position is now held in a ref and written to state only when
// it moves to another first row, or across the top (`sameWindowRow`). So `scrollTop` as returned is
// exact at row granularity: for a list at the top of its scroller, `floor(scrollTop / rowHeight)`
// and `scrollTop > 0` are always right, which is all a consumer may read off it (the gear header's
// shadow, its rows-above chip). A consumer that needs the exact pixel reads it from the element
// (RecipeTable's park).

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

/**
 * What a container is assumed to be tall enough to show before it has ever been measured, in px.
 * A first paint happens before the ResizeObserver has said anything, and the old fallback was
 * `overscan` ROWS (eight) — barely a quarter of a screen, which is fine when the measurement
 * lands a frame later and a blank list when it never does. A screenful is the honest guess: it
 * over-renders by a few rows for one frame at worst.
 */
const UNMEASURED_VIEWPORT = 800

export interface WindowedRows {
  /** First row index to render (inclusive). */
  start: number
  /** One past the last row index to render (exclusive). */
  end: number
  /** Height (px) of the spacer BEFORE the rendered slice. */
  topPad: number
  /** Height (px) of the spacer AFTER the rendered slice. */
  bottomPad: number
  /** Total content height (px) — count * rowHeight. */
  totalHeight: number
  /** The container's scrollTop the slice was computed from, clamped non-negative — so a consumer
   *  can style a scrolled state (the gear header's shadow) without a second listener. */
  scrollTop: number
}

export interface UseWindowedRowsOptions {
  /** Number of rows in the (already-filtered) list. */
  count: number
  /** Fixed pixel height of one row. */
  rowHeight: number
  /** Ref to the scrolling container element. Nullable: the hook reads it after every commit and
   *  simply windows nothing while there is no container (see the header). */
  scrollRef: RefObject<HTMLElement | null>
  /** Extra rows rendered above/below the viewport to hide scroll seams. Default 8. */
  overscan?: number
  /** The element the list's first row starts at, when that is not the scroller's content top
   *  (see the header). Its offset is measured after every commit. */
  anchorRef?: RefObject<HTMLElement | null>
}

/** The measured facts a slice is computed from — everything the hook learns from the DOM. */
export interface WindowedRowsInput {
  count: number
  rowHeight: number
  /** Current `scrollTop` of the container (px). */
  scrollTop: number
  /** Measured `clientHeight` of the container (px); 0 means "never measured". */
  viewport: number
  overscan: number
  /** Where the list's first row sits below the scroller's content top (px). Default 0. */
  offset?: number
}

/**
 * THE SLICE, as pure arithmetic — exported so the clamps below are testable without a browser.
 *
 * Every index is clamped and the padding invariant is total:
 *   `topPad + (end - start) * rowHeight + bottomPad === totalHeight`
 * holds for every input, including an empty list, a garbage `scrollTop` far past the end of the
 * content, and a zero/negative `rowHeight` (which no caller passes, and which would otherwise
 * divide by zero and hand the table `NaN` heights).
 */
export function windowSlice({
  count,
  rowHeight,
  scrollTop,
  viewport,
  overscan,
  offset = 0
}: WindowedRowsInput): WindowedRows {
  const row = rowHeight > 0 ? rowHeight : 1
  const rows = Math.max(0, Math.floor(count))
  const totalHeight = rows * row
  // A never-measured viewport renders a SCREENFUL rather than a handful, so a container the
  // ResizeObserver has not reported on yet still shows a usable list (see UNMEASURED_VIEWPORT).
  const visibleCount = Math.max(1, Math.ceil((viewport > 0 ? viewport : UNMEASURED_VIEWPORT) / row))
  const maxStart = Math.max(0, rows - 1)
  // Counted from the list's own first row: a list anchored below the scroller's top has not
  // scrolled at all until the scroller has moved past its anchor.
  const wanted = Math.floor(Math.max(0, scrollTop - offset) / row) - overscan
  const start = Math.min(maxStart, Math.max(0, wanted))
  const end = Math.max(start, Math.min(rows, start + visibleCount + overscan * 2))

  return {
    start,
    end,
    topPad: start * row,
    bottomPad: Math.max(0, (rows - end) * row),
    totalHeight,
    scrollTop: Math.max(0, scrollTop)
  }
}

/**
 * Whether two scroll positions draw the same window: the same first row of the list (counted from
 * its anchor, as `windowSlice` counts it) and the same side of the top. The slice, its spacers and
 * what a consumer reads off `scrollTop` (its row, whether it is scrolled at all) are equal for both.
 */
export function sameWindowRow(a: number, b: number, rowHeight: number, offset = 0): boolean {
  const row = rowHeight > 0 ? rowHeight : 1
  const rowOf = (top: number): number => Math.floor(Math.max(0, top - offset) / row)
  return rowOf(a) === rowOf(b) && (a > 0) === (b > 0)
}

export function useWindowedRows({
  count,
  rowHeight,
  scrollRef,
  overscan = 8,
  anchorRef
}: UseWindowedRowsOptions): WindowedRows {
  const [scrollTop, setScrollTop] = useState(0)
  const [viewport, setViewport] = useState(0)
  const [offset, setOffset] = useState(0)
  // THE CONTAINER ITSELF, held in state — see the header. `scrollRef.current` is read after every
  // commit and adopted only when the NODE changes, so the effects below re-bind to a replaced
  // container instead of stranding on the detached one.
  const [el, setEl] = useState<HTMLElement | null>(null)
  // NO DEPENDENCY ARRAY, and that is the fix rather than an oversight: the array the lint rule
  // wants here — `[scrollRef]` — is exactly the stale binding this hook was root-caused for. A ref
  // OBJECT never changes, so an effect keyed on it runs once and can never notice that the node
  // inside it was replaced; only a read on every commit can. React sets refs during commit, so
  // this cannot be a render-phase read either. It is not an update chain: `setEl` returns the
  // previous element unless the node's identity actually changed, and React bails out of a state
  // write whose value is `Object.is`-equal, so a steady container costs one ref read per commit.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    // Dispatch ONLY on a real change: an updater queued on every commit is not free when the
    // fiber already has work pending, and under a burst of nested commits (a variable-height list
    // re-measuring a row) it re-queued a render per commit until React's update-depth limit threw.
    const node = scrollRef.current
    if (node !== el) setEl(node)
    // The anchor's distance from the content top, re-read per commit for the same reason: what
    // sits above the list changes height without any event this hook could listen for. One
    // layout read per commit, and a write only when the number moved.
    const anchor = anchorRef?.current
    if (anchor != null && node != null) {
      const next = Math.round(anchor.getBoundingClientRect().top - node.getBoundingClientRect().top + node.scrollTop)
      if (next !== offset) setOffset(next)
    }
  })

  // The position the state holds. A scroll inside the same row changes nothing on screen, so it is
  // not written (see the header); `follow` is the one writer.
  const shown = useRef(0)
  const follow = useCallback(
    (top: number) => {
      if (sameWindowRow(shown.current, top, rowHeight, offset)) return
      shown.current = top
      setScrollTop(top)
    },
    [rowHeight, offset]
  )

  const measure = useCallback(() => {
    if (!el) return
    follow(el.scrollTop)
    setViewport(el.clientHeight)
  }, [el, follow])

  // Measure once mounted and whenever the container resizes.
  useLayoutEffect(() => {
    if (!el) return
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [el, measure])

  // Track scroll position on the container.
  useEffect(() => {
    if (!el) return
    const onScroll = (): void => follow(el.scrollTop)
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [el, follow])

  return windowSlice({ count, rowHeight, scrollTop, viewport, overscan, offset })
}
