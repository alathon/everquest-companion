// shared/levelingGuideClimbs.ts — the Leveling guide's climbs, next climb and crawls from the
// player's own log (owner, 2026-11-28, Part B2; requirements/leveling-zones.md). Pure.
//
// THE PENALTY RULE (agent/MEASURED.md, "XP per kill"): +10% XP needed per reincarnation, counted
// for the whole character, capped at +300%. It applies when the race or any loadout class has been
// reincarnated; a race and classes never reincarnated level at base (the FAQ's half, not measured).
// The log does not say which loadout a climb used, so each climb's default is the full count and
// the player may edit it (a climb on never-reincarnated race and classes is +0%).

import type { ProgressionSnap } from './progressionTypes'
import type { AASpendEvent, LevelEvent, LootEvent } from './types'
import type { CrawlRow, NextClimb } from './levelingGuide'
import { MAX_CLIMB_RANK } from './levelingGuide'
import { climbKey, lastAtOrBefore, levelLookup, levelSpans, PRE_CLIMB, reincarnationMultiplier, reincarnationsBefore } from './levelingGuideLog'
import { measureClimbs, type ClimbMeasure } from './levelingGuideMeasure'
import { reincarnationClimbs, reincarnations, type ClimbStatus } from './reincarnationClimbs'
import { AA_EFFECT_DEFS } from './aaEffectTable'
import { maxCharacterLevel } from './planner/statCaps'

const namesAfter = (prefix: string): string[] =>
  Object.keys(AA_EFFECT_DEFS)
    .filter((k) => k.startsWith(prefix))
    .map((k) => k.slice(prefix.length))
    .sort((a, b) => a.localeCompare(b))

/** The races and classes a reincarnation can name, as the AA lines spell them. */
export const GUIDE_RACES: readonly string[] = namesAfter('Race Reincarnation: ')
export const GUIDE_CLASSES: readonly string[] = namesAfter('Class Reincarnation: ')

export interface GuideClimb {
  key: string
  /** the reincarnation that started it; null for the time before the first one in the log */
  ts: number | null
  race: string | null
  classes: string[]
  status: ClimbStatus | 'before'
  /** the level last dinged in it */
  level: number
  /** its first ding to the cap; for the time before the first reincarnation, the last ding to the
   *  cap in it. Each ding is judged by the cap on its own day (50, 55 from Rulers of Kunark). */
  reachedTs: number | null
  /** the reincarnations its penalty counts: the override, else the detected count */
  rank: number
  /** the detected count (`detectClimbRank`) */
  defaultRank: number
  /** what the detected count rests on, in words */
  basis: string
  /** the player overrode the detected count */
  edited: boolean
  /** XP per kill against the time before the first reincarnation (`levelingGuideMeasure`); null for
   *  that row itself and when the snapshot has no per-kill columns */
  measured: ClimbMeasure | null
  /** the measured factor as a count of reincarnations, through the reference row's rank */
  measuredRank: number | null
}

export interface ClimbInput {
  levels: readonly LevelEvent[]
  spends: readonly AASpendEvent[]
  snap: ProgressionSnap
}

const ORD = ['th', 'st', 'nd', 'rd']
export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13
  return `${String(n)}${teen ? 'th' : (ORD[n % 10] ?? 'th')}`
}

/**
 * THE DETECTED PENALTY, from the log's reincarnation lines only. A climb's loadout is the race and
 * three classes its own reincarnation lines name, so they were reincarnated by definition, and the
 * measured rule (whole-character count when the race or any class was reincarnated) gives 10% x
 * the reincarnations done by then. The count reads the stated ranks (B1's `reincarnationsBefore`),
 * so reincarnations older than the log still count.
 *
 * Not measured per climb: the rule itself was measured from XP per kill (MEASURED.md, "XP per
 * kill": x1.10 after one reincarnation, x1.30 after three, same mob at the same level), but the
 * snapshot keeps mob names only for its last 50 kills (`recentKills`), so the app cannot repeat
 * that measurement for each climb. A loadout swap the log does not show is the player's override.
 */
function detectedBasis(i: number, rank: number | null, done: number, names: readonly string[]): string {
  const stated = rank !== null && rank > i + 1 ? ` (its lines state rank ${String(rank)})` : ''
  const who = names.length > 0 ? `; ${names.join(', ')} reincarnated before this climb` : ''
  return `${ordinal(done)} reincarnation${stated}${who}`
}

function beforeBasis(done: number, firstRank: number | null | undefined): string {
  if (firstRank === undefined) return 'no reincarnation in the log'
  if (done === 0) return "no reincarnation before the log's first one"
  return `${String(done)} reincarnation${done === 1 ? '' : 's'} before the log's first one, from the rank its lines state (${String(firstRank)})`
}

/** The last ding to the cap, each judged by the cap on its own day (`maxCharacterLevel` of the ding,
 *  as `reincarnationClimbs.capAt`): a 50 ding before Rulers of Kunark reached the cap, one after it did not. */
const lastAtCap = (dings: readonly LevelEvent[]): number | null =>
  dings.reduce<number | null>((t, d) => (d.level >= maxCharacterLevel(new Date(d.ts)) && (t === null || d.ts > t) ? d.ts : t), null)

/** One row per reincarnation climb, newest first, then the time before the first one. */
export function guideClimbs(input: ClimbInput, edits: Readonly<Record<string, number>>): GuideClimb[] {
  const found = reincarnations(input.levels, input.spends).sort((a, b) => a.ts - b.ts)
  const done = reincarnationsBefore(found)
  const row = (o: Omit<GuideClimb, 'rank' | 'edited' | 'measuredRank'>): GuideClimb => {
    const edit = edits[o.key]
    return { ...o, rank: edit ?? o.defaultRank, edited: edit !== undefined && edit !== o.defaultRank, measuredRank: null }
  }
  const starts = found.map((r) => r.ts)
  // The reference is the time before the first reincarnation, at its own rank (detected or edited).
  const refRank = edits[PRE_CLIMB] ?? done(found[0]?.ts ?? Infinity)
  const levelAt = levelLookup(levelSpans(input.levels, starts, input.snap))
  const measured = measureClimbs(input.snap, starts, levelAt, reincarnationMultiplier(refRank))
  const out = reincarnationClimbs(input).map((c) => {
    const i = found.findIndex((r) => r.ts === c.ts)
    const n = done(c.ts + 1)
    const names = [c.race ?? '', ...c.classes].filter((x) => x !== '')
    return row({
      key: climbKey(c.ts),
      ts: c.ts,
      race: c.race,
      classes: c.classes,
      status: c.status,
      level: c.level,
      reachedTs: c.reachedTs,
      defaultRank: n,
      basis: detectedBasis(i, found[i]?.rank ?? null, n, names),
      measured: measured.get(c.ts) ?? null
    })
  })
  const first = found[0]
  const before = input.levels.filter((d) => first === undefined || d.ts < first.ts)
  if (before.length > 0) {
    const level = before.reduce((a, d) => (d.ts > a.ts ? d : a)).level
    const n = done(first?.ts ?? Infinity)
    out.push(
      row({ key: PRE_CLIMB, ts: null, race: null, classes: [], status: 'before', level, reachedTs: lastAtCap(before), defaultRank: n, basis: beforeBasis(n, first?.rank), measured: null })
    )
  }
  return out.map((r) => {
    const f = r.measured?.factor
    return f === undefined || f === null ? r : { ...r, measuredRank: Math.round((f - 1) * 10) }
  })
}

/** The ranks to feed the base rate: only the edits that differ from the rule. */
export function climbEdits(climbs: readonly GuideClimb[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const c of climbs) if (c.edited) out[c.key] = c.rank
  return out
}

export const penaltyText = (rank: number): string => `+${String(Math.min(MAX_CLIMB_RANK, rank) * 10)}%`

// ---- the next climb ---------------------------------------------------------------------------

export interface Reincarnated {
  races: ReadonlySet<string>
  classes: ReadonlySet<string>
  /** reincarnations the character has made, the stated ranks counting ones older than the log */
  total: number
}

export function reincarnatedSoFar(input: ClimbInput): Reincarnated {
  const climbs = reincarnationClimbs(input)
  const found = reincarnations(input.levels, input.spends).sort((a, b) => a.ts - b.ts)
  return {
    races: new Set(climbs.flatMap((c) => (c.race === null ? [] : [c.race]))),
    classes: new Set(climbs.flatMap((c) => c.classes)),
    total: found.length === 0 ? 0 : reincarnationsBefore(found)(Infinity)
  }
}

/** The next climb's penalty: every reincarnation when its race or a class was reincarnated, else none. */
export function nextClimbRank(next: NextClimb, so: Reincarnated): number {
  const hit = so.races.has(next.race) || next.classes.some((c) => so.classes.has(c))
  return hit ? Math.min(MAX_CLIMB_RANK, so.total) : 0
}

export function nextClimbMultiplier(next: NextClimb, so: Reincarnated): number {
  return reincarnationMultiplier(nextClimbRank(next, so))
}

// ---- the player's crawls ----------------------------------------------------------------------

/** How a token task line sits against a completion: within this of it, in either order. */
const TOKEN_JOIN_MS = 2_000

export interface PlayerCrawls {
  rows: CrawlRow[]
  /** read from the completion lines (engine since 2026-11-28), not from Reward Chest loot */
  exact: boolean
  runs: number
  /** completions a token task update joined: they counted toward a token */
  counted: number
  /** completions while a token was already held: they counted for nothing */
  held: number
  /** tokens handed over */
  tokens: number
}

/** A zone stay's index and name for an instant, or null outside every band. */
function stayAt(snap: ProgressionSnap, ts: number): { i: number; zone: string } | null {
  const i = lastAtOrBefore(snap.zoneStart, ts)
  if (i < 0 || ts >= (snap.zoneEnd[i] || Infinity)) return null
  return { i, zone: snap.zoneName[i] ?? '' }
}

/**
 * The player's Dungeon Crawls: each completion line, timed from entering its zone; a task update
 * in the same second marks it counted toward a token, a "you already have a token" line marks it
 * held. A snapshot folded before the completion column falls back to `crawlsFromLog`.
 */
export function playerCrawls(snap: ProgressionSnap, loot: readonly LootEvent[]): PlayerCrawls {
  const crawls = snap.crawlTs
  if (crawls === undefined) {
    const rows = crawlsFromLog(snap, loot)
    return { rows, exact: false, runs: rows.reduce((a, r) => a + r[1], 0), counted: 0, held: 0, tokens: 0 }
  }
  const tokenTs = snap.tokenTs ?? []
  const steps = snap.tokenStep ?? []
  const near = (ts: number, step: string): boolean => tokenTs.some((t, k) => steps[k] === step && Math.abs(t - ts) <= TOKEN_JOIN_MS)
  const runs = new Map<string, [number, number]>()
  let counted = 0
  let held = 0
  for (const ts of crawls) {
    if (near(ts, 'updated')) counted++
    else if (near(ts, 'held')) held++
    const stay = stayAt(snap, ts)
    if (stay === null) continue
    const r = runs.get(stay.zone) ?? [0, 0]
    runs.set(stay.zone, [r[0] + 1, r[1] + (ts - (snap.zoneStart[stay.i] ?? ts)) / 60_000])
  }
  return {
    rows: [...runs].map(([zone, [n, minutes]]): CrawlRow => [zone, n, minutes / n]),
    exact: true,
    runs: crawls.length,
    counted,
    held,
    tokens: steps.filter((s) => s === 'given').length
  }
}

/**
 * The fallback for a snapshot folded before the completion column (an older archive): a crawl
 * pays out of a `Reward Chest`, so the first chest loot in a zone stay is one completed run, timed
 * from entering the zone. A PROXY: a run whose chest was not looted is missed, and re-entering
 * mid-run shortens it.
 */
export function crawlsFromLog(snap: ProgressionSnap, loot: readonly LootEvent[]): CrawlRow[] {
  const seen = new Set<number>()
  const runs = new Map<string, [number, number]>()
  for (const ev of loot) {
    if (ev.source !== 'Reward Chest') continue
    const i = lastAtOrBefore(snap.zoneStart, ev.ts)
    const end = snap.zoneEnd[i] || Infinity
    if (i < 0 || ev.ts >= end || seen.has(i)) continue
    seen.add(i)
    const zone = snap.zoneName[i] ?? ''
    const r = runs.get(zone) ?? [0, 0]
    runs.set(zone, [r[0] + 1, r[1] + (ev.ts - (snap.zoneStart[i] ?? ev.ts)) / 60_000])
  }
  return [...runs].map(([zone, [n, minutes]]): CrawlRow => [zone, n, minutes / n])
}
