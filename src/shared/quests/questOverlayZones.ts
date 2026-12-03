// shared/quests/questOverlayZones.ts — how many zones away each overlay row's zone is (plan D30's
// "closest zone" sort). Pure, and kept apart from questOverlay.ts so the overlay window, which only
// reads the rows, never loads the zone tables.
//
// THE ONE ZONE GRAPH THE APP HAS is the map files' labelled zone lines (main/zoneGraph.ts, the Maps
// tab's "closest port" search; shared/zoneTravel.ts `zoneHops` walks it). With no graph (no map
// files found yet), only "here" is known; every other zone sorts by name.

import type { ZoneShort } from '../maps'
import { zoneHops, type ZoneGraph } from '../zoneTravel'
import { zoneEntryFor, zoneShortName } from '../zones'
import type { QuestOverlayRow } from './questOverlay'

/** How far the overlay's walk looks: a step further away than this sorts by zone name. */
export const QUEST_OVERLAY_MAX_HOPS = 12

/** The player's zone as the catalog spells it (the log may write it another way). */
export function questOverlayHere(zone: string | undefined): string | undefined {
  if (zone === undefined || zone === '') return undefined
  return zoneEntryFor(zone)?.name ?? zone
}

/** The rows with `hops` set from the player's zone: 0 for the same zone, else the walk's answer. */
export function withQuestOverlayHops(rows: readonly QuestOverlayRow[], here: string | undefined, graph: ZoneGraph | null): QuestOverlayRow[] {
  const start = zoneShortName(here)
  if (start === null) return rows.map(({ hops: _drop, ...r }) => r)
  const dist: ReadonlyMap<ZoneShort, number> = graph === null ? new Map([[start, 0]]) : zoneHops(graph, start, { maxHops: QUEST_OVERLAY_MAX_HOPS })
  return rows.map(({ hops: _drop, ...r }) => {
    const stem = zoneShortName(r.zone)
    const d = stem === null ? undefined : stem === start ? 0 : dist.get(stem)
    return d === undefined ? r : { ...r, hops: d }
  })
}
