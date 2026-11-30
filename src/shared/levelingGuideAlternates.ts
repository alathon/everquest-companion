// shared/levelingGuideAlternates.ts — the fastest route's runners-up (owner, 2026-11-29: "if I don't
// want to go to new seb it shows me the 2nd and 3rd runner up"; requirements/leveling-zones.md). The
// heatmap's 2nd and 3rd best are levelingGuide.ts `topByColumn`; this is the same for a route band.

import { PODIUM, ROUTE_MIN_HOURS, ROUTE_MIN_LEVELS, type GuidePick, type GuideSide, type LevelRow, type RouteBand } from './levelingGuide'

export interface RouteAlternate {
  zone: string
  rate: number
  hours: number
}

/**
 * The next fastest zones over a band's levels (dings from+1..to), the band's own zone left out,
 * fastest first, at most PODIUM - 1. Each zone's levels and hours are summed over the band and must
 * pass the route's own minimums (10+ minutes, 0.5+ levels) there. Follows the Solo / Group pick.
 * Ties keep the rows' order. An alternate can be faster over the whole band than the band's zone,
 * which won level by level and may have absorbed a folded blip.
 */
export function bandAlternates(rows: readonly LevelRow[], pick: GuidePick, band: Pick<RouteBand, 'from' | 'to' | 'zone'>): RouteAlternate[] {
  const per = new Map<string, GuideSide>()
  for (const [zone, ding, mode, lv, h] of rows) {
    if (ding <= band.from || ding > band.to || zone === band.zone || (pick !== 'A' && mode !== pick)) continue
    const e = per.get(zone) ?? { amount: 0, hours: 0 }
    e.amount += lv
    e.hours += h
    per.set(zone, e)
  }
  return [...per]
    .filter(([, s]) => s.hours >= ROUTE_MIN_HOURS && s.amount >= ROUTE_MIN_LEVELS)
    .map(([zone, s]) => ({ zone, rate: s.amount / s.hours, hours: s.hours }))
    .sort((a, b) => b.rate - a.rate)
    .slice(0, PODIUM - 1)
}
