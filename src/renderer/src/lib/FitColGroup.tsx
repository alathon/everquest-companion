// lib/FitColGroup.tsx: a table's fitted column widths (`columnFit.ts`) stated where a fixed-layout table
// reads them, a `<colgroup>`. The table takes `fitTableSx(fit)`: fixed layout, the pane's width, and the
// columns' sum as its floor, so a narrower pane scrolls the table sideways in its own box (the box around
// it is `overflow: auto`) and never squeezes a column under its content.

import type { JSX } from 'react'
import type { FitWidths } from './columnFit'

/**
 * One `<col>` per id, in draw order. The `flex` column states no width: it takes what the others leave,
 * and the table's floor keeps that at least its own fit.
 */
export function FitColGroup({ ids, fit, flex }: { ids: readonly string[]; fit: FitWidths; flex?: string }): JSX.Element {
  return (
    <colgroup>
      {ids.map((id) => (
        <col key={id} data-col={id} style={id === flex ? undefined : { width: fit.widths[id] }} />
      ))}
    </colgroup>
  )
}

/** The table's own style under fitted columns (see the file header). */
export function fitTableSx(fit: FitWidths): { tableLayout: 'fixed'; width: '100%'; minWidth: number } {
  return { tableLayout: 'fixed', width: '100%', minWidth: fit.total }
}
