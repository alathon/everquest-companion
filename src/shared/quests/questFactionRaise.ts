// shared/quests/questFactionRaise.ts — "How to raise" a faction a quest step needs: the few best kills the
// wiki's mob pages say raise it (owner, 2026-12-04: "It wouldn't hurt to have maybe a drop down potentially or
// expandable list or something, but again, we don't want to overwhelm them. They can always go to that page").
// Pure: the step panel's fold (QuestRaiseFold.tsx) draws what this returns.
//
// THE SOURCE is the mob catalog's `factions` / `factionAmounts` (mobFactionAmounts.ts): what each mob page says
// a kill moves. This file is the ONE reading of them: `raiseKillsOf` / `raiseKillIndex` turn the pages into
// `RaiseKill`s, and both this fold and the Factions tab's Kills section (shared/factionKills.ts, 2026-12-04)
// rank them with `byRaiseBest` and `onePerName`, each with its own idea of what a cost is (here: a faction the
// plan needs; there: one the player cares about). A mob the era rules put out of era (`mobOutOfEra`) is left out.
//
// THE ORDER: a kill that lowers no faction the player's graph needs first (a gate elsewhere in the plan: Inte
// Akera's Deepwater Knights while The Torrid Corruptor needs Heretics), then the gain (the stated amount, the low
// end of a range; a kill whose page states no amount after every stated one), then the lowest level, then the
// name. Each row carries its losses on the factions the graph needs (`sides`) and how many other factions it
// moves (`others`), so the cost is said beside the gain.

import { mobOutOfEra } from '../mobEra'
import { decodeFactionAmount, type MobFactionHit } from '../mobFactionAmounts'
import type { MobEntry, MobLoc } from '../mobTypes'
import { factionNameKey } from '../outputs/factions'
import { factionSquash } from './questMarks'

/** How many kills the fold shows: a few best, the rest is the Factions tab's (owner: "we don't want to overwhelm them"). */
export const QUEST_RAISE_SHOWN = 5

/** A loss the kill causes on a faction a gate in the graph needs. */
export interface QuestRaiseSide {
  faction: string
  /** signed, when the page states one (the low end's sign; a range's smaller loss) */
  amount?: number
  /** the standing the graph's gate needs with it */
  neededAt: string
}

export interface QuestRaiseRow {
  /** the mob's in-game name */
  mob: string
  /** its wiki page */
  page: string
  /** the level as the page states it ("36-40") */
  level?: string
  zone?: string
  /** the first spawn point the page states (a click copies its /waypoint) */
  loc?: MobLoc
  /** "+100", "+5..+10", "+?" (the page states no amount), a trailing "?" when the page marks it a guess */
  gain: string
  sides: QuestRaiseSide[]
  /** other factions the kill moves, not counted in `sides` */
  others: number
}

export interface QuestRaiseList {
  rows: QuestRaiseRow[]
  /** every in-era kill on record that raises it (the fold says "5 of 42") */
  total: number
}

/** The levels a page states ("36-40" -> 36 to 40, "12" -> 12 to 12); null when it states none. */
export function levelSpan(level: string | undefined): { lo: number; hi: number } | null {
  const nums = (level ?? '').match(/\d+/g)?.map(Number) ?? []
  return nums.length === 0 ? null : { lo: Math.min(...nums), hi: Math.max(...nums) }
}

/** The lowest level a page states ("36-40" -> 36); unstated sorts last. */
function lowLevel(level: string | undefined): number {
  return levelSpan(level)?.lo ?? Number.MAX_SAFE_INTEGER
}

const signed = (n: number): string => (n > 0 ? '+' : '') + String(n)

/** The gain in words, and the number it ranks by (unstated: -1, after every stated one). */
function gainOf(raw: string | undefined): { words: string; rank: number } {
  const hit = decodeFactionAmount(raw ?? '+')
  const guess = hit.unconfirmed === true ? '?' : ''
  if (hit.min === undefined || hit.max === undefined) return { words: '+?', rank: -1 }
  const lo = Math.min(hit.min, hit.max)
  const words = hit.min === hit.max ? signed(hit.min) : `${signed(lo)}..${signed(Math.max(hit.min, hit.max))}`
  return { words: words + guess, rank: lo }
}

/** One faction a kill moves besides the one it raises, as the page states it. */
export interface RaiseKillHit {
  faction: string
  hit: MobFactionHit
}

/**
 * A mob whose kill raises a faction, before any reading of the player's costs: what the quest fold here and
 * the Factions tab's Kills section (shared/factionKills.ts) both start from. One per PAGE: two pages of one
 * name stay two until a reader ranks them (`onePerName`).
 */
export interface RaiseKill {
  mob: string
  page: string
  level?: string
  zone?: string
  loc?: MobLoc
  /** "+100", "+5..+10", "+?", a trailing "?" when the page marks it a guess */
  gain: string
  /** what the gain ranks by: the stated amount, a range's low end; -1 when the page states none */
  gainRank: number
  /** the lowest level the page states ("36-40" -> 36); MAX_SAFE_INTEGER when it states none */
  lo: number
  /** every other faction the kill moves, page order */
  hits: RaiseKillHit[]
}

/** The mob as a kill that raises its `at`-th faction, or null when that bullet lowers it. */
function raiseKillAt(m: MobEntry, at: number): RaiseKill | null {
  const raw = m.factionAmounts?.[at]
  if (decodeFactionAmount(raw ?? '+').side !== 'raises') return null
  const gain = gainOf(raw)
  const zone = m.zones?.[0]
  const loc = m.loc?.[0]
  const hits: RaiseKillHit[] = []
  ;(m.factions ?? []).forEach((faction, i) => {
    if (i !== at) hits.push({ faction, hit: decodeFactionAmount(m.factionAmounts?.[i] ?? '+') })
  })
  return {
    mob: m.name,
    page: m.page,
    ...(m.level === undefined ? {} : { level: m.level }),
    ...(zone === undefined ? {} : { zone }),
    ...(loc === undefined ? {} : { loc }),
    gain: gain.words,
    gainRank: gain.rank,
    lo: lowLevel(m.level),
    hits
  }
}

const defaultInEra = (m: MobEntry): boolean => !mobOutOfEra(m)

/** Every in-era kill on record that raises `faction` (matched past spelling, `factionSquash`), catalog order. */
export function raiseKillsOf(faction: string, mobs: readonly MobEntry[], inEra: (m: MobEntry) => boolean = defaultInEra): RaiseKill[] {
  const sq = factionSquash(faction)
  return mobs.flatMap((m) => {
    const at = (m.factions ?? []).findIndex((f) => factionSquash(f) === sq)
    if (at < 0 || !inEra(m)) return []
    return raiseKillAt(m, at) ?? []
  })
}

/** Every faction's raising kills at once, keyed by `factionSquash`: one walk of the catalog for a whole table. */
export function raiseKillIndex(mobs: readonly MobEntry[], inEra: (m: MobEntry) => boolean = defaultInEra): Map<string, RaiseKill[]> {
  const index = new Map<string, RaiseKill[]>()
  for (const m of mobs) {
    if ((m.factions?.length ?? 0) === 0 || !inEra(m)) continue
    ;(m.factions ?? []).forEach((f, i) => {
      const kill = raiseKillAt(m, i)
      if (kill === null) return
      const sq = factionSquash(f)
      const list = index.get(sq)
      if (list === undefined) index.set(sq, [kill])
      else list.push(kill)
    })
  }
  return index
}

/** What the best-first order reads off a kill: does it cost something, its gain, its level, its name. */
export interface RaiseRankKey {
  mob: string
  gainRank: number
  lo: number
  /** how many of its losses land where the reader counts a cost */
  costs: number
}

/** THE ORDER both readers share: costing nothing first, then the biggest gain, then the lowest level, then the name. */
export function byRaiseBest(a: RaiseRankKey, b: RaiseRankKey): number {
  const clean = Number(a.costs > 0) - Number(b.costs > 0)
  return clean || b.gainRank - a.gainRank || a.lo - b.lo || a.mob.localeCompare(b.mob)
}

/** Two pages of one name (Sentinel Adrial) are one row: the first, so sort best-first before this. */
export function onePerName<T extends { mob: string }>(sorted: readonly T[]): T[] {
  const seen = new Set<string>()
  return sorted.filter((r) => {
    const k = r.mob.toLowerCase()
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

/** A raise kill as the quest fold's row: its losses on factions the graph needs, and how many others it moves. */
function questRowOf(k: RaiseKill, needed: ReadonlyMap<string, string>): QuestRaiseRow & RaiseRankKey {
  const sides: QuestRaiseSide[] = []
  let others = 0
  for (const { faction, hit } of k.hits) {
    const at = hit.side === 'lowers' ? neededAt(faction, needed) : undefined
    if (at === undefined) others++
    else sides.push({ faction, ...(hit.max === undefined ? {} : { amount: hit.max }), neededAt: at })
  }
  const { gainRank, lo, hits: _hits, ...row } = k
  return { ...row, sides, others, gainRank, lo, costs: sides.length }
}

/** The standing the graph needs with a faction, matched past spelling (`factionSquash`). */
function neededAt(faction: string, needed: ReadonlyMap<string, string>): string | undefined {
  const direct = needed.get(factionNameKey(faction))
  if (direct !== undefined) return direct
  const sq = factionSquash(faction)
  for (const [k, standing] of needed) if (factionSquash(k) === sq) return standing
  return undefined
}

/**
 * The best kills that raise `faction`, at most `shown` (QUEST_RAISE_SHOWN), and how many there are in all.
 * `needed`: `graphNeeds` of the player's graph (by `factionNameKey`), the factions whose loss is a cost.
 */
export function questRaiseKills(
  faction: string,
  mobs: readonly MobEntry[],
  needed: ReadonlyMap<string, string>,
  o: { shown?: number; inEra?: (m: MobEntry) => boolean } = {}
): QuestRaiseList {
  const sq = factionSquash(faction)
  // the raised faction itself is never its own cost
  const costs = new Map([...needed].filter(([k]) => factionSquash(k) !== sq))
  const all = onePerName(raiseKillsOf(faction, mobs, o.inEra).map((k) => questRowOf(k, costs)).sort(byRaiseBest))
  const rows = all.slice(0, o.shown ?? QUEST_RAISE_SHOWN).map(({ gainRank: _g, lo: _l, costs: _c, ...row }): QuestRaiseRow => row)
  return { rows, total: all.length }
}

/** "Lowers Heretics (-100), needed Warmly" for one side; the row's sides joined by "; ". */
export function questRaiseSideWords(sides: readonly QuestRaiseSide[]): string {
  return sides.map((s) => `lowers ${s.faction}${s.amount === undefined ? '' : ` (${signed(s.amount)})`}, needed ${s.neededAt}`).join('; ')
}
