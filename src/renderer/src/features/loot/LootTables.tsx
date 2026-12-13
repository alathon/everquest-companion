import { useMemo, type JSX } from 'react'
import { Table, TableBody, TableCell, TableHead, TableRow, TableSortLabel } from '@mui/material'
import type { ItemKnowledge } from '@shared/types'
// The engine's served rows (JOS-484) — `{key, cells}`, identity outside the data.
import type { Row } from '@shared/dataServer/protocol.generated'
import type { WindowedRows } from '../../lib/useWindowedRows'
import type { InventoryRow } from '../inventory/reconcile'
import { useHeldWhere } from '../inventory/useHeldWhere'
import type { GroupRow, KeyedLoot } from './lootGrouping'
import { EngineFlatRow, FlatRow, GroupedRow } from './lootRows'
import type { LootSort, LootSortKey } from './lootSort'
import { SortHeadCell } from '../../lib/SortHeadCell'
import { useColumnSort, type ColumnSortSpec, type ColumnSortState } from '../../lib/useTableSort'
import { namesUpNumbersDown, sortByColumn, TABLE_SORT_KEYS, type ColumnSort, type SortValue } from '@shared/tableSort'

/** The flat ledgers' four columns. Every one sorts (owner, 2026-12-03); newest first is the start. */
export type FlatLootCol = 'time' | 'item' | 'from' | 'zone'
export const FLAT_LOOT_SORT: ColumnSortSpec<FlatLootCol> = {
  keys: ['time', 'item', 'from', 'zone'],
  initial: { key: 'time', dir: 'desc' },
  natural: namesUpNumbersDown<FlatLootCol>(['item', 'from', 'zone'])
}
const flatValue = (e: KeyedLoot, key: FlatLootCol): SortValue =>
  key === 'time' ? e.ts : key === 'item' ? e.item : key === 'from' ? e.source : e.zone

/** The events arrive newest first, which is the log's own order for equal times (the engine ledger's
 *  `at, seq`): Time keeps it, or reverses it, instead of breaking ties by name. */
function sortFlat(events: KeyedLoot[], sort: ColumnSort<FlatLootCol> | null): KeyedLoot[] {
  if (sort === null || (sort.key === 'time' && sort.dir === 'desc')) return events
  if (sort.key === 'time') return [...events].reverse()
  return sortByColumn(events, sort, flatValue, (e) => e.item)
}

/** The flat ledger's header. */
function FlatHead({ sort }: { sort: ColumnSortState<FlatLootCol> }): JSX.Element {
  return (
    <TableHead>
      <TableRow>
        <SortHeadCell col="time" state={sort} testid="loot-flat-sort-time" sx={{ width: '15%' }}>
          Time
        </SortHeadCell>
        {/* No width: the item NAME takes whatever the stated columns leave. */}
        <SortHeadCell col="item" state={sort} testid="loot-flat-sort-item">
          Item
        </SortHeadCell>
        <SortHeadCell col="from" state={sort} testid="loot-flat-sort-from" sx={{ width: '24%' }}>
          From
        </SortHeadCell>
        <SortHeadCell col="zone" state={sort} testid="loot-flat-sort-zone" sx={{ width: '20%' }}>
          Zone
        </SortHeadCell>
      </TableRow>
    </TableHead>
  )
}

/**
 * `tableLayout: fixed` — the other half of the fixed-height contract (JOS-260, lootRows.tsx).
 *
 * An AUTO-layout table sizes its columns from the widest cell it can see, and a windowed table can
 * only ever see a screenful: scrolling swaps the rows underneath, the widest visible item name
 * changes, the columns re-measure and the row heights move with them — under a hook whose every
 * index assumes they cannot. Fixed layout takes the widths from the HEADER row alone, so the
 * geometry stops depending on which slice happens to be mounted, and a long name is clipped by the
 * cell rather than being allowed to wrap the row to two lines.
 *
 * Percentages, not pixels, so the columns always add up to the pane the user actually has: a fixed
 * table whose stated widths exceed its box grows past it and hands the ledger a horizontal
 * scrollbar. Every stated width is a percentage now — the one pixel exception was the favorite
 * star's 44 px column, which left with the star (JOS-345); the unstated Item column simply
 * absorbed it, since it is the column that takes whatever the others leave.
 */
const FIXED_TABLE = { tableLayout: 'fixed' } as const

// The spacer rows (top/bottom) that reserve the full scroll height so only the visible
// slice of MUI rows is ever mounted — see useWindowedRows.
function PadRow({ height, colSpan }: { height: number; colSpan: number }): JSX.Element | null {
  if (height <= 0) return null
  return (
    <TableRow style={{ height }}>
      <TableCell colSpan={colSpan} sx={{ p: 0, border: 0 }} />
    </TableRow>
  )
}

/** What both tables need from the view to draw a row. */
export interface LootTableContext {
  win: WindowedRows
  knowledgeByKey: Map<string, ItemKnowledge>
  invByKey: Map<string, InventoryRow>
  onSelect: (item: string) => void
  /** the grouped table's order, set by clicking its column headers */
  sort: LootSort
  onSort: (key: LootSortKey) => void
}

/**
 * The two shapes the same loot can take: one row per ITEM (with the reconciled inventory
 * estimate and the top source), or one row per EVENT — the raw ledger, newest first.
 */
export function LootTable({
  groupByItem,
  rows,
  events,
  ctx
}: {
  groupByItem: boolean
  rows: GroupRow[]
  events: KeyedLoot[]
  ctx: LootTableContext
}): JSX.Element {
  if (groupByItem) {
    return (
      <GroupedLootTable
        rows={rows}
        win={ctx.win}
        knowledgeByKey={ctx.knowledgeByKey}
        invByKey={ctx.invByKey}
        onSelect={ctx.onSelect}
        sort={ctx.sort}
        onSort={ctx.onSort}
      />
    )
  }
  return (
    <FlatLootTable
      events={events}
      win={ctx.win}
      knowledgeByKey={ctx.knowledgeByKey}
      onSelect={ctx.onSelect}
    />
  )
}

/** The grouped table's columns, each a sort key; no width on Item, which takes what is left.
 *  The inventory header carries its caveat as ONE WORD (JOS-127 + the house tooltip diet): a
 *  popper on a sticky header hangs over the first rows, and every row is a control. */
const GROUPED_COLUMNS: readonly { key: LootSortKey; label: string; width?: string; right?: boolean }[] = [
  { key: 'item', label: 'Item' },
  { key: 'count', label: 'Times looted', width: '11%', right: true },
  { key: 'inventory', label: 'In inventory (est.)', width: '13%', right: true },
  { key: 'source', label: 'Top source', width: '20%' },
  { key: 'zones', label: 'Zones', width: '8%', right: true },
  { key: 'recent', label: 'Last looted', width: '15%' }
]

/** The grouped header: every column sorts on a click, a second click flips it. The row's testid
 *  is the old Sort select's, so a spec that asks "is the grouped order control here" still can. */
function GroupedHead({ sort, onSort }: { sort: LootSort; onSort: (key: LootSortKey) => void }): JSX.Element {
  return (
    <TableHead>
      <TableRow data-testid="loot-sort">
        {GROUPED_COLUMNS.map((c) => (
          <TableCell
            key={c.key}
            align={c.right === true ? 'right' : undefined}
            sx={c.width === undefined ? undefined : { width: c.width }}
            sortDirection={sort.key === c.key ? sort.dir : false}
          >
            <TableSortLabel
              active={sort.key === c.key}
              direction={sort.key === c.key ? sort.dir : 'asc'}
              onClick={() => onSort(c.key)}
              data-testid={`loot-sort-${c.key}`}
            >
              {c.label}
            </TableSortLabel>
          </TableCell>
        ))}
      </TableRow>
    </TableHead>
  )
}

export function GroupedLootTable({
  rows,
  win,
  knowledgeByKey,
  invByKey,
  onSelect,
  sort,
  onSort
}: {
  rows: GroupRow[]
  win: WindowedRows
  knowledgeByKey: Map<string, ItemKnowledge>
  invByKey: Map<string, InventoryRow>
  onSelect: (item: string) => void
  sort: LootSort
  onSort: (key: LootSortKey) => void
}): JSX.Element {
  const where = useHeldWhere()
  return (
    <Table size="small" stickyHeader sx={FIXED_TABLE}>
      <GroupedHead sort={sort} onSort={onSort} />
      <TableBody>
        <PadRow height={win.topPad} colSpan={6} />
        {rows.slice(win.start, win.end).map((g) => (
          <GroupedRow
            key={g.key}
            g={g}
            knowledge={knowledgeByKey.get(g.countKey)}
            inv={invByKey.get(g.countKey)}
            where={where}
            onSelect={onSelect}
          />
        ))}
        <PadRow height={win.bottomPad} colSpan={6} />
      </TableBody>
    </Table>
  )
}

/**
 * THE FLAT LEDGER, SERVED (JOS-484). `FlatLootTable`'s twin, cell for cell.
 *
 * IT IS A SEPARATE COMPONENT RATHER THAN A BRANCH INSIDE THAT ONE, and the reason is the thing this
 * ticket is proving: the two tables must be able to be compared. A shared component taking either
 * shape would have to normalize one into the other somewhere, and wherever that happened would be
 * the renderer deriving a domain row — the exact thing owner ruling 4 forbids and the exact thing an
 * oracle that compares their DOM would then be unable to see. Two components, one header row, one
 * geometry, one `data-testid` — and the only difference between them is where a cell came from.
 *
 * THE HEADER IS DUPLICATED FOR THE SAME REASON and is checked by the same e2e: it is four `<th>`s,
 * and a shared constant would make "the two tables draw the same columns" a fact about this file
 * instead of a fact the spec measured.
 *
 * The windowing is `FlatLootTable`'s exactly — same `ROW_HEIGHT`, same `PadRow` spacers, same fixed
 * layout — so the two modes mount the same rows for the same viewport and a comparison of what is
 * on screen is a comparison of the ledgers rather than of two scroll positions.
 */
export function EngineLootTable({
  rows,
  win,
  knowledgeByKey,
  keyOf,
  onSelect,
  sort
}: {
  rows: readonly Row[]
  win: WindowedRows
  knowledgeByKey: Map<string, ItemKnowledge>
  /** The map key for a served row's knowledge join — the view supplies it, because normalizing an
   *  item NAME is app knowledge (`itemCountKey`) and this file joins rather than derives. */
  keyOf: (row: Row) => string
  onSelect: (item: string) => void
  /** the header's order; the ENGINE sorts by it (the ledger's descriptor), this table only draws */
  sort: ColumnSortState<FlatLootCol>
}): JSX.Element {
  return (
    <Table size="small" stickyHeader sx={FIXED_TABLE}>
      <TableHead>
        <TableRow>
          <SortHeadCell col="time" state={sort} testid="loot-engine-sort-time" sx={{ width: '15%' }}>
            Time
          </SortHeadCell>
          <SortHeadCell col="item" state={sort} testid="loot-engine-sort-item">
            Item
          </SortHeadCell>
          <SortHeadCell col="from" state={sort} testid="loot-engine-sort-from" sx={{ width: '24%' }}>
            From
          </SortHeadCell>
          <SortHeadCell col="zone" state={sort} testid="loot-engine-sort-zone" sx={{ width: '20%' }}>
            Zone
          </SortHeadCell>
        </TableRow>
      </TableHead>
      <TableBody>
        <PadRow height={win.topPad} colSpan={4} />
        {/* `slice` over the VIEWPORT window, which is the one slice this file has always done and is
            not a domain operation: it selects which of the rows the engine already ordered are
            mounted. Nothing is re-ordered, re-keyed or dropped. The React key is the engine's own
            row key — identity outside the data, exactly as the diff protocol sends it. */}
        {rows.slice(win.start, win.end).map((r) => (
          <EngineFlatRow
            key={r.key}
            cells={r.cells}
            knowledge={knowledgeByKey.get(keyOf(r))}
            onSelect={onSelect}
          />
        ))}
        <PadRow height={win.bottomPad} colSpan={4} />
      </TableBody>
    </Table>
  )
}

export function FlatLootTable({
  events,
  win,
  knowledgeByKey,
  onSelect
}: {
  events: KeyedLoot[]
  win: WindowedRows
  knowledgeByKey: Map<string, ItemKnowledge>
  onSelect: (item: string) => void
}): JSX.Element {
  const sort = useColumnSort(TABLE_SORT_KEYS.lootFlat, FLAT_LOOT_SORT)
  // The whole ledger is ordered, then the viewport window is cut from it.
  const sorted = useMemo(() => sortFlat(events, sort.sort), [events, sort.sort])
  return (
    <Table size="small" stickyHeader sx={FIXED_TABLE}>
      <FlatHead sort={sort} />
      <TableBody>
        <PadRow height={win.topPad} colSpan={4} />
        {sorted.slice(win.start, win.end).map((e, i) => (
          <FlatRow
            key={`${e.ts}-${e.item}-${win.start + i}`}
            e={e}
            knowledge={knowledgeByKey.get(e.countKey)}
            onSelect={onSelect}
          />
        ))}
        <PadRow height={win.bottomPad} colSpan={4} />
      </TableBody>
    </Table>
  )
}
