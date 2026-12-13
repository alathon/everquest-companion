// pets/storageWidths.ts: which cells set the storage table's column widths. The browser sizes a column
// from the longest line and the longest unbreakable piece in it, over every row; the table draws only the
// rows in view, so it also holds the few cells those two come from, in rows that take no height. The
// columns then stand where they stood with every row drawn, and do not move as it scrolls.

/** One text of a cell. Only texts of the same `group` are compared: same size, same things beside them. */
export interface CellText {
  text: string
  group: string
  /** px; the table's own 14 unless said */
  size?: number
  /** never broken over two lines (a chip, a copy button) */
  whole?: boolean
}

/** A text's width at a font size, in px. */
export type WidthOf = (text: string, size: number) => number

/** The pieces the browser cannot split: it breaks at a space, and after a hyphen or a slash. */
const piecesOf = (t: CellText): string[] => (t.whole === true ? [t.text] : t.text.split(/(?<=[-/])|\s+/))

/** The rows whose cell holds a group's longest line or its longest piece, once each. */
export function widestRows<R>(rows: readonly R[], textsOf: (r: R) => readonly CellText[], widthOf: WidthOf): R[] {
  const best = new Map<string, { width: number; row: R }>()
  const offer = (key: string, width: number, row: R): void => {
    if (width > (best.get(key)?.width ?? 0)) best.set(key, { width, row })
  }
  for (const r of rows) {
    for (const t of textsOf(r)) {
      offer(`line ${t.group}`, widthOf(t.text, t.size ?? 14), r)
      for (const p of piecesOf(t)) offer(`piece ${t.group}`, widthOf(p, t.size ?? 14), r)
    }
  }
  return [...new Set([...best.values()].map((b) => b.row))]
}

/** `columns` side by side as rows: the i-th row holds each column's i-th cell, or none. */
export function asRows<R>(columns: readonly (readonly R[])[]): (R | undefined)[][] {
  const n = Math.max(0, ...columns.map((c) => c.length))
  return Array.from({ length: n }, (_, i) => columns.map((c) => c[i]))
}
