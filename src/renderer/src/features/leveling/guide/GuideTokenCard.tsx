// leveling/guide/GuideTokenCard.tsx — where a Dungeon Crawler's Reincarnation Token comes from: the
// eight zones, the developer's average run per zone when the developer's route is shown, the fastest
// five starred. Sources: the patch notes, the FAQ, and the developer's log (a New Sebilis crawl logged
// no task update). The zone list follows the date (`tokenCrawlZones`): the classic eight until Rulers
// of Kunark (Dec 8, 2026), the Kunark FAQ's eight from that day, with the words to match.

import { memo, useMemo, type JSX } from 'react'
import { Box, Paper, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material'
import { formatGuideHours, zoneKind, type CrawlRow } from '@shared/levelingGuide'
import { KUNARK_TOKEN_CRAWL_ZONES, TOKEN_CRAWLS, tokenCrawlZones, tokenRulesText, tokenZones, type TokenZone } from '@shared/levelingGuideToken'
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
  // Today's eight, read at render so the card moves over at midnight on Dec 8 (a new array then).
  const list = tokenCrawlZones()
  const kunark = list === KUNARK_TOKEN_CRAWL_ZONES
  const { zones, zonesRun, hoursPerToken } = useMemo(() => tokenZones(dc, (z) => isHiddenZone(z, hidden), list), [dc, hidden, list])
  const timed = dc.length > 0
  const w = mine === null ? WHO.dev : WHO.mine
  const how = mine === null ? 'Run time is from entering the crawl to its reward line.' : crawlNote(mine)
  return (
    <Paper variant="outlined" sx={{ p: 1.5, display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 1, minWidth: 0 }} data-testid="guide-token-card">
      <Box>
        <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
          Reincarnation token: {TOKEN_CRAWLS} Dungeon Crawls in these {list.length} {kunark ? 'Kunark ' : ''}zones
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }} data-testid="guide-token-rules">
          {tokenRulesText(kunark)}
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
