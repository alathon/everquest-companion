// leveling/guide/GuideClimbs.tsx — the player's climbs and the XP penalty each one paid (owner,
// 2026-11-28). The default is the measured rule; an edit is remembered per climb and feeds the base
// rate (shared/levelingGuideClimbs.ts).

import type { JSX } from 'react'
import { Box, MenuItem, Paper, Select, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { MAX_CLIMB_RANK, type GuidePrefs } from '@shared/levelingGuide'
import { penaltyText, type GuideClimb } from '@shared/levelingGuideClimbs'
import { formatDate } from '../../../lib/formatDate'

const RANKS = Array.from({ length: MAX_CLIMB_RANK + 1 }, (_v, i) => i)

const STATUS: Record<GuideClimb['status'], string> = {
  reached: 'reached 50',
  climbing: 'climbing',
  unfinished: 'not finished',
  before: 'before'
}

function climbName(c: GuideClimb): string {
  if (c.ts === null) return 'Before your first reincarnation in the log'
  return [c.race, ...c.classes].filter((n) => n !== null && n !== '').join(', ') || 'Reincarnation'
}

export default function GuideClimbs({
  climbs,
  ranks,
  set
}: {
  climbs: readonly GuideClimb[]
  ranks: Readonly<Record<string, number>>
  set: (patch: Partial<GuidePrefs>) => void
}): JSX.Element {
  const edit = (c: GuideClimb, rank: number): void => {
    const rest = Object.fromEntries(Object.entries(ranks).filter(([k]) => k !== c.key))
    set({ climbRanks: rank === c.defaultRank ? rest : { ...rest, [c.key]: rank } })
  }
  return (
    <Paper variant="outlined" sx={{ p: 1.5, display: 'grid', gap: 1 }} data-testid="guide-climbs">
      <Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          Your climbs and the XP penalty each one paid
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          +10% XP needed for each reincarnation, counted for the whole character, capped at +300%, when the race or a
          class you level with has been reincarnated. The log does not say which loadout a climb used, so each starts
          at your full count; set a climb to +0% if its race and classes were never reincarnated. Base rate uses these.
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
                <TableCell>Climb</TableCell>
                <TableCell>Started</TableCell>
                <TableCell>Level</TableCell>
                <TableCell>XP penalty</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {climbs.map((c) => (
                <TableRow key={c.key} data-testid="guide-climb">
                  <TableCell>{climbName(c)}</TableCell>
                  <TableCell>{c.ts === null ? '-' : formatDate(c.ts)}</TableCell>
                  <TableCell>
                    {c.level} ({STATUS[c.status]})
                  </TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>
                    <Select
                      size="small"
                      value={c.rank}
                      onChange={(e) => {
                        edit(c, e.target.value)
                      }}
                      inputProps={{ 'aria-label': `XP penalty for ${climbName(c)}` }}
                      data-testid="guide-climb-penalty"
                    >
                      {RANKS.map((r) => (
                        <MenuItem key={r} value={r}>
                          {penaltyText(r)}
                        </MenuItem>
                      ))}
                    </Select>
                    {c.edited && (
                      <Typography component="span" variant="caption" sx={{ ml: 1, color: 'warning.main' }}>
                        edited (rule: {penaltyText(c.defaultRank)})
                      </Typography>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
    </Paper>
  )
}
