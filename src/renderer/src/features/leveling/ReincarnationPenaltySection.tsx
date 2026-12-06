// RACES AND CLASSES PENALTY — the Reincarnations panel's second table (owner, 2026-12-06): each race
// and class the log's reincarnation lines name, how many times it was reincarnated (the ranks the
// lines state count the older ones) and its penalty, 10% each; then the loadout in play and its
// penalty, the highest among its race and three classes, for the levels up to the one they were
// reincarnated from. The rule and every word of it: shared/reincarnationPenalty.ts.

import { type JSX, useMemo } from 'react'
import { Box, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import {
  currentLoadout,
  loadoutPenalty,
  penaltyMembers,
  penaltyText,
  type PenaltyBook,
  type PenaltyMemberRow,
  type PenaltyReincarnation
} from '@shared/reincarnationPenalty'
import { classDisplayName } from '@shared/spellLevels'
import { levelCapNow } from '@shared/eraScope'
import { namesUpNumbersDown, sortByColumn, TABLE_SORT_KEYS, type SortValue } from '@shared/tableSort'
import { formatDate } from '../../lib/formatDate'
import { useColumnSort, type ColumnSortSpec } from '../../lib/useTableSort'
import { SortHeadCell } from '../../lib/SortHeadCell'
import { useCurrentComboClasses } from './useLevelUnlocks'
import { REINC_CELL_SX, REINC_HEAD_SX, REINC_NUM_SX } from './reincarnationTable'

type PenaltySort = 'name' | 'count' | 'lines' | 'penalty'
// Every table sorts (owner, 2026-12-03). The rows arrive races first, each kind by count then name
// (penaltyMembers): that order is the table's own until a header is clicked.
const PENALTY_SORT: ColumnSortSpec<PenaltySort> = {
  keys: ['name', 'count', 'lines', 'penalty'],
  initial: null,
  natural: namesUpNumbersDown<PenaltySort>(['name'])
}

/** The penalty is 10% per reincarnation, so it sorts as the count; the log column by its newest line. */
function penaltyValue(r: PenaltyMemberRow, key: PenaltySort): SortValue {
  if (key === 'name') return r.name
  if (key === 'lines') return r.lines.at(-1)?.ts
  return r.count
}

const times = (n: number): string => (n === 1 ? 'once' : `${String(n)} times`)

/** Each reincarnation that named it, as its line reads: "Nov 24, 2026: Ranger 3". */
const linesText = (r: PenaltyMemberRow): string => r.lines.map((l) => `${formatDate(l.ts)}: ${r.name}${l.stated === null ? '' : ` ${String(l.stated)}`}`).join(' · ')

function MemberRow({ row, inLoadout }: { row: PenaltyMemberRow; inLoadout: boolean }): JSX.Element {
  return (
    <TableRow data-testid="reincarnation-penalty-row">
      <TableCell sx={REINC_CELL_SX}>
        <Typography variant="caption" sx={{ display: 'block', fontWeight: inLoadout ? 700 : 600 }}>
          {row.name}
        </Typography>
        <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>
          {row.kind === 'Race' ? 'race' : 'class'}
          {inLoadout ? ' · in this loadout' : ''}
        </Typography>
      </TableCell>
      <TableCell align="right" sx={REINC_NUM_SX}>
        {times(row.count)}
      </TableCell>
      <TableCell sx={REINC_CELL_SX}>{linesText(row)}</TableCell>
      <TableCell align="right" sx={{ ...REINC_NUM_SX, fontWeight: 700 }}>
        {penaltyText(row.count)}
      </TableCell>
    </TableRow>
  )
}

export function ReincarnationPenaltySection({ found, book }: { found: readonly PenaltyReincarnation[]; book: PenaltyBook }): JSX.Element | null {
  const combo = useCurrentComboClasses()
  const members = useMemo(() => penaltyMembers(found), [found])
  const sortState = useColumnSort(TABLE_SORT_KEYS.reincarnationPenalty, PENALTY_SORT)
  const rows = useMemo(() => sortByColumn(members, sortState.sort, penaltyValue, (r) => r.name), [members, sortState.sort])
  // the classes in play when class detection knows every slot, else the latest reincarnation's
  const detected = useMemo(() => (combo.ambiguous ? null : combo.resolved.map(classDisplayName)), [combo])
  const loadout = useMemo(() => currentLoadout(found, detected), [found, detected])
  if (rows.length === 0) return null
  const cap = levelCapNow()
  const pay = loadout === null ? null : loadoutPenalty(book, loadout, cap)
  const member = (r: PenaltyMemberRow): boolean =>
    loadout !== null && (r.kind === 'Race' ? r.name === loadout.race : loadout.classes.includes(r.name))
  return (
    <Box sx={{ mt: 2 }} data-testid="reincarnation-penalty">
      <Typography variant="subtitle2">Races and classes penalty</Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }} gutterBottom>
        +10% XP needed per reincarnation, for the levels up to the one it was made from; a loadout pays the highest among its race and classes
      </Typography>
      {loadout !== null && pay !== null && (
        <Box sx={{ mb: 1 }}>
          <Typography variant="body2" data-testid="reincarnation-loadout-penalty">
            {'Current loadout '}
            <b>{`${loadout.race ?? 'race unknown'} · ${loadout.classes.join(' / ')}`}</b>
            {': '}
            <b>{penaltyText(pay.rank)}</b>
            {pay.rank > 0 ? `, ${pay.levels}` : ''}
            {` (${pay.who})`}
          </Typography>
          {loadout.from === 'reincarnation' && (
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
              The latest reincarnation&apos;s loadout: the classes in play are not detected yet.
            </Typography>
          )}
          {loadout.race === null && (
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
              No reincarnation named these classes, so the log does not say the race; its count is not included.
            </Typography>
          )}
        </Box>
      )}
      <Box sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <SortHeadCell col="name" state={sortState} testid="reincarnation-penalty-sort-name" sx={REINC_HEAD_SX}>
                Race or class
              </SortHeadCell>
              <SortHeadCell col="count" state={sortState} testid="reincarnation-penalty-sort-count" align="right" sx={REINC_HEAD_SX}>
                Reincarnated
              </SortHeadCell>
              <SortHeadCell col="lines" state={sortState} testid="reincarnation-penalty-sort-lines" sx={REINC_HEAD_SX}>
                From the log (rank stated)
              </SortHeadCell>
              <SortHeadCell col="penalty" state={sortState} testid="reincarnation-penalty-sort-penalty" align="right" sx={REINC_HEAD_SX}>
                Penalty
              </SortHeadCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((r) => (
              <MemberRow key={`${r.kind}:${r.name}`} row={r} inLoadout={member(r)} />
            ))}
          </TableBody>
        </Table>
      </Box>
    </Box>
  )
}
