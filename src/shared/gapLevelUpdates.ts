// shared/gapLevelUpdates.ts — an NPC page with no level while the player's own /con has one, and the
// "needs a look" asks beside it (owner, 2026-11-28: "if I con something we should store details about
// its level range"; "let's make sure any missing data points we notify the user to get/gather").
//
// The engine keeps every conned mob's least and most level per zone (gaps_cons.rs `mobCons`). A page
// whose `|level` states no number gets an "Add level to page" row, on Merchants or Mobs as the page is,
// modelled on the location row (gapLocUpdates.ts): the same one page per name and zone, nothing for a
// name the engine already serves a row for. Its Copy reads the live page and fills `level` only when
// it is empty (gapPageMerge.ts): the draft holds the level and nothing else (and the location, on a
// row that is the location row too).
//
// NAMED OR GENERIC. A named NPC (`namedNpc`; or a con called it a rare creature, `namedOrRareNpc`) is one
// creature: one con states its level. A generic mob's page states its kind's range, and one con is one
// of them: its row needs GENERIC_MIN_CONS cons in that zone, says the range is the player's cons, and
// never carries a location (a generic mob's points are wherever the player met one).
//
// THE ASKS. A row carries `lookFor`, what the player could still gather for that page: a named NPC's
// page with no spawn point and no /loc of the player's beside it, or no level and no con. Where no
// other row stands for the page, the loc ask is a row of its own with no Copy (`lookHint`): only a con
// in that zone counts as having met it there.

import type { GapDomain, GapRow } from './gaps'
import { pagesByMob } from './gapMobPage'
import { gapMobKey } from './gapMemo'
import { zoneKey } from './zones'
import { locUpdateRows, namedOrRareNpc, pageFor, type NpcPage } from './gapLocUpdates'
import type { MobCon } from './zoneTallies'
import type { DropsFromUpdate } from './gapDropsFromUpdates'

/** Cons of a generic mob before its page is offered a range: one con is one of its kind. */
export const GENERIC_MIN_CONS = 3

/** A page with no level, and what the player's cons in one zone said. */
export interface LevelUpdate {
  page: string
  /** The zone as the log printed it (its tiers folded into one tally). */
  zone: string
  min: number
  max: number
  /** Cons counted. */
  n: number
  /** A generic mob: the range is the player's cons of its kind. */
  generic: boolean
}

/** A page lacking a spawn point the player can gather (no Copy: nothing to paste yet). */
export interface LookHint {
  page: string
  zone: string
}

/** A mob the log placed (gaps_locs.rs `serve`). */
interface Placed {
  mob: string
  zone: string
  points: number[][]
}

/** The page's template with only `level` and `location` filled (wikiPage.ts writes `|location` from the points: two numbers each). */
export type FieldBlock = (level: string, points: readonly number[][]) => string

/** `23` or `23-25`, as the wiki writes a range (unspaced, four times in five). */
export const levelText = (u: Pick<LevelUpdate, 'min' | 'max'>): string => (u.min === u.max ? String(u.min) : `${String(u.min)}-${String(u.max)}`)

const statesLevel = (p: NpcPage): boolean => /\d/.test(p.level ?? '')
const statesLoc = (p: NpcPage): boolean => (p.loc?.length ?? 0) > 0
const domainOf = (p: NpcPage): GapDomain => (p.merchant === true ? 'merchant' : 'mob')

/** One name's cons in one zone, its tiers folded. */
interface ZoneCons {
  mob: string
  zone: string
  min: number
  max: number
  n: number
  rare: boolean
}

/**
 * An Adaptive tier's mobs are levelled to the player: measured on the owner's cons (2026-11-28), a
 * mob's range in an Adaptive tier overlapped its untiered range 17 times in 28, Refined 163 in 185,
 * Awakened 34 in 39, Fused 23 in 27 (the rest a level or two apart). The others fold in.
 */
const ADAPTIVE = /\(adaptive\)\s*$/i

/** The cons by (name, zone), tiers folded (zoneKey), an Adaptive tier's left out. */
function consByZone(cons: readonly MobCon[]): ZoneCons[] {
  const out = new Map<string, ZoneCons>()
  for (const c of cons) {
    if (ADAPTIVE.test(c.zone)) continue
    const key = `${gapMobKey(c.mob)}|${zoneKey(c.zone)}`
    const had = out.get(key)
    out.set(
      key,
      had === undefined
        ? { mob: c.mob, zone: c.zone, min: c.min, max: c.max, n: c.n, rare: c.rare === true }
        : { ...had, min: Math.min(had.min, c.min), max: Math.max(had.max, c.max), n: had.n + c.n, rare: had.rare || c.rare === true }
    )
  }
  return [...out.values()]
}

/** What one page's cons say, by page title; a page two zones' cons point at is left out (which zone is it?). */
interface PageCons {
  page: NpcPage
  cons: ZoneCons
}

function consByPage(cons: readonly MobCon[], pages: ReadonlyMap<string, readonly NpcPage[]>): Map<string, PageCons> {
  const out = new Map<string, PageCons>()
  const twice = new Set<string>()
  for (const c of consByZone(cons)) {
    const page = pageFor(pages.get(gapMobKey(c.mob)), c.zone)
    if (page === undefined) continue
    if (out.has(page.page)) twice.add(page.page)
    out.set(page.page, { page, cons: c })
  }
  for (const t of twice) out.delete(t)
  return out
}

/** Named by its name, or a con in that zone called it a rare creature (`namedOrRareNpc`, the one Gaps test). */
const isNamed = (c: ZoneCons): boolean => namedOrRareNpc(c.mob, c.zone, [c])

/** The level the page lacks, from the cons; undefined when the page states one or a generic mob has too few cons. */
function levelOf(p: PageCons): LevelUpdate | undefined {
  if (statesLevel(p.page)) return undefined
  const generic = !isNamed(p.cons)
  if (generic && p.cons.n < GENERIC_MIN_CONS) return undefined
  return { page: p.page.page, zone: p.cons.zone, min: p.cons.min, max: p.cons.max, n: p.cons.n, generic }
}

const LOC_ASK = (name: string): string => `location (/loc beside ${name}, then hail it)`
const LEVEL_ASK = (name: string): string => `level (/con ${name})`

/** A row for one page: an update of its level, or the loc ask alone. */
function pageRow(domain: GapDomain, c: ZoneCons, extra: Partial<GapRow>): GapRow {
  return {
    domain,
    name: c.mob,
    kinds: [],
    count: c.n,
    first: '',
    last: '',
    details: { samples: [], ...(c.zone === '' ? {} : { zones: { entries: [{ name: c.zone, n: c.n }], distinct: 1 } }) },
    ...extra
  }
}

/** The location rows with their page's level joined in, or its level asked for. */
function withLevels(locs: readonly GapRow[], byPage: ReadonlyMap<string, PageCons>, catalog: ReadonlyMap<string, readonly NpcPage[]>): GapRow[] {
  return locs.map((row) => {
    const u = row.locUpdate
    if (u === undefined) return row
    const conned = byPage.get(u.page)
    const level = conned === undefined ? undefined : levelOf(conned)
    if (level !== undefined && !level.generic) return { ...row, levelUpdate: level }
    const page = pageFor(catalog.get(gapMobKey(row.name)), u.zone)
    return page !== undefined && !statesLevel(page) && conned === undefined ? { ...row, lookFor: [LEVEL_ASK(row.name)] } : row
  })
}

/**
 * Every NPC page row the log can fill or ask for: the location rows (gapLocUpdates.ts) with their
 * level, the level rows, and the loc asks. `has` says whether the snapshot already holds a row of that
 * domain and name.
 */
export function npcPageRows(placed: readonly Placed[] | undefined, cons: readonly MobCon[] | undefined, catalog: readonly NpcPage[], has: (domain: GapDomain, name: string) => boolean): GapRow[] {
  const pages = pagesByMob(catalog)
  const byPage = consByPage(cons ?? [], pages)
  const locs = withLevels(locUpdateRows(placed, catalog, has, cons), byPage, pages)
  const taken = new Set(locs.flatMap((r) => (r.locUpdate === undefined ? [] : [r.locUpdate.page])))
  const isPlaced = new Set((placed ?? []).filter((p) => p.points.length > 0).map((p) => gapMobKey(p.mob)))
  const out = [...locs]
  for (const p of byPage.values()) {
    if (taken.has(p.page.page) || has('mob', p.cons.mob) || has('merchant', p.cons.mob)) continue
    const row = conRow(p, isPlaced.has(gapMobKey(p.cons.mob)))
    if (row !== undefined) out.push(row)
  }
  return out
}

/** A conned page's row: its level, else the loc ask alone; undefined when it lacks neither. */
function conRow(p: PageCons, placed: boolean): GapRow | undefined {
  const domain = domainOf(p.page)
  const level = levelOf(p)
  // A named NPC's (or a merchant's) page with no spawn point, met in that zone, and no /loc beside it.
  const asksLoc = !statesLoc(p.page) && (isNamed(p.cons) || p.page.merchant === true) && !placed
  if (level !== undefined) return pageRow(domain, p.cons, { levelUpdate: level, ...(asksLoc && !level.generic ? { lookFor: [LOC_ASK(p.cons.mob)] } : {}) })
  return asksLoc ? pageRow(domain, p.cons, { lookHint: { page: p.page.page, zone: p.cons.zone }, lookFor: [LOC_ASK(p.cons.mob)] }) : undefined
}

/** The asks as one sentence's tail: ` Still to gather: a /loc beside it.` ('' with none). */
export function lookForText(row: Pick<GapRow, 'lookFor'>): string {
  const asks = row.lookFor ?? []
  return asks.length === 0 ? '' : ` Still to gather: ${asks.join('; ')}.`
}

/** Why the row is a level update, in the chip's words. */
export function levelUpdateWhy(u: LevelUpdate, row: Pick<GapRow, 'lookFor'> = {}): string {
  const where = u.zone === '' ? '' : ` in ${u.zone}`
  const cons = u.n === 1 ? 'Your /con says' : `Your ${String(u.n)} /cons say`
  const range = u.generic ? ` (the range of the ones you conned; the real range may be wider)` : ''
  return `The wiki page for ${u.page} gives no level. ${cons} ${levelText(u)}${where}${range}. Copy reads the page and fills its level if it is empty.${lookForText(row)}`
}

/** A location row's level, added to its why: the same Copy fills both. */
export function levelAlsoWhy(u: LevelUpdate): string {
  return `Its level is empty too: your /con says ${levelText(u)}, and the same Copy fills it.`
}

/** Why a look row asks for a /loc: no Copy, only what to do next time. */
export function lookHintWhy(h: LookHint, name: string): string {
  return `The wiki page for ${h.page} gives no spawn point, and your log has no /loc beside ${name}${h.zone === '' ? '' : ` in ${h.zone}`}. Next time: stand beside it, /loc, then hail it.`
}

/**
 * The draft a level row's Copy merges into the live page: the template with the level, and the
 * location when the row is the location row too. Nothing else, so the merge touches nothing else.
 */
export function levelDraft(row: Pick<GapRow, 'levelUpdate' | 'locUpdate'>, block: FieldBlock): string {
  const u = row.levelUpdate
  return block(u === undefined ? '' : levelText(u), row.locUpdate?.points ?? [])
}

/**
 * A level row's Copy: only its level (and location, on the location row too), so the page merge
 * fills nothing else; a look row's words, having nothing to paste. Undefined for any other row.
 */
export function pageFieldDraft(row: Pick<GapRow, 'name' | 'levelUpdate' | 'locUpdate' | 'lookHint'>, block: FieldBlock): string | undefined {
  if (row.levelUpdate !== undefined) return levelDraft(row, block)
  return row.lookHint === undefined ? undefined : `${lookHintWhy(row.lookHint, row.name)}\n`
}

/** What a location, level or look row still asks the player to gather (wikiPage.ts `stillNeeded`); undefined for any other row. */
export function pageFieldNeeds(row: Pick<GapRow, 'locUpdate' | 'levelUpdate' | 'lookHint' | 'lookFor'>): string[] | undefined {
  return row.locUpdate === undefined && row.levelUpdate === undefined && row.lookHint === undefined ? undefined : (row.lookFor ?? [])
}

/** The row fields of an NPC or item page that exists and lacks one thing (gaps.ts `GapRow` takes them). */
export interface PageFieldRow {
  /** A Merchants or Mobs row for an NPC page that states no level, with the player's /con levels. */
  levelUpdate?: LevelUpdate
  /** A Merchants or Mobs row with nothing to paste yet: the page lacks a spawn point the player can gather. */
  lookHint?: LookHint
  /** What the player could still gather for the row's page, in plain words. */
  lookFor?: string[]
  /** A Drops row for an item page that names no mob under dropsfrom (gapDropsFromUpdates.ts). */
  dropsFromUpdate?: DropsFromUpdate
}
