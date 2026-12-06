// leveling/guide/GuideClimbs.tsx — the player's climbs and the XP penalty each one paid (owner,
// 2026-11-28). The penalty is DETECTED from the log's reincarnation lines (shared/
// levelingGuideClimbs.ts) and shown as text with what it rests on; the pencil (hover: "Override")
// opens a picker, an override is drawn apart and "Use detected" removes it (owner: "we should be
// able to detect it"). Only overrides that differ from the detected value are stored; they feed the
// base rate. "Reached 50" is the climb's first ding to the cap, each ding judged by its own day's
// cap; the words read today's cap (`levelCapNow`: 50, then 55 from Rulers of Kunark, owner
// 2026-11-29: "sure we can follow the date").

import { memo, useMemo, useState, type JSX } from 'react'
import { Box, Button, Chip, IconButton, MenuItem, Paper, Select, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import EditIcon from '@mui/icons-material/Edit'
import { MAX_CLIMB_RANK, type GuidePrefs } from '@shared/levelingGuide'
import { penaltyText, type GuideClimb } from '@shared/levelingGuideClimbs'
import { levelCapNow } from '@shared/eraScope'
import { Tooltip } from '../../../lib/Tooltip'
import { formatDate } from '../../../lib/formatDate'
import { namesUpNumbersDown, sortByColumn, TABLE_SORT_KEYS, type SortValue } from '@shared/tableSort'
import { useColumnSort, type ColumnSortSpec } from '../../../lib/useTableSort'
import { SortHeadCell } from '../../../lib/SortHeadCell'

const RANKS = Array.from({ length: MAX_CLIMB_RANK + 1 }, (_v, i) => i)

const STATUS: Record<GuideClimb['status'], string> = {
  reached: 'reached the cap',
  climbing: 'climbing',
  unfinished: 'not finished',
  before: 'before'
}

type ClimbSort = 'climb' | 'started' | 'reached' | 'level' | 'penalty'
// The climbs arrive in log order (the time before the first reincarnation first): kept until a header is clicked.
const CLIMB_SORT: ColumnSortSpec<ClimbSort> = {
  keys: ['climb', 'started', 'reached', 'level', 'penalty'],
  initial: null,
  natural: namesUpNumbersDown<ClimbSort>(['climb'])
}

function climbValue(c: GuideClimb, key: ClimbSort): SortValue {
  if (key === 'climb') return climbName(c)
  if (key === 'started') return c.ts
  if (key === 'reached') return c.reachedTs
  if (key === 'level') return c.level
  return c.rank
}

function climbName(c: GuideClimb): string {
  if (c.ts === null) return 'Before your first reincarnation in the log'
  return [c.race, ...c.classes].filter((n) => n !== null && n !== '').join(', ') || 'Reincarnation'
}

/** What a climb was measured against: the time before the first reincarnation, and earlier climbs (R2). */
function againstWhat(m: NonNullable<GuideClimb['measured']>): string {
  const earlier = m.refClimbs === 0 ? '' : ` and ${String(m.refClimbs)} earlier climb${m.refClimbs === 1 ? '' : 's'}`
  return `the same mob, or a mob of the same level from /con, at your level in the same zone, before your first reincarnation in the log${earlier}, each taken at its penalty`
}

/** XP per kill against the time before the first reincarnation and the earlier climbs; marked when it disagrees. */
function MeasuredLine({ c }: { c: GuideClimb }): JSX.Element | null {
  const m = c.measured
  if (m === null) return null
  if (m.factor === null || c.measuredRank === null) {
    return (
      <Typography variant="caption" sx={{ color: 'text.disabled', display: 'block' }} data-testid="guide-climb-measured">
        Measured: not enough overlapping kills ({m.matches} matches at best{m.keys > 0 ? `, ${String(m.keys)} shared mobs` : ''})
        {m.offStep !== null && `; the kills show x${m.offStep.ratio.toFixed(3)} (${String(m.offStep.pairs)} pairs), off the +10% steps`}
      </Typography>
    )
  }
  const differs = c.measuredRank !== c.defaultRank
  return (
    <Typography
      variant="caption"
      sx={{ color: differs ? 'warning.main' : 'success.main', display: 'block' }}
      data-testid={differs ? 'guide-climb-measured-differs' : 'guide-climb-measured'}
    >
      Measured {penaltyText(c.measuredRank)}: XP per kill x{m.factor.toFixed(2)} ({m.matches} matches
      {m.byLevel > 0 && `, ${String(m.byLevel)} by mob level`}, next best {m.runnerUp}; {againstWhat(m)})
      {differs ? '. Differs from detected.' : '.'}
      {m.offStep !== null && ` The kills also show x${m.offStep.ratio.toFixed(3)} (${String(m.offStep.pairs)} pairs), off the +10% steps: not used.`}
    </Typography>
  )
}

function PenaltyCell({ c, onSet }: { c: GuideClimb; onSet: (rank: number) => void }): JSX.Element {
  const [editing, setEditing] = useState(false)
  return (
    <TableCell sx={{ minWidth: 260 }} data-testid="guide-climb-penalty">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
        {editing ? (
          <Select
            size="small"
            autoFocus
            defaultOpen
            value={c.rank}
            onChange={(e) => {
              onSet(e.target.value)
              setEditing(false)
            }}
            onClose={() => {
              setEditing(false)
            }}
            inputProps={{ 'aria-label': `Override the XP penalty for ${climbName(c)}` }}
            data-testid="guide-climb-picker"
          >
            {RANKS.map((r) => (
              <MenuItem key={r} value={r}>
                {penaltyText(r)}
                {r === c.defaultRank ? ' (detected)' : ''}
              </MenuItem>
            ))}
          </Select>
        ) : (
          <Typography
            component="span"
            variant="body2"
            sx={c.edited ? { color: 'primary.main', fontStyle: 'italic', fontWeight: 600 } : { fontWeight: 600 }}
            data-testid="guide-climb-value"
          >
            {penaltyText(c.rank)}
          </Typography>
        )}
        {c.edited && <Chip size="small" variant="outlined" color="primary" label="overridden" sx={{ height: 18, fontSize: 11 }} />}
        <Tooltip title="Override">
          <IconButton
            size="small"
            aria-label={`Override the XP penalty for ${climbName(c)}`}
            onClick={() => {
              setEditing(true)
            }}
            data-testid="guide-climb-edit"
          >
            <EditIcon sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
        {c.edited && (
          <Button
            size="small"
            onClick={() => {
              onSet(c.defaultRank)
            }}
            sx={{ minWidth: 0, py: 0, fontSize: 12 }}
            data-testid="guide-climb-reset"
          >
            Use detected ({penaltyText(c.defaultRank)})
          </Button>
        )}
      </Box>
      <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }} data-testid="guide-climb-basis">
        Detected {penaltyText(c.defaultRank)}: {c.basis}
      </Typography>
      <MeasuredLine c={c} />
    </TableCell>
  )
}

function GuideClimbs({
  climbs,
  ranks,
  set
}: {
  climbs: readonly GuideClimb[]
  ranks: Readonly<Record<string, number>>
  set: (patch: Partial<GuidePrefs>) => void
}): JSX.Element {
  const sortState = useColumnSort(TABLE_SORT_KEYS.guideClimbs, CLIMB_SORT)
  const rows = useMemo(() => sortByColumn(climbs, sortState.sort, climbValue, (c) => c.ts), [climbs, sortState.sort])
  const edit = (c: GuideClimb, rank: number): void => {
    const rest = Object.fromEntries(Object.entries(ranks).filter(([k]) => k !== c.key))
    set({ climbRanks: rank === c.defaultRank ? rest : { ...rest, [c.key]: rank } })
  }
  return (
    <Paper variant="outlined" sx={{ p: 1.5, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 1, minWidth: 0 }} data-testid="guide-climbs">
      <Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          Your climbs and the XP penalty each one paid
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          +10% XP needed for each time the most reincarnated race or class in the loadout was reincarnated, never
          counting another loadout&apos;s, capped at +300%, and only up to the level it was reincarnated from (from
          50, levels 51 and up have none). Each penalty is detected from your log&apos;s reincarnation lines. Override
          one if that climb used another loadout (a race and classes never reincarnated: +0%). Base rate uses these.
        </Typography>
      </Box>
      {climbs.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.disabled' }}>
          No climb in your log yet.
        </Typography>
      ) : (
        <Box sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <SortHeadCell col="climb" state={sortState} testid="guide-climbs-sort-climb">
                  Climb
                </SortHeadCell>
                <SortHeadCell col="started" state={sortState} testid="guide-climbs-sort-started">
                  Started
                </SortHeadCell>
                <SortHeadCell col="reached" state={sortState} testid="guide-climbs-sort-reached">
                  Reached {levelCapNow()}
                </SortHeadCell>
                <SortHeadCell col="level" state={sortState} testid="guide-climbs-sort-level">
                  Level
                </SortHeadCell>
                <SortHeadCell col="penalty" state={sortState} testid="guide-climbs-sort-penalty">
                  XP penalty
                </SortHeadCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((c) => (
                <TableRow key={c.key} data-testid="guide-climb">
                  <TableCell>{climbName(c)}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{c.ts === null ? '-' : formatDate(c.ts)}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }} data-testid="guide-climb-reached">
                    {c.reachedTs === null ? '-' : formatDate(c.reachedTs)}
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    {c.level} ({STATUS[c.status]})
                  </TableCell>
                  <PenaltyCell
                    c={c}
                    onSet={(rank) => {
                      edit(c, rank)
                    }}
                  />
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
    </Paper>
  )
}

/** Memoized: the guide's controls re-render on every pick; this redraws only when its own props change. */
export default memo(GuideClimbs)
