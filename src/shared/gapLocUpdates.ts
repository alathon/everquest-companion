// shared/gapLocUpdates.ts — an NPC page that states no spawn point while the player's own log has one
// (owner, 2026-11-28: "let's make sure any missing data points we notify the user to get/gather").
// The log places an NPC when a `/loc` sits beside a hail or con of it (gaps_locs.rs `mobLocs`); a page
// whose `|location` holds no numbers (`MobEntry.loc` absent: empty, `?`, `Various`) gets an Update page
// row: a merchant's on Merchants, a named NPC's on Mobs. Copy reads the live page and fills its empty
// `location` (gapPageMerge.ts, MobCopyDialog), as every Mobs and Merchants Copy does.
//
// NEVER A GUESS. The row is made only when exactly one page can be the NPC: the only page of the name,
// else the one whose `|zone` is the zone of the `/loc`; and that page's `|zone`, when it states one,
// names that zone. A Mobs row is for a NAMED NPC only (`namedNpc`): a named NPC stands where
// it stands, while `a kobold`'s points are wherever the player met one, and its page lists spawn areas
// the log cannot vouch for. A name that already has a Mobs or Merchants row (a quest giver's missing
// quests, a trader the wiki lists as a mob) is left alone: one row per name, and that row's Copy fills
// the location too.

import type { GapDomain, GapRow } from './gaps'
import { pagesByMob } from './gapMobPage'
import { gapMobKey } from './gapMemo'
import { zoneKey } from './zones'
import { isNamed } from './planner/itemSupply'
import { rareSpawn, type ConRow } from './planner/namedVerdict'

/** An NPC page with no spawn point, and the `/loc` points the log has for it. */
export interface LocUpdate {
  /** The wiki page. */
  page: string
  /** The zone the `/loc` points were read in, as the log printed it. */
  zone: string
  /** `/loc` order (y, x, z), as gaps_locs.rs serves them. */
  points: number[][]
}

/** A mob the log placed (gaps_locs.rs `serve`). */
interface Placed {
  mob: string
  zone: string
  points: number[][]
}

/** The catalog fields this reads (`MobEntry`). */
export interface NpcPage {
  name: string
  page: string
  otherNames?: string[]
  zones?: string[]
  loc?: readonly unknown[]
  merchant?: true
  /** The page's `|level` as stated (gapLevelUpdates.ts). */
  level?: string
}

/**
 * A named NPC, by its name (planner/itemSupply.ts `isNamed`): no `a`, `an` or `the`, and not a
 * capitalised word before lowercase mob words. The game writes some common mobs with no article
 * (`Orc centurion`, `Ice boned skeleton` in the owner's /con lines), so the article alone is not enough.
 */
export const namedNpc = (name: string): boolean => !/^(a|an|the)\s/i.test(name.trim()) && isNamed(name)

/**
 * The Gaps tab's named test, one for every row: a named NPC by its name (`namedNpc`), or a rare spawn
 * by the player's own cons in that zone (`namedVerdict.ts rareSpawn`: "- a rare creature -" on a con; the game's
 * word for a rare spawn, which an `a`/`an` name can be). A con without the marker changes nothing.
 */
export const namedOrRareNpc = (name: string, zone: string, cons: readonly ConRow[] | undefined): boolean =>
  namedNpc(name) || rareSpawn(name, cons, zone).rare === true

/** The one page that can be this NPC met in `zone`, or none when that cannot be told. */
export function pageFor<P extends NpcPage>(pages: readonly P[] | undefined, zone: string): P | undefined {
  if (pages === undefined || pages.length === 0) return undefined
  const here = zoneKey(zone)
  const names = (p: P): boolean => here !== '' && (p.zones ?? []).some((z) => zoneKey(z) === here)
  const inZone = pages.filter(names)
  const page = pages.length === 1 ? pages[0] : inZone.length === 1 ? inZone[0] : undefined
  // A page that names its zones must name this one: else the `/loc` was beside another NPC of the name.
  if (page === undefined || ((page.zones ?? []).length > 0 && !names(page))) return undefined
  return page
}

/** The row: an Update page on Merchants or Mobs, its zone the `/loc`'s, its job the page's location. */
function locRow(domain: GapDomain, m: Placed, page: string): GapRow {
  const n = m.points.length
  return {
    domain,
    name: m.mob,
    kinds: [],
    count: n,
    first: '',
    last: '',
    details: { samples: [], ...(m.zone === '' ? {} : { zones: { entries: [{ name: m.zone, n }], distinct: 1 } }) },
    locUpdate: { page, zone: m.zone, points: m.points }
  }
}

/** The page a placed NPC's row is for: its one page, stating no spawn point, a named NPC's or a rare spawn's unless a merchant's. */
function pageWithoutLoc(m: Placed, pages: ReadonlyMap<string, readonly NpcPage[]>, cons: readonly ConRow[] | undefined): NpcPage | undefined {
  const page = pageFor(pages.get(gapMobKey(m.mob)), m.zone)
  if (page === undefined || (page.loc?.length ?? 0) > 0) return undefined
  return page.merchant === true || namedOrRareNpc(m.mob, m.zone, cons) ? page : undefined
}

/**
 * The location rows: each NPC the log placed whose one page states no spawn point. `has` says whether
 * the snapshot already holds a row of that domain and name.
 */
export function locUpdateRows(placed: readonly Placed[] | undefined, catalog: readonly NpcPage[], has: (domain: GapDomain, name: string) => boolean, cons?: readonly ConRow[]): GapRow[] {
  if (placed === undefined || placed.length === 0) return []
  const pages = pagesByMob(catalog)
  const out: GapRow[] = []
  for (const m of placed) {
    if (m.points.length === 0 || has('mob', m.mob) || has('merchant', m.mob)) continue
    const page = pageWithoutLoc(m, pages, cons)
    if (page !== undefined) out.push(locRow(page.merchant === true ? 'merchant' : 'mob', m, page.page))
  }
  return out
}

/** `(-791, 173, -12), (10, -21, 3)`: the points shown to the player, height included, `?` for none (owner,
 *  2026-11-28: coordinates shown "(x, y, z)" in brackets). Display only: the page's `|location` takes
 *  two numbers (wikiPage.ts `locationText`). */
export const locPointsText = (points: readonly number[][]): string =>
  points.map((p) => `(${String(p[0])}, ${String(p[1])}, ${p.length > 2 && Number.isFinite(p[2]) ? String(p[2]) : '?'})`).join(', ')

/** Why the row is an update, in the chip's words. */
export function locUpdateWhy(u: LocUpdate): string {
  const n = u.points.length
  return `The wiki page for ${u.page} gives no /loc point. Your log has ${n === 1 ? 'one' : String(n)}${u.zone === '' ? '' : ` in ${u.zone}`}: ${locPointsText(u.points)}. Copy reads the page and fills its location if it is empty; if it holds words, it hands you the line to paste.`
}
