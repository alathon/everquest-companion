// shared/levelingGuideSpans.ts — the level the player was at, stretch by stretch, for the Leveling
// guide's farm rows (moved out of levelingGuideLog.ts, which re-exports it; the method and its traps
// are documented there and below). Pure.

import type { LevelEvent } from './types'
import type { ProgressionSnap } from './progressionTypes'
import { maxCharacterLevel } from './planner/statCaps'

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
