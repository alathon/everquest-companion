// shared/zoneTallies.ts — a mob's coin, kill factions and kills per ZONE (owner, 2026-11-28: "can't
// we map this when it drops based on the zone I'm in and the mob was killed in?"). One name can be two
// mobs: `a kobold` in the Rathe Mountains and in the Warrens pay, move factions and die apart, and a
// page titled with its zone (`A kobold (Rathe Mountains)`) states only its own zone's.
//
// The engine keeps each beside the name's whole tally, per zone the player stood in at the kill, as
// the zone line printed it (gaps_coin.rs, gaps_trade.rs, kills.rs `zones`). Here: the reads a page
// makes (a zone's own coin, faction pair and kill count, tiers folded by the caller's zone test) and
// the joins the archive and All characters make (mergeGaps.ts, mergeKills.ts, kills.ts killIndex).
//
// NEVER A GUESS. A tally from before the engine kept zones (an archived segment not yet folded again,
// a state saved by an older build) carries none, and a kill before a log's first zone line is in no
// zone: what has no zone is not this zone's. A coin range or a faction pair with nothing in the zone is
// left out, never written as "none"; a kill count is given only when EVERY kill of the name is placed,
// since the loot it rates is placed line by line (an archived kill with no zone under loot with one
// would rate that loot over too few kills).

/** One zone's coin: how many kills paid there, each coin's least and most, `[p, g, s, c]`. */
export interface ZoneCoin {
  zone: string
  n: number
  min: number[]
  max: number[]
}

/** One zone's side of a (mob, faction) pair: its kills, the amount most lines stated, the direction. */
export interface ZoneFaction {
  zone: string
  n: number
  adjust?: number
  raised?: boolean
  adjusts?: [number, number][]
}

/** Tells whether a zone as the log printed it is the page's (mobLoot.ts `inTitleZone`). */
export type ZoneTest = (zone: string | undefined) => boolean

const zoneKeyOf = (zone: string): string => zone.toLowerCase()

/** Two coin ranges as one: the paying kills added, each coin's least and most widened. */
export function joinCoin<T extends { n: number; min: number[]; max: number[] }>(a: T, b: { n: number; min: number[]; max: number[] }): T {
  return { ...a, n: a.n + b.n, min: a.min.map((v, i) => Math.min(v, b.min[i] ?? v)), max: a.max.map((v, i) => Math.max(v, b.max[i] ?? v)) }
}

/** Both sides' zone lists, one entry per zone (case-folded), each joined by `join`; undefined when neither side has one. */
function joinLists<T extends { zone: string }>(a: readonly T[] | undefined, b: readonly T[] | undefined, join: (x: T, y: T) => T): T[] | undefined {
  if (a === undefined && b === undefined) return undefined
  const out = new Map<string, T>()
  for (const z of [...(a ?? []), ...(b ?? [])]) {
    const had = out.get(zoneKeyOf(z.zone))
    out.set(zoneKeyOf(z.zone), had === undefined ? { ...z } : join(had, z))
  }
  return [...out.values()]
}

/** Two coin entries' zones joined (mergeGaps.ts `mergeMobCoin`). */
export function joinCoinZones(a: readonly ZoneCoin[] | undefined, b: readonly ZoneCoin[] | undefined): ZoneCoin[] | undefined {
  return joinLists(a, b, (x, y) => joinCoin({ ...x, min: [...x.min], max: [...x.max] }, y))
}

/** Every amount both sides stated with its count, the most stated first; a tie goes to the larger hit (gaps_trade.rs `stated`). */
export function joinAdjustCounts(a: readonly [number, number][], b: readonly [number, number][]): [number, number][] {
  const n = new Map<number, number>()
  for (const [amount, count] of [...a, ...b]) n.set(amount, (n.get(amount) ?? 0) + count)
  return [...n].sort((x, y) => y[1] - x[1] || Math.abs(y[0]) - Math.abs(x[0]) || y[0] - x[0])
}

/** A side's stated amounts: its counts, else its one amount weighed by its kills (a state from before the counts). */
const statedOf = (s: { n: number; adjust?: number; adjusts?: [number, number][] }): [number, number][] => s.adjusts ?? (s.adjust === undefined ? [] : [[s.adjust, s.n]])

/** Two sides of one pair as one: kills added, the amount most lines stated over both, else the newer direction. */
export function joinFactionSide<T extends { n: number; adjust?: number; raised?: boolean; adjusts?: [number, number][] }>(had: T, p: T): T {
  const adjusts = joinAdjustCounts(statedOf(had), statedOf(p))
  const { adjust: _a, raised: _r, adjusts: _s, ...rest } = had
  const stated = adjusts.length > 0 ? { adjusts, adjust: adjusts[0][0], raised: adjusts[0][0] > 0 } : { raised: p.raised ?? had.raised }
  return { ...rest, n: had.n + p.n, ...stated } as T
}

/** Two pairs' zones joined (mergeGaps.ts `joinKillFaction`). */
export function joinFactionZones(a: readonly ZoneFaction[] | undefined, b: readonly ZoneFaction[] | undefined): ZoneFaction[] | undefined {
  return joinLists(a, b, (x, y) => joinFactionSide(x, y))
}

/** Two kill records' per-zone counts added (mergeKills.ts, kills.ts `killIndex`); undefined when neither has any. */
export function joinKillZones(a: Readonly<Record<string, number>> | undefined, b: Readonly<Record<string, number>> | undefined): Record<string, number> | undefined {
  if (a === undefined && b === undefined) return undefined
  const out: Record<string, number> = { ...(a ?? {}) }
  for (const [zone, n] of Object.entries(b ?? {})) out[zone] = (out[zone] ?? 0) + n
  return out
}

/** A coin entry's range in the page's zone, tiers folded by `inZone`; undefined when no paying kill there had a zone. */
export function coinInZone(coin: { mob: string; zones?: readonly ZoneCoin[] }, inZone: ZoneTest): { mob: string; n: number; min: number[]; max: number[] } | undefined {
  const here = (coin.zones ?? []).filter((z) => inZone(z.zone))
  if (here.length === 0) return undefined
  const [first, ...rest] = here
  return rest.reduce((acc, z) => joinCoin(acc, z), { mob: coin.mob, n: first.n, min: [...first.min], max: [...first.max] })
}

/** A pair's side in the page's zone, tiers folded by `inZone`; undefined when no kill there moved it. */
export function factionInZone(pair: { zones?: readonly ZoneFaction[] }, inZone: ZoneTest): ZoneFaction | undefined {
  const here = (pair.zones ?? []).filter((z) => inZone(z.zone))
  if (here.length === 0) return undefined
  return here.slice(1).reduce((acc, z) => joinFactionSide(acc, z), { ...here[0] })
}

/**
 * A kill record's kills in the page's zone, tiers folded by `inZone`; undefined unless every kill of
 * the record has a zone (see the header: an unplaced kill may be this zone's, and the loot it rates is).
 */
export function killsInZone(info: { count: number; zones?: Readonly<Record<string, number>> } | undefined, inZone: ZoneTest): number | undefined {
  if (info?.zones === undefined) return undefined
  const entries = Object.entries(info.zones)
  if (entries.reduce((n, [, k]) => n + k, 0) < info.count) return undefined
  return entries.filter(([zone]) => inZone(zone)).reduce((n, [, k]) => n + k, 0)
}

/**
 * One mob's con levels in one zone (gaps_cons.rs, owner 2026-11-28: "if I con something we should
 * store details about its level range"): the least and most level, how many cons, and whether a con
 * called it a rare creature. The zone as the zone line printed it; '' before the log's first one.
 */
export interface MobCon {
  mob: string
  zone: string
  min: number
  max: number
  n: number
  rare?: true
}

/** Both sides' con levels, one entry per case-folded (mob, zone): the range widened, the cons added, rare if either says so. */
export function joinMobCons(a: readonly MobCon[] | undefined, b: readonly MobCon[] | undefined): MobCon[] {
  const out = new Map<string, MobCon>()
  for (const c of [...(a ?? []), ...(b ?? [])]) {
    const key = `${c.mob.toLowerCase()}|${zoneKeyOf(c.zone)}`
    const had = out.get(key)
    if (had === undefined) {
      out.set(key, { ...c })
      continue
    }
    const rare = had.rare === true || c.rare === true
    out.set(key, { mob: had.mob, zone: had.zone, min: Math.min(had.min, c.min), max: Math.max(had.max, c.max), n: had.n + c.n, ...(rare ? { rare: true as const } : {}) })
  }
  return [...out.values()]
}
