// leveling/guide/GuideRoute.tsx — the fastest route, level by level (Levels view only). The bands
// and the folding rule are shared/levelingGuide.ts `routeBands`; this file draws them. With "Show 2nd
// and 3rd best" on, each band also names its next fastest zones (`bandAlternates`, owner 2026-11-29).

import { useMemo, type JSX } from 'react'
import { Box, Stack, Typography } from '@mui/material'
import { alpha } from '@mui/material/styles'
import {
  formatGuideHours,
  ROUTE_KEEP_FASTER,
  routeBands,
  type GuidePick,
  type LevelRow,
  type RouteBand
} from '@shared/levelingGuide'
import { bandAlternates } from '@shared/levelingGuideAlternates'

const LABEL_SX = {
  fontSize: 11,
  letterSpacing: '.06em',
  textTransform: 'uppercase',
  color: 'text.disabled',
  fontWeight: 600
} as const

function BandAlternates({ rows, pick, band }: { rows: readonly LevelRow[]; pick: GuidePick; band: RouteBand }): JSX.Element {
  const alts = bandAlternates(rows, pick, band)
  return (
    <Box sx={{ mt: 0.25, display: 'grid', gap: '1px' }} data-testid="guide-route-alternates">
      {alts.length === 0 ? (
        <Typography sx={{ fontSize: 11, color: 'text.disabled' }}>No other zone here</Typography>
      ) : (
        alts.map((a, i) => (
          <Typography key={a.zone} sx={{ fontSize: 11, color: 'text.secondary', overflowWrap: 'anywhere' }} title={`over ${formatGuideHours(a.hours)}`}>
            {i === 0 ? '2nd' : '3rd'}: {a.zone} {a.rate.toFixed(1)}
          </Typography>
        ))
      )}
    </Box>
  )
}

export default function GuideRoute({ rows, pick, alternates }: { rows: readonly LevelRow[]; pick: GuidePick; alternates: boolean }): JSX.Element {
  const { bands, folded } = useMemo(() => routeBands(rows, pick), [rows, pick])
  const keep = Math.round((ROUTE_KEEP_FASTER - 1) * 100)
  return (
    <Stack spacing={0.75} data-testid="guide-route">
      <Typography sx={LABEL_SX}>Fastest route, level by level</Typography>
      {bands.length === 0 ? (
        <Typography variant="body2" sx={{ color: 'text.disabled' }}>
          No level has 10+ minutes and 0.5+ levels in one zone.
        </Typography>
      ) : (
        <Box sx={{ display: 'flex', gap: '3px', overflowX: 'auto', pb: 0.25 }}>
          {bands.map((b, i) => (
            <Box
              key={`${String(b.from)}-${b.zone}`}
              title={`${b.zone}: levels ${String(b.from)}-${String(b.to)} over ${formatGuideHours(b.hours)}`}
              data-testid="guide-route-band"
              sx={(t) => ({
                flex: `${String(b.to - b.from)} 1 0`,
                minWidth: 96,
                bgcolor: alpha(t.palette.primary.main, i % 2 === 0 ? 0.16 : 0.3),
                border: 1,
                borderColor: 'divider',
                borderRadius: 1,
                px: 1,
                py: 0.75,
                display: 'grid',
                gap: '1px',
                alignContent: 'start'
              })}
            >
              <Typography sx={{ fontSize: 11, fontWeight: 700, color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}>
                {b.from}-{b.to}
              </Typography>
              <Typography sx={{ fontSize: 12.5, fontWeight: 600, overflowWrap: 'anywhere' }}>{b.zone}</Typography>
              <Typography sx={{ fontSize: 12, fontWeight: 600, color: 'primary.main', fontVariantNumeric: 'tabular-nums' }}>
                {b.rate === null ? '-' : `${b.rate.toFixed(1)} lv/hr`}
              </Typography>
              {alternates && <BandAlternates rows={rows} pick={pick} band={b} />}
            </Box>
          ))}
        </Box>
      )}
      <Typography variant="caption" sx={{ color: 'text.disabled' }}>
        The fastest zone at each level (10+ minutes and 0.5+ levels there), joined into bands. A level with no
        winner stays in the zone before it. {folded} one-level {folded === 1 ? 'blip' : 'blips'} folded into the zone
        beside {folded === 1 ? 'it' : 'them'}, being under {keep}% faster. Follows the Solo / Group switch.
        {alternates && ' 2nd and 3rd: the next fastest zones over the whole band, lv/hr, with the same minimums.'}
      </Typography>
    </Stack>
  )
}
