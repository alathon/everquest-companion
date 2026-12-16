// maps/MapTravelCard — "what is this zone for, and how do I get here".
//
// Two owner asks in one strip (kaltinril 2026-09-11): the nearest druid / wizard / boat / item
// port, and the zone's level range. `useZoneTravel` gathers the three witnesses; this only draws.
//
// IT NEVER SAYS "BOAT". Legends replaced the boats with translocator NPCs at the docks (owner,
// 2026-09-11) and the map files still print the old word; `zoneTravel.ts` translates it once, and
// the copy here says dock and translocator because that is what the player walks up to.
//
// ── ONE LINE PER ZONE YOU CAN LAND IN, NEAREST FIRST ─────────────────────────────────────────
//
// The first version drew one row per SPELL, and the owner read two rows that differed only by
// which wizard spell (2026-09-12): *"if there is a SOLO and GROUP port and alternate class, combine
// them to 1 line ... the point is to show the top 2-3 closest zones that you can port into"*. The
// unit of the answer is the zone you land in; the spells are how, and they fold onto the line, with
// every level still a click through to its spell. The fold itself is `zoneTravel.landings`, because
// a renderer never groups a domain collection.
//
// THE ROW READS AS THE TRIP (owner, 2026-12-08, of `[WIZ 19 28 37] [DRU 17 25 32] lands in ...`:
// *"can we make this better"*): "Port to Toxxulia Forest (Wizard L19/28/37, Druid L17/25/32) → walk
// to Erudin → translocator to Erud's Crossing". The numbers are the port spells' caster levels; the
// rows are ranked for the character (what he takes alone first) and marked with what they need.
// The row is `TravelRoutes.RouteRow`, shared with the Quests tab's zone hover card.
//
// ── EVERY ROUTE AS SHORT AS THE CLOSEST, QUICKEST FIRST ───────────────────────────────────────
//
// Owner, 2026-12-16, on Chardok showing only "Port to The Dreadlands → walk to The Burning Wood → walk to Chardok":
// *"why didn't this say Skyfire Mountains > The Burning Woods > Chardok also?"*, then *"much faster, The Dreadlands
// is a HUGE zone and the port is at the OPPOSITE side of the zone"*. Every route as few zones away as the closest, or
// one more, is listed; each row starts with its time measured on the zone maps (`shared/routeTime.ts`, "~3:44 run",
// or at the player's measured speed), and the rows run quickest first. Past `LONG` such routes the list folds to the
// quickest and "N more routes". The body's height stays fixed (`BODY_H`, below): more rows scroll inside it.
//
// ── A LINK HAS TO LOOK LIKE ONE ───────────────────────────────────────────────────────────────
//
// The first cut drew the zone links in the sentence's own colour, and the owner asked the only
// question that matters about a link nobody can see (2026-09-12): *"how do i know i'm supposed to
// click on toxxulia forest to look at that zone?"*. They take the app's link colour and a dotted
// underline now - the same dotted underline every item name in the app wears when it opens a card.
//
// ── IT HAS A NAME, AND IT FOLDS AWAY ─────────────────────────────────────────────────────────
//
// Owner, same night: *"make the closest port have a title for the section saying 'closest port'
// and be collapsible so someone doesn't have to use up much space on the map page if they don't
// want to"*. Everything under the one-line head folds, remembered the way the sidebar is
// (`useMapData.TRAVEL_OPEN_KEY`); folded, the head still states the band and the nearest landing.
//
// ── A ROW ABOVE THE MAP, ITS HEIGHT FIXED BEFORE IT KNOWS ANYTHING ───────────────────────────
//
// Owner, 2026-11-28, of the card floated over the map's corner since 2026-10-27: *"No it should be
// a row/panel instead above it, they can collapse"*. The float existed because the card in the
// column pushed the map down 71 px when it answered (JOS-205): its band, ports and zone graph each
// arrive on their own clock and its height varied by zone. As a row (`fixed`) its height is set by
// the fold alone: the head is one line that never wraps, the open body a box of `BODY_H` that
// scrolls past that, and a zone with nothing known keeps the box, hidden. So the map below moves
// only when the player folds or opens the row, never when the facts arrive. The no-map panel still
// draws the card at its natural height, inside its own scroll box.
//
// ── THE BAND IS THE HEADLINE AND THE EXTREMES ARE THE HOVER ──────────────────────────────────
//
// `zoneLevels.ts` carries the argument: Befallen's catalog rows run 4 to 61 and the band is 7-25.
// The caption states the band, the title states both plus the count it rests on, because `n` is
// what makes the band honest and a number nobody can weigh is worse than no number.
//
// NOTHING IS INVENTED WHEN NOTHING IS KNOWN. A zone whose map labels no seams and whose bestiary
// states no levels draws NO card at all rather than a row of blanks (as a row: the space, hidden).

import { useState, type JSX } from 'react'
import { Box, Chip, IconButton, Link, Paper, Stack, Typography } from '@mui/material'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import ChevronRightIcon from '@mui/icons-material/ChevronRight'
import { MAX_HOPS } from '@shared/zoneTravel'
import type { ZoneLevelBand } from '@shared/zoneLevels'
import type { ZoneTravel } from './useZoneTravel'
import { loadTravelOpen, saveTravelOpen } from './useMapData'
// The row itself (the route chain, its levels, items and need) is shared with the Quests tab's zone
// hover card (owner, 2026-12-08), so both read the same.
import { RouteRow, TINY, ZoneLink, useRankedLandings, useRouteSpeed, type OpenItem } from './TravelRoutes'
import { routeChoices, type RankedLanding } from '@shared/travelRoute'
import { zoneKeyFor } from '@shared/zoneKeys'
import { ZoneKeyLine } from './ZoneKeyLine'
import { ZoneSwapLine } from './ZoneSwapLine'

/** The row's head: one line, never wrapped, so its height is known before any fact is. */
const HEAD_H = '1.5rem'
/** The row's open body: about four and a half caption lines; a longer answer scrolls inside it. */
const BODY_H = '6.5rem'

/** The level band, or nothing. `n` rides the hover — see the header. */
function LevelLine({ band }: { band: ZoneLevelBand | null }): JSX.Element | null {
  if (band === null) return null
  const [low, high] = band.typical
  return (
    <Typography
      variant="caption"
      sx={{ color: 'text.secondary' }}
      data-testid="map-level-band"
      title={`${String(band.n)} catalog mobs (vendors and guildmasters left out). The band is the tenth to ninetieth percentile after ${band.outliers === 1 ? '1 outlier' : `${String(band.outliers)} outliers`} left - what the zone is for. The worst that can walk into you: level ${String(band.max)}.`}
    >
      Levels{' '}
      <Box component="span" sx={{ color: 'text.primary', fontVariantNumeric: 'tabular-nums' }}>
        {low === high ? low : `${String(low)} to ${String(high)}`}
      </Box>
      {band.max > high && ` · worst ${String(band.max)}`}
    </Typography>
  )
}

/** The closest zones you can port into - the owner's "top 2-3". */
const SHOWN = 3
/** Past this many equally short routes the list folds to the quickest and "N more routes" (owner, 2026-12-16). */
const LONG = 4

/**
 * Which routes the body lists. Every route as few zones away as the closest or one more is listed, fastest first
 * (`travelRoute.routeChoices`; owner, 2026-12-16, of Chardok listing the Dreadlands and not Skyfire); past `LONG` of
 * them only the quickest shows until "N more routes" is pressed. With fewer, the first `SHOWN` of all, as before.
 */
function shownRoutes(ranked: readonly RankedLanding[], more: boolean): { shown: RankedLanding[]; folds: number; rest: number } {
  const { near, rest } = routeChoices(ranked)
  const all = [...near, ...rest]
  if (near.length > LONG) return { shown: more ? near : near.slice(0, 1), folds: near.length - 1, rest: rest.length }
  const shown = all.slice(0, Math.max(SHOWN, near.length))
  return { shown, folds: 0, rest: all.length - shown.length }
}

/** Everything under the "Closest port" head: the crossings, the landings, and the honest empties. */
function TravelBody({
  travel,
  zone,
  onPick,
  onOpenItem
}: {
  travel: ZoneTravel
  zone?: string | null
  onPick?: (zone: string) => void
  onOpenItem?: OpenItem
}): JSX.Element {
  const { rides, landings, ready } = travel
  // Best first for this character (owner, 2026-12-08): what he takes alone, then what needs a caster,
  // then items he does not hold; quickest first within each (`shared/travelRoute.rankLandings`).
  const ranked = useRankedLandings(landings)
  const speed = useRouteSpeed()
  const timed = ranked.some((r) => r.landing.estimate != null)
  // "N more routes" opens per zone: a new zone starts folded.
  const [moreFor, setMoreFor] = useState<string | null>(null)
  const more = moreFor !== null && moreFor === (zone ?? '')
  // Until the port table has crossed from main, drawing "no ports" would be a claim about the
  // corpus rather than about the wait (law 1).
  const { shown, folds, rest } = ready ? shownRoutes(ranked, more) : { shown: [], folds: 0, rest: 0 }
  return (
    <Stack spacing={0.5} data-testid="map-travel-body">
      {/* The key the zone needs to enter, first: no port or walk gets you in without it (owner, 2026-12-08). */}
      <ZoneKeyLine stem={zone} onOpenItem={onOpenItem} fontSize="0.75rem" />
      <ZoneSwapLine stem={zone} fontSize="0.75rem" />
      {/* The crossings somebody built, read as arrivals - what the ask called the "boat". */}
      {rides.map((ride) => (
        <Stack key={`${ride.kind}-${ride.zone}`} direction="row" spacing={0.75} sx={{ alignItems: 'center' }} data-testid="map-travel-ride">
          <Chip size="small" variant="outlined" label={ride.kind === 'translocator' ? 'dock' : 'portal'} sx={TINY} />
          <Typography variant="caption" component="span" sx={{ color: 'text.primary' }}>
            <ZoneLink zone={ride.zone} name={ride.name} onPick={onPick} />
          </Typography>
          <Typography variant="caption" noWrap sx={{ color: 'text.secondary', minWidth: 0 }}>
            {ride.kind === 'translocator' ? 'translocator at the dock' : 'portal from here'}
          </Typography>
        </Stack>
      ))}
      {shown.map((r) => (
        <RouteRow key={r.landing.zone} ranked={r} onPick={onPick} onOpenItem={onOpenItem} speed={speed} timed={timed} />
      ))}
      {ready && landings.length === 0 && (
        <Typography variant="caption" sx={{ color: 'text.disabled' }}>
          {`No port lands within ${String(MAX_HOPS)} zones of here, by the seams the maps label.`}
        </Typography>
      )}
      {folds > 0 && (
        <Link
          component="button"
          variant="caption"
          data-testid="map-travel-more"
          onClick={() => {
            setMoreFor(more ? null : (zone ?? ''))
          }}
          sx={{ alignSelf: 'flex-start' }}
        >
          {more ? 'Show only the quickest' : `${String(folds)} more ${folds === 1 ? 'route' : 'routes'}`}
        </Link>
      )}
      {rest > 0 && (
        <Typography variant="caption" sx={{ color: 'text.disabled' }}>
          {`and ${String(rest)} more zones`}
        </Typography>
      )}
    </Stack>
  )
}

/** The "Closest port" head: the fold, the name and the nearest landing when folded. */
function TravelHead({
  travel,
  keyName,
  open,
  onOpen
}: {
  travel: ZoneTravel
  /** the key this zone needs, shown on the head while the row is folded */
  keyName: string | null
  open: boolean
  onOpen: (next: boolean) => void
}): JSX.Element {
  const { band, landings } = travel
  const ranked = useRankedLandings(landings)
  return (
    <Stack
      direction="row"
      spacing={0.5}
      useFlexGap
      sx={{ alignItems: 'center', flexWrap: 'nowrap', minWidth: 0, height: HEAD_H, overflow: 'hidden' }}
    >
      <IconButton
        size="small"
        data-testid="map-travel-toggle"
        aria-label={open ? 'Collapse closest port' : 'Expand closest port'}
        onClick={() => {
          onOpen(!open)
        }}
        sx={{ p: 0.25 }}
      >
        {open ? <ExpandMoreIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
      </IconButton>
      {band !== null && (
        <Box sx={{ flexShrink: 0, whiteSpace: 'nowrap', mr: 0.5 }}>
          <LevelLine band={band} />
        </Box>
      )}
      <Typography variant="caption" noWrap sx={{ color: 'text.secondary', fontWeight: 600, flexShrink: 0 }}>
        Closest port
      </Typography>
      {!open && keyName !== null && (
        <Chip size="small" variant="outlined" color="warning" label={`Key: ${keyName}`} data-testid="map-travel-key" sx={{ ...TINY, flexShrink: 0 }} />
      )}
      {!open && landings.length > 0 && (
        <Typography variant="caption" noWrap sx={{ color: 'text.disabled', minWidth: 0 }}>
          {`${ranked[0].landing.zoneName}${landings.length > 1 ? ` and ${String(landings.length - 1)} more` : ''}`}
        </Typography>
      )}
    </Stack>
  )
}

export default function MapTravelCard({
  travel,
  zone,
  onPick,
  onOpenItem,
  fixed = false
}: {
  travel: ZoneTravel
  /** the zone's map stem: its key, when the wiki states one (`shared/zoneKeys`) */
  zone?: string | null
  /** open a zone's map by stem - the view's own `pick`; absent, the zone names are plain text */
  onPick?: (zone: string) => void
  /** open an item's page - the app's `openLoot` deep link; absent, the item names are hover-only */
  onOpenItem?: OpenItem
  /** the row above the map: its height set by the fold alone, held even while nothing is known */
  fixed?: boolean
}): JSX.Element | null {
  const { band, exits, landings } = travel
  const [open, setOpen] = useState(loadTravelOpen)
  const keyName = zoneKeyFor(zone)?.key ?? null
  const empty = band === null && exits.length === 0 && landings.length === 0 && keyName === null
  if (empty && !fixed) return null
  // Held, not shown: an empty row keeps the map where it will be once the facts arrive.
  const hidden = empty ? { visibility: 'hidden' } : {}
  return (
    <Paper
      variant="outlined"
      data-testid="map-travel-card"
      aria-hidden={empty || undefined}
      sx={{ px: 1, py: 0.5, flexShrink: 0, minWidth: 0, ...hidden }}
    >
      <Stack spacing={0.5}>
        <TravelHead
          travel={travel}
          keyName={keyName}
          open={open}
          onOpen={(next) => {
            setOpen(next)
            saveTravelOpen(next)
          }}
        />
        {open && (
          <Box sx={fixed ? { height: BODY_H, overflow: 'auto' } : undefined} data-testid="map-travel-scroll">
            <TravelBody travel={travel} zone={zone} onPick={onPick} onOpenItem={onOpenItem} />
          </Box>
        )}
      </Stack>
    </Paper>
  )
}
