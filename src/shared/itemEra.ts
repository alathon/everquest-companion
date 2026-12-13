// shared/itemEra.ts - WHICH EXPANSION AN ITEM BELONGS TO, for the Loot tab's era filter and chip
// (owner, 2026-12-09: "He wants to optionally limit by era": tell the Kunark items in what you
// looted and hold from the classic ones). Pure, relative imports.
//
// A different question from "is it in era today" (`planner/era.ts` layeredVerdict): that one bends
// to the clock and the player's log; this one names the expansion the item came with, so a Kunark
// item stays "Kunark" after Kunark opens.
//
// THE RULE, strongest witness first:
//   1. The item page's own era banner (`ItemDbEntry.eraTag`), when it names an expansion
//      (`eraFromTag`: Classic, Sky, Temple... are classic; Kunark, Chardok, Epics are Kunark).
//      A banner that names none but the wiki marks out of era (FearHateRevamp, HoleVP, Unknown)
//      leaves the item unknown: the revamps stand in classic zones, so the zones below would
//      call them classic, which is the one reading known to be wrong.
//   2. Else its drop sources: each source's zones by the zone table's own era (never the log's
//      "met" lift: a classic zone the player stood in is still classic), and, for a source whose
//      zones name none, the dropper's own banner. Every expansion found is kept, so an item that
//      drops in both a classic and a Kunark zone is both.
//   3. Else unknown (absent): a crafted or quest item with no banner says nothing.

import { ERA_ORDER, eraBadge, eraFromTag, eraRank, expansionOfEra, zoneExpansion, type Era } from './planner/era'
import { zoneEntryFromCatalog } from './zones'
import { EXPANSIONS, expansionById, type ExpansionId } from './expansions'

export interface ItemEraSource {
  /** the zones the source names, as the catalog or the item page spells them */
  zones: readonly string[]
  /** the dropper's own era banner, when the data carries it */
  eraTag?: string
}

export interface ItemEra {
  /** the expansions the item belongs to, release order; never empty */
  eras: Era[]
  /** which witness decided: the item page's banner, or its drop sources */
  basis: 'page' | 'drops'
}

function sourceEras(s: ItemEraSource): Era[] {
  const fromZones: Era[] = []
  for (const z of s.zones) {
    const era = zoneEntryFromCatalog(z)?.era
    if (era !== undefined) fromZones.push(era)
  }
  if (fromZones.length > 0) return fromZones
  const fromMob = s.eraTag === undefined ? null : eraFromTag(s.eraTag)
  return fromMob === null ? [] : [fromMob]
}

/** The item's expansions by the rule above, or undefined when nothing names one. */
export function itemEra(eraTag: string | undefined, sources: readonly ItemEraSource[]): ItemEra | undefined {
  if (eraTag !== undefined && eraTag.trim() !== '') {
    const named = eraFromTag(eraTag)
    if (named !== null) return { eras: [named], basis: 'page' }
    if (eraBadge(eraTag) === 'out') return undefined
  }
  const found = new Set<Era>()
  for (const s of sources) for (const e of sourceEras(s)) found.add(e)
  if (found.size === 0) return undefined
  return { eras: ERA_ORDER.filter((e) => found.has(e)), basis: 'drops' }
}

/** The side content among the drop zones, and whether a classic zone is one of them. */
function dropReleases(sources: readonly ItemEraSource[]): { side: ExpansionId[]; classic: boolean } {
  const zones = new Set(sources.flatMap((s) => s.zones.map(zoneExpansion)))
  const side = [...zones].filter((id) => id !== null).filter((id) => expansionById(id)?.era === undefined)
  return { side, classic: zones.has('classic') }
}

/**
 * THE SAME RULE AS RELEASES, for a tab's Era menu (`shared/eraView.ts`): `itemEra`'s answer, with two
 * things an era cannot say. SIDE CONTENT: a drop zone of Nektropos Castle is that release, though its
 * pages carry a Classic banner. LAYER 3 (`opens`, `main/planner/eraDerive.ts eraOpensAt`): an item no
 * banner and no zone places, whose recipe, quest or set page opened with a step. Empty is unknown.
 */
export function itemExpansions(eraTag: string | undefined, sources: readonly ItemEraSource[], opens?: Era): readonly ExpansionId[] {
  const { side, classic } = dropReleases(sources)
  const found = itemEra(eraTag, sources)
  if (found === undefined) return side.length > 0 ? side : [opens ?? null].map(expansionOfEra).filter((id) => id !== null)
  const named = found.eras.map(expansionOfEra).filter((id) => id !== null)
  if (side.length === 0) return named
  if (found.basis === 'drops') return [...named, ...side]
  if (found.eras[0] !== 'classic') return named
  // A Classic banner over drops in the side content's zones alone says nothing the zones do not.
  return classic ? [...named, ...side] : side
}

/** Does the item belong to this expansion? Unknown belongs to none. */
export function itemInEra(eras: readonly Era[] | undefined, era: Era): boolean {
  return eras?.includes(era) === true
}

/** The latest expansion an item belongs to, when that is later than classic (the row's chip). */
export function laterEraOf(eras: readonly Era[] | undefined): Era | undefined {
  let last: Era | undefined
  for (const e of eras ?? []) if (last === undefined || eraRank(e) > eraRank(last)) last = e
  return last === 'classic' ? undefined : last
}

/** The era filter's value: every era, or one expansion. */
export type EraFilter = 'all' | Era

/** The expansions the era filter offers, release order: each release that opens a ladder step
 *  (`EXPANSIONS[].era`) and is in play for the player (Velious, unannounced, only once ticked), stopping at the first step
 *  not in play. */
export function eraFilterChoices(inPlay: (id: ExpansionId) => boolean): Era[] {
  const out: Era[] = []
  for (const x of EXPANSIONS) {
    if (x.era === undefined) continue
    if (!inPlay(x.id)) break // leaving a step out leaves out every later one (as `currentEraAt` walks it)
    if (!out.includes(x.era)) out.push(x.era)
  }
  return out
}

/** A stored filter value read back: an era the choices still hold, else every era. */
export function eraFilterOf(raw: unknown, choices: readonly Era[]): EraFilter {
  return typeof raw === 'string' && (choices as readonly string[]).includes(raw) ? (raw as Era) : 'all'
}

/** The filter as a row predicate: undefined when it keeps everything. */
export function eraRowFilter(filter: EraFilter, erasOf: (item: string) => readonly Era[] | undefined): ((item: string) => boolean) | undefined {
  if (filter === 'all') return undefined
  return (item) => itemInEra(erasOf(item), filter)
}
