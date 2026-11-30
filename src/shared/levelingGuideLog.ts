// shared/levelingGuideLog.ts — the Leveling guide's rows from the player's own log (owner,
// 2026-11-28, Part B1; requirements/leveling-zones.md). Pure. Out come the SAME row shapes as the
// developer's route (levelingGuide.ts LevelRow / GoldRow / MoteRow), so buildGuide and routeBands
// run unchanged over either source.
//
// THE METHOD is the one behind the developer's route (agent/MEASURED.md, "XP per kill"):
//   * Active time: a gap of 10 minutes or less between two activity samples (XP lines and credited
//     kills), in one zone interval, with no logged-out stretch inside it, is added to that zone.
//     The developer's run also counted damage lines; the snapshot keeps none.
//   * Solo or group per XP sample: `expFlag` bit 2 (party experience) is Group. A gap takes the
//     mode of the latest XP sample at its end.
//   * A ding's one level is split across zone and mode by the XP percent earned there since the
//     previous ding; by kill count when some zone paid XP with no percent stated.
//   * Only a ding one above the previous (or a ding to 2 after a reincarnation) is a measured level;
//     a stretch over 6 hours is dropped as implausible.
//
// Solo or group for gold and motes: the mode at the moment (a gap's end, a coin line, a loot), the
// latest XP sample's, as above.
//
// LEVELS ARE THE DING (Part A's design law). Gold and motes are filed at the level the player WAS
// at: the previous ding's level while the next ding is one higher. A stretch that ends in a LOWER
// ding (a loadout swap or a reincarnation) is split at the reincarnation, or, from the cap, at the
// latest of the first stated percent, the last login and one level of stated percent back from the
// lower ding (`splitAt`: a swap prints nothing, and the cap can state a percent); any other such
// stretch is at no known level and left out. Never zoneHistory's stated-level series (the Befallen-at-44 report).
//
// BASE RATE: a climb's levels times (1 + 0.1 x reincarnations before it), capped at x4, with each
// XP sample inside an XP event divided by the event's boost. The penalty is assumed to apply to
// every climb after a reincarnation; a loadout of never-reincarnated race and classes levels at
// base (FAQ) and needs the per-climb override of Part B2.

import type { ProgressionSnap } from './progressionTypes'
import type { AASpendEvent, LevelEvent, LootEvent } from './types'
import type { GoldRow, GuideData, GuideMode, LevelRate, LevelRow, MoteRow } from './levelingGuide'
import { pricesFromSale } from './gaps'
import { coinBySecond, instantSales } from './levelingGuideCoin'
import { reincarnations } from './reincarnationClimbs'
import { xpBoosts, type XpBoosts } from './levelingGuideXp'
import { maxCharacterLevel } from './planner/statCaps'
import { floorOf } from './progressionFloors'

/** A gap longer than this between two activity samples is not active time. */
export const ACTIVE_GAP_MS = 10 * 60_000
/** A level that took longer than this is dropped (a log hole, not a level). */
export const MAX_LEVEL_MS = 6 * 3_600_000
/** +10% XP needed per reincarnation, counted for the whole character (MEASURED.md), capped at x4. */
export const REINCARNATION_STEP = 0.1
export const REINCARNATION_MAX = 4

// XP events: which lines are divided, and by how much, is levelingGuideXp.ts.
export { XP_EVENTS, xpEventFactor } from './levelingGuideXp'
export { instantSales } from './levelingGuideCoin'

export interface GuideLogInput {
  snap: ProgressionSnap
  /** LevelingSnap.levels: the ding lines, uncapped */
  dings: readonly LevelEvent[]
  /** LevelingSnap.aaSpends: the reincarnation lines are among them */
  spends: readonly AASpendEvent[]
  loot: readonly LootEvent[]
  rate: LevelRate
  /** rate 'next': base rates are divided by the next climb's multiplier (`nextClimbMultiplier`) */
  nextClimb?: number
  /** per climb (`climbKey`), the reincarnations its penalty counts, where the player edited it */
  climbRanks?: Readonly<Record<string, number>>
  /** Only dings whose whole stretch lies inside this span are measured: a log read in pieces
   *  (scripts/community/dev-route.mts) must not count a ding at a piece's edge twice. */
  window?: { from: number; to: number }
}

/** A climb's key: the reincarnation that started it, or `pre` for the time before the first. */
export const PRE_CLIMB = 'pre'
export function climbKey(reincTs: number | null): string {
  return reincTs === null ? PRE_CLIMB : String(reincTs)
}

/** The climb a moment belongs to: the latest reincarnation before it. */
export function climbAt(reinc: readonly number[], t: number): string {
  const i = lastAtOrBefore(reinc, t - 1)
  return climbKey(i < 0 ? null : (reinc[i] ?? null))
}

export interface GuideLog {
  data: GuideData
  /** the first instant the snapshot's XP column holds; null with no XP at all */
  since: number | null
  /** dings measured into level rows */
  levelsMeasured: number
  /** dings where no experience line stated a percent: not enough data, no zone credited */
  levelsUnstated: number
  /** `(with a bonus)` lines outside every known XP event: left as recorded, flagged in the UI */
  unknownBonus: { lines: number; first: number | null }
  activeHours: number
}

const HOUR = 3_600_000


/**
 * How many reincarnations the character had made at an instant. The record may start after some:
 * a reincarnation's lines state the rank reached (Warrior 3 is at least the third), so the count is
 * the latest one's rank (or its place in the record, when larger), and before the first one in the
 * record it is that one's rank minus one.
 */
export function reincarnationsBefore(found: readonly { ts: number; rank: number | null }[]): (t: number) => number {
  const counts: number[] = []
  for (const r of found) counts.push(Math.max(r.rank ?? 1, (counts.at(-1) ?? 0) + 1))
  const ts = found.map((r) => r.ts)
  return (t) => {
    // strictly before: a ding in the reincarnation's own second is the old climb's
    const i = lastAtOrBefore(ts, t - 1)
    return i >= 0 ? (counts[i] ?? 0) : Math.max(0, (counts[0] ?? 1) - 1)
  }
}

export function reincarnationMultiplier(done: number): number {
  return Math.min(REINCARNATION_MAX, 1 + REINCARNATION_STEP * done)
}

/** Index of the last value <= t in an ascending array, or -1. */
export function lastAtOrBefore(xs: readonly number[], t: number): number {
  let lo = 0
  let hi = xs.length - 1
  let ans = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (xs[mid] <= t) {
      ans = mid
      lo = mid + 1
    } else hi = mid - 1
  }
  return ans
}

// ---- where, how and when ----------------------------------------------------------------------

/** Lookups over the snapshot: zone interval, solo or group, logged out. */
interface Where {
  zoneIdx: (t: number) => number
  zone: (t: number) => string | null
  mode: (t: number) => GuideMode
  offlineBetween: (a: number, b: number) => boolean
}

function whereOf(snap: ProgressionSnap): Where {
  const zoneIdx = (t: number): number => {
    const i = lastAtOrBefore(snap.zoneStart, t)
    if (i < 0) return -1
    const end = snap.zoneEnd[i] || Infinity
    return t < end ? i : -1
  }
  const mode = (t: number): GuideMode => {
    const i = Math.max(0, lastAtOrBefore(snap.expTs, t))
    return ((snap.expFlag[i] ?? 0) & 2) !== 0 ? 'G' : 'S'
  }
  const offlineBetween = (a: number, b: number): boolean => {
    const i = lastAtOrBefore(snap.offlineStart, b)
    return i >= 0 && snap.offlineEnd[i] > a
  }
  return {
    zoneIdx,
    zone: (t) => {
      const i = zoneIdx(t)
      return i < 0 ? null : (snap.zoneName[i] ?? null)
    },
    mode,
    offlineBetween
  }
}

/** One counted gap of active time, ending at `ts`. */
interface Gap {
  ts: number
  ms: number
  zone: string
  mode: GuideMode
}

/** An XP line was earned where the player stood when a kill they saw (theirs, a bound pet's, or a
 *  `slain by` line of somebody else's) landed in the same zone stay within this of it. */
export const OWN_XP_WINDOW_MS = 30_000

/**
 * Which XP lines the player earned where they stood. PARTY XP ARRIVES ACROSS ZONES (owner's log,
 * 2026-11-21: 71 no-percent party lines in two minutes while the player banked in the New Sebilis
 * hub and killed nothing, the group fighting elsewhere), so the zone the player is in says nothing
 * about where a line was earned. Only kills in the player's own zone place XP there: a line with
 * a kill in the same zone stay within `OWN_XP_WINDOW_MS` counts for that zone. The player's credited
 * kills, and the witnessed `slain by` lines too: in a group the killing blow is often a group-mate's
 * (owner's ding 46 to 47: a fifth of Hate's stated percent came with no blow of the player's), and
 * a group fighting in another zone prints no slain line here. The rest was earned elsewhere: it is
 * in the ding's stated total but credited to no zone, and adds no active time.
 */
export function ownXp(snap: ProgressionSnap): boolean[] {
  const w = whereOf(snap)
  const nearIn = (col: readonly number[], ts: number, zi: number): boolean => {
    const k = lastAtOrBefore(col, ts)
    return [k, k + 1].some((j) => j >= 0 && j < col.length && Math.abs((col[j] ?? 0) - ts) <= OWN_XP_WINDOW_MS && w.zoneIdx(col[j] ?? 0) === zi)
  }
  return snap.expTs.map((ts) => {
    const zi = w.zoneIdx(ts)
    return zi >= 0 && (nearIn(snap.killTs, ts, zi) || nearIn(snap.witnessTs, ts, zi))
  })
}

/** The player's own activity in time order: credited kills, and the XP lines that are their own. */
function activityTimes(snap: ProgressionSnap, own: readonly boolean[]): number[] {
  const out: number[] = []
  let i = 0
  let j = 0
  while (i < snap.expTs.length || j < snap.killTs.length) {
    const a = snap.expTs[i] ?? Infinity
    const b = snap.killTs[j] ?? Infinity
    if (a <= b) {
      if (own[i]) out.push(a)
      i++
    } else {
      out.push(b)
      j++
    }
  }
  return out
}

/** Every gap of active time, in time order: both ends the player's own activity in one zone stay. */
export function activeGaps(snap: ProgressionSnap, own: readonly boolean[] = ownXp(snap)): Gap[] {
  const w = whereOf(snap)
  const ts = activityTimes(snap, own)
  const out: Gap[] = []
  for (let k = 1; k < ts.length; k++) {
    const a = ts[k - 1]
    const b = ts[k]
    const ms = b - a
    if (ms <= 0 || ms > ACTIVE_GAP_MS || w.offlineBetween(a, b)) continue
    const zi = w.zoneIdx(b)
    if (zi < 0 || zi !== w.zoneIdx(a)) continue
    out.push({ ts: b, ms, zone: snap.zoneName[zi] ?? '', mode: w.mode(b) })
  }
  return out
}

// ---- the level a player was at ----------------------------------------------------------------

export interface LevelSpan {
  t0: number
  t1: number
  level: number
}

/**
 * The split of a stretch ending in a lower ding: a reincarnation in it, else, from the cap, the
 * latest of the three moments below; null when nothing says when the level changed. The cap is the
 * one on the day of the stretch's starting ding (50, 55 from Rulers of Kunark: `maxCharacterLevel`).
 *
 * A LOADOUT SWAP PRINTS NOTHING (owner's log, 2026-11-25: dings 10 then 2 in New Sebilis, no line
 * between), and THE CAP CAN STATE A PERCENT: on 2026-11-22 the owner dinged 50, farmed The Plane of
 * Hate 4 (Refined) for four hours on `(0.943%)` party lines, logged out, and dinged 29 on another
 * loadout the next evening. Splitting at the first stated percent, a minute after the 50 ding, filed
 * the night's motes at level 28 (owner, 2026-11-29: "i've been in hate at level 50?"). Each moment
 * below is no later than the swap, but the last login, which is late only by time on the lower
 * loadout before its ding:
 *   1. the first stated percent (a cap that printed none ends no earlier);
 *   2. the last login before the lower ding (a swap made at character select);
 *   3. one level back: summed backwards from the lower ding, the line where the stated percents pass
 *      100 is the cap's (the lower loadout earned at most one level before dinging).
 */
function splitAt(o: { t0: number; t1: number; from: number; reinc: readonly number[]; snap: ProgressionSnap }): number | null {
  const r = [...o.reinc].reverse().find((t) => t > o.t0 && t < o.t1)
  if (r !== undefined) return r
  if (o.from < maxCharacterLevel(new Date(o.t0))) return null
  const { expTs, expFlag, expPct, offlineEnd } = o.snap
  const stated = (i: number): number => ((expFlag[i] & 1) === 0 && expPct[i] >= 0 ? expPct[i] : -1)
  const lo = lastAtOrBefore(expTs, o.t0) + 1
  const hi = lastAtOrBefore(expTs, o.t1 - 1)
  const at: number[] = []
  for (let i = lo; i <= hi; i++) {
    if (stated(i) >= 0) {
      at.push(expTs[i])
      break
    }
  }
  const k = lastAtOrBefore(offlineEnd, o.t1 - 1)
  if (k >= 0 && offlineEnd[k] > o.t0) at.push(offlineEnd[k])
  let sum = 0
  for (let i = hi; i >= lo; i--) {
    sum += Math.max(0, stated(i))
    if (sum > 100) {
      at.push(expTs[i] + 1)
      break
    }
  }
  return at.length === 0 ? null : Math.max(...at)
}

/**
 * THE SILENT SWAP UP before a reincarnation: a reincarnation needs a level-50 loadout, so play after
 * a lower last ding (owner's log: 20 on Nov 7, then Hate 4 on Nov 8 and 11 before the Nov 12
 * reincarnation; 36 on Nov 23, then Permafrost Caverns - Group on Nov 24) was at the cap from the
 * swap on. A swap prints nothing (the trap at `splitAt`), so the swap is taken at the EARLIEST of:
 *   1. the first experience line with no stated percent (the cap's shape: a lower loadout states one);
 *   2. the first login after the ding (a swap made at character select);
 *   3. the line where the stated percents since the ding pass 100 (the lower loadout would have dinged).
 * None of them, and the stretch stays at the ding's level (it earned XP that fits it). Null at or
 * above the day's cap.
 */
function swapUpAt(o: { t0: number; t1: number; level: number; snap: ProgressionSnap }): number | null {
  if (o.level >= maxCharacterLevel(new Date(o.t0))) return null
  const { expTs, expFlag, expPct, offlineEnd } = o.snap
  const at: number[] = []
  let sum = 0
  for (let i = lastAtOrBefore(expTs, o.t0) + 1; i < expTs.length && expTs[i] < o.t1; i++) {
    const stated = (expFlag[i] & 1) === 0 && expPct[i] >= 0
    sum += stated ? expPct[i] : 0
    if (!stated || sum > 100) {
      at.push(expTs[i])
      break
    }
  }
  const k = lastAtOrBefore(offlineEnd, o.t0) + 1
  if (k < offlineEnd.length && offlineEnd[k] < o.t1) at.push(offlineEnd[k])
  return at.length === 0 ? null : Math.min(...at)
}

/** The stretch from a ding at `level` to the reincarnation at `t1`: at the cap from a swap up on. */
function toReincarnation(t0: number, t1: number, level: number, snap: ProgressionSnap): LevelSpan[] {
  const s = swapUpAt({ t0, t1, level, snap })
  return s === null ? [{ t0, t1, level }] : [{ t0, t1: s, level }, { t0: s, t1, level: maxCharacterLevel(new Date(t0)) }]
}

/** The level the player was at, stretch by stretch; time at no known level is absent. */
export function levelSpans(dings: readonly LevelEvent[], reinc: readonly number[], snap: ProgressionSnap): LevelSpan[] {
  const d = [...dings].sort((a, b) => a.ts - b.ts)
  const first = d[0]
  if (first === undefined) return []
  const before = [...reinc].reverse().find((t) => t < first.ts) ?? -Infinity
  const out: LevelSpan[] = first.level >= 2 ? [{ t0: before, t1: first.ts, level: first.level - 1 }] : []
  for (let i = 0; i + 1 < d.length; i++) {
    const p = d[i]
    const n = d[i + 1]
    if (n.level === p.level + 1) {
      out.push({ t0: p.ts, t1: n.ts, level: p.level })
      continue
    }
    if (n.level > p.level) continue
    const s = splitAt({ t0: p.ts, t1: n.ts, from: p.level, reinc, snap })
    if (s === null) continue
    const head = reinc.includes(s) ? toReincarnation(p.ts, s, p.level, snap) : [{ t0: p.ts, t1: s, level: p.level }]
    out.push(...head, { t0: s, t1: n.ts, level: Math.max(1, n.level - 1) })
  }
  const last = d[d.length - 1]
  const after = reinc.find((t) => t > last.ts)
  if (after === undefined) out.push({ t0: last.ts, t1: Infinity, level: last.level })
  else out.push(...toReincarnation(last.ts, after, last.level, snap), { t0: after, t1: Infinity, level: 1 })
  return out
}

/** The level at an instant, over spans in time order. */
export function levelLookup(spans: readonly LevelSpan[]): (t: number) => number | null {
  const starts = spans.map((s) => s.t0)
  return (t) => {
    const s = spans[lastAtOrBefore(starts, t)]
    return s !== undefined && t < s.t1 ? s.level : null
  }
}

// ---- levels ----------------------------------------------------------------------------------

/** What one zone and mode gathered between two dings. */
interface Share {
  pct: number
  /** the percent with event boosts divided out */
  pctBase: number
  n: number
  ms: number
}

type Key = string
const keyOf = (zone: string, mode: GuideMode): Key => `${mode}|${zone}`
const unkey = (k: Key): [string, GuideMode] => [k.slice(2), k[0] as GuideMode]

function shareOf(m: Map<Key, Share>, k: Key): Share {
  let s = m.get(k)
  if (!s) m.set(k, (s = { pct: 0, pctBase: 0, n: 0, ms: 0 }))
  return s
}

/** The measured stretches: [start, ding] for each ding one above the previous, or a ding to 2. */
function measuredDings(dings: readonly LevelEvent[], reinc: readonly number[]): { t0: number; ding: LevelEvent }[] {
  const d = [...dings].sort((a, b) => a.ts - b.ts)
  const out: { t0: number; ding: LevelEvent }[] = []
  for (let i = 0; i < d.length; i++) {
    const prev = d[i - 1]
    const r = [...reinc].reverse().find((t) => t < d[i].ts && (prev === undefined || t > prev.ts))
    if (r !== undefined) {
      if (d[i].level === 2) out.push({ t0: r, ding: d[i] })
    } else if (prev && d[i].level === prev.level + 1) out.push({ t0: prev.ts, ding: d[i] })
    else if (!prev && d[i].level === 2) out.push({ t0: -Infinity, ding: d[i] })
  }
  return out
}

interface Timed {
  gaps: readonly Gap[]
  /** the gaps' end times, for the binary search */
  gapTs: readonly number[]
  /** the XP event boost to divide out of each line */
  boost: XpBoosts
  /** per XP line, earned where the player stood (`ownXp`) */
  own: readonly boolean[]
}

function gatherShares(o: { snap: ProgressionSnap; w: Where; timed: Timed; t0: number; t1: number }): Map<Key, Share> {
  const { snap, w, t0, t1 } = o
  const { gaps, gapTs } = o.timed
  const m = new Map<Key, Share>()
  for (let i = lastAtOrBefore(snap.expTs, t0) + 1; i < snap.expTs.length && snap.expTs[i] <= t1; i++) {
    const ts = snap.expTs[i]
    const zone = w.zone(ts)
    if (zone === null) continue
    // Earned elsewhere: part of the level, credited to no zone (`ELSEWHERE`, skipped by levelRows).
    const s = shareOf(m, o.timed.own[i] ? keyOf(zone, (snap.expFlag[i] & 2) !== 0 ? 'G' : 'S') : ELSEWHERE)
    s.n++
    const pct = snap.expPct[i] >= 0 ? snap.expPct[i] : 0
    s.pct += pct
    s.pctBase += pct / o.timed.boost.factor(ts, snap.expFlag[i])
  }
  for (let i = lastAtOrBefore(gapTs, t0) + 1; i < gaps.length && gaps[i].ts <= t1; i++) {
    shareOf(m, keyOf(gaps[i].zone, gaps[i].mode)).ms += gaps[i].ms
  }
  return m
}

type Part = [Key, number, number, number]

/**
 * One ding's level split over zone and mode: [key, levels as recorded, levels at base event rate,
 * ms]; `null` when no line in the ding stated a percent (not enough data: no zone gets a guess).
 *
 * ONLY STATED PERCENTS SPLIT A LEVEL (owner ruling, 2026-11-28: "nah if it doesn't show, it's so
 * small it doesn't even matter basically :)"). A line that prints no percent counts as zero, the
 * Dungeon Crawl reward line included: share = the key's stated % / the ding's stated %. The old
 * line-count fallback gave the New Sebilis hub 0.30 of the owner's ding 46 to 47 for 45 no-percent
 * party lines (Hate 41.41% and Old Paineel 22.98% stated) and made it the 45-50 winner. Stated
 * percents earned elsewhere (`ELSEWHERE`) stay in the denominator and are dropped by levelRows.
 */
function splitLevel(m: Map<Key, Share>): Part[] | null {
  const all = [...m.values()]
  const stated = all.reduce((a, s) => a + s.pct, 0)
  if (stated <= 0) return null
  const ms = all.reduce((a, s) => a + s.ms, 0)
  if (ms === 0 || ms > MAX_LEVEL_MS) return []
  const out: Part[] = []
  for (const [k, s] of m) {
    if (s.pct <= 0) continue
    const share = s.pct / stated
    out.push([k, share, (share * s.pctBase) / s.pct, s.ms])
  }
  return out
}

/** The share of a level earned away from the player's own kills: in the split, never a row. */
const ELSEWHERE: Key = 'E|'


function levelRows(
  input: GuideLogInput,
  w: Where,
  timed: Timed,
  climbs: { reinc: readonly number[]; done: (t: number) => number }
): { rows: LevelRow[]; measured: number; unstated: number } {
  const { reinc } = climbs
  let unstated = 0
  const acc = new Map<string, [string, number, GuideMode, number, number]>()
  let measured = 0
  const win = input.window
  const inWindow = (t0: number, t1: number): boolean =>
    win === undefined || (t1 >= win.from && t1 <= win.to && (t0 >= win.from || t0 === -Infinity))
  for (const { t0, ding } of measuredDings(input.dings, reinc)) {
    if (!inWindow(t0, ding.ts)) continue
    const split = splitLevel(gatherShares({ snap: input.snap, w, timed, t0, t1: ding.ts }))
    if (split === null) unstated++
    // A level earned wholly elsewhere, or with no stated percent, ranks no zone (none is invented).
    const parts = (split ?? []).filter((p) => p[0] !== ELSEWHERE)
    if (parts.length === 0) continue
    measured++
    const rank = input.climbRanks?.[climbAt(reinc, ding.ts)] ?? climbs.done(ding.ts)
    const factor = reincarnationMultiplier(rank) / (input.rate === 'next' ? (input.nextClimb ?? 1) : 1)
    for (const [k, raw, evBase, ms] of parts) {
      const [zone, mode] = unkey(k)
      const lv = input.rate === 'raw' ? raw : evBase * factor
      const rk = `${k}|${String(ding.level)}`
      const row = acc.get(rk) ?? [zone, ding.level, mode, 0, 0]
      row[3] += lv
      row[4] += ms / HOUR
      acc.set(rk, row)
    }
  }
  return { rows: [...acc.values()], measured, unstated }
}

// ---- gold and motes --------------------------------------------------------------------------

/** Fragments and Motes of any tier; Major Potential is what the guide counts. */
const ANY_POTENTIAL = /(?:Fragment|Mote) of .*Potential/
const MAJOR_POTENTIAL = 'Major Potential'

/** Loot the player kept (bags, hoard, depot): not auto-sold, destroyed, combined or a currency, not
 *  from a Reward Chest, not a Fragment or Mote. */
function keptLoot(ev: LootEvent): boolean {
  if (ev.disposition !== undefined && ev.disposition !== 'hoard' && ev.disposition !== 'depot') return false
  return ev.source !== 'Reward Chest' && !ANY_POTENTIAL.test(ev.item)
}

type GoldCells = [string, number, GuideMode, number, number, number]

/** Gold rows keyed by mode, level and zone; `at` files a moment where the player was. */
class GoldBook {
  readonly rows = new Map<string, GoldCells>()
  constructor(
    readonly w: Where,
    readonly levelAt: (t: number) => number | null
  ) {}
  cell(zone: string, level: number, mode: GuideMode): GoldCells {
    const k = `${mode}|${String(level)}|${zone}`
    let row = this.rows.get(k)
    if (!row) this.rows.set(k, (row = [zone, level, mode, 0, 0, 0]))
    return row
  }
  at(ts: number): GoldCells | null {
    const zone = this.w.zone(ts)
    const level = this.levelAt(ts)
    return zone === null || level === null ? null : this.cell(zone, level, this.w.mode(ts))
  }
}

/**
 * A Major Potential loot, a stack by its count, filed at its zone, level and SOLO OR GROUP by Gold's
 * rule (`GoldBook.at`): the mode of the latest experience line at the loot (party XP is Group), so
 * the Potential view's Solo / Group switch splits motes as Gold splits coin (owner, 2026-11-29).
 */
function addMote(motes: Map<string, MoteRow>, book: GoldBook, ev: LootEvent): void {
  const zone = book.w.zone(ev.ts)
  const level = book.levelAt(ev.ts)
  if (zone === null || level === null) return
  const mode = book.w.mode(ev.ts)
  const k = `${mode}|${String(level)}|${zone}`
  const m = motes.get(k)
  motes.set(k, [zone, level, (m?.[2] ?? 0) + (ev.count ?? 1), mode])
}

/** Kept loot at what a best-standing vendor pays; an item with no instant sale on record is left out. */
function addKept(book: GoldBook, sales: Map<string, number>, ev: LootEvent): void {
  const value = pricesFromSale(sales.get(ev.item.toLowerCase()) ?? 0)?.vendorValue
  const row = value === undefined ? null : book.at(ev.ts)
  if (row && value !== undefined) row[5] += (value * (ev.count ?? 1)) / 1000
}

function farmRows(input: GuideLogInput, w: Where, gaps: readonly Gap[], spans: readonly LevelSpan[]): { gold: GoldRow[]; motes: MoteRow[] } {
  const { snap, loot } = input
  const book = new GoldBook(w, levelLookup(spans))
  for (const g of gaps) {
    const level = book.at(g.ts)?.[1]
    if (level !== undefined) book.cell(g.zone, level, g.mode)[3] += g.ms / HOUR
  }
  for (const [ts, copper] of coinBySecond(snap)) {
    const row = book.at(ts)
    if (row) row[4] += copper.reduce((a, c) => a + c, 0) / 1000
  }
  const sales = instantSales(snap, loot)
  const motes = new Map<string, MoteRow>()
  for (const ev of loot) {
    if (ev.item.includes(MAJOR_POTENTIAL)) addMote(motes, book, ev)
    else if (keptLoot(ev)) addKept(book, sales, ev)
  }
  return { gold: [...book.rows.values()], motes: [...motes.values()] }
}

// ---- the whole --------------------------------------------------------------------------------

/** The player's rows in the developer route's shapes, plus what the log covers. */
export function guideFromLog(input: GuideLogInput): GuideLog {
  const { snap } = input
  const found = reincarnations(input.dings, input.spends).sort((a, b) => a.ts - b.ts)
  const reinc = found.map((r) => r.ts)
  const w = whereOf(snap)
  const own = ownXp(snap)
  const gaps = activeGaps(snap, own)
  const done = reincarnationsBefore(found)
  const boost = xpBoosts(snap)
  const { rows: levels, measured, unstated } = levelRows(input, w, { gaps, gapTs: gaps.map((g) => g.ts), boost, own }, { reinc, done })
  const { gold, motes } = farmRows(input, w, gaps, levelSpans(input.dings, reinc, snap))
  const first = snap.expTs[0]
  return {
    data: { levels, gold, motes, dc: [] },
    since: first === undefined ? null : Math.max(first, floorOf(snap, 'exp')),
    levelsMeasured: measured,
    levelsUnstated: unstated,
    activeHours: gaps.reduce((a, g) => a + g.ms, 0) / HOUR,
    unknownBonus: { lines: boost.unknown, first: boost.unknownFirst }
  }
}

/** The log has something to rank: a measured level or some active time. */
export function guideLogHasData(log: GuideLog): boolean {
  return log.data.levels.length > 0 || log.data.gold.some((g) => g[3] > 0)
}
