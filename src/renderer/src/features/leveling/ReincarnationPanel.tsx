// REINCARNATIONS — how long each re-level back to the cap took in actual play (owner, 2026-11-22;
// docs/community/requirements/reincarnation-leveling.md). The whole derivation is
// `shared/reincarnationClimbs.ts`; this file only words its rows.
//
// It reads no scope: a climb is a fixed stretch of the character's history, so the tab's timeslice
// and a chart drag leave it alone. A character with no reincarnation gets no panel at all.
//
// THE CAP IN THE WORDS is today's (`levelCapNow`: 50, 55 from Rulers of Kunark) in the caption and
// header, and each row's own (`target`) in its cell, so a climb that ended at 50 before Kunark says so.
//
// EACH LINE'S OWN COUNT (owner, 2026-12-06): the race and every class carry the count that
// reincarnation took them to ("Froglok 1", "Ranger 3 / Wizard 2 / Magician 2"), never the highest
// class rank on the race ("Froglok rank 3" read wrong on Malkil's Froglok 1, then 2). The counts are
// shared/reincarnationPenalty.ts's, as the races and classes penalty below them.

import { type JSX, memo, useMemo } from 'react'
import { Box, Paper, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import type { AASpendEvent, LevelEvent, ProgressionSnap } from '@shared/types'
import { fmtDuration } from '@shared/durationText'
import { reincarnationClimbs, reincarnations, type ReincarnationClimb } from '@shared/reincarnationClimbs'
import { penaltyBook, type PenaltyMember } from '@shared/reincarnationPenalty'
import { levelCapNow } from '@shared/eraScope'
import { Tooltip } from '../../lib/Tooltip'
import { formatDate } from '../../lib/formatDate'
import { ACTIVE_TIME_TITLE, ELAPSED_TIME_TITLE, NONE } from './rangeStatsRows'
import { namesUpNumbersDown, sortByColumn, TABLE_SORT_KEYS, type SortValue } from '@shared/tableSort'
import { useColumnSort, type ColumnSortSpec } from '../../lib/useTableSort'
import { SortHeadCell } from '../../lib/SortHeadCell'
import { ReincarnationPenaltySection } from './ReincarnationPenaltySection'
import { REINC_CELL_SX as CELL_SX, REINC_HEAD_SX as HEAD_SX, REINC_NUM_SX as NUM_SX } from './reincarnationTable'

type ClimbSort = 'name' | 'started' | 'reached' | 'active' | 'elapsed' | 'kills'
// The climbs arrive oldest first: that order is the table's own until a header is clicked.
const CLIMB_SORT: ColumnSortSpec<ClimbSort> = {
  keys: ['name', 'started', 'reached', 'active', 'elapsed', 'kills'],
  initial: null,
  natural: namesUpNumbersDown<ClimbSort>(['name'])
}

/** A climb with the count each of its race and classes reached there. */
type Climb = ReincarnationClimb & { members: readonly PenaltyMember[] }

/** "Ranger 3": a race or class with the count this reincarnation took it to; the bare name when the
 *  record has no count for it. */
function counted(c: Climb, kind: PenaltyMember['kind'], name: string): string {
  const n = c.members.find((m) => m.kind === kind && m.name === name)?.count
  return n === undefined ? name : `${name} ${String(n)}`
}

function climbValue(r: Climb, key: ClimbSort): SortValue {
  if (key === 'name') return r.race === null ? 'Reincarnation' : counted(r, 'Race', r.race)
  if (key === 'started') return r.ts
  if (key === 'reached') return r.reachedTs
  if (key === 'active') return r.partial ? null : r.play?.activeMs
  if (key === 'elapsed') return r.play?.elapsedMs
  return r.play?.kills
}

const CLIMBING_TITLE = "Still climbing, so time and kills run to the log's latest line."
const unfinishedTitle = (cap: number): string => `The log shows no level-${String(cap)} ding before the next reincarnation.`
const PARTIAL_TITLE = "Older history was trimmed, so this climb's play time cannot be stated."

/** The Reached-the-cap cell: a date, or what stands in for one. */
function ReachedCell({ row }: { row: Climb }): JSX.Element {
  if (row.reachedTs !== null) return <>{formatDate(row.reachedTs)}</>
  const climbing = row.status === 'climbing'
  return (
    <Tooltip title={climbing ? CLIMBING_TITLE : unfinishedTitle(row.target)}>
      <Box component="span" sx={{ color: climbing ? 'primary.main' : 'text.secondary' }}>
        {climbing ? `in progress · level ${String(row.level)}` : `no level ${String(row.target)}`}
      </Box>
    </Tooltip>
  )
}

/** The headline. A climb the record cannot fully answer says so instead of printing a number. */
function ActiveCell({ row }: { row: Climb }): JSX.Element {
  if (row.partial) {
    return (
      <Tooltip title={PARTIAL_TITLE}>
        <Box component="span" sx={{ color: 'warning.main' }} data-testid="reincarnation-partial">
          partial
        </Box>
      </Tooltip>
    )
  }
  return (
    <Box component="span" sx={{ fontWeight: 700, fontSize: 13 }}>
      {row.play ? fmtDuration(row.play.activeMs) : NONE}
    </Box>
  )
}

function ClimbRow({ row }: { row: Climb }): JSX.Element {
  return (
    <TableRow data-testid="reincarnation-row">
      <TableCell sx={CELL_SX}>
        <Typography variant="caption" sx={{ display: 'block', fontWeight: 600 }}>
          {row.race === null ? 'Reincarnation' : counted(row, 'Race', row.race)}
        </Typography>
        <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary' }}>
          {row.classes.map((c) => counted(row, 'Class', c)).join(' / ')}
        </Typography>
      </TableCell>
      <TableCell sx={NUM_SX}>{formatDate(row.ts)}</TableCell>
      <TableCell sx={NUM_SX}>
        <ReachedCell row={row} />
      </TableCell>
      <TableCell align="right" sx={NUM_SX}>
        <ActiveCell row={row} />
      </TableCell>
      <TableCell align="right" sx={NUM_SX}>
        {row.play ? fmtDuration(row.play.elapsedMs) : NONE}
      </TableCell>
      <TableCell align="right" sx={NUM_SX}>
        {row.play ? row.play.kills.toLocaleString() : NONE}
      </TableCell>
    </TableRow>
  )
}

export const ReincarnationPanel = memo(function ReincarnationPanel({
  levels,
  spends,
  snap
}: {
  levels: readonly LevelEvent[]
  spends: readonly AASpendEvent[]
  snap: ProgressionSnap
}): JSX.Element | null {
  // oldest first, as the penalty rule reads them; each climb gets its race's and classes' counts
  const found = useMemo(() => reincarnations(levels, spends).sort((a, b) => a.ts - b.ts), [levels, spends])
  const book = useMemo(() => penaltyBook(found), [found])
  const climbs = useMemo((): Climb[] => {
    const at = new Map(found.map((r, i) => [r.ts, book.members(i)]))
    return reincarnationClimbs({ levels, spends, snap }).map((c) => ({ ...c, members: at.get(c.ts) ?? [] }))
  }, [levels, spends, snap, found, book])
  const sortState = useColumnSort(TABLE_SORT_KEYS.reincarnations, CLIMB_SORT)
  const rows = useMemo(() => sortByColumn(climbs, sortState.sort, climbValue, (r) => r.ts), [climbs, sortState.sort])
  if (rows.length === 0) return null
  const cap = levelCapNow()
  const earlier = rows.some((r) => r.target !== cap) ? ` (a climb from before the cap moved ends at ${String(Math.min(...rows.map((r) => r.target)))})` : ''
  return (
    <Paper variant="outlined" sx={{ p: 2 }} data-testid="reincarnation-panel">
      <Typography variant="subtitle2">Reincarnations</Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }} gutterBottom>
        {`each climb back to ${String(cap)}, from the reincarnation to the first level-${String(cap)} ding${earlier}`}
      </Typography>
      <Box sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <SortHeadCell col="name" state={sortState} testid="reincarnation-sort-name" sx={HEAD_SX}>
                Reincarnation
              </SortHeadCell>
              <SortHeadCell col="started" state={sortState} testid="reincarnation-sort-started" sx={HEAD_SX}>
                Started
              </SortHeadCell>
              <SortHeadCell col="reached" state={sortState} testid="reincarnation-sort-reached" sx={HEAD_SX}>{`Reached ${String(cap)}`}</SortHeadCell>
              <SortHeadCell col="active" state={sortState} testid="reincarnation-sort-active" align="right" sx={HEAD_SX} title={ACTIVE_TIME_TITLE}>
                Active
              </SortHeadCell>
              <SortHeadCell col="elapsed" state={sortState} testid="reincarnation-sort-elapsed" align="right" sx={HEAD_SX} title={ELAPSED_TIME_TITLE}>
                Elapsed
              </SortHeadCell>
              <SortHeadCell col="kills" state={sortState} testid="reincarnation-sort-kills" align="right" sx={HEAD_SX}>
                Kills
              </SortHeadCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <ClimbRow key={row.ts} row={row} />
            ))}
          </TableBody>
        </Table>
      </Box>
      <ReincarnationPenaltySection found={found} book={book} />
    </Paper>
  )
})
