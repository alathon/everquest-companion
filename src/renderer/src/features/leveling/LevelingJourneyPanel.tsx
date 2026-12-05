import { memo, useMemo, type JSX } from 'react'
import { Box, Button, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from '@mui/material'
import type { CharacterSnap, LevelEvent, ProgressionSnap } from '@shared/types'
import { fmtDuration } from '@shared/durationText'
import { levelingJourney, type JourneySegment } from '@shared/levelingJourney'
import { estimatedJourneyStart } from '@shared/levelingJourneyStart'
import { useModule } from '../../lib/useModule'
import { formatDateTime, localInputValue } from '../../lib/formatDate'
import { useRawPref } from '../combat/useCombatPrefs'
import { namesUpNumbersDown, sortByColumn } from '@shared/tableSort'
import { useColumnSort, type ColumnSortSpec } from '../../lib/useTableSort'
import { SortHeadCell } from '../../lib/SortHeadCell'

const CELL = { py: 0.5, px: 1, fontSize: 12 } as const
type ZoneSort = 'zone' | 'active'
const ZONE_SORT: ColumnSortSpec<ZoneSort> = {
  keys: ['zone', 'active'], initial: null, natural: namesUpNumbersDown<ZoneSort>(['zone'])
}

function Segment({ row }: { row: JourneySegment }): JSX.Element {
  const sort = useColumnSort('eq.tableSort.levelingJourneyZones', ZONE_SORT)
  const zones = sortByColumn(row.zones, sort.sort, (zone, col) => col === 'zone' ? zone.name : zone.activeMs)
  return (
    <Box component="details" sx={{ borderTop: 1, borderColor: 'divider', py: 1 }} data-testid="journey-segment">
      <Box component="summary" sx={{ cursor: 'pointer' }}>
        <Typography component="span" variant="body2" sx={{ fontWeight: 600 }}>
          {row.fromLevel} → {row.toLevel}: {row.activeMs === null ? 'Time unavailable' : fmtDuration(row.activeMs)}
        </Typography>
        <Typography component="span" variant="caption" sx={{ ml: 1, color: 'text.secondary' }}>
          {row.complete ? 'Reached' : row.stopped ? 'Stopped at level drop' : 'In progress'}{row.partial ? ' · Partial record' : ''}
        </Typography>
      </Box>
      <Typography variant="caption" color="text.secondary">
        {formatDateTime(row.startedTs)} - {formatDateTime(row.endedTs)}
      </Typography>
      {row.activeMs === null ? (
        <Typography variant="body2" color="text.secondary">Missing history or a milestone timestamp prevents an accurate total.</Typography>
      ) : (
        <Table size="small" aria-label={`Zones for levels ${String(row.fromLevel)} to ${String(row.toLevel)}`}>
          <TableHead><TableRow>
            <SortHeadCell col="zone" state={sort} sx={CELL}>Zone</SortHeadCell>
            <SortHeadCell col="active" state={sort} sx={CELL} align="right">Active time</SortHeadCell>
          </TableRow></TableHead>
          <TableBody>
            {zones.map((zone) => (
              <TableRow key={zone.key}>
                <TableCell sx={CELL}>{zone.name}</TableCell>
                <TableCell sx={CELL} align="right">{fmtDuration(zone.activeMs)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Box>
  )
}

/** A confirmed start belongs to this character/server, independent of the chart's scope. */
export const LevelingJourneyPanel = memo(function LevelingJourneyPanel({ levels, snap }: {
  levels: readonly LevelEvent[]
  snap: ProgressionSnap
}): JSX.Element {
  const who = useModule<CharacterSnap>('character')?.character
  const key = who ? `${who.name}_${who.server}`.toLowerCase() : ''
  const [start, setStart] = useRawPref(`eq.leveling.journey.start.${key}`)
  const estimate = useMemo(() => estimatedJourneyStart(levels), [levels])
  const startTs = start ? new Date(start).getTime() : estimate ?? NaN
  const valid = Number.isFinite(startTs)
  const rows = useMemo(() => valid && key !== '' ? levelingJourney({
    levels, snap, startTs, startLevel: 1,
    levelEvidenceFromTs: start ? undefined : startTs + 10 * 60_000
  }) : [], [levels, snap, startTs, valid, key, start])
  return (
    <Paper variant="outlined" sx={{ p: 2 }} data-testid="leveling-journey">
      <Typography variant="subtitle2">Current trio · Leveling journey</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
        Active time in each level segment, split by zone. Class switches are not reliably recorded in the log.
      </Typography>
      <JourneyStart keyName={key} start={start} setStart={setStart} estimate={estimate} startTs={startTs} />
      <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 1 }}>
        Active time excludes logged-out periods and entire gaps longer than 5 minutes without XP, credited kills, or loot. Short breaks count; this is a log-based estimate. Chart filters do not change this journey.
      </Typography>
      {rows.map((row) => <Segment key={`${String(row.fromLevel)}:${String(row.startedTs)}`} row={row} />)}
      {valid && rows.length === 0 && <Typography variant="body2" color="text.secondary">Waiting for log activity after the selected start.</Typography>}
    </Paper>
  )
})

function JourneyStart({ keyName, start, setStart, estimate, startTs }: {
  keyName: string
  start: string | null
  setStart: (value: string | null) => void
  estimate: number | null
  startTs: number
}): JSX.Element {
  const valid = Number.isFinite(startTs)
  const inputValue = valid ? `${localInputValue(startTs)}:${String(new Date(startTs).getSeconds()).padStart(2, '0')}` : ''
  return <>
      <Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 1.5 }}>
        <TextField
          label="Journey started at level 1"
          type="datetime-local"
          size="small"
          value={start ?? inputValue}
          disabled={keyName === ''}
          onChange={(event) => { setStart(event.target.value || null) }}
          slotProps={{ inputLabel: { shrink: true }, htmlInput: { 'data-testid': 'journey-start', step: 1 } }}
          error={Boolean(start) && !valid}
          helperText={start && !valid ? 'Choose a valid start date and time.' : 'Start at level 1. Your chosen time is saved for this character.'}
        />
        <Button size="small" disabled={keyName === ''} onClick={() => {
          const now = new Date()
          setStart(`${localInputValue(now.getTime())}:${String(now.getSeconds()).padStart(2, '0')}`)
        }}>Start now</Button>
        {start && estimate !== null && <Button size="small" onClick={() => { setStart(null) }}>Use estimate</Button>}
      </Stack>
      {!start && estimate !== null && <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
        Estimated start: 10 minutes before the latest level-2 ding. Adjust the time if that ding belongs to another trio.
      </Typography>}
  </>
}
