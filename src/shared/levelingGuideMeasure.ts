// shared/levelingGuideMeasure.ts — each climb's XP penalty MEASURED from XP per kill (owner,
// 2026-11-28: "the engine should read from the log anything it can that helps get accurate data").
// Pure. Needs the engine's per-kill columns (`killName`, `killExpPct`, `killExpFlag`, since
// 2026-11-28); a snapshot without them measures nothing.
//
// THE METHOD is MEASURED.md's, "XP per kill": exact value pairs, not medians. A solo kill with a
// stated percent is keyed by mob name, the player's level and the zone; every pairing of a reference
// kill with a kill of the same key in the climb gives a ratio reference / climb, the reference taken
// at its own multiplier, and the candidate factors 1.0, 1.1 ... 4.0 each count the ratios within
// 0.0015 of them. The true factor collects dozens to hundreds; the others single digits. A winner
// needs `MIN_MATCHES` and `MARGIN` times the runner-up, else nothing is claimed. Shown beside the
// detected value, never applied by itself.
//
// THE MOB'S LEVEL FROM /CON (owner, 2026-12-05, R3: "match by the mob's level from /con (+ player
// level + zone) instead of the mob's name"; a gnoll prisoner and a Lteth Mal Gnoll, both con 25, paid
// 1.724% each at his 25). A kill the engine joined to a con of that mob (`killConLevel`) is keyed by
// that level, the player's level and the zone, so two mobs of one level pair, and one name at two
// levels does not. A pair where both kills have a con level is counted on that key only; any other
// pair stays on the name key, so an archive folded before the column still pairs by name.
//
// THE REFERENCE (owner, 2026-12-05, R2: "also measure against the player's own earlier climbs whose
// penalty is known"): the time before the log's first reincarnation, at its own multiplier (its
// detected or overridden penalty), and every EARLIER climb at its known penalty: its measured factor
// when that clears the bar, else its override, else its detected count, each cut at a kill's level
// as an override is (`climbRankAt`). Climbs are measured oldest first, so a climb measured with the
// help of the ones before it becomes known for the ones after it.
//
// AN EXTRA x8/7 COMES AND GOES (2026-12-06, agent/MEASURED.md "Reincarnation penalty proven"): with no
// penalty, a mob at one player level in one Refined zone paid its usual percent, and on some days
// exactly 8/7 of it (Befallen 4 (Refined), Soldier of V`Zher at 25: 2.954%, and 3.376% on Nov 6), while
// the kills between those days paid the usual percent divided by the penalty. So a pair of one kill
// with the extra and one without reads the penalty times 8/7 or 7/8 (x0.96 for a +10% climb), off
// every step. The extra is measured from the data (`extraRatio`: the same key paying one fixed
// percent and also that times one ratio, across keys, with no penalty), and a kill whose key also
// paid its percent divided by the extra on the same side (the reference, or one climb) is taken back
// to that (`plainKills`), so its pairs land on the step. A kill with no such partner is left as it
// is: counting a step divided by the extra as the step would make 1.7 / (8/7) = 1.4875 the same ratio
// as 1.3 x 8/7 = 1.486 (b x b is about 1.3), so its pairs stay off the steps, as before.
// NOT A DATE: the extra came and went (Refined zones; a second player's Oct 21 evening, the owner's
// Nov 6 and 7, tonight), and the Refined kills of Nov 12 to Dec 5 paid the usual percent divided by
// the penalty exactly (the owner 52 at x1.300, a second player 121 at x1.100 and 86 at x1.300), so
// splitting the reference at a date would have read those climbs wrong.

import type { ProgressionSnap } from './progressionTypes'
import { lastAtOrBefore } from './levelingGuideLog'
import { xpBoosts } from './levelingGuideXp'
import { reincarnationMultiplier } from './reincarnationPenalty'

export const RATIO_TOLERANCE = 0.0015
export const MIN_MATCHES = 10
export const MARGIN = 3
/** Pairs taken per key from each side: a farmed mob must not turn the count quadratic. */
const PER_KEY = 200

export interface ClimbMeasure {
  /** the winning +10% step (1.0 ... 4.0), or null when no step clears the bar */
  factor: number | null
  /** pairs on the winning (or best) step */
  matches: number
  /** pairs on the next best step */
  runnerUp: number
  /** the strongest ratio OFF the steps, when it has more pairs than the best step: the kills also
   *  say something the rule does not (owner's log, 2026-11-28: x1.257 beside x1.10, and x1.486
   *  beside x1.30, the same extra 8/7 both times) */
  offStep: { ratio: number; pairs: number } | null
  /** keys (mob or mob level, player level, zone) both sides killed */
  keys: number
  /** of `matches`, the pairs keyed by the mob's level from a /con */
  byLevel: number
  /** earlier climbs in the reference beside the time before the first reincarnation */
  refClimbs: number
  /** the extra ratio some kills carried (`extraRatio`, 8/7 on the owner's log), taken out of the
   *  kills that show it (`plainKills`); null when the reference shows none */
  extra: number | null
}

/** Candidate steps 1.0 to 4.0 by 0.1: +0% to +300%, in thousandths. */
const STEPS: readonly number[] = Array.from({ length: 31 }, (_v, i) => 1000 + i * 100)

export interface Kill {
  /** mob name, player level, zone */
  key: string
  pct: number
  /** the mob's level from a /con, player level, zone; absent when no con was joined */
  lv?: string
}

/** A measurable kill with its time and the player's level. */
export interface TimedKill extends Kill {
  ts: number
  level: number
}

/** -1: no line joined; bit 1: no percent stated; bit 2: party experience. Only a solo stated kill measures. */
const soloStated = (flag: number, pct: number): boolean => flag >= 0 && (flag & 3) === 0 && pct > 0

/** Solo kills with a stated percent, the XP event divided out, keyed by mob (and by its con level
 *  when the engine joined one), level and zone. */
export function measurableKills(snap: ProgressionSnap, levelAt: (t: number) => number | null): TimedKill[] {
  const names = snap.killNames ?? []
  const nameOf = snap.killName ?? []
  const pcts = snap.killExpPct ?? []
  const flags = snap.killExpFlag ?? []
  const cons = snap.killConLevel ?? []
  const boost = xpBoosts(snap)
  const out: TimedKill[] = []
  snap.killTs.forEach((ts, i) => {
    const flag = flags[i] ?? -1
    const pct = pcts[i] ?? -1
    const level = soloStated(flag, pct) ? levelAt(ts) : null
    const name = names[nameOf[i] ?? -1]
    const zone = snap.zoneName[lastAtOrBefore(snap.zoneStart, ts)]
    if (level === null || name === undefined || zone === undefined) return
    const con = cons[i] ?? -1
    const at = `${String(level)}|${zone}`
    out.push({ ts, level, key: `${name}|${at}`, pct: pct / boost.factor(ts, flag), ...(con > 0 ? { lv: `${String(con)}|${at}` } : {}) })
  })
  return out
}

/**
 * A CAPPED kill says nothing about the penalty: the game caps XP per kill (measured on the owner's
 * log, 2026-11-28: level 11 in Befallen 4 paid exactly 9.36% for five different mobs), so the same
 * percent from two different mobs at one level is the cap, and those kills are left out. Per side,
 * since a penalty may move the cap too. Two kills with con levels are different mobs when the levels
 * differ (two names at one con level paying the same is XP following the level, not the cap); a kill
 * without one is its name, the same mob as a conned kill of that name.
 */
export function dropCapped<T extends Kill>(kills: readonly T[]): T[] {
  const groups = new Map<string, { levels: Set<string>; conned: Set<string>; names: Set<string> }>()
  const atOf = (k: Kill): { at: string; mob: string } => {
    const [mob = '', level = ''] = k.key.split('|')
    return { at: `${level}|${k.pct.toFixed(4)}`, mob }
  }
  for (const k of kills) {
    const { at, mob } = atOf(k)
    const g = groups.get(at) ?? { levels: new Set<string>(), conned: new Set<string>(), names: new Set<string>() }
    if (k.lv === undefined) g.names.add(mob)
    else {
      g.levels.add(k.lv.split('|')[0] ?? '')
      g.conned.add(mob)
    }
    groups.set(at, g)
  }
  const mobs = (at: string): number => {
    const g = groups.get(at)
    return g === undefined ? 0 : g.levels.size + [...g.names].filter((n) => !g.conned.has(n)).length
  }
  return kills.filter((k) => mobs(atOf(k).at) < 2)
}

interface Side {
  /** by name key: each percent, and whether it has a con level */
  names: Map<string, { pct: number; con: boolean }[]>
  /** by con-level key */
  levels: Map<string, number[]>
}

function push<V>(m: Map<string, V[]>, key: string, v: V): void {
  const list = m.get(key) ?? []
  if (list.length < PER_KEY) list.push(v)
  m.set(key, list)
}

function byKey(kills: readonly Kill[]): Side {
  const side: Side = { names: new Map(), levels: new Map() }
  for (const k of kills) {
    push(side.names, k.key, { pct: k.pct, con: k.lv !== undefined })
    if (k.lv !== undefined) push(side.levels, k.lv, k.pct)
  }
  return side
}

interface Counts {
  /** pairs per ratio in thousandths */
  at: Map<number, number>
  /** the same, for the pairs on con-level keys */
  atLevel: Map<number, number>
  keys: number
}

/** Ratios to 0.001 (the reference already at its multiplier), and how many pairs fall on each. */
function ratioCounts(ref: Side, climb: Side): Counts {
  const c: Counts = { at: new Map(), atLevel: new Map(), keys: 0 }
  const add = (m: Map<number, number>, p: number, q: number): void => {
    const k = Math.round((p / q) * 1000)
    m.set(k, (m.get(k) ?? 0) + 1)
  }
  for (const [key, qs] of climb.levels) {
    const ps = ref.levels.get(key)
    if (ps === undefined) continue
    c.keys++
    for (const p of ps) for (const q of qs) {
      add(c.at, p, q)
      add(c.atLevel, p, q)
    }
  }
  for (const [key, qs] of climb.names) {
    // a pair whose kills both have a con level was counted on the con-level key
    const pairs = (ref.names.get(key) ?? []).flatMap((p) => qs.filter((q) => !(p.con && q.con)).map((q) => [p.pct, q.pct] as const))
    for (const [p, q] of pairs) add(c.at, p, q)
    if (pairs.length > 0) c.keys++
  }
  return c
}

/** Fewest keys an extra ratio must show in (one farmed mob, or one name over two mob levels, is not
 *  the game). */
const EXTRA_KEYS = 5

/**
 * The extra ratio some kills carry beside their key's usual percent, with no penalty between them
 * (header): per key (mob or mob level, player level, zone) the most common percent, from 3 kills and
 * half of the key's; every other kill of the key gives its percent / that one, folded to 1 or more
 * (where the extra was the more common, the plain kills read 7/8). A ratio wins on the number of keys
 * that show it: `EXTRA_KEYS` and `MARGIN` times the next ratio's, with `MIN_MATCHES` kills (the two mob
 * levels one name covers give a ratio of their own in one key or two). Kills before the cap filter:
 * a capped kill is one fixed percent and shows no ratio. Null for none.
 */
export function extraRatio(kills: readonly Kill[]): number | null {
  const ranked = [...keyRatios(kills)].sort((x, y) => y[1].keys.size - x[1].keys.size)
  const best = ranked[0]
  if (best === undefined || best[1].n < MIN_MATCHES || best[1].keys.size < EXTRA_KEYS) return null
  const rest = ranked.find(([k]) => Math.abs(k - best[0]) > 3)
  return best[1].keys.size >= MARGIN * Math.max(1, rest?.[1].keys.size ?? 0) ? best[1].sum / best[1].n : null
}

interface RatioTally {
  n: number
  keys: Set<string>
  sum: number
}

/** Per ratio in thousandths (1 or more), the kills, keys and ratios within one bucket of it. */
function keyRatios(kills: readonly Kill[]): Map<number, RatioTally> {
  const perKey = new Map<string, number[]>()
  for (const k of kills) perKey.set(k.lv ?? k.key, [...(perKey.get(k.lv ?? k.key) ?? []), k.pct])
  const buckets = new Map<number, { key: string; r: number }[]>()
  for (const [key, pcts] of perKey) {
    const usual = usualPercent(pcts)
    if (usual === null) continue
    for (const p of pcts) {
      const r = Math.max(p / usual, usual / p)
      if (r - 1 > RATIO_TOLERANCE) buckets.set(Math.round(r * 1000), [...(buckets.get(Math.round(r * 1000)) ?? []), { key, r }])
    }
  }
  const out = new Map<number, RatioTally>()
  for (const k of buckets.keys()) {
    const near = [-1, 0, 1].flatMap((d) => buckets.get(k + d) ?? [])
    out.set(k, { n: near.length, keys: new Set(near.map((x) => x.key)), sum: near.reduce((a, x) => a + x.r, 0) })
  }
  return out
}

/** A key's most common percent, from 3 kills and half of the key's; null otherwise. */
function usualPercent(pcts: readonly number[]): number | null {
  const counts = new Map<string, number>()
  for (const p of pcts) counts.set(p.toFixed(3), (counts.get(p.toFixed(3)) ?? 0) + 1)
  const [usual, n] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? ['0', 0]
  return n < 3 || n * 2 < pcts.length ? null : Number(usual)
}

/** Each kill whose key also paid its percent divided by `extra` among `kills`, taken back to that. */
export function plainKills<T extends Kill>(kills: readonly T[], extra: number | null): T[] {
  if (extra === null) return [...kills]
  const values = new Map<string, Set<number>>()
  for (const k of kills) values.set(k.key, (values.get(k.key) ?? new Set<number>()).add(k.pct))
  const carried = (k: T): boolean => [...(values.get(k.key) ?? [])].some((v) => Math.abs(k.pct / v - extra) <= RATIO_TOLERANCE)
  return kills.map((k) => (carried(k) ? { ...k, pct: k.pct / extra } : k))
}

/**
 * MEASURED.md's count: the pairs within 0.0015 (one 0.001 bucket either side) of each +10% step.
 * A step wins with `MIN_MATCHES` pairs and `MARGIN` times the next step's. The strongest ratio off
 * every step is reported beside it when it out-counts the best step, and never becomes a factor.
 */
function countSteps({ at, atLevel, keys }: Counts, refClimbs: number, extra: number | null = null): ClimbMeasure {
  const win = (m: Map<number, number>, k: number): number => (m.get(k - 1) ?? 0) + (m.get(k) ?? 0) + (m.get(k + 1) ?? 0)
  const steps = STEPS.map((k) => [k, win(at, k)] as const).sort((x, y) => y[1] - x[1])
  const [best, next] = [steps[0] ?? [1000, 0], steps[1] ?? [1000, 0]]
  const clear = best[1] >= MIN_MATCHES && best[1] >= MARGIN * Math.max(1, next[1])
  let off: { ratio: number; pairs: number } | null = null
  for (const k of at.keys()) {
    if (STEPS.some((st) => Math.abs(k - st) <= 3)) continue
    if (win(at, k) > best[1] && (off === null || win(at, k) > off.pairs)) off = { ratio: k / 1000, pairs: win(at, k) }
  }
  return { factor: clear ? best[0] / 1000 : null, matches: best[1], runnerUp: next[1], offStep: off, keys, byLevel: win(atLevel, best[0]), refClimbs, extra }
}

const scaled = <T extends Kill>(kills: readonly T[], multiplier: number): T[] => kills.map((k) => ({ ...k, pct: k.pct * multiplier }))

/** The reference (taken at `refMultiplier`) against a climb, capped kills left out of each; the
 *  extra ratio read from the reference (`extraRatio`). */
export function measureFactor(reference: readonly Kill[], climb: readonly Kill[], refMultiplier = 1): ClimbMeasure {
  const extra = extraRatio(reference)
  const ref = scaled(plainKills(dropCapped(reference), extra), refMultiplier)
  return countSteps(ratioCounts(byKey(ref), byKey(plainKills(dropCapped(climb), extra))), 0, extra)
}

/** A climb's penalty count at a kill's level, its override or measured count given (`climbRankAt`). */
export type ClimbRankAt = (climb: number, level: number, override?: number) => number

export interface MeasureReference {
  /** the time before the first reincarnation's multiplier (its detected or overridden penalty) */
  refMultiplier?: number
  /** with it, every earlier climb joins the reference at its known penalty (R2, above) */
  rankAt?: ClimbRankAt
}

/**
 * Each climb's multiplier. `starts` are the reincarnations, oldest first; a climb runs to the next
 * one. The reference is the time before the first, taken at `refMultiplier`; with `rankAt`, every
 * earlier climb joins it at its known penalty. Without `rankAt`, only the time before.
 */
export function measureClimbs(
  snap: ProgressionSnap,
  starts: readonly number[],
  levelAt: (t: number) => number | null,
  { refMultiplier = 1, rankAt }: MeasureReference = {}
): Map<number, ClimbMeasure> {
  const out = new Map<number, ClimbMeasure>()
  const first = starts[0]
  if (first === undefined || snap.killName === undefined) return out
  const kills = measurableKills(snap, levelAt)
  const before = kills.filter((k) => k.ts < first)
  // the extra x8/7 (header), from the kills with no penalty between them
  const extra = extraRatio(before)
  const reference: Kill[] = scaled(plainKills(dropCapped(before), extra), refMultiplier)
  starts.forEach((t0, i) => {
    const t1 = starts[i + 1] ?? Infinity
    const climb = plainKills(dropCapped(kills.filter((k) => k.ts > t0 && k.ts < t1)), extra)
    const m = countSteps(ratioCounts(byKey(reference), byKey(climb)), rankAt === undefined ? 0 : i, extra)
    out.set(t0, m)
    if (rankAt === undefined) return
    // known from here on: measured when it clears the bar, else the climb's override or detected count
    const measured = m.factor === null ? undefined : Math.round((m.factor - 1) * 10)
    for (const k of climb) reference.push({ ...k, pct: k.pct * reincarnationMultiplier(rankAt(i, k.level, measured)) })
  })
  return out
}
