// shared/levelingGuideZones.ts — the Leveling guide's zone filters (owner, 2026-11-28, Part B2;
// requirements/leveling-zones.md): hidden zones, the wishlist filter, merged difficulty versions,
// and (2026-11-29) raid zones left out.
// Pure. Filters work on the rows, so the heatmap, the route and the ranked list all follow them.
//
// NAMES: the guide shows the game's printed names. A typed name finds a zone by its own name, or by
// any spelling `zones.ts` knows for it (aliases, the mob catalog's names); the fold is the mockup's
// (lowercase, a leading "the " dropped, everything but letters and digits removed).

import type { GoldRow, GuideData, LevelRow, MoteRow } from './levelingGuide'
import { baseZoneName, zoneKind } from './levelingGuide'
import { zoneKey as raidZoneKey } from './planner/itemSupply'
import { zoneBaseName, zoneEntryFor, zoneEntryFromCatalog, zoneKey } from './zones'

export function foldZoneText(s: string): string {
  return s
    .toLowerCase()
    .trim()
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]+/g, '')
}

/** Hidden when the zone itself or its base zone (all difficulty versions) is on the list. */
export function isHiddenZone(zone: string, hidden: readonly string[]): boolean {
  return hidden.includes(zone) || hidden.includes(baseZoneName(zone))
}

/** Every printed name in the rows, and every base name, sorted. */
export function guideZoneNames(data: GuideData): string[] {
  const out = new Set<string>()
  for (const rows of [data.levels, data.gold, data.motes]) {
    for (const r of rows) {
      out.add(r[0])
      out.add(baseZoneName(r[0]))
    }
  }
  return [...out].sort((a, b) => a.localeCompare(b))
}

export interface ZoneMatch {
  zone: string
  /** the typed text, when it was another spelling rather than the zone's own name */
  via: string | null
}

const sameZone = (a: string, b: string): boolean => {
  const ea = zoneEntryFor(a)
  return ea !== null && ea.short === zoneEntryFor(b)?.short
}

/** The zone a typed name means among `names` (the guide's printed names); a base name wins. */
export function resolveZoneText(text: string, names: readonly string[]): ZoneMatch | null {
  const f = foldZoneText(text)
  if (f === '') return null
  const own = names.find((z) => foldZoneText(z) === f)
  if (own !== undefined) return { zone: own, via: null }
  const entry = zoneEntryFor(text) ?? zoneEntryFromCatalog(text)
  if (entry === null) return null
  const hits = names.filter((z) => sameZone(z, entry.name))
  const zone = hits.find((z) => zoneBaseName(z) === z) ?? hits[0]
  return zone === undefined ? null : { zone, via: text.trim() }
}

/** What the search box offers: each name, and each other spelling that leads to one of them. */
export function zoneSuggestions(names: readonly string[]): { text: string; zone: string }[] {
  const out = names.map((z) => ({ text: z, zone: z }))
  const seen = new Set(names.map(foldZoneText))
  for (const z of names) {
    if (zoneBaseName(z) !== z) continue
    const entry = zoneEntryFor(z)
    for (const alias of [entry?.name ?? '', ...(entry?.aliases ?? [])]) {
      if (alias === '' || seen.has(foldZoneText(alias))) continue
      seen.add(foldZoneText(alias))
      out.push({ text: alias, zone: z })
    }
  }
  return out
}

// ---- wishlist ---------------------------------------------------------------------------------

export interface WishDrop {
  item: string
  mob: string
}

/** A wished item and where the data says it drops (mob and the wiki's zone spellings). */
export interface WishSource {
  item: string
  sources: readonly { mob: string; zones: readonly string[] }[]
}

export type WishIndex = ReadonlyMap<string, WishDrop[]>

/** One key per zone, from any spelling: the map stem when zones.ts knows it, else the fold. */
function zoneJoinKey(name: string, catalog: boolean): string {
  const entry = catalog ? zoneEntryFromCatalog(name) : zoneEntryFor(name)
  return entry ? entry.short : `?${zoneKey(name)}`
}

/** Wishes by drop zone; one line per item per zone, its first mob. */
export function wishZoneIndex(wishes: readonly WishSource[]): WishIndex {
  const out = new Map<string, WishDrop[]>()
  const add = (zone: string, drop: WishDrop): void => {
    const k = zoneJoinKey(zone, true)
    const list = out.get(k) ?? []
    if (!list.some((d) => d.item === drop.item)) list.push(drop)
    out.set(k, list)
  }
  for (const w of wishes) {
    for (const s of w.sources) for (const z of s.zones) add(z, { item: w.item, mob: s.mob })
  }
  return out
}

export function wishesFor(zone: string, index: WishIndex): WishDrop[] {
  return index.get(zoneJoinKey(zone, false)) ?? []
}

// ---- the filter -------------------------------------------------------------------------------

export interface GuideZoneFilter {
  hidden: readonly string[]
  /** only zones where a wished item drops */
  wishOnly: boolean
  wishes: WishIndex
  /** difficulty versions folded into the base zone */
  merge: boolean
  /** leave raid zones out (`isGuideRaidZone`) */
  excludeRaid?: boolean
  /** the raid roster's whole zones, `raidFactsOf(targets).zones` */
  raidZones?: ReadonlySet<string>
}

/**
 * A raid zone, for "Exclude raid zones" (owner, 2026-11-29: "Perhaps we need to have a checkbox for
 * Exclude raid?"). The app's one notion of a raid zone is the raid roster's (`raidFactsOf`: a zone
 * the roster files whole, today the Planes of Fear, Hate and Sky), in every difficulty version. A
 * Dungeon Crawl in one ("The Plane of Hate - Group") is a group or solo instance, not a raid, and
 * stays. The log prints no raid tag on a zone name.
 */
export function isGuideRaidZone(zone: string, raidZones: ReadonlySet<string>): boolean {
  return zoneKind(zone) !== 'DC' && raidZones.has(raidZoneKey(baseZoneName(zone)))
}

/** The rows without hidden (or, asked, wishless or raid) zones, versions merged when asked. */
export function filterGuideData(data: GuideData, f: GuideZoneFilter): GuideData {
  const raid = f.excludeRaid === true ? (f.raidZones ?? new Set<string>()) : null
  const keep = (zone: string): boolean =>
    !isHiddenZone(zone, f.hidden) &&
    (!f.wishOnly || wishesFor(zone, f.wishes).length > 0) &&
    (raid === null || !isGuideRaidZone(zone, raid))
  const name = (zone: string): string => (f.merge ? baseZoneName(zone) : zone)
  return {
    levels: data.levels.filter((r) => keep(r[0])).map((r): LevelRow => [name(r[0]), r[1], r[2], r[3], r[4]]),
    gold: data.gold.filter((r) => keep(r[0])).map((r): GoldRow => [name(r[0]), r[1], r[2], r[3], r[4], r[5]]),
    motes: data.motes.filter((r) => keep(r[0])).map(([zone, ...rest]): MoteRow => [name(zone), ...rest]),
    dc: data.dc
  }
}
