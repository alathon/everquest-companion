// leveling/guide/GuideTokenCard.tsx — where a Dungeon Crawler's Reincarnation Token comes from until
// Rulers of Kunark (Dec 8, 2026): the eight zones, the developer's average run per zone when the
// developer's route is shown, the fastest five starred. Sources: the patch notes, the FAQ, and the
// developer's log (a New Sebilis crawl logged no task update). The zone list is `TOKEN_CRAWL_ZONES`.

import { memo, useMemo, type JSX } from 'react'
import { Box, Paper, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { formatGuideHours, zoneKind, type CrawlRow } from '@shared/levelingGuide'
import { TOKEN_CRAWLS, TOKEN_CRAWL_ZONES, tokenZones, type TokenZone } from '@shared/levelingGuideToken'
import { isHiddenZone } from '@shared/levelingGuideZones'
import type { PlayerCrawls } from '@shared/levelingGuideClimbs'

const NUM = { textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' } as const

function TokenRow({ z, timed, hidden }: { z: TokenZone; timed: boolean; hidden: boolean }): JSX.Element {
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
          <TableCell>{z.pick ? '★' : hidden ? 'hidden' : ''}</TableCell>
        </>
      )}
    </TableRow>
  )
}

/** Whose crawls: the player's or the developer's. */
const WHO = { mine: { runs: 'Your runs', who: 'You', whose: 'your' }, dev: { runs: "Developer's runs", who: 'The developer', whose: "the developer's" } }

/** What the player's runs rest on, and which counted toward a token. */
function crawlNote(c: PlayerCrawls): string {
  if (!c.exact) return 'A run is read from its Reward Chest loot, timed from entering the zone (this part of your log was read before the engine kept completions).'
  const counted = `${String(c.counted)} of your ${String(c.runs)} runs counted toward a token${c.held > 0 ? `, ${String(c.held)} while you already held one` : ''}${c.tokens > 0 ? `; ${String(c.tokens)} token${c.tokens === 1 ? '' : 's'} handed over` : ''}.`
  return `Each run is a completion line, timed from entering the zone. ${counted}`
}

function GuideTokenCard({
  dc,
  mine,
  hidden
}: {
  dc: readonly CrawlRow[]
  /** the player's crawls (My log), or null for the developer's */
  mine: PlayerCrawls | null
  hidden: readonly string[]
}): JSX.Element {
  const isHidden = (zone: string): boolean => isHiddenZone(zone, hidden)
  const { zones, zonesRun, hoursPerToken } = useMemo(() => tokenZones(dc, (z) => isHiddenZone(z, hidden)), [dc, hidden])
  const timed = dc.length > 0
  const w = mine === null ? WHO.dev : WHO.mine
  const how = mine === null ? 'Run time is from entering the crawl to its reward line.' : crawlNote(mine)
  return (
    <Paper variant="outlined" sx={{ p: 1.5, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 1, minWidth: 0 }} data-testid="guide-token-card">
      <Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          Reincarnation token: {TOKEN_CRAWLS} Dungeon Crawls in these {TOKEN_CRAWL_ZONES.length} zones
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          Until Rulers of Kunark (Dec 8), a Dungeon Crawler&apos;s Reincarnation Token takes {TOKEN_CRAWLS} crawls in
          these zones. No weekly limit, but you must use the token you hold before the next one starts. New Sebilis does
          not count. They must be {TOKEN_CRAWLS} different zones: running the same zone again does not count toward the
          token (the FAQ: &quot;5 of 8&quot;, and players report having to fill in other zones).
        </Typography>
      </Box>
      <Box sx={{ overflowX: 'auto' }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Zone</TableCell>
              {timed && (
                <>
                  <TableCell sx={NUM}>{w.runs}</TableCell>
                  <TableCell sx={NUM}>Fastest average</TableCell>
                  <TableCell>Fastest {TOKEN_CRAWLS}</TableCell>
                </>
              )}
            </TableRow>
          </TableHead>
          <TableBody>
            {zones.map((z) => (
              <TokenRow key={z.zone} z={z} timed={timed} hidden={isHidden(z.zone)} />
            ))}
          </TableBody>
        </Table>
      </Box>
      {timed ? (
        <Typography variant="body2">
          {hoursPerToken === null ? (
            `${w.who} ran ${String(zonesRun)} of these zones; a token needs ${String(TOKEN_CRAWLS)}.`
          ) : (
            <>
              <Box component="b">About {formatGuideHours(hoursPerToken)} per token</Box> from {w.whose} fastest {TOKEN_CRAWLS}{' '}
              zones.
            </>
          )}{' '}
          {how}
        </Typography>
      ) : (
        <Typography variant="body2" sx={{ color: 'text.disabled' }}>
          Your log shows no Dungeon Crawl yet.
        </Typography>
      )}
    </Paper>
  )
}

/** Memoized: the guide's controls re-render on every pick; this redraws only when its own props change. */
export default memo(GuideTokenCard)
