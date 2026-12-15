// lib/columnFit.ts: HOW WIDE EACH COLUMN OF A TABLE OR LIST IS, from the words it draws (owner, 2026-12-12,
// after a visual review found tables squeezing columns until "ADD" read "ADI" and "Level" read "Leve":
// "just allow things to increase to maximums if they need to (set some max)").
//
// THE RULE, for every table and grid list that uses it:
//   1. A column is as wide as its widest content: its header (with the sort arrow) and its cells, each
//      measured as one line of text in the app's font (`lib/textWidth.ts`, a canvas; nothing is laid out),
//      plus what sits beside the text (an icon, a chip's border, buttons) and the cell's padding.
//   2. ...up to a maximum per column kind (`FIT_MAX_PX`: a name 280, a zone or mob 200, a number 120). Text
//      past the maximum wraps at spaces or ellipsises with a hover title, as the table already does.
//   3. It is never squeezed below that: the table states the sum as its `minWidth`, so a pane narrower than
//      the columns scrolls the TABLE sideways inside its own box, never the page.
//   4. A width the user dragged wins, still inside the column's min and max (`clampColumnPx`).
// One column may be the FLEX column (usually the name): it states no width and takes what the others leave,
// never less than its own fit.
//
// The widths are worked out once per data change (the hooks memoise on the rows), never by reading the DOM.
// For a big table only the longest few texts of each column are measured (`SAMPLE`): a text's width tracks
// its length closely enough that the widest is among them, and the maximum caps the rest.
//
// PURE AND NODE-TESTABLE: the measure is handed in (`tests/columnFit.test.mts`). `useColumnFit.ts` is the
// React side (the app's font, the memo) and `FitColGroup.tsx` states the widths on a `<table>`.

/** What a column holds, and so how wide it may grow. */
export type FitKind = 'name' | 'place' | 'text' | 'number' | 'chip' | 'control'

/**
 * The widest each kind of column may grow, in px. A name (an item, a mob, an AA) is the longest thing a row
 * says; a zone or a mob's name in a side column less; a number never needs much. A control column (buttons)
 * and a chip column fit their content and rarely reach the cap.
 */
export const FIT_MAX_PX: Readonly<Record<FitKind, number>> = { name: 280, place: 200, text: 260, number: 120, chip: 220, control: 200 }

/** The narrowest any column is drawn, whatever it holds. */
export const FIT_MIN_PX = 32

/** One piece of a cell's line: a text at a size and weight, and px beside it (a chip's padding and border). */
export interface FitPiece {
  text: string
  /** px; the column's (or the table's) size unless said */
  size?: number
  /** CSS weight; 400 unless said */
  weight?: number
  /** px drawn beside this piece: a chip's padding, a gap */
  pad?: number
}

/** What a cell draws on one line: one text, or pieces side by side (a name, then its chips). */
export type FitCell = string | readonly FitPiece[]

/** One column: its header words, its kind, and what each row's cell draws. */
export interface FitColumn<R> {
  id: string
  /** the header's words as drawn; '' for none */
  label: string
  kind: FitKind
  /** the cell's line for a row; a column with no text (only buttons) leaves it out and states `extra` */
  cell?: (row: R) => FitCell
  /** px every cell draws beside its text: an icon, a fixed control, the gaps between them */
  extra?: number
  /** the cell text's size in px, when not the table's */
  size?: number
  /** the cell text's weight, when not 400 */
  weight?: number
  /** the cell's horizontal padding, both sides together, when not the table's */
  pad?: number
  /** the header has a sort arrow beside its label */
  sortable?: boolean
  /** never narrower than this */
  min?: number
  /** never wider than this; the kind's `FIT_MAX_PX` unless said */
  max?: number
  /**
   * The share of this column's non-empty cells it fits whole, when not the table's (`FitMetrics.cover`): a side
   * column sized to its TYPICAL text (Gear's slot, zone and mob at 0.7, owner 2026-12-14) while the numbers keep
   * the table's.
   */
  cover?: number
}

/** A text's drawn width in px at a size and weight. */
export type Measure = (text: string, size: number, weight: number) => number

/** The table's text and padding, so one helper serves a MUI table and a grid list alike. */
export interface FitMetrics {
  /** a body cell's text size, px (MUI's small table cell: body2, 14) */
  size: number
  /** the header's text size and weight (MUI's head cell: 14, 500) */
  headSize: number
  headWeight: number
  /** a body cell's horizontal padding, both sides together (MUI's small cell: 16 + 16) */
  pad: number
  /** a header cell's, both sides together */
  headPad: number
  /**
   * The share of a column's non-empty cells it fits whole, 1 (all of them, the default) or less for a big
   * windowed table whose every cell says itself on hover: at 0.95 the widest 5% (Gear's "Iceclad Ocean 30 - 34,
   * Great Divide: 34 - 36, ..." in a Level column of "65"s) ellipsize with their title instead of widening the
   * column for every row.
   */
  cover?: number
}

/** MUI's `size="small"` table cell. */
export const MUI_TABLE_METRICS: FitMetrics = { size: 14, headSize: 14, headWeight: 500, pad: 32, headPad: 32 }

/** The sort arrow beside a header label: MUI's 18px icon and its 4px margin each side. */
export const SORT_ARROW_PX = 26

/** The widest a header's whole label may make its column; a longer header wraps at its spaces. */
export const HEADER_MAX_PX = 200

/** How many of a column's longest texts are measured, per column (see the file header). */
export const SAMPLE = 40

/** The widths of a table's columns, by id, and their sum: the table's `minWidth`. */
export interface FitWidths {
  widths: Readonly<Record<string, number>>
  total: number
}

const piecesOf = (c: FitCell): readonly FitPiece[] => (typeof c === 'string' ? [{ text: c }] : c)
const lengthOf = (c: FitCell): number => piecesOf(c).reduce((n, p) => n + p.text.length, 0)

/** A column's legal width: never under its min (or `FIT_MIN_PX`), never over its max. */
export function clampColumnPx<R>(col: FitColumn<R>, px: number): number {
  const max = col.max ?? FIT_MAX_PX[col.kind]
  const min = Math.min(max, Math.max(FIT_MIN_PX, col.min ?? 0))
  return Math.round(Math.min(max, Math.max(min, px)))
}

/** The header's width: its label, the sort arrow, the padding. */
export function headerPx<R>(col: FitColumn<R>, measure: Measure, m: FitMetrics = MUI_TABLE_METRICS): number {
  const label = col.label === '' ? 0 : measure(col.label, m.headSize, m.headWeight)
  return label + (col.sortable === true ? SORT_ARROW_PX : 0) + m.headPad
}

/** One cell's width: its pieces side by side, what sits beside them, the padding. */
export function cellPx<R>(col: FitColumn<R>, cell: FitCell, measure: Measure, m: FitMetrics = MUI_TABLE_METRICS): number {
  let w = (col.extra ?? 0) + (col.pad ?? m.pad)
  for (const p of piecesOf(cell)) {
    if (p.text !== '') w += measure(p.text, p.size ?? col.size ?? m.size, p.weight ?? col.weight ?? 400)
    w += p.pad ?? 0
  }
  return w
}

/** The cells with the longest texts, at most `SAMPLE` (all of them for a short table). */
function longest(cells: readonly FitCell[]): readonly FitCell[] {
  if (cells.length <= SAMPLE) return cells
  const lengths = cells.map(lengthOf)
  const cut = [...lengths].sort((a, b) => b - a)[SAMPLE - 1] ?? 0
  const over = cells.filter((_, i) => lengths[i] > cut)
  const at = cells.filter((_, i) => lengths[i] === cut)
  return [...over, ...at.slice(0, SAMPLE - over.length)]
}

/**
 * The header's floor: its longest word (with the arrow and padding), so a header wraps at its spaces and is
 * never cut; and its whole label when that fits in `HEADER_MAX_PX`, so a short header stays on one line even
 * over a narrow numeric column ("Times looted" over its counts).
 */
export function headerFloorPx<R>(col: FitColumn<R>, measure: Measure, m: FitMetrics = MUI_TABLE_METRICS): number {
  const whole = headerPx(col, measure, m)
  if (whole <= HEADER_MAX_PX) return whole
  const words = col.label.split(/\s+/).map((w) => measure(w, m.headSize, m.headWeight))
  return Math.max(0, ...words) + (col.sortable === true ? SORT_ARROW_PX : 0) + m.headPad
}

/** A table's rows, or a list's rows in its sections (the AA list's groups), measured as one table. */
export type FitRows<R> = readonly R[] | { readonly sections: readonly (readonly R[])[] }

/** Every cell a column draws over the rows, section by section. */
function cellsOf<R>(cellOf: (row: R) => FitCell, rows: FitRows<R>): FitCell[] {
  const out: FitCell[] = []
  for (const part of 'sections' in rows ? rows.sections : [rows]) for (const r of part) out.push(cellOf(r))
  return out
}

/**
 * One column's fit over `rows`: the widest of its cells, clamped to its min and max, and never under its
 * header's floor (`headerFloorPx`).
 */
export function fitColumnPx<R>(col: FitColumn<R>, rows: FitRows<R>, measure: Measure, m: FitMetrics = MUI_TABLE_METRICS): number {
  let want = 0
  const cover = col.cover ?? m.cover ?? 1
  if (col.cell === undefined) want = (col.extra ?? 0) + (col.pad ?? m.pad)
  else if (cover < 1) want = coverPx(col, cellsOf(col.cell, rows), measure, { ...m, cover })
  else for (const c of longest(cellsOf(col.cell, rows))) want = Math.max(want, cellPx(col, c, measure, m))
  return Math.max(clampColumnPx(col, Math.ceil(want)), Math.ceil(headerFloorPx(col, measure, m)))
}

/** The width that holds `m.cover` of the column's non-empty cells whole (each distinct text measured once). An all-empty column is 0: its header sets it. */
function coverPx<R>(col: FitColumn<R>, cells: readonly FitCell[], measure: Measure, m: FitMetrics): number {
  const seen = new Map<string, number>()
  const widths: number[] = []
  for (const c of cells) {
    if (lengthOf(c) === 0) continue
    const key = typeof c === 'string' ? c : c.map((p) => p.text).join('\u0000')
    let w = seen.get(key)
    if (w === undefined) {
      w = cellPx(col, c, measure, m)
      seen.set(key, w)
    }
    widths.push(w)
  }
  if (widths.length === 0) return 0
  widths.sort((a, b) => a - b)
  return widths[Math.min(widths.length - 1, Math.ceil(widths.length * (m.cover ?? 1)) - 1)] ?? 0
}

/** How a table is measured: its text and padding, and the widths the user dragged. */
export interface FitOptions {
  /** the table's metrics; MUI's small cell unless said */
  metrics?: FitMetrics
  /** a width map the user dragged: a column it names takes that width (inside its min and max) instead of its fit */
  user?: Readonly<Record<string, number>> | null
}

/** Every column's fit over `rows`, and their sum. */
export function fitColumns<R>(cols: readonly FitColumn<R>[], rows: FitRows<R>, measure: Measure, opts: FitOptions = {}): FitWidths {
  const m = opts.metrics ?? MUI_TABLE_METRICS
  const user = opts.user ?? null
  const widths: Record<string, number> = {}
  let total = 0
  for (const c of cols) {
    const mine = user?.[c.id]
    const w = mine === undefined ? fitColumnPx(c, rows, measure, m) : clampColumnPx(c, mine)
    widths[c.id] = w
    total += w
  }
  return { widths, total }
}

/**
 * A CSS grid's `gridTemplateColumns` for a list laid out as a grid (the AA list): every column its fitted px,
 * and the `flex` one `minmax(fit, 1fr)` so it takes the room left and never less than its fit. Pair it with
 * the grid's `minWidth: total + gaps` and an `overflowX: auto` box around the list.
 */
export function fitGridTemplate(ids: readonly string[], fit: FitWidths, flex?: string): string {
  return ids.map((id) => (id === flex ? `minmax(${String(fit.widths[id] ?? FIT_MIN_PX)}px, 1fr)` : `${String(fit.widths[id] ?? FIT_MIN_PX)}px`)).join(' ')
}
