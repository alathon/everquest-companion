// shared/quests/questFactionRaise.ts — "How to raise" a faction a quest step needs: the few best kills the
// wiki's mob pages say raise it (owner, 2026-12-04: "It wouldn't hurt to have maybe a drop down potentially or
// expandable list or something, but again, we don't want to overwhelm them. They can always go to that page").
// Pure: the step panel's fold (QuestRaiseFold.tsx) draws what this returns.
//
// THE SOURCE is the mob catalog's `factions` / `factionAmounts` (mobFactionAmounts.ts): what each mob page says
// a kill moves. The Factions tab lists the QUESTS that move a faction (factionQuests.ts); no tab listed the
// kills, so this is the one reading of them. A mob the era rules put out of era (`mobOutOfEra`) is left out.
//
// THE ORDER: a kill that lowers no faction the player's graph needs first (a gate elsewhere in the plan: Inte
// Akera's Deepwater Knights while The Torrid Corruptor needs Heretics), then the gain (the stated amount, the low
// end of a range; a kill whose page states no amount after every stated one), then the lowest level, then the
// name. Each row carries its losses on the factions the graph needs (`sides`) and how many other factions it
// moves (`others`), so the cost is said beside the gain.

import { mobOutOfEra } from '../mobEra'
import { decodeFactionAmount } from '../mobFactionAmounts'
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

interface Ranked {
  row: QuestRaiseRow
  gain: number
  lo: number
}

/** The lowest level a page states ("36-40" -> 36); unstated sorts last. */
function lowLevel(level: string | undefined): number {
  const nums = (level ?? '').match(/\d+/g)?.map(Number) ?? []
  return nums.length === 0 ? Number.MAX_SAFE_INTEGER : Math.min(...nums)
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

/** The kill's losses on factions the graph needs, and how many other factions it moves. */
function sidesOf(m: MobEntry, raised: number, needed: ReadonlyMap<string, string>): Pick<QuestRaiseRow, 'sides' | 'others'> {
  const sides: QuestRaiseSide[] = []
  let others = 0
  ;(m.factions ?? []).forEach((faction, i) => {
    if (i === raised) return
    const hit = decodeFactionAmount(m.factionAmounts?.[i] ?? '+')
    const at = hit.side === 'lowers' ? neededAt(faction, needed) : undefined
    if (at === undefined) {
      others++
      return
    }
    sides.push({ faction, ...(hit.max === undefined ? {} : { amount: hit.max }), neededAt: at })
  })
  return { sides, others }
}

/** The standing the graph needs with a faction, matched past spelling (`factionSquash`). */
function neededAt(faction: string, needed: ReadonlyMap<string, string>): string | undefined {
  const direct = needed.get(factionNameKey(faction))
  if (direct !== undefined) return direct
  const sq = factionSquash(faction)
  for (const [k, standing] of needed) if (factionSquash(k) === sq) return standing
  return undefined
}

/** One mob as a raise row, when a kill raises `faction` and the mob is in era. */
function rowOf(m: MobEntry, sq: string, needed: ReadonlyMap<string, string>, inEra: (m: MobEntry) => boolean): Ranked | null {
  const at = (m.factions ?? []).findIndex((f) => factionSquash(f) === sq)
  if (at < 0 || !inEra(m)) return null
  const raw = m.factionAmounts?.[at]
  if (decodeFactionAmount(raw ?? '+').side !== 'raises') return null
  const gain = gainOf(raw)
  const zone = m.zones?.[0]
  const loc = m.loc?.[0]
  const row: QuestRaiseRow = {
    mob: m.name,
    page: m.page,
    ...(m.level === undefined ? {} : { level: m.level }),
    ...(zone === undefined ? {} : { zone }),
    ...(loc === undefined ? {} : { loc }),
    gain: gain.words,
    ...sidesOf(m, at, needed)
  }
  return { row, gain: gain.rank, lo: lowLevel(m.level) }
}

function byBest(a: Ranked, b: Ranked): number {
  const clean = Number(a.row.sides.length > 0) - Number(b.row.sides.length > 0)
  return clean || b.gain - a.gain || a.lo - b.lo || a.row.mob.localeCompare(b.row.mob)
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
  const inEra = o.inEra ?? ((m: MobEntry) => !mobOutOfEra(m))
  // the raised faction itself is never its own cost
  const costs = new Map([...needed].filter(([k]) => factionSquash(k) !== sq))
  const seen = new Set<string>()
  // two pages of one name (Sentinel Adrial) are one row: the better ranked one
  const all = mobs
    .flatMap((m) => rowOf(m, sq, costs, inEra) ?? [])
    .sort(byBest)
    .filter((r) => {
      const k = r.row.mob.toLowerCase()
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
  return { rows: all.slice(0, o.shown ?? QUEST_RAISE_SHOWN).map((r) => r.row), total: all.length }
}

/** "Lowers Heretics (-100), needed Warmly" for one side; the row's sides joined by "; ". */
export function questRaiseSideWords(sides: readonly QuestRaiseSide[]): string {
  return sides.map((s) => `lowers ${s.faction}${s.amount === undefined ? '' : ` (${signed(s.amount)})`}, needed ${s.neededAt}`).join('; ')
}
