// lib/SortHeadCell.tsx — the sortable header every table draws (owner, 2026-12-03: "all tabular grids
// need columns to be sortable always"): MUI's `TableSortLabel` under the shared rule
// (`@shared/tableSort`, `useColumnSort`). `SortLabel` is the same control for a grid that is not a
// `<Table>` (the Quests list).

import type { JSX, ReactNode } from 'react'
import { TableCell, TableSortLabel, type TableCellProps } from '@mui/material'
import type { ColumnSortState } from './useTableSort'

export interface SortLabelProps<K extends string> {
  col: K
  state: ColumnSortState<K>
  children: ReactNode
  testid?: string
}

export function SortLabel<K extends string>({ col, state, children, testid }: SortLabelProps<K>): JSX.Element {
  const active = state.sort?.key === col
  return (
    <TableSortLabel active={active} direction={active && state.sort !== null ? state.sort.dir : state.natural(col)} onClick={() => state.onSort(col)} data-testid={testid}>
      {children}
    </TableSortLabel>
  )
}

export type SortHeadCellProps<K extends string> = SortLabelProps<K> & Omit<TableCellProps, 'children'>

/** A header cell whose label sorts its table by `col`. */
export function SortHeadCell<K extends string>({ col, state, children, testid, ...cell }: SortHeadCellProps<K>): JSX.Element {
  const active = state.sort?.key === col
  return (
    <TableCell sortDirection={active && state.sort !== null ? state.sort.dir : false} {...cell}>
      <SortLabel col={col} state={state} testid={testid}>
        {children}
      </SortLabel>
    </TableCell>
  )
}
