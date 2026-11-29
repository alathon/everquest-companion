// leveling/guide/GuideTokenCard.tsx — where a Dungeon Crawler's Reincarnation Token comes from until
// Rulers of Kunark (Dec 8, 2026): the eight zones, the developer's average run per zone when the
// developer's route is shown, the fastest five starred. Sources: the patch notes, the FAQ, and the
// developer's log (a New Sebilis crawl logged no task update). The zone list is `TOKEN_CRAWL_ZONES`.

import { useMemo, type JSX } from 'react'
import { Box, Paper, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import {
  formatGuideHours,
  TOKEN_CRAWLS,
  TOKEN_CRAWL_ZONES,
  tokenZones,
  zoneKind,
  type CrawlRow,
  type TokenZone
} from '@shared/levelingGuide'

const NUM = { textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' } as const

function TokenRow({ z, timed }: { z: TokenZone; timed: boolean }): JSX.Element {
  const tier = z.fastest !== null && z.fastest.version !== z.zone ? zoneKind(z.fastest.version) : null
  return (
    <TableRow data-testid="guide-token-zone" sx={z.pick ? { '& td': { color: 'primary.main', fontWeight: 600 } } : undefined}>
      <TableCell>
        {z.zone}
        {tier !== null && (
          <Box component="span" sx={{ ml: 0.75, fontSize: 11, border: 1, borderColor: 'divider', borderRadius: 4, px: 0.75, color: 'text.secondary' }}>
            {tier}
          </Box>
        )}
      </TableCell>
      {timed && (
        <>
          <TableCell sx={NUM}>{z.runs || '-'}</TableCell>
          <TableCell sx={NUM}>{z.fastest ? `${String(Math.round(z.fastest.minutes))} min` : 'not run'}</TableCell>
          <TableCell>{z.pick ? '★' : ''}</TableCell>
        </>
      )}
    </TableRow>
  )
}

export default function GuideTokenCard({ dc }: { dc: readonly CrawlRow[] }): JSX.Element {
  const { zones, zonesRun, hoursPerToken } = useMemo(() => tokenZones(dc), [dc])
  const timed = dc.length > 0
  return (
    <Paper variant="outlined" sx={{ p: 1.5, display: 'grid', gap: 1 }} data-testid="guide-token-card">
      <Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          Reincarnation token: {TOKEN_CRAWLS} Dungeon Crawls in these {TOKEN_CRAWL_ZONES.length} zones
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          Until Rulers of Kunark (Dec 8), a Dungeon Crawler&apos;s Reincarnation Token takes {TOKEN_CRAWLS} crawls in
          these zones. No weekly limit, but you must use the token you hold before the next one starts. New Sebilis does
          not count. Whether the same zone twice counts is unconfirmed: the patch notes say &quot;5 Dungeon Crawls in any
          of the following zones&quot;, the FAQ says &quot;5 of 8&quot;.
        </Typography>
      </Box>
      <Box sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Zone</TableCell>
              {timed && (
                <>
                  <TableCell sx={NUM}>Developer&apos;s runs</TableCell>
                  <TableCell sx={NUM}>Fastest average</TableCell>
                  <TableCell>Fastest {TOKEN_CRAWLS}</TableCell>
                </>
              )}
            </TableRow>
          </TableHead>
          <TableBody>
            {zones.map((z) => (
              <TokenRow key={z.zone} z={z} timed={timed} />
            ))}
          </TableBody>
        </Table>
      </Box>
      {timed && (
        <Typography variant="body2">
          {hoursPerToken === null ? (
            `The developer ran ${String(zonesRun)} of these zones; a token needs ${String(TOKEN_CRAWLS)}.`
          ) : (
            <>
              <Box component="b">About {formatGuideHours(hoursPerToken)} per token</Box> from the developer&apos;s fastest{' '}
              {TOKEN_CRAWLS} zones. Run time is from entering the crawl to its reward line.
            </>
          )}
        </Typography>
      )}
    </Paper>
  )
}
