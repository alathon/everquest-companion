// dropObs/titles.ts — the canonical wiki page for an event's zone, NPC and item (`zoneTitle`,
// `npcTitle`, `itemTitle` of schema 1; docs/community/requirements/drop-db-submit.md, 2026-11-29).
// Pure: the committed data is handed in, so tests build it from small fixtures.
//
// A TITLE IS SENT ONLY WHEN OUR DATA NAMES ONE PAGE FOR CERTAIN. A wrong title files a report under
// another page, which is worse than none, so every rule here answers "no title" when in doubt:
//
//   * ITEM: the name without its ` +N` / ` +N (Exaltation)` tier, case folded (the app's item key),
//     against every item page's title, its `|itemname`, and the wiki redirects that land on it
//     (`otherNames`). Exactly one page, or no title.
//   * NPC: the name by `mobKey` (case, apostrophe glyphs, a copy number) against every mob page's
//     `|name`, its title and its redirects. One page that lists the event's zone (or lists no zone
//     at all, when it is the only page) is the title; two pages of one name are told apart only by
//     the zone, and only when exactly one of them lists it. Otherwise no title: `a bandit` in a
//     zone none of its pages names is no page of ours.
//   * ZONE: a page in the wiki's `Zones` category (wikiPages.json), matched by its exact title, else
//     by the zone fold (`zoneKey`: case, a leading "The", a tier tail) when exactly one zone page
//     folds the same, else through the hand-checked alias tables (`ZONE_ALIASES`, and the zone
//     table's names for the place). `Chardok` folds onto two pages (Pre- and Post-Revamp): none.
//
// Titles never enter an event's ID (events.ts), and an event already sent is never rebuilt
// (drain.ts sends the batch in flight as it was saved), so a title cannot turn a resend into a
// conflict on this install.

import { mobKey } from '../../shared/mobKey'
import { zoneKey, zoneSpellingsFor } from '../../shared/zones'
import { zoneRedirectTarget } from '../../shared/gapWikiZone'
import { stripFormatChars } from '../../shared/wikiTitle'

/** One item record of items.json, as far as titles go. */
export interface TitleItem {
  page: string
  name?: string
  otherNames?: readonly string[]
}

/** One mob record of mobs.json, as far as titles go. */
export interface TitleMob {
  page: string
  name: string
  otherNames?: readonly string[]
  zones?: readonly string[]
  categoryZones?: readonly string[]
  raidZones?: readonly string[]
}

export interface TitleData {
  /** items.json `items`: key → record. */
  items: Readonly<Record<string, TitleItem>>
  mobs: readonly TitleMob[]
  /** Titles of the wiki's zone pages. */
  zonePages: readonly string[]
}

export interface TitleResolver {
  zone(zone: string): string | undefined
  npc(npc: string, zone: string): string | undefined
  item(item: string): string | undefined
}

/** What the wiki's title check refuses (`ObservationPayload::optionalTitle`, EQLClientData, read
 *  2026-12-04): any of `[ ] { } < > | # ~ :`, or a leading `.`. It rejects the WHOLE event for such a
 *  title (`invalid-title`), and a rejected event is never resent, so the title is left off and the
 *  event goes without it. The colon also keeps out every other namespace (`Template:Thing`); 155
 *  item pages carry one (`Spell: Aegolism`, `Coldain History: Volume I`). */
const WIKI_REFUSES = /[[\]{}<>|#~:]|^\./

/** The schema's name limit; a longer title is left off, the event still goes. */
const MAX_TITLE = 230

const sendable = (title: string): string | undefined => {
  const t = stripFormatChars(title)
  return t !== '' && t.length <= MAX_TITLE && !WIKI_REFUSES.test(t) ? t : undefined
}

/** `Shin Greaves +3 (Exaltation)` → `shin greaves`: the name every tier of an item shares. */
export function itemTitleKey(item: string): string {
  return item
    .trim()
    .replace(/\s*\+(10|[0-9])(?:\s*\(Exaltation\))?$/i, '')
    .trim()
    .toLowerCase()
}

/** key → the distinct pages it names. */
type Index = Map<string, Set<string>>

function add(index: Index, key: string, page: string): void {
  if (key === '') return
  const pages = index.get(key)
  if (pages === undefined) index.set(key, new Set([page]))
  else pages.add(page)
}

const only = (pages: ReadonlySet<string> | undefined): string | undefined => (pages?.size === 1 ? [...pages][0] : undefined)

/** Every key the zone answers to: its own fold and the zone table's other names for the place. */
function zoneKeys(zone: string): Set<string> {
  return new Set([zone, ...zoneSpellingsFor(zone)].map(zoneKey).filter((k) => k !== ''))
}

/** Every name an item page answers to (its key, title, `|itemname`, redirects) → the pages. */
function itemIndex(records: TitleData['items']): Index {
  const items: Index = new Map()
  for (const [key, rec] of Object.entries(records)) {
    for (const name of [key, rec.page, rec.name ?? '', ...(rec.otherNames ?? [])]) add(items, itemTitleKey(name), rec.page)
  }
  return items
}

/** The zone keys a mob page lists, from its zone, category and raid fields. */
function pageZones(m: TitleMob, into: Set<string>): Set<string> {
  for (const z of [...(m.zones ?? []), ...(m.categoryZones ?? []), ...(m.raidZones ?? [])]) {
    const k = zoneKey(z)
    if (k !== '') into.add(k)
  }
  return into
}

export function createTitleResolver(data: TitleData): TitleResolver {
  const items = itemIndex(data.items)

  const mobs: Index = new Map()
  const mobZones = new Map<string, Set<string>>()
  for (const m of data.mobs) {
    for (const name of [m.name, m.page, ...(m.otherNames ?? [])]) add(mobs, mobKey(name), m.page)
    mobZones.set(m.page, pageZones(m, mobZones.get(m.page) ?? new Set<string>()))
  }

  const zoneExact = new Set(data.zonePages)
  const zoneFold: Index = new Map()
  for (const page of data.zonePages) add(zoneFold, zoneKey(page), page)

  function zone(raw: string): string | undefined {
    const name = raw.trim()
    if (name === '') return undefined
    if (zoneExact.has(name)) return sendable(name)
    const folded = only(zoneFold.get(zoneKey(name)))
    if (folded !== undefined) return sendable(folded)
    // A hand-checked alias (`EverQuest Legends Tutorial` → `Tutorial Zone`), when its page is a zone page.
    const alias = zoneRedirectTarget(name)
    if (alias !== undefined && zoneExact.has(alias)) return sendable(alias)
    // The zone table's other names for the place (`The Ruins of Old Paineel` → `The Hole`): one page or none.
    const pages = new Set<string>()
    for (const k of zoneKeys(name)) for (const p of zoneFold.get(k) ?? []) pages.add(p)
    const hit = only(pages)
    return hit === undefined ? undefined : sendable(hit)
  }

  const npcMemo = new Map<string, string | undefined>()
  function npc(name: string, where: string): string | undefined {
    const memoKey = `${name}\u0000${where}`
    if (npcMemo.has(memoKey)) return npcMemo.get(memoKey)
    const pages = mobs.get(mobKey(name))
    let hit: string | undefined
    if (pages !== undefined) {
      const keys = zoneKeys(where)
      const here = [...pages].filter((p) => [...(mobZones.get(p) ?? [])].some((k) => keys.has(k)))
      if (here.length === 1) hit = here[0]
      else if (here.length === 0 && pages.size === 1) {
        // The only page of the name, and it names no zone at all: nothing says it is elsewhere.
        const lone = [...pages][0]
        if ((mobZones.get(lone)?.size ?? 0) === 0) hit = lone
      }
    }
    const out = hit === undefined ? undefined : sendable(hit)
    npcMemo.set(memoKey, out)
    return out
  }

  function item(name: string): string | undefined {
    const hit = only(items.get(itemTitleKey(name)))
    return hit === undefined ? undefined : sendable(hit)
  }

  return { zone, npc, item }
}
