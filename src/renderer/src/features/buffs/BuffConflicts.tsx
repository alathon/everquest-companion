// Buff conflicts: your spells this session that did not take hold (and what blocked them) and your
// buffs on someone that were overwritten, as the log stated them. Absent when there are none.

import type { JSX } from 'react'
import { memo } from 'react'
import {
  Box,
  Chip,
  Collapse,
  IconButton,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography
} from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import type { BuffConflictRow, BuffConflictsSnap } from '@shared/buffConflicts'
import { conflictKey, conflictOutcome, conflictTarget } from '@shared/buffConflicts'
import { useModule } from '../../lib/useModule'
import { formatTime } from '../../lib/formatDate'
import { SpellName } from '../../lib/SpellName'
import { namesUpNumbersDown, sortByColumn, TABLE_SORT_KEYS, type SortValue } from '@shared/tableSort'
import { SortHeadCell } from '../../lib/SortHeadCell'
import { useColumnSort, type ColumnSortSpec } from '../../lib/useTableSort'
import { useHistoryState } from '../../lib/useViewHistory'

type ConflictCol = 'spell' | 'outcome' | 'target' | 'count' | 'last'
// The rows start in the order the snapshot serves them; a third click returns there.
const SORT: ColumnSortSpec<ConflictCol> = { keys: ['spell', 'outcome', 'target', 'count', 'last'], initial: null, natural: namesUpNumbersDown<ConflictCol>(['spell', 'outcome', 'target']) }
function conflictValue(r: BuffConflictRow, k: ConflictCol): SortValue {
  if (k === 'spell') return r.spell
  if (k === 'outcome') return conflictOutcome(r)
  if (k === 'target') return conflictTarget(r)
  return k === 'count' ? r.count : r.lastTs
}

function ConflictRow({ row }: { row: BuffConflictRow }): JSX.Element {
  return (
    <TableRow hover data-testid="buff-conflict-row">
      <TableCell>
        <SpellName name={row.spell} testId="buff-conflict-spell" />
      </TableCell>
      <TableCell sx={{ color: row.kind === 'overwritten' ? 'text.secondary' : 'warning.main' }}>
        {conflictOutcome(row)}
      </TableCell>
      <TableCell>{conflictTarget(row)}</TableCell>
      <TableCell align="right">×{row.count}</TableCell>
      <TableCell align="right" sx={{ opacity: 0.7 }}>
        {formatTime(row.lastTs, { hour: '2-digit', minute: '2-digit' })}
      </TableCell>
    </TableRow>
  )
}

// Memoized with no props: it subscribes to its own module, so a re-render of the page above it
// (a buffs push, the allow-mode switch) has nothing to tell it.
export const BuffConflicts = memo(function BuffConflicts(): JSX.Element | null {
  const rows = useModule<BuffConflictsSnap>('buffConflicts')?.rows ?? []
  const [open, setOpen] = useHistoryState('buffs', 'conflictsOpen', true)
  const sort = useColumnSort(TABLE_SORT_KEYS.buffConflicts, SORT)
  if (rows.length === 0) return null
  const sorted = sortByColumn(rows, sort.sort, conflictValue, (r) => r.spell)
  return (
    <Box data-testid="buff-conflicts">
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}>
        <Typography variant="subtitle2">Buff conflicts</Typography>
        <Chip
          size="small"
          variant="outlined"
          label={`${String(rows.length)} this session`}
          sx={{ height: 18, fontSize: 11 }}
        />
        <IconButton
          size="small"
          aria-label={open ? 'Hide buff conflicts' : 'Show buff conflicts'}
          onClick={() => {
            setOpen((v) => !v)
          }}
        >
          {open ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
        </IconButton>
      </Stack>
      <Collapse in={open}>
        <Paper variant="outlined" sx={{ maxHeight: 260, overflow: 'auto' }}>
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                <SortHeadCell col="spell" state={sort} testid="buff-conflicts-sort-spell">
                  Your spell
                </SortHeadCell>
                <SortHeadCell col="outcome" state={sort} testid="buff-conflicts-sort-outcome">
                  What happened
                </SortHeadCell>
                <SortHeadCell col="target" state={sort} testid="buff-conflicts-sort-target">
                  On
                </SortHeadCell>
                <SortHeadCell col="count" state={sort} align="right" testid="buff-conflicts-sort-count">
                  Times
                </SortHeadCell>
                <SortHeadCell col="last" state={sort} align="right" testid="buff-conflicts-sort-last">
                  Last
                </SortHeadCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {sorted.map((r) => (
                <ConflictRow key={conflictKey(r)} row={r} />
              ))}
            </TableBody>
          </Table>
        </Paper>
      </Collapse>
    </Box>
  )
})
