// maps/zoneArrival.ts — THE ONE WAY A LINK OPENS A ZONE'S MAP (owner, 2026-12-04: "when we changed how the MAPS
// tab works, we never updated things to point at the new ZONE subtab. We need all links that previously went to
// the MAPS root tab to go to the ZONE tab instead for that zone. I clicked on Northern Karana from a faction item
// in the factions tab and it took me to the world map.").
//
// The Maps tab lands on the World map (mapsSubView.ts). An arrival that names a zone must land on that zone's map
// instead, so three one-shot facts are written before the tab switch: the zone as a pick (zoneFollow.ts, the
// toolbar's own rule, so the map holds), the mob whose pin to ring when the link carries one (mapFocus.ts), and
// the Zone view (mapsSubView.ts). The Maps tab reads all three as it mounts.
//
// Every zone link reaches this through the router (`appRouting.openMapZone`, `openMapAt`), which then switches
// tabs anchored, so the tab shows "Back to <tab>". The Factions and Achievements tabs used to write the pick and
// switch to Maps by hand, parked no view, and landed on the World map; tests/zoneLinkOpener.test.mts scans the
// renderer so no tab does that again.

import type { ZoneShort } from '@shared/maps'
import { parkMapFocus, type MapFocus } from './mapFocus'
import { parkMapsView } from './mapsSubView'
import { onPick, saveZoneSelection, type ZoneStore } from './zoneFollow'

/** What a zone link asks for: a zone, or a zone and the mob whose pin to ring on it. */
export type ZoneAsk = ZoneShort | MapFocus

/** Make the next Maps mount open on the asked zone's map (and ring its mob); the caller then switches tabs. */
export function arriveAtZone(ask: ZoneAsk, store: ZoneStore = localStorage): void {
  const zone = typeof ask === 'string' ? ask : ask.zone
  saveZoneSelection(onPick(zone), store)
  if (typeof ask !== 'string') parkMapFocus(ask)
  parkMapsView('map')
}
