// shared/mobLoot.ts — what a mob page lists under `|known_loot` from the loot ledger: each item on how
// many corpses, a drop group's members folded into the group line (owner's 2026-10-21 ruling, on the
// page since 2026-11-10: his A kobold (Rathe Mountains) page listed every rusty weapon), and, for a row
// whose page is titled with its zone, only that zone's loot (owner, 2026-11-10: "we shouldn't be
// pulling in loot from other 'a kobold (zone)' to ours"). The same zone test keeps such a row's kill
// factions and its kill count (the rates' denominator) to its zone (2026-11-28: revision 200710 of
// that page carried the archived Warrens kobolds' factions, coin and kills). Pure; wikiPage.ts rates the lines.

import { foldZoneTally, type GapRow } from './gaps'
import { groupOfItem, type DropGroups } from './gapDrops'
import { itemBaseName } from './itemStats'
import { mobSourceOf } from './rewardChest'
import type { LootEvent } from './types'
import { killsFor, type KillMap } from './kills'
import { zoneBaseName } from './zones'

/** One `|known_loot` line's facts: the item or group, and the corpses it dropped from. */
export interface MobLootLine {
  item: string
  drops: number
  /** The line is a drop group's (`[[Rusty Weapons]]`), its members folded. */
  group?: true
}

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()
/** An item at any tier is one item (owner, 2026-10-19): `Rusty Sword +4` is `Rusty Sword`. */
const itemKey = (name: string): string => itemBaseName(name).toLowerCase()
/** One corpse: a loot line per copy of an item prints the same second from the same corpse. */
const corpseOf = (e: LootEvent): string => `${String(e.ts)}|${(e.source ?? '').toLowerCase()}`

interface Seen {
  item: string
  group?: true
  corpses: Set<string>
}

/**
 * The zone a zone-titled row's page is titled with (`zoneTitledPage`: the zone it was named in most,
 * tiers folded), lower-cased; undefined for any other row, or one named in no zone.
 */
function titleZone(row: GapRow): string | undefined {
  if (row.zoneTitled !== true || row.details.zones === undefined) return undefined
  return foldZoneTally(row.details.zones).entries[0]?.name.toLowerCase()
}

/**
 * Whether a fact placed in `zone` belongs on this row's page: always for a plain row; for a row whose
 * page is titled with its zone (`zoneTitled`: `A kobold (Rathe Mountains)`), only a fact from that zone,
 * any tier (owner, 2026-11-10: "we shouldn't be pulling in loot from other 'a kobold (zone)' to ours").
 * A fact with no zone is left out of such a row. Loot lines and kill-faction pairs both ask this.
 */
export function inTitleZone(row: GapRow): (zone: string | undefined) => boolean {
  if (row.zoneTitled !== true) return () => true
  const top = titleZone(row)
  return (zone) => top !== undefined && zone !== undefined && zone !== '' && zoneBaseName(zone).toLowerCase() === top
}

/** Whether a loot line is this row's mob: the name, and for a zone-titled row the zone too (`inTitleZone`). */
function ownLoot(row: GapRow): (e: LootEvent) => boolean {
  const placed = inTitleZone(row)
  return (e) => {
    const mob = mobSourceOf(e)
    if (mob === undefined || !same(mob, row.name)) return false
    return placed(e.zone)
  }
}

/** A looted name as the page lists it: its drop group when the wiki has one (`[[Rusty Weapons]]`), else the item (`{{:Item}}`). */
function lootedAs(groups: DropGroups | undefined): (item: string) => { item: string; group?: true } {
  const groupOf = groups === undefined ? () => undefined : groupOfItem(groups)
  return (item) => {
    const group = groupOf(item)
    return group === undefined ? { item: itemBaseName(item) } : { item: group, group: true }
  }
}

/** The ledger's loot of the row's mob, by the name the page lists it under, each corpse once. */
function ledgerLoot(row: GapRow, loot: readonly LootEvent[], filedAs: (item: string) => { item: string; group?: true }): Map<string, Seen> {
  const mine = ownLoot(row)
  const byItem = new Map<string, Seen>()
  for (const e of loot) {
    if (!mine(e)) continue
    const as = filedAs(e.item)
    // A group's rate is the corpses that dropped ANY member (gapDrops.ts, review D2).
    const seen = byItem.get(itemKey(as.item)) ?? { ...as, corpses: new Set<string>() }
    seen.corpses.add(corpseOf(e))
    byItem.set(itemKey(as.item), seen)
  }
  return byItem
}

const line = (item: string, drops: number, group: true | undefined): MobLootLine => ({ item, drops, ...(group === true ? { group: true as const } : {}) })

/** The row's served drop tally when every entry is this page's: a plain row, or a zone-titled row named in its title zone alone. */
function dropsPlaced(row: GapRow): readonly { name: string; n: number }[] {
  const all = row.details.drops?.entries ?? []
  if (row.zoneTitled !== true) return all
  const zones = row.details.zones === undefined ? undefined : foldZoneTally(row.details.zones)
  return zones?.distinct === 1 && titleZone(row) !== undefined ? all : []
}

/** What the ledger looted from the mob, by base item or group, on how many corpses, A to Z. */
export function mobLoot(row: GapRow, loot: readonly LootEvent[], groups?: DropGroups): MobLootLine[] {
  const filedAs = lootedAs(groups)
  const byItem = ledgerLoot(row, loot, filedAs)
  const out = new Map([...byItem].map(([k, v]) => [k, line(v.item, v.corpses.size, v.group)]))
  // The row's own drop list names what the ledger may not hold (lines, not corpses: no better count).
  // It is one tally per NAME, over every zone the name was filed in, with no zone per line, so a
  // zone-titled row met in more than one zone cannot place its entries: there it would hand back
  // exactly the items the zone test above left out (another zone's loot on this zone's page).
  for (const d of dropsPlaced(row)) {
    const as = filedAs(d.name)
    if (!byItem.has(itemKey(as.item))) out.set(itemKey(as.item), line(as.item, (out.get(itemKey(as.item))?.drops ?? 0) + d.n, as.group))
  }
  return [...out.values()].sort((a, b) => a.item.localeCompare(b.item))
}

/**
 * A zone-titled row's kills, the drop rates' denominator: the kill index counts by NAME across every
 * zone and archived log (the 2026-11-10 A kobold (Rathe Mountains) page rated its loot over 137 kills,
 * 19 of them Warrens kobolds), so the row's own death tally stands in. The engine files a mention of
 * such a name only where no page of it covers the zone, so that tally is this page's when the row was
 * named in one zone and the tally is whole (not cut at its cap). Else 0: the lines go unrated.
 */
export function titledKills(row: GapRow): number {
  const zones = row.details.zones === undefined ? undefined : foldZoneTally(row.details.zones)
  const killers = row.details.killers
  if (zones?.distinct !== 1 || killers === undefined || killers.entries.length < killers.distinct) return 0
  return killers.entries.reduce((n, e) => n + e.n, 0)
}

/**
 * The kill-faction pairs of the row's mob that belong on its page. The engine keeps one pair per
 * (mob, faction) with the zone it was last seen in, and the archive joins the same way, so a name
 * killed in two zones carries both zones' factions. A row whose page is titled with its zone takes
 * only the pairs last seen there (owner, 2026-11-28: every Copy text must stand on its own; the
 * archived Warrens kobolds' Clan Kolbok, Heretics, High Guard of Erudin and Kerra Isle are no Rathe
 * Mountains kobold's). `elsewhere`: a pair of this name was left out for its zone.
 */
export function ownFactions<T extends { mob: string; zone?: string }>(row: GapRow, all: readonly T[]): { here: T[]; elsewhere: boolean } {
  const placed = inTitleZone(row)
  const named = all.filter((m) => same(m.mob, row.name))
  const here = named.filter((m) => placed(m.zone))
  return { here, elsewhere: here.length < named.length }
}

/**
 * The player's own killing blows on the row's mob (its `killed by` tally). A kill of your own prints
 * its faction lines whether or not it pays experience (owner's log, 2026-10-19: 1,657 of 4,525 own
 * kills with no experience line printed faction lines), so it proves none as a credited kill does;
 * a gray mob never credits.
 */
function ownKills(row: GapRow, pets: readonly string[] = []): number {
  // `pets`: the player's own pets' kills too, for the LOOT rule only: their corpses are the player's
  // to loot. Never for factions: a pet's kill while the player is feigned moves no faction (owner,
  // 2026-10-22: "Pets killing faction, while i'm Feign Death, don't give faction"), so a pet kill with
  // no faction lines proves nothing; faction lines seen at any kill prove them on their own.
  const mine = new Set(['you', ...pets.map((p) => p.toLowerCase())])
  return (row.details.killers?.entries ?? []).filter((e) => mine.has(e.name.toLowerCase())).reduce((n, e) => n + e.n, 0)
}

/**
 * The rates' denominator and the two own-kill counts. Only the player's own killing blows prove "no
 * factions". An experience-credited kill does not: a pet's kill while the player is feigned pays
 * experience and moves no faction (owner's log, 2026-10-23: Gonekn killed Guard S`Tal, "You gain
 * experience!", no faction line; owner: "this is dangerous to say None when it's not none"), and
 * `X died.` never says whose kill it was. A zone-titled row counts only what it can place
 * (`titledKills`): a faction pair left out for its zone may be one this zone's kills moved too, and a
 * row named in several zones cannot say its kills were this zone's, so neither "none" is proven.
 */
export function killCounts(row: GapRow, kills: KillMap, pets: readonly string[] | undefined, factionsElsewhere: boolean): { kills: number; credited: number; ownKills: number } {
  const titled = row.zoneTitled === true
  const placed = titled ? titledKills(row) : (killsFor(kills, row.name)?.count ?? 0)
  return { kills: placed, credited: factionsElsewhere ? 0 : ownKills(row), ownKills: titled && placed === 0 ? 0 : ownKills(row, pets) }
}
