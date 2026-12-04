// maps/mapsSubView.ts — which of the Maps tab's views an arrival asks for (owner, 2026-12-04: "the map would be
// the main page they go to, and individual ZONE maps would be its own tab that we can 'jump' to"). The tab
// lands on World; a link that names a zone (`openMapZone`, `openMapAt`, `openMapZoneBack`) parks 'map' so
// it lands on that zone's map, as it always did. One slot, taken once as the tab mounts (`mapFocus.ts`'s way).

export type MapsTab = 'world' | 'map' | 'advice' | 'guide'

let pending: MapsTab | null = null

/** Park the view the next Maps mount opens on; the newest replaces any not taken. */
export function parkMapsView(tab: MapsTab): void {
  pending = tab
}

/** The parked view, handed over once; World when nothing was parked. */
export function takeMapsView(): MapsTab {
  const tab = pending ?? 'world'
  pending = null
  return tab
}
