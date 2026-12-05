// shared/gapDropsFromUpdates.ts — an item page with no "dropped by" while the player looted it from a
// mob (owner, 2026-11-28: "let's make sure any missing data points we notify the user to get/gather").
//
// Main says what each looted item's own page names under `|dropsfrom` (gapItemMobs.ts): an empty list
// is a page that names no mob at all. Such a page gets one Drops row, "Add dropped-by to page", whose
// Copy is the field as the wiki writes it (WIKI.md, `zoneBlocks`): each zone the player looted it in,
// a blank line, then `* [[Mob]]` per mob, from the player's own loot lines only. A line with no zone or
// no mob (a Reward Chest) is left out: every line pasted stands on a loot of the player's.
//
// Not offered: a mote (drops from anything, gapDrops.ts `anyMobDrop`), an item looted from GLOBAL_MOBS
// or more mobs (a server-wide drop, which the page says in words, not as a mob list), and a member of
// a drop group (`Rusty Weapons`: the mob pages list the group, and the item's page is not a mob list).
// Measured on the owner's logs (2026-11-28): 40 looted items with such a page, 22 of them group members
// (Rusty Dagger, Cloth Shirt, Fine Steel Dagger), 20 left (Stone Silk, Key of the Swarm, Bronze Tonfa).

import type { GapRow } from './gaps'
import { anyMobDrop, groupOfItem, type DropGroups, type ItemMobs } from './gapDrops'
import { itemBaseName } from './itemStats'
import { mobSourceOf } from './rewardChest'
import { spanStamps, widen, type Span } from './gapTimes'
import type { LootEvent } from './types'
import type { DropSeen } from './wikiPage'
import type { GiftSeen } from './gapNpcGifts'
import { wikiZoneLink } from './gapWikiZone'

/** Mobs an item was looted from before it reads as a server-wide drop (gapDrops.ts uses the same bar). */
const GLOBAL_MOBS = 10

/** An item page that names no mob under `|dropsfrom` (`GapRow.dropsFromUpdate`), or lacks its giver (gapGiftUpdates.ts). */
export interface DropsFromUpdate {
  /** The item, as its page is found (the base name: `+N` dropped). */
  page: string
  /** The row adds only the NPC that handed it over (gapGiftUpdates.ts): the page may name its mobs already. */
  giftOnly?: true
}

const keyOf = (item: string): string => itemBaseName(item).toLowerCase()

interface Looted {
  item: string
  corpses: Set<string>
  mobs: Map<string, number>
  zones: Map<string, number>
  span?: Span
}

function addLoot(by: Map<string, Looted>, e: LootEvent, mob: string, zone: string): void {
  const key = keyOf(e.item)
  const l = by.get(key) ?? { item: itemBaseName(e.item), corpses: new Set<string>(), mobs: new Map<string, number>(), zones: new Map<string, number>() }
  const corpse = `${String(e.ts)}|${mob.toLowerCase()}`
  if (!l.corpses.has(corpse)) {
    l.corpses.add(corpse)
    l.mobs.set(mob, (l.mobs.get(mob) ?? 0) + 1)
    l.zones.set(zone, (l.zones.get(zone) ?? 0) + 1)
  }
  l.span = widen(l.span, e.ts)
  by.set(key, l)
}

const tally = (m: ReadonlyMap<string, number>): { entries: { name: string; n: number }[]; distinct: number; all: string[] } => {
  const entries = [...m].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name))
  return { entries: entries.slice(0, 8), distinct: entries.length, all: entries.map((e) => e.name) }
}

/** The Drops rows: each looted item whose own page names no mob. Absent `itemMobs` (main not answered yet): none. */
export function dropsFromRows(loot: readonly LootEvent[], itemMobs: ItemMobs | undefined, groups: DropGroups = {}): GapRow[] {
  if (itemMobs === undefined) return []
  const grouped = groupOfItem(groups)
  // An item whose page names no mob, neither a mote nor a drop group's member.
  const wanted = (item: string): boolean => itemMobs.get(keyOf(item))?.length === 0 && !anyMobDrop(item) && grouped(item) === undefined
  const by = new Map<string, Looted>()
  for (const e of loot) {
    const mob = mobSourceOf(e) ?? ''
    const zone = e.zone ?? ''
    if (mob !== '' && zone !== '' && wanted(e.item)) addLoot(by, e, mob, zone)
  }
  const rows: GapRow[] = []
  for (const l of by.values()) {
    const mobs = new Set([...l.mobs.keys()].map((m) => m.toLowerCase()))
    if (mobs.size >= GLOBAL_MOBS) continue
    rows.push({
      domain: 'drop',
      name: l.item,
      kinds: ['looted'],
      count: l.corpses.size,
      ...spanStamps(l.span),
      details: { samples: [], sources: tally(l.mobs), zones: tally(l.zones) },
      dropsFromUpdate: { page: l.item }
    })
  }
  return rows.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

/** Why the row is an update, in the chip's words. */
export function dropsFromWhy(row: GapRow): string {
  const mobs = row.details.sources?.distinct ?? 0
  return `The page for ${row.name} names no mob under dropsfrom. You looted it from ${mobs === 1 ? (row.details.sources?.entries[0]?.name ?? 'a mob') : `${String(mobs)} mobs`}: Copy gives the field from your own loot lines; if the field holds words, add the lines under them.`
}

/**
 * `dropsfrom`: `[[Zone]]`, a blank line and its mobs, per zone, zones and mobs A to Z (wikiPage.ts `itemPage` too).
 * An NPC that hands it over follows its zone's mobs, with its words (gapNpcGifts.ts; WIKI.md, "Item handed out by an NPC").
 */
export function zoneBlocks(byZone: ReadonlyMap<string, readonly string[]>, given: readonly GiftSeen[] = []): string {
  const zones = [...new Set([...byZone.keys(), ...given.map((g) => g.zone)])].sort((a, b) => a.localeCompare(b))
  const blocks = zones.map((zone) => {
    const mobs = [...new Set(byZone.get(zone) ?? [])].filter((m) => m !== '').sort((a, b) => a.localeCompare(b)).map((m) => `* [[${m}]]`)
    const list = [...mobs, ...given.filter((g) => g.zone === zone).map((g) => `* [[${g.npc}]] - ${g.words}`)].join('\n')
    // A zone with no mob (a Reward Chest payout) stands alone, as the wiki's own zone-only blocks do (Tasty Candy).
    return zone === '' ? list : list === '' ? wikiZoneLink(zone) : `${wikiZoneLink(zone)}\n\n${list}`
  })
  return `\n\n${blocks.join('\n\n')}\n`
}

/** The loot lines that name a zone and a mob, by zone, each mob by its page title. */
function lootByZone(drops: readonly DropSeen[], mobPage?: (name: string) => string | undefined): Map<string, string[]> {
  const byZone = new Map<string, string[]>()
  for (const d of drops) {
    if (d.zone === '' || d.mob === '') continue
    byZone.set(d.zone, [...(byZone.get(d.zone) ?? []), mobPage?.(d.mob) ?? d.mob])
  }
  return byZone
}

/**
 * The row's Copy: `|dropsfrom` from the player's loot lines that name a zone and a mob, then the NPC
 * that handed it over (gapGiftUpdates.ts), each mob and NPC by its page title.
 */
export function dropsFromText(drops: readonly DropSeen[], mobPage?: (name: string) => string | undefined, gifts: readonly GiftSeen[] = []): string {
  return `|dropsfrom = ${zoneBlocks(lootByZone(drops, mobPage), gifts.map((g) => ({ ...g, npc: mobPage?.(g.npc) ?? g.npc })))}`
}
