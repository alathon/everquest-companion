// lib/masonry.ts: where each card of a packed (masonry) grid goes. Pure; lib/MasonryGrid.tsx measures and draws.
//
// THE OWNER'S ASK (2026-12-12, Gear > Best in slot, one card open and the rest of its row stretched tall and
// empty): "Each recommended item should sort automatically to the next row if needed, some sort of stretch panel
// grid or something". Each card is as tall as its own words; a card goes under the shortest column.
//
// TWO RULES KEEP IT READABLE AND STILL:
//  1. Columns are chosen from the cards' CLOSED heights (`closed`), and the rows from what is drawn (`drawn`).
//     Opening a card makes only its own column longer; no other card changes column.
//  2. A card takes the LEFTMOST column whose bottom is within `slack` px of the shortest. Cards of nearly the same
//     height then read left to right, top to bottom in slot order (HEAD, FACE, EAR 1, EAR 2 on the first line),
//     as the plain grid did; a column that is shorter by more than that (a short card above) takes the next card.
//     Strict shortest-column would send the next card to whichever column is 2 px shorter and scramble the order.

export interface MasonryPlace {
  /** 1-based grid column */
  col: number
  /** 1-based grid row line where the card starts */
  row: number
  /** rows the card spans, its gap below included */
  span: number
}

export interface MasonryOpts {
  cols: number
  /** px a grid row is (the grid's `grid-auto-rows`) */
  unit: number
  /** px between two cards in a column */
  gap: number
  /** px a column may be longer than the shortest and still take the next card (rule 2) */
  slack: number
}

/** How many columns a grid of `width` px fits, cards at least `min` px with `gap` between: CSS `repeat(auto-fill, minmax(min, 1fr))`'s count. */
export function masonryColumns(width: number, min: number, gap: number): number {
  return Math.max(1, Math.floor((width + gap + 0.5) / (min + gap)))
}

/** Each card's place; `closed[i]` and `drawn[i]` are card i's heights in px. */
export function placeMasonry(closed: readonly number[], drawn: readonly number[], { cols, unit, gap, slack }: MasonryOpts): MasonryPlace[] {
  const n = Math.max(1, cols)
  const bottom = new Array<number>(n).fill(0)
  const next = new Array<number>(n).fill(1)
  return closed.map((h, i) => {
    const low = Math.min(...bottom)
    const col = bottom.findIndex((b) => b <= low + slack)
    bottom[col] += h + gap
    const span = Math.max(1, Math.ceil(((drawn[i] ?? h) + gap) / unit))
    const row = next[col]
    next[col] += span
    return { col: col + 1, row, span }
  })
}
