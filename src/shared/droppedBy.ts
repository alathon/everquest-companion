// shared/droppedBy.ts — the Loot drill-down's Dropped by tally. A Reward Chest payout is no mob's
// drop (owner, 2026-10-21), so it is counted apart, never as a mob nor as `unknown`; a loot line
// that names no source still tallies under `unknown`, as it always has.
import { isAcquisition } from './lootDisposition'
import { lootRowPlace, raidTier, type DropPlace } from './lootPlace'
import { dropText } from './planner/sourceText'
import type { LootEvent } from './types'
import { zoneBaseName } from './zones'
import { isRewardChest } from './rewardChest'

export interface DroppedByTally {
  /** each source the loot lines name, with its count, most-seen first */
  sources: { name: string; count: number }[]
  /** payouts from a Reward Chest: looted, but no mob's drop */
  chest: number
}

export function tallyDroppedBy(events: readonly { source?: string }[]): DroppedByTally {
  const bySource = new Map<string, number>()
  let chest = 0
  for (const e of events) {
    if (isRewardChest(e.source)) {
      chest++
      continue
    }
    const s = e.source ?? 'unknown'
    bySource.set(s, (bySource.get(s) ?? 0) + 1)
  }
  const sources = [...bySource.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
  return { sources, chest }
}

/** One place YOU looted an item: the corpse or chest, the zone whatever its tier, how often and when last. */
export interface LootedPlace {
  source: string | undefined
  zone: string
  count: number
  lastTs: number
  /** open world, Dungeon Crawl, instance or raid (shared/lootPlace.ts); absent when the rows do not say */
  place?: DropPlace
  /** a raid's tiers as the zone lines printed them (`Group 2 (Adaptive)`) */
  tiers?: string[]
}

/**
 * Where you looted an item, most often first (owner, 2026-12-12: *"if an item is looted by a player, but not on wiki, can
 * we tell them where it was looted without a re-read of the log at all?"*; *"any item we loot that shows up on any screen
 * needs to tell us where we got it"*). `events` are that item's own loot rows; a destroy is no loot and a row naming
 * neither a corpse nor a zone says nothing.
 */
export function lootedPlaces(events: readonly LootEvent[], crawls: ReadonlySet<number> = new Set()): LootedPlace[] {
  const places = new Map<string, LootedPlace>()
  for (const e of events) {
    const zone = e.zone === undefined ? '' : zoneBaseName(e.zone)
    const source = e.source?.trim()
    if (!isAcquisition(e) || (zone === '' && (source === undefined || source === ''))) continue
    addLooted(places, e, { zone, source, place: lootRowPlace(e, crawls) })
  }
  return [...places.values()].sort((a, b) => b.count - a.count || b.lastTs - a.lastTs)
}

/** Where the character looted it most, `Karnor's Castle · Enraged Pawbuster`, for the hover's "Where to get it" when no data source says; undefined when never looted. */
export function lootedWhereText(places: readonly LootedPlace[]): string | undefined {
  const top = places[0]
  return top === undefined ? undefined : [top.zone, top.source ?? ''].filter((p) => p !== '').join(' · ')
}

/** One loot into its place's line: a corpse in a zone at one place (open world, crawl, instance, raid). */
function addLooted(places: Map<string, LootedPlace>, e: LootEvent, at: { zone: string; source: string | undefined; place: DropPlace | undefined }): void {
  const key = `${at.zone.toLowerCase()}|${(at.source ?? '').toLowerCase()}|${at.place ?? ''}`
  let prev = places.get(key)
  if (prev === undefined) {
    prev = { source: at.source, zone: at.zone, count: 0, lastTs: e.ts, ...(at.place === undefined ? {} : { place: at.place }) }
    places.set(key, prev)
  }
  prev.count++
  prev.lastTs = Math.max(prev.lastTs, e.ts)
  const tier = at.place === 'raid' ? raidTier(e.zone) : undefined
  if (tier !== undefined && !(prev.tiers ??= []).includes(tier)) prev.tiers.push(tier)
}

/** `Karnor's Castle · Chest (6 times, last Dec 11)`: a place worded as the wiki's sources are (`dropText`). */
export function lootedPlaceText(p: LootedPlace, dayText: (ts: number) => string): string {
  const day = dayText(p.lastTs)
  return `${dropText(p.zone, p.source, undefined)} (${p.count === 1 ? day : `${String(p.count)} times, last ${day}`})`
}

/** The Distinct mobs card's note when some of the loot came out of a Reward Chest. */
export const rewardChestNote = (chest: number): string | undefined =>
  chest > 0 ? `${chest} from a Reward Chest (no mob)` : undefined

/**
 * The Times looted card's note when stacks make more items than loot lines. The card counts lines
 * (`2 Bone Chips` is one loot); the Loot table's Times looted column counts each stack's size, so the
 * card says the table's number too, and the two never show one label with two numbers unexplained
 * (Malkil's log, 2026-12-05: Spiderling Silk 706 lines, 990 items).
 */
export function stackedItemsNote(events: readonly { count?: number }[]): string | undefined {
  const items = events.reduce((n, e) => n + (e.count ?? 1), 0)
  return items > events.length ? `${String(items)} items, stacks counted` : undefined
}

/** The Dropped by column's line when no mob is listed but a chest paid out; else the column's own. */
export const chestOnlyNote = (chest: number): string | undefined =>
  chest > 0 ? `Only from a Reward Chest so far (${chest} ${chest === 1 ? 'payout' : 'payouts'}).` : undefined
