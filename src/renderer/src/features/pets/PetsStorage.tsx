// pets/PetsStorage.tsx: "Everything in storage the pet can wear": your own storage's copies the
// pets can use, at their +N, narrowed by the tab's search box (name, slot, stat words) and slot
// filter. Every column sorts; a click on a place copies it.

import { useMemo, type JSX } from 'react'
import { Box, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { gearRatio } from '@shared/planner/gearScale'
import { filterPetTable, petNotes, petTableRows, type PetTableRow } from '@shared/pets/petPlan'
import { namesUpNumbersDown, sortByColumn, TABLE_SORT_KEYS, type SortValue } from '@shared/tableSort'
import { useColumnSort, type ColumnSortSpec } from '../../lib/useTableSort'
import { SortHeadCell } from '../../lib/SortHeadCell'
import { GameCommand } from '../../lib/GameCommand'
import { CopyPlace, ItemCell, NoteChips, num, type PetsFilter } from './petsBits'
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

export function PetsStorage({ d, filter: { query, slot } }: { d: PetsData; filter: PetsFilter }): JSX.Element {
  const sort = useColumnSort(TABLE_SORT_KEYS.petsStorage, SORT)
  const all = useMemo(() => petTableRows(d.storage, d.setup.rule, d.setup.ctx), [d.storage, d.setup])
  const rows = useMemo(
    () => sortByColumn(filterPetTable(all, slot, query, d.includeWorn), sort.sort, valueOf, (r) => r.cand.label),
    [all, slot, query, d.includeWorn, sort.sort]
  )
  return (
    <Paper variant="outlined" sx={{ p: 2 }} data-testid="pets-storage">
      <Stack direction="row" sx={{ gap: 1.5, alignItems: 'center', flexWrap: 'wrap', mb: 1 }}>
        <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>Everything in storage the pet can wear</Typography>
        <Typography variant="caption" color="text.secondary" data-testid="pets-storage-count">{`${String(rows.length)} items`}</Typography>
      </Stack>
      {d.dumpAt === null ? (
        <Typography variant="body2" color="text.secondary" data-testid="pets-no-dump">
          No inventory read yet. Type <GameCommand cmd="/outputfile inventory" /> in game and this list fills itself.
        </Typography>
      ) : (
        <Box sx={{ overflow: 'auto', maxHeight: 520 }}>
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
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.cand.id} data-testid="pets-storage-row">
                  <TableCell>
                    <ItemCell cand={r.cand} label={r.cand.label} petLevel={d.setup.petLevel} />
                    <NoteChips notes={petNotes(r.cand, r.use)} />
                  </TableCell>
                  {COLS.slice(1, -1).map((c) => (
                    <TableCell key={c} align={c === 'slots' ? 'left' : 'right'} sx={c === 'slots' ? { color: 'text.secondary' } : undefined}>{cell(r, c)}</TableCell>
                  ))}
                  <TableCell><CopyPlace label={r.cand.label} where={r.cand.where} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
    </Paper>
  )
}
