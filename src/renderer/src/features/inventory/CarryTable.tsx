// inventory/CarryTable.tsx — THE ONE TABLE OF WHAT AN INVENTORY EXPORT LISTS: Gear > Character's
// "Everything you carry" (character/CarryAll.tsx) and the Inventory tab (InventoryView.tsx) both draw it and
// say only which columns it has. Out of CarryAll on 2026-12-16 (fork #34).
//
// THE LIST IS WINDOWED AND THE BOX IS BOUNDED: `useWindowedRows` over a `tableLayout: fixed` table whose
// every row is exactly `ROW_HEIGHT` tall (the fixed-height contract, loot/lootRows.tsx), inside its own
// `overflow: auto` scroller that takes the height its caller leaves it. A character's bank, depot and bags
// reach 1,379 rows on the owner's own export. The column widths are the content's (lib/columnFit.ts),
// measured over every row, so a scroll never moves them.

import type { JSX, ReactNode, RefObject } from 'react'
import { Box, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { EQ_ITEM_COLORS } from '../../lib/ItemWindow'
import { ItemIcon } from '../../lib/ItemIcon'
import { KnownItemTooltip } from '../../lib/KnownItemTooltip'
import { SortHeadCell } from '../../lib/SortHeadCell'
import type { ColumnSortState } from '../../lib/useTableSort'
import { useWindowedRows } from '../../lib/useWindowedRows'
import type { FitColumn } from '../../lib/columnFit'
import { useColumnFit } from '../../lib/useColumnFit'
import { FitColGroup, fitTableSx } from '../../lib/FitColGroup'

/** Dense row height (px), MUI `size="small"` — the number the windowing hook is handed. */
const ROW_HEIGHT = 37

/** The fixed-height contract as CSS — see lootRows.tsx, which states why every clause is here. */
const FIXED_ROW = {
  height: ROW_HEIGHT,
  maxHeight: ROW_HEIGHT,
  '& td': { py: 0, maxHeight: ROW_HEIGHT, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }
} as const

/** One column: what its cells measure as (`FitColumn`), and the `<TableCell>` a row draws in it. */
export interface CarryColumn<R, K extends string> extends FitColumn<R> {
  id: K
  align?: 'right'
  /** the whole cell, a `<TableCell>` (the name's is the hover card's anchor) */
  draw: (row: R) => ReactNode
}

export interface CarryTableProps<R, K extends string> {
  rows: readonly R[]
  /** one identity per set of columns: the widths are memoised on it */
  columns: readonly CarryColumn<R, K>[]
  /** the column that takes the width the others leave */
  flex: K
  sort: ColumnSortState<K>
  rowKey: (row: R) => string | number
  lane: (row: R) => string
  scrollRef: RefObject<HTMLDivElement | null>
  /** the test ids' prefix: `<testId>-list`, `-table`, `-row`, `-sort-<column>`, `-empty` */
  testId: string
  /** absent: a row is text, not a control */
  onOpen?: (row: R) => void
  dim?: (row: R) => boolean
}

/** The spacer rows that reserve the full scroll height — see useWindowedRows. */
function PadRow({ height, span }: { height: number; span: number }): JSX.Element | null {
  if (height <= 0) return null
  return (
    <TableRow style={{ height }}>
      <TableCell colSpan={span} sx={{ p: 0, border: 0 }} />
    </TableRow>
  )
}

/**
 * An item's name with its icon: `shown` verbatim, ` +N` and all (shared/carryAll.ts header). The card is the
 * click-through one (JOS-181; owner ask, 2026-10-03): it opens below the row and takes no pointer events.
 */
export function CarryNameCell({ shown, item }: { shown: string; item: string }): JSX.Element {
  return (
    <KnownItemTooltip name={item} clickThrough>
      <TableCell sx={{ color: EQ_ITEM_COLORS.name }}>
        <ItemIcon name={item} size={20} inline sx={{ mr: 0.75 }} />
        {shown}
      </TableCell>
    </KnownItemTooltip>
  )
}

/** The name cell's room beside its text: the icon and its gap. */
export const CARRY_NAME_EXTRA = 28

export function CarryTable<R, K extends string>({ rows, columns, flex, sort, rowKey, lane, scrollRef, testId, onOpen, dim }: CarryTableProps<R, K>): JSX.Element {
  const win = useWindowedRows({ count: rows.length, rowHeight: ROW_HEIGHT, scrollRef })
  const fit = useColumnFit(columns, rows)
  return (
    <Box ref={scrollRef} data-testid={`${testId}-list`} sx={{ flexGrow: 1, minHeight: 0, overflow: 'auto', border: 1, borderColor: 'divider', borderRadius: 1 }}>
      <Table size="small" stickyHeader sx={fitTableSx(fit)} data-testid={`${testId}-table`}>
        <FitColGroup ids={columns.map((c) => c.id)} fit={fit} flex={flex} />
        <TableHead>
          <TableRow>
            {columns.map((c) =>
              c.sortable === true ? (
                <SortHeadCell key={c.id} col={c.id} state={sort} align={c.align} testid={`${testId}-sort-${c.id}`}>
                  {c.label}
                </SortHeadCell>
              ) : (
                <TableCell key={c.id}>{c.label}</TableCell>
              )
            )}
          </TableRow>
        </TableHead>
        <TableBody>
          <PadRow height={win.topPad} span={columns.length} />
          {rows.slice(win.start, win.end).map((r) => (
            <TableRow
              key={rowKey(r)}
              hover
              data-testid={`${testId}-row`}
              data-lane={lane(r)}
              onClick={onOpen === undefined ? undefined : () => onOpen(r)}
              sx={{ ...FIXED_ROW, ...(onOpen === undefined ? {} : { cursor: 'pointer' }), ...(dim?.(r) === true ? { opacity: 0.55 } : {}) }}
            >
              {columns.map((c) => (
                <Cell key={c.id}>{c.draw(r)}</Cell>
              ))}
            </TableRow>
          ))}
          <PadRow height={win.bottomPad} span={columns.length} />
        </TableBody>
      </Table>
      {rows.length === 0 && (
        <Typography variant="caption" data-testid={`${testId}-empty`} sx={{ color: 'text.disabled', display: 'block', p: 1 }}>
          Nothing here matches.
        </Typography>
      )}
    </Box>
  )
}

/** A key for a column's own cell element. */
function Cell({ children }: { children: ReactNode }): JSX.Element {
  return <>{children}</>
}
