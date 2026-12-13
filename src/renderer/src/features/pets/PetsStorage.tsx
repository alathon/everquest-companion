// pets/PetsStorage.tsx: "Everything in storage the pet can wear": your own storage's copies the
// pets can use, at their +N, narrowed by the tab's search box (name, slot, stat words) and slot
// filter. Every column sorts; a click on a place copies it. Only the rows in view are drawn
// (lib/useMeasuredRows.ts; 447 rows took 870 ms to come back to), and the widest cells stay in the table
// so the columns keep their widths (storageWidths.ts).

import { memo, useMemo, useRef, type JSX } from 'react'
import { Box, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography, useTheme } from '@mui/material'
import { gearRatio } from '@shared/planner/gearScale'
import { filterPetTable, petNotes, petTableRows, type PetTableRow } from '@shared/pets/petPlan'
import { namesUpNumbersDown, sortByColumn, TABLE_SORT_KEYS, type SortValue } from '@shared/tableSort'
import { useColumnSort, type ColumnSortSpec, type ColumnSortState } from '../../lib/useTableSort'
import { SortHeadCell } from '../../lib/SortHeadCell'
import { GameCommand } from '../../lib/GameCommand'
import { textWidth } from '../../lib/textWidth'
import { useMeasuredRows } from '../../lib/useMeasuredRows'
import { CopyPlace, ItemCell, NoteChips, num, procText, type PetsFilter } from './petsBits'
import { asRows, widestRows, type CellText } from './storageWidths'
import type { PetsData } from './usePets'

type Col = 'item' | 'slots' | 'ac' | 'hp' | 'str' | 'sta' | 'agi' | 'dex' | 'haste' | 'ratio' | 'tank' | 'damage' | 'where'
const COLS: readonly Col[] = ['item', 'slots', 'ac', 'hp', 'str', 'sta', 'agi', 'dex', 'haste', 'ratio', 'tank', 'damage', 'where']
const SORT: ColumnSortSpec<Col> = { keys: COLS, initial: { key: 'damage', dir: 'desc' }, natural: namesUpNumbersDown<Col>(['item', 'slots', 'where']) }
const STAT: Partial<Record<Col, 'AC' | 'HP' | 'STR' | 'STA' | 'AGI' | 'DEX' | 'HASTE'>> = { ac: 'AC', hp: 'HP', str: 'STR', sta: 'STA', agi: 'AGI', dex: 'DEX', haste: 'HASTE' }
const LABEL: Record<Col, string> = { item: 'Item', slots: 'Slots', ac: 'AC', hp: 'HP', str: 'STR', sta: 'STA', agi: 'AGI', dex: 'DEX', haste: 'Haste', ratio: 'Ratio', tank: 'Tank', damage: 'Damage', where: 'Where' }

function valueOf(r: PetTableRow, k: Col): SortValue {
  const stat = STAT[k]
  if (stat) return r.cand.row.stats[stat] ?? null
  if (k === 'item') return r.cand.label
  if (k === 'slots') return r.cand.row.slots.join(', ')
  if (k === 'ratio') return gearRatio(r.cand.row.stats) ?? null
  if (k === 'tank') return r.tank
  if (k === 'damage') return r.damage
  return r.cand.where
}

function cell(r: PetTableRow, k: Col): string {
  const v = valueOf(r, k)
  if (k === 'haste') return typeof v === 'number' && v ? `${String(v)}%` : ''
  if (k === 'ratio') return typeof v === 'number' ? v.toFixed(2) : ''
  return typeof v === 'number' ? num(v) : (v ?? '')
}

/** One cell of the table, drawn or held for its width. */
function StorageCell({ r, c, petLevel }: { r: PetTableRow; c: Col; petLevel: number | null }): JSX.Element {
  if (c === 'item') {
    return (
      <TableCell>
        <ItemCell cand={r.cand} label={r.cand.label} petLevel={petLevel} />
        <NoteChips notes={petNotes(r.cand, r.use)} />
      </TableCell>
    )
  }
  if (c === 'where') return <TableCell><CopyPlace label={r.cand.label} where={r.cand.where} /></TableCell>
  return <TableCell align={c === 'slots' ? 'left' : 'right'} sx={c === 'slots' ? { color: 'text.secondary' } : undefined}>{cell(r, c)}</TableCell>
}

/** Memoized: a scroll draws the rows that come into view, not the ones already there. */
const StorageRow = memo(function StorageRow({ r, petLevel }: { r: PetTableRow; petLevel: number | null }): JSX.Element {
  return (
    <TableRow data-testid="pets-storage-row">
      {COLS.map((c) => (
        <StorageCell key={c} r={r} c={c} petLevel={petLevel} />
      ))}
    </TableRow>
  )
})

/** A cell's texts, as `widestRows` compares them: a name only against names with the same chips after it. */
function textsOf(r: PetTableRow, c: Col, petLevel: number | null): CellText[] {
  if (c === 'where') return [{ text: r.cand.where, group: c, whole: true }]
  if (c !== 'item') return [{ text: cell(r, c), group: c }]
  const notes = petNotes(r.cand, r.use).map((n) => n.text)
  const proc = procText(r.cand, petLevel)
  return [
    { text: r.cand.label, group: `name ${notes.join()}` },
    ...notes.map((text) => ({ text, group: 'chip', size: 11, whole: true })),
    ...(proc === null ? [] : [{ text: proc.text, group: 'proc', size: 11 }])
  ]
}

/** The widest cells of every column, in rows that take no height and cannot be seen, clicked or read out. */
const WidthRows = memo(function WidthRows({ rows, petLevel }: { rows: readonly PetTableRow[]; petLevel: number | null }): JSX.Element {
  const family = useTheme().typography.fontFamily ?? 'sans-serif'
  const held = useMemo(() => {
    const widthOf = (text: string, size: number): number => textWidth(text, `${String(size)}px ${family}`)
    return asRows(COLS.map((c) => widestRows(rows, (r) => textsOf(r, c, petLevel), widthOf)))
  }, [rows, petLevel, family])
  return (
    <TableBody aria-hidden data-testid="pets-storage-widths">
      {held.map((cells, i) => (
        <TableRow key={i} sx={{ visibility: 'collapse' }}>
          {cells.map((r, j) => (r === undefined ? <TableCell key={COLS[j]} /> : <StorageCell key={COLS[j]} r={r} c={COLS[j]} petLevel={petLevel} />))}
        </TableRow>
      ))}
    </TableBody>
  )
})

/** The height of the rows not drawn. */
function Pad({ height }: { height: number }): JSX.Element | null {
  if (height <= 0) return null
  return (
    <TableBody aria-hidden>
      <TableRow style={{ height }}>
        <TableCell colSpan={COLS.length} sx={{ p: 0, border: 0 }} />
      </TableRow>
    </TableBody>
  )
}

const keyOf = (r: PetTableRow): string => r.cand.id
/** A row not drawn yet: most names take two lines; a proc's line and a note's chip add theirs. */
const guess = (r: PetTableRow): number => 53 + (r.cand.proc === null ? 0 : 60) + (petNotes(r.cand, r.use).length === 0 ? 0 : 20)

function StorageTable({ rows, sort, petLevel }: { rows: readonly PetTableRow[]; sort: ColumnSortState<Col>; petLevel: number | null }): JSX.Element {
  const scrollRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLTableSectionElement>(null)
  const win = useMeasuredRows({ rows, keyOf, guess, scrollRef, bodyRef })
  return (
    <Box ref={scrollRef} sx={{ overflow: 'auto', maxHeight: 520 }}>
      <Table size="small" stickyHeader data-testid="pets-storage-table">
        <TableHead>
          <TableRow>
            {COLS.map((c) => (
              <SortHeadCell key={c} col={c} state={sort} align={c === 'item' || c === 'slots' || c === 'where' ? 'left' : 'right'} testid={`pets-storage-sort-${c}`}>
                {LABEL[c]}
              </SortHeadCell>
            ))}
          </TableRow>
        </TableHead>
        <Pad height={win.topPad} />
        <TableBody ref={bodyRef}>
          {rows.slice(win.start, win.end).map((r) => (
            <StorageRow key={keyOf(r)} r={r} petLevel={petLevel} />
          ))}
        </TableBody>
        <Pad height={win.bottomPad} />
        <WidthRows rows={rows} petLevel={petLevel} />
      </Table>
    </Box>
  )
}

/** What the table reads of the tab's data; a Damage / Tank click changes none of it, so it does not draw again. */
type StorageProps = Pick<PetsData, 'storage' | 'setup' | 'includeWorn' | 'dumpAt'> & { filter: PetsFilter }

export const PetsStorage = memo(function PetsStorage({ storage, setup, includeWorn, dumpAt, filter: { query, slot } }: StorageProps): JSX.Element {
  const sort = useColumnSort(TABLE_SORT_KEYS.petsStorage, SORT)
  const all = useMemo(() => petTableRows(storage, setup.rule, setup.ctx), [storage, setup])
  const rows = useMemo(
    () => sortByColumn(filterPetTable(all, slot, query, includeWorn), sort.sort, valueOf, (r) => r.cand.label),
    [all, slot, query, includeWorn, sort.sort]
  )
  return (
    <Paper variant="outlined" sx={{ p: 2 }} data-testid="pets-storage">
      <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', flexWrap: 'wrap', mb: 1 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Everything in storage the pet can wear</Typography>
        <Typography variant="caption" color="text.secondary" data-testid="pets-storage-count">{`${String(rows.length)} items`}</Typography>
      </Stack>
      {dumpAt === null ? (
        <Typography variant="body2" color="text.secondary" data-testid="pets-no-dump">
          No inventory read yet. Type <GameCommand cmd="/outputfile inventory" /> in game and this list fills itself.
        </Typography>
      ) : (
        <StorageTable rows={rows} sort={sort} petLevel={setup.petLevel} />
      )}
    </Paper>
  )
})
