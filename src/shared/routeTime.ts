// routeTime.ts — HOW LONG A PORT ROUTE TAKES ON FOOT, estimated off the zone maps.
//
// Owner, 2026-12-16, on Chardok's Closest port row, which listed only "Port to The Dreadlands → walk to The Burning
// Wood → walk to Chardok": "why didn't this say Skyfire Mountains > The Burning Woods > Chardok also?", then "much
// faster [via Skyfire], The Dreadlands is a HUGE zone and the port is at the OPPOSITE side of the zone". Counting
// zones calls the two routes equal (two walks each); the maps say otherwise. So each route gets a distance:
//
//   in the landing zone, from where the port lands (the spell's own coordinates, `main/zonePorts.landingSpot`) to the
//   zone line toward the next zone (its label on the map, `ZoneExit.at`); in each zone after, from the zone line you
//   came in by to the one you leave by; nothing in the zone you are going to (you have arrived).
//
// Straight lines between map points, the nearest pair where a seam is labelled twice: walls, hills and water only make
// the trip longer, so this is a floor and the card says "~". A leg with a zone line the map does not place has no
// estimate, and the route ranks by its zone count (the caller's fallback). A port with no stated landing starts from
// the middle of its zone's zone lines, and the estimate says the landing spot is unknown. Where casts land in
// different spots (the druid ring and the wizard spires) the nearest is taken. Measured on the owner's maps
// (2026-12-16), into Chardok: via The Dreadlands 20,618 units (8,491 from the druid ring to the Burning Wood line, then
// 12,127 across The Burning Wood), 8:49 at run 39/s; via Skyfire 8,727 units (2,570 + 6,157), 3:44. Pure.

import type { Landing, MapSpot, ZoneGraph } from './zoneTravel'
import type { ZoneShort } from './maps'

export interface RouteLeg {
  zone: ZoneShort
  /** straight-line map units walked in this zone */
  units: number
}

export interface RouteEstimate {
  /** the legs summed */
  units: number
  legs: RouteLeg[]
  /** no port landing here states its coordinates: the first leg starts from the middle of the zone's zone lines */
  landingGuessed: boolean
}

/** Where the map labels the seam from `from` into `to`, in `from`'s map coordinates; [] when it labels none. */
export function seamSpots(graph: ZoneGraph, from: ZoneShort, to: ZoneShort): MapSpot[] {
  return (graph.get(from) ?? []).filter((e) => e.zone === to).flatMap((e) => e.at ?? [])
}

const dist = (a: MapSpot, b: MapSpot): number => Math.hypot(a.x - b.x, a.y - b.y)

/** The shortest straight line between any of `a` and any of `b`; null when either is empty. */
function nearest(a: readonly MapSpot[], b: readonly MapSpot[]): number | null {
  let best: number | null = null
  for (const p of a) for (const q of b) best = Math.min(best ?? Infinity, dist(p, q))
  return best
}

/** The middle of a zone's labelled zone lines: the stand-in for a landing spot nobody states. */
function middleOf(graph: ZoneGraph, zone: ZoneShort): MapSpot[] {
  const spots = (graph.get(zone) ?? []).flatMap((e) => e.at ?? [])
  if (spots.length === 0) return []
  return [{ x: spots.reduce((s, p) => s + p.x, 0) / spots.length, y: spots.reduce((s, p) => s + p.y, 0) / spots.length }]
}

/** The estimate for one landing's route, or null when a zone line on the way is not on its map. */
export function landingEstimate(landing: Landing, graph: ZoneGraph): RouteEstimate | null {
  const zones = [landing.zone, ...landing.path.map((s) => s.zone)]
  const stated = [...landing.wizard, ...landing.druid, ...landing.items].flatMap((p) => (p.at === undefined ? [] : [p.at]))
  const landingGuessed = stated.length === 0
  let entry: MapSpot[] = landingGuessed ? middleOf(graph, landing.zone) : stated
  const legs: RouteLeg[] = []
  for (let i = 0; i < zones.length - 1; i++) {
    const zone = zones[i]
    if (i > 0) entry = seamSpots(graph, zone, zones[i - 1])
    const units = nearest(entry, seamSpots(graph, zone, zones[i + 1]))
    if (units === null) return null
    legs.push({ zone, units })
  }
  return { units: legs.reduce((s, l) => s + l.units, 0), legs, landingGuessed }
}

/** "3:45" for `units` at `ups` units a second. */
export function clockOf(units: number, ups: number): string {
  const s = Math.round(units / ups)
  return `${String(Math.floor(s / 60))}:${String(s % 60).padStart(2, '0')}`
}
