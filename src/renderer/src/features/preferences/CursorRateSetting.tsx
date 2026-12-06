// CursorRateSetting — the "Moves per second" row of Preferences → Cursor overlay (owner, 2026-12-05:
// "let users set it to 15, 30, 45, 60, or screen repeat rate?").
//
// One select, the same caption-over-select look as the Shape and Trail rows, and one helper line.
// It caps every part of the overlay (shape, crosshair, trail): main reads it on every write and
// paces the next move with it (presenceEffects.ts rule 6), so a change shows at once. "Match my
// screen" is resolved in main, which knows the display the game is on
// (shared/cursorRingFollow.ts ringMovesPerSecond). A sibling file of CursorRingSetting.tsx, like
// the Trail row, so that card stays under the repo's code-line ceiling.

import type { JSX } from 'react'
import { MenuItem, Select, Stack, Typography } from '@mui/material'
import {
  type CursorRingPrefs,
  DEFAULT_RING_MOVE_RATE,
  RING_MOVE_RATES,
  type RingMoveRate,
  normalizeRingMoveRate
} from '@shared/presencePrefs'

/** What each rate is called in the picker, in `RING_MOVE_RATES` order. */
function rateLabel(rate: RingMoveRate): string {
  if (rate === 'screen') return 'Match my screen'
  return rate === DEFAULT_RING_MOVE_RATE ? `${String(rate)} (default)` : String(rate)
}

export function RateRow({
  prefs,
  onChange
}: {
  prefs: CursorRingPrefs
  onChange: (patch: Partial<CursorRingPrefs>) => void
}): JSX.Element {
  return (
    <Stack spacing={0.5} data-testid="pref-cursor-rate">
      <Stack sx={{ minWidth: 180 }}>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          Moves per second
        </Typography>
        <Select
          size="small"
          data-testid="pref-cursor-rate-select"
          value={prefs.movesPerSecond}
          onChange={(e) => onChange({ movesPerSecond: normalizeRingMoveRate(e.target.value) })}
          sx={{ width: 160 }}
        >
          {RING_MOVE_RATES.map((rate) => (
            <MenuItem key={rate} value={rate} data-testid={`pref-cursor-rate-${String(rate)}`}>
              {rateLabel(rate)}
            </MenuItem>
          ))}
        </Select>
      </Stack>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {prefs.movesPerSecond === 'screen'
          ? 'Lower uses less CPU; higher looks smoother. Match my screen follows the refresh rate of the screen EverQuest is on.'
          : 'Lower uses less CPU; higher looks smoother.'}
      </Typography>
    </Stack>
  )
}
