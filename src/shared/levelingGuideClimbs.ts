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
import { climbKey, lastAtOrBefore, PRE_CLIMB, reincarnationMultiplier, reincarnationsBefore } from './levelingGuideLog'
import { reincarnationClimbs, reincarnations, type ClimbStatus } from './reincarnationClimbs'
import { AA_EFFECT_DEFS } from './aaEffectTable'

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
  /** the reincarnations its penalty counts: the edit, else the measured rule */
  rank: number
  /** the measured rule's count */
  defaultRank: number
  edited: boolean
}

export interface ClimbInput {
  levels: readonly LevelEvent[]
  spends: readonly AASpendEvent[]
  snap: ProgressionSnap
}

/** One row per reincarnation climb, newest first, then the time before the first one. */
export function guideClimbs(input: ClimbInput, edits: Readonly<Record<string, number>>): GuideClimb[] {
  const found = reincarnations(input.levels, input.spends).sort((a, b) => a.ts - b.ts)
  const done = reincarnationsBefore(found)
  const row = (o: Omit<GuideClimb, 'rank' | 'edited'>): GuideClimb => {
    const edit = edits[o.key]
    return { ...o, rank: edit ?? o.defaultRank, edited: edit !== undefined && edit !== o.defaultRank }
  }
  const out = reincarnationClimbs(input).map((c) =>
    row({ key: climbKey(c.ts), ts: c.ts, race: c.race, classes: c.classes, status: c.status, level: c.level, defaultRank: done(c.ts + 1) })
  )
  const first = found[0]
  const before = input.levels.filter((d) => first === undefined || d.ts < first.ts)
  if (before.length > 0) {
    const level = before.reduce((a, d) => (d.ts > a.ts ? d : a)).level
    out.push(row({ key: PRE_CLIMB, ts: null, race: null, classes: [], status: 'before', level, defaultRank: done(first?.ts ?? Infinity) }))
  }
  return out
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

/**
 * The player's Dungeon Crawls, read from the loot: a crawl pays out of a `Reward Chest`, so the
 * first chest loot in a zone stay is one completed run, timed from entering the zone. A PROXY: the
 * engine keeps no completion line ("You gained reward experience from the Dungeon Crawl!"), a run
 * whose chest was not looted is missed, and re-entering mid-run shortens it.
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
