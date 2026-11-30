// shared/levelingGuideEither.ts — solo and group kept apart on the Leveling guide's fastest route
// (owner, 2026-11-29: "solo and group need to be split that's not fair because if i suck, and i'm in
// a group with 4 bards doing DDD at 3k dps... and i'm doing 300dps that's not valid"). Under Either
// each level, and each band, takes its better side; nothing pools solo with group. Types only from
// levelingGuide.ts, which re-exports the route minimums.

import type { GuideMode, GuidePick, GuideSide, LevelRow, RouteBand } from './levelingGuide'

/** A level's winner needs 10+ minutes and 0.5+ levels there. */
export const ROUTE_MIN_HOURS = 10 / 60
export const ROUTE_MIN_LEVELS = 0.5
/** Per ding, per zone: one side's (or Either's better side's) levels and hours. */
export type PerLevel = Map<number, Map<string, GuideSide>>

const side = (): GuideSide => ({ amount: 0, hours: 0 })

/** Per ding, per zone, one side's levels and hours (`mode` 'S' or 'G'). */
function perLevelOf(rows: readonly LevelRow[], mode: GuideMode): PerLevel {
  const out: PerLevel = new Map()
  for (const [zone, ding, m, lv, h] of rows) {
    if (m !== mode) continue
    let z = out.get(ding)
    if (!z) out.set(ding, (z = new Map<string, GuideSide>()))
    const e = z.get(zone) ?? side()
    e.amount += lv
    e.hours += h
    z.set(zone, e)
  }
  return out
}

const routeOk = (s: GuideSide | undefined): s is GuideSide => s !== undefined && s.hours >= ROUTE_MIN_HOURS && s.amount >= ROUTE_MIN_LEVELS
const sideRate = (s: GuideSide | undefined): number => (s !== undefined && s.hours > 0 ? s.amount / s.hours : -1)

/** One side's sum, or under Either the better side that passes the route's minimums (never pooled). */
export function betterOf(s: GuideSide | undefined, g: GuideSide | undefined): { side: GuideMode; s: GuideSide } | null {
  const ok = [routeOk(s) ? { side: 'S' as const, s } : null, routeOk(g) ? { side: 'G' as const, s: g } : null].filter((x) => x !== null)
  const pool = ok.length > 0 ? ok : [s ? { side: 'S' as const, s } : null, g ? { side: 'G' as const, s: g } : null].filter((x) => x !== null)
  return pool.reduce<{ side: GuideMode; s: GuideSide } | null>((a, x) => (a === null || sideRate(x.s) > sideRate(a.s) ? x : a), null)
}

/**
 * Per ding, per zone: the pick's side; Either takes the better side at that level (solo and group are
 * never pooled, owner 2026-11-29).
 */
export function perLevel(rows: readonly LevelRow[], pick: GuidePick): PerLevel {
  if (pick !== 'A') return perLevelOf(rows, pick)
  const solo = perLevelOf(rows, 'S')
  const group = perLevelOf(rows, 'G')
  const out: PerLevel = new Map()
  for (const ding of new Set([...solo.keys(), ...group.keys()])) {
    const s = solo.get(ding)
    const g = group.get(ding)
    const z = new Map<string, GuideSide>()
    for (const zone of new Set([...(s?.keys() ?? []), ...(g?.keys() ?? [])])) {
      const b = betterOf(s?.get(zone), g?.get(zone))
      if (b) z.set(zone, b.s)
    }
    out.set(ding, z)
  }
  return out
}

/** A band's rate: the pick's side summed over its levels; Either the better side over the band. */
export function bandRate(rows: readonly LevelRow[], pick: GuidePick, sp: { s: number; e: number; zone: string }): Omit<RouteBand, 'from' | 'to' | 'zone'> {
  const sum = (mode: GuideMode): GuideSide => {
    const t = side()
    for (const [zone, ding, m, lv, h] of rows) {
      if (zone !== sp.zone || m !== mode || ding < sp.s || ding > sp.e) continue
      t.amount += lv
      t.hours += h
    }
    return t
  }
  const pickSide = (mode: GuideMode, t: GuideSide): Omit<RouteBand, 'from' | 'to' | 'zone'> => ({ rate: t.hours > 0 ? t.amount / t.hours : null, hours: t.hours, side: mode })
  if (pick !== 'A') return pickSide(pick, sum(pick))
  const b = betterOf(sum('S'), sum('G'))
  return b === null ? { rate: null, hours: 0, side: 'S' } : pickSide(b.side, b.s)
}

/** A heatmap cell's side under Either: the faster of the sides that rank (a tie is solo); with
 *  neither, the one with more time. */
export function eitherSide(c: { soloRate: number | null; groupRate: number | null; soloHours: number; groupHours: number }): GuideMode {
  if (c.groupRate !== null && (c.soloRate === null || c.groupRate > c.soloRate)) return 'G'
  if (c.soloRate !== null) return 'S'
  return c.groupHours > c.soloHours ? 'G' : 'S'
}
