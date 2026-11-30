// shared/levelingGuideAlternates.ts — the fastest route's runners-up (owner, 2026-11-29: "if I don't
// want to go to new seb it shows me the 2nd and 3rd runner up"; requirements/leveling-zones.md). The
// heatmap's 2nd and 3rd best are levelingGuide.ts `topByColumn`; this is the same for a route band.

import { PODIUM, ROUTE_MIN_HOURS, ROUTE_MIN_LEVELS, type GuideMode, type GuidePick, type GuideSide, type LevelRow, type RouteBand } from './levelingGuide'
import { betterOf } from './levelingGuideEither'

export interface RouteAlternate {
  zone: string
  rate: number
  hours: number
  side: GuideMode
}

/**
 * The next fastest zones over a band's levels (dings from+1..to), the band's own zone left out,
 * fastest first, at most PODIUM - 1. Each zone's levels and hours are summed over the band per side
 * and must pass the route's own minimums (10+ minutes, 0.5+ levels) there. Follows the Solo / Group
 * pick; Either takes each zone's better side, never solo and group pooled (owner, 2026-11-29).
 * Ties keep the rows' order. An alternate can be faster over the whole band than the band's zone,
 * which won level by level and may have absorbed a folded blip.
 */
export function bandAlternates(rows: readonly LevelRow[], pick: GuidePick, band: Pick<RouteBand, 'from' | 'to' | 'zone'>): RouteAlternate[] {
  const per = new Map<string, Record<GuideMode, GuideSide>>()
  for (const [zone, ding, mode, lv, h] of rows) {
    if (ding <= band.from || ding > band.to || zone === band.zone || (pick !== 'A' && mode !== pick)) continue
    const e = per.get(zone) ?? { S: { amount: 0, hours: 0 }, G: { amount: 0, hours: 0 } }
    e[mode].amount += lv
    e[mode].hours += h
    per.set(zone, e)
  }
  const out: RouteAlternate[] = []
  for (const [zone, e] of per) {
    const b = pick === 'A' ? betterOf(e.S, e.G) : { side: pick, s: e[pick] }
    if (b === null || b.s.hours < ROUTE_MIN_HOURS || b.s.amount < ROUTE_MIN_LEVELS) continue
    out.push({ zone, rate: b.s.amount / b.s.hours, hours: b.s.hours, side: b.side })
  }
  return out.sort((a, b) => b.rate - a.rate).slice(0, PODIUM - 1)
}
