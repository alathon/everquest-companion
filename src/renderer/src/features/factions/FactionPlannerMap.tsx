// factions/FactionPlannerMap.tsx — the Faction Planner card's minimap (owner 2026-12-07, "do it" on the minimap
// mockup): where the planned mob spawns, or where the turn-in NPC stands, on the Maps tab's own small fixed map
// (maps/MapMiniMap.tsx), with "Show on map ›" and the loc as the app's /waypoint copy (CopyLoc).
//
// THE PIN IS THE ONE "SHOW ON MAP" RINGS. A mob: `pinTarget` over its catalog row, as the Tradeskills merchants'
// link asks. A turn-in NPC: `questNpcPin`, as the quest page's NPC panel asks. Either answers null when the Maps
// tab would draw no pin (no stated loc, several zones, out of era under the Maps tab's switch), and then there is
// no minimap at all; the spots drawn are that row's stated spawns (`mobPins`), the ones the Zone map draws.

import type { JSX } from 'react'
import { Box, Stack, Typography } from '@mui/material'
import type { MobEntry } from '@shared/types'
import type { QuestNpcInfo } from '@shared/quests/types'
import { CopyLoc } from '../../components/CopyLoc'
import { CellLink } from '../../lib/CellLink'
import MapMiniMap, { MINIMAP_W } from '../maps/MapMiniMap'
import { pinTarget, type MapFocus } from '../maps/mapFocus'
import { mobPins } from '../maps/mobPins'
import { useMapsEra } from '../maps/useMapData'
import { zoneLabel } from '../maps/zoneOptions'
import { MOB_CATALOG } from '../mobs/mobSearch'
import { questNpcPin } from '../quests/questNpcPin'

const small = { fontSize: 12, color: 'text.secondary' } as const
/** Locs listed under the map; a mob with more spawns says how many more. */
const MAX_LOCS = 3

interface SpotProps {
  focus: MapFocus
  entry: MobEntry
  /** "goblin warlord", "Joogl Honeybugger (turn-in)" */
  who: string
  onOpenMapAt?: (focus: MapFocus) => void
}

function PlannerMap({ focus, entry, who, onOpenMapAt }: SpotProps): JSX.Element {
  const locs = entry.loc ?? []
  const zone = entry.zones?.[0]
  const footer = (
    <Stack direction="row" useFlexGap sx={{ mt: 0.75, columnGap: 1, rowGap: 0.25, alignItems: 'baseline', flexWrap: 'wrap', maxWidth: MINIMAP_W }}>
      {onOpenMapAt !== undefined && (
        <Box component="span" sx={{ fontSize: 13 }} data-testid="minimap-show" title="Opens the Maps tab on this pin.">
          <CellLink text="Show on map ›" onOpen={() => onOpenMapAt(focus)} />
        </Box>
      )}
      <Typography component="span" sx={small} data-testid="minimap-loc">
        {`${who} · loc `}
        {locs.slice(0, MAX_LOCS).map((l, i) => (
          <span key={`${String(l.ns)},${String(l.ew)}`}>
            {i > 0 && ' · '}
            <CopyLoc loc={l} mob={entry.name} {...(zone === undefined ? {} : { zone })} />
          </span>
        ))}
        {locs.length > MAX_LOCS && ` (+${String(locs.length - MAX_LOCS)} more)`}
      </Typography>
    </Stack>
  )
  return <MapMiniMap zone={focus.zone} pins={mobPins(entry)} title={`Where · ${zoneLabel(focus.zone)}`} footer={footer} />
}

/** The Kill planner's minimap: the mob's own spawns, when the Maps tab pins it. */
export function PlannerMobMap({ entry, onOpenMapAt }: { entry: MobEntry | undefined; onOpenMapAt?: (focus: MapFocus) => void }): JSX.Element | null {
  const eraOnly = useMapsEra()
  const focus = entry === undefined ? null : pinTarget(entry, undefined, eraOnly)
  if (entry === undefined || focus === null) return null
  return <PlannerMap focus={focus} entry={entry} who={entry.name} {...(onOpenMapAt === undefined ? {} : { onOpenMapAt })} />
}

/** The Turn-in planner's minimap: where the turn-in NPC stands, when the Maps tab pins it. */
export function PlannerNpcMap({ npc, info, onOpenMapAt }: { npc: string | undefined; info: QuestNpcInfo | undefined; onOpenMapAt?: (focus: MapFocus) => void }): JSX.Element | null {
  const eraOnly = useMapsEra()
  const focus = npc === undefined ? null : questNpcPin(npc, info, eraOnly)
  const entry = focus === null ? undefined : MOB_CATALOG.find((m) => m.page === focus.page)
  if (npc === undefined || focus === null || entry === undefined) return null
  return <PlannerMap focus={focus} entry={entry} who={`${npc} (turn-in)`} {...(onOpenMapAt === undefined ? {} : { onOpenMapAt })} />
}
