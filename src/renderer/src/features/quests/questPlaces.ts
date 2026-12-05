// quests/questPlaces.ts — the doors every Quests screen hands down (one bundle, not six props), and
// the zone facts they show: a zone's level band (the Maps tab's own bands) and its map stem.

import type { ZoneShort } from '@shared/maps'
import type { MapFocus } from '../maps/mapFocus'
import type { TradeskillItemDoor } from '@shared/tradeskillItemDoor'
import { zoneEntryFor, zoneEntryFromCatalog, zoneShortName, zoneShortNameFromCatalog } from '@shared/zones'
import type { ZoneLevelBand } from '@shared/zoneLevels'
import { zoneBands } from '../maps/zoneBands'

/** What a name on a Quests screen opens. The first four stay in the tab; the rest leave it. */
export interface QuestLinks {
  /** the side panel on an item */
  onOpenItem: (name: string) => void
  /** the side panel on an NPC */
  onOpenNpc: (name: string) => void
  /** the side panel on a zone */
  onOpenZone: (zone: string) => void
  /** another quest's page, in this tab (it joins Back / Forward) */
  onOpenQuest: (page: string) => void
  /** the quest's Wiki guide in the side panel (secondary to the steps; owner 2026-12-05) */
  onOpenGuide?: (page: string) => void
  /** the Maps tab at a zone; absent when the zone has no map */
  onOpenMap?: (zone: string) => void
  /** the Maps tab's Zone map with one NPC's pin ringed (the NPC panel's "Show on map": questNpcPin.ts) */
  onOpenMapAt?: (focus: MapFocus) => void
  /** the Mobs tab at a mob */
  onOpenMob?: (name: string) => void
  /** the Tradeskills tab on the recipe that makes an item (QuestRecipeDoor.tsx) */
  onOpenTradeskills?: (door: TradeskillItemDoor) => void
  /** the Maps tab's World map with the plan's route (the plan page's "World map") */
  onOpenWorldMap?: () => void
}

/** The zone's level band, as the Maps tab reads its mobs; null when no mob states a level. */
export function zoneBandFor(zone: string | undefined): ZoneLevelBand | null {
  if (zone === undefined || zone === '') return null
  const name = zoneEntryFromCatalog(zone)?.name ?? zoneEntryFor(zone)?.name ?? zone
  return zoneBands().get(name) ?? null
}

/** The zone's map stem, or null when the zone table does not know it. */
export function zoneShortFor(zone: string | undefined): ZoneShort | null {
  if (zone === undefined || zone === '') return null
  return zoneShortNameFromCatalog(zone) ?? zoneShortName(zone)
}
