// shared/levelingGuideMeasure.ts — each climb's XP penalty MEASURED from XP per kill (owner,
// 2026-11-28: "the engine should read from the log anything it can that helps get accurate data").
// Pure. Needs the engine's per-kill columns (`killName`, `killExpPct`, `killExpFlag`, since
// 2026-11-28); a snapshot without them measures nothing.
//
// THE METHOD is MEASURED.md's, "XP per kill": exact value pairs, not medians. A solo kill with a
// stated percent is keyed by mob name, the player's level and the zone; every pairing of a kill
// from the time before the log's first reincarnation (the reference) with a kill of the same key
// in the climb gives a ratio reference / climb, scaled by the reference's own multiplier (its
// detected or overridden penalty: the reference need not be a +0% era), and the candidate factors
// 1.0, 1.1 ... 4.0 each count the ratios within 0.0015 of them. The true factor collects dozens to
// hundreds; the others single digits. A winner needs `MIN_MATCHES` and `MARGIN` times the
// runner-up, else nothing is claimed. Shown beside the detected value, never applied by itself.

import type { ProgressionSnap } from './progressionTypes'
import { lastAtOrBefore } from './levelingGuideLog'
import { xpBoosts } from './levelingGuideXp'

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
  /** keys (mob, level, zone) both sides killed */
  keys: number
}

/** Candidate steps 1.0 to 4.0 by 0.1: +0% to +300%, in thousandths. */
const STEPS: readonly number[] = Array.from({ length: 31 }, (_v, i) => 1000 + i * 100)

interface Kill {
  key: string
  pct: number
}

/** -1: no line joined; bit 1: no percent stated; bit 2: party experience. Only a solo stated kill measures. */
const soloStated = (flag: number, pct: number): boolean => flag >= 0 && (flag & 3) === 0 && pct > 0

/** Solo kills with a stated percent, the XP event divided out, keyed by mob, level and zone. */
export function measurableKills(snap: ProgressionSnap, levelAt: (t: number) => number | null): { ts: number; kill: Kill }[] {
  const names = snap.killNames ?? []
  const nameOf = snap.killName ?? []
  const pcts = snap.killExpPct ?? []
  const flags = snap.killExpFlag ?? []
  const boost = xpBoosts(snap)
  const out: { ts: number; kill: Kill }[] = []
  snap.killTs.forEach((ts, i) => {
    const flag = flags[i] ?? -1
    const pct = pcts[i] ?? -1
    const level = soloStated(flag, pct) ? levelAt(ts) : null
    const name = names[nameOf[i] ?? -1]
    const zone = snap.zoneName[lastAtOrBefore(snap.zoneStart, ts)]
    if (level === null || name === undefined || zone === undefined) return
    out.push({ ts, kill: { key: `${name}|${String(level)}|${zone}`, pct: pct / boost.factor(ts, flag) } })
  })
  return out
}

/**
 * A CAPPED kill says nothing about the penalty: the game caps XP per kill (measured on the owner's
 * log, 2026-11-28: level 11 in Befallen 4 paid exactly 9.36% for five different mobs), so the same
 * percent from two different mobs at one level is the cap, and those kills are left out. Per side,
 * since a penalty may move the cap too.
 */
export function dropCapped(kills: readonly Kill[]): Kill[] {
  const mobs = new Map<string, Set<string>>()
  const parts = kills.map((k) => {
    const [mob = '', level = ''] = k.key.split('|')
    return { mob, at: `${level}|${k.pct.toFixed(4)}` }
  })
  parts.forEach(({ mob, at }) => {
    mobs.set(at, (mobs.get(at) ?? new Set<string>()).add(mob))
  })
  return kills.filter((_k, i) => (mobs.get(parts[i]?.at ?? '')?.size ?? 0) < 2)
}

function byKey(kills: readonly Kill[]): Map<string, number[]> {
  const out = new Map<string, number[]>()
  for (const k of kills) {
    const list = out.get(k.key) ?? []
    if (list.length < PER_KEY) list.push(k.pct)
    out.set(k.key, list)
  }
  return out
}

/** Ratios to 0.001, and how many pairs fall within the tolerance of each. */
function ratioCounts(ref: Map<string, number[]>, climb: Map<string, number[]>, refMultiplier: number): { at: Map<number, number>; keys: number } {
  const at = new Map<number, number>()
  let keys = 0
  for (const [key, qs] of climb) {
    const ps = ref.get(key)
    if (ps === undefined) continue
    keys++
    for (const p of ps) for (const q of qs) {
      const k = Math.round((p / q) * refMultiplier * 1000)
      at.set(k, (at.get(k) ?? 0) + 1)
    }
  }
  return { at, keys }
}

/**
 * MEASURED.md's count: the pairs within 0.0015 (one 0.001 bucket either side) of each +10% step.
 * A step wins with `MIN_MATCHES` pairs and `MARGIN` times the next step's. The strongest ratio off
 * every step is reported beside it when it out-counts the best step, and never becomes a factor.
 */
export function measureFactor(reference: readonly Kill[], climb: readonly Kill[], refMultiplier = 1): ClimbMeasure {
  const { at, keys } = ratioCounts(byKey(dropCapped(reference)), byKey(dropCapped(climb)), refMultiplier)
  const win = (k: number): number => (at.get(k - 1) ?? 0) + (at.get(k) ?? 0) + (at.get(k + 1) ?? 0)
  const steps = STEPS.map((k) => [k, win(k)] as const).sort((x, y) => y[1] - x[1])
  const [best, next] = [steps[0] ?? [1000, 0], steps[1] ?? [1000, 0]]
  const clear = best[1] >= MIN_MATCHES && best[1] >= MARGIN * Math.max(1, next[1])
  let off: { ratio: number; pairs: number } | null = null
  for (const k of at.keys()) {
    if (STEPS.some((st) => Math.abs(k - st) <= 3)) continue
    if (win(k) > best[1] && (off === null || win(k) > off.pairs)) off = { ratio: k / 1000, pairs: win(k) }
  }
  return { factor: clear ? best[0] / 1000 : null, matches: best[1], runnerUp: next[1], offStep: off, keys }
}

/**
 * Each climb's multiplier, against the time before the first reincarnation in the log taken at
 * `refMultiplier`. `starts` are the reincarnations, oldest first; a climb runs to the next one.
 */
export function measureClimbs(
  snap: ProgressionSnap,
  starts: readonly number[],
  levelAt: (t: number) => number | null,
  refMultiplier = 1
): Map<number, ClimbMeasure> {
  const out = new Map<number, ClimbMeasure>()
  const first = starts[0]
  if (first === undefined || snap.killName === undefined) return out
  const kills = measurableKills(snap, levelAt)
  const reference = kills.filter((k) => k.ts < first).map((k) => k.kill)
  starts.forEach((t0, i) => {
    const t1 = starts[i + 1] ?? Infinity
    out.set(t0, measureFactor(reference, kills.filter((k) => k.ts > t0 && k.ts < t1).map((k) => k.kill), refMultiplier))
  })
  return out
}
