// lib/MasonryGrid.tsx: a packed grid of cards, each only as tall as its own content (lib/masonry.ts says where each
// goes and why). Used by Best in slot's cards on Gear and in the Pet Den (gear/BisParts.tsx `SheetGrid`).
//
// HOW: a CSS grid with the plain grid's columns (`repeat(auto-fill, minmax(min, 1fr))`) and rows `UNIT` px tall;
// each card sits in its column on the row line its column has reached and spans its own height. The DOM keeps the
// cards in their given order, so Tab, screen readers and the specs' selectors read them as before. One measure
// pass reads every card's height after a render (before paint) and again when a card or the grid is resized
// (a ResizeObserver, no per-frame loop); a pass that changes nothing sets no state.
//
// `held`: the card whose height changes must not move the others (the open card). Its column is chosen from the
// height it had when last measured without being held.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type JSX, type ReactNode } from 'react'
import { Box } from '@mui/material'
import { masonryColumns, placeMasonry, type MasonryPlace } from './masonry'

/** px a grid row is: a card's gap below is at most this much over `gap`. */
const UNIT = 2
/** px a column may be longer than the shortest and still take the next card (masonry.ts rule 2). */
const SLACK = 24

export interface MasonryItem {
  key: string
  node: ReactNode
}

const samePlaces = (a: Readonly<Record<string, MasonryPlace>>, b: Readonly<Record<string, MasonryPlace>>): boolean => {
  const ka = Object.keys(a)
  if (ka.length !== Object.keys(b).length) return false
  return ka.every((k) => {
    const p = a[k]
    const q = b[k] as MasonryPlace | undefined
    return p.col === q?.col && p.row === q.row && p.span === q.span
  })
}

export function MasonryGrid({ items, min, gap = 8, held = null, testId }: { items: readonly MasonryItem[]; /** a card's least width, px */ min: number; /** px between cards */ gap?: number; held?: string | null; testId?: string }): JSX.Element {
  const gridRef = useRef<HTMLDivElement | null>(null)
  const els = useRef(new Map<string, HTMLElement>())
  const closed = useRef(new Map<string, number>())
  const [places, setPlaces] = useState<Readonly<Record<string, MasonryPlace>> | null>(null)
  const latest = useRef({ items, held, min, gap })
  latest.current = { items, held, min, gap }

  const measure = useCallback((): void => {
    const grid = gridRef.current
    if (grid === null) return
    const { items: list, held: hold, min: least, gap: between } = latest.current
    const drawn = list.map((it) => els.current.get(it.key)?.getBoundingClientRect().height ?? 0)
    list.forEach((it, i) => {
      if (it.key !== hold && drawn[i] > 0) closed.current.set(it.key, drawn[i])
    })
    const cols = masonryColumns(grid.clientWidth, least, between)
    const shut = list.map((it, i) => closed.current.get(it.key) ?? drawn[i])
    const placed = placeMasonry(shut, drawn, { cols, unit: UNIT, gap: between, slack: SLACK })
    const next: Record<string, MasonryPlace> = {}
    list.forEach((it, i) => {
      next[it.key] = placed[i]
    })
    setPlaces((prev) => (prev !== null && samePlaces(prev, next) ? prev : next))
  }, [])

  // After every render (a card opened, the list changed), before paint.
  useLayoutEffect(measure)

  // A card or the grid resized without a render (the window, a font, the e2e's forced narrow columns).
  const keys = items.map((it) => it.key).join('\n')
  useEffect(() => {
    const ro = new ResizeObserver(() => measure())
    if (gridRef.current !== null) ro.observe(gridRef.current)
    els.current.forEach((el) => ro.observe(el))
    return () => ro.disconnect()
  }, [measure, keys])

  return (
    <Box
      ref={gridRef}
      data-testid={testId}
      data-masonry={places === null ? undefined : 'true'}
      sx={{ display: 'grid', columnGap: `${String(gap)}px`, rowGap: places === null ? `${String(gap)}px` : 0, gridAutoRows: places === null ? undefined : `${String(UNIT)}px`, alignItems: 'start', gridTemplateColumns: `repeat(auto-fill, minmax(${String(min)}px, 1fr))` }}
    >
      {items.map((it) => {
        const p = places?.[it.key]
        return (
          <Box
            key={it.key}
            data-masonry-item={it.key}
            ref={(el: HTMLDivElement | null) => {
              if (el === null) els.current.delete(it.key)
              else els.current.set(it.key, el)
            }}
            style={p === undefined ? undefined : { gridColumn: p.col, gridRow: `${String(p.row)} / span ${String(p.span)}` }}
            sx={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}
          >
            {it.node}
          </Box>
        )
      })}
    </Box>
  )
}
