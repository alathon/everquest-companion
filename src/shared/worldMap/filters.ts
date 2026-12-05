// shared/worldMap/filters.ts — what the World map shows, narrowed by the player (owner, 2026-12-04: "we need
// more filter options to display stuff on the overlay map"). Pure.
//
// The filters narrow the plan's open steps, so the bubbles' counts and ready arcs, the route and the side
// panel all follow; the bubbles keep their size and spot (the layout reads every open step), so the map
// does not jump while the player types. Zones the search or the level range sets aside are dimmed:
//   search      every word in a step's text (its line, NPC, zone, quests, what it lacks) or in a zone's
//               name; with the Wish list on, a wished item's name finds the zones it drops in
//   kind        hand in, kill, loot or buy, talk, combine, other (none picked: every kind)
//   ready       only the steps ready now
//   quests      only these plan quests (none picked, or none still in the plan: every quest)
//   level       zones whose typical level band (the Leveling tab's) meets the range; a zone with too
//               little level data (most cities) is never set aside, and neither is a step with no zone

import type { ZoneLevelBand } from '../zoneLevels'
import { zoneEntryFromCatalog } from '../zones'
import { WORLD_MIN_EVIDENCE, type WishHere } from './layers'
import type { WorldStep, WorldStepKind } from './steps'

export const WORLD_STEP_KINDS: readonly WorldStepKind[] = ['hand', 'kill', 'item', 'talk', 'combine', 'other']

export const STEP_KIND_LABEL: Readonly<Record<WorldStepKind, string>> = { hand: 'Hand in', kill: 'Kill', item: 'Loot or buy', talk: 'Talk', combine: 'Combine', other: 'Other' }

/** The level fields' bounds. */
export const LEVEL_RANGE = [1, 70] as const

export interface WorldFilter {
  q: string
  kinds: WorldStepKind[]
  ready: boolean
  quests: string[]
  /** zone level range ends; null = open */
  lo: number | null
  hi: number | null
}

export const NO_WORLD_FILTER: WorldFilter = { q: '', kinds: [], ready: false, quests: [], lo: null, hi: null }

function level(v: unknown): number | null {
  if (typeof v !== 'number' || !Number.isFinite(v)) return null
  return Math.min(LEVEL_RANGE[1], Math.max(LEVEL_RANGE[0], Math.round(v)))
}

const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/** The stored filter read back; anything that does not read is off. */
export function readWorldFilter(v: unknown): WorldFilter {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return NO_WORLD_FILTER
  const r = v as Record<string, unknown>
  const kinds = strings(r.kinds).filter((k): k is WorldStepKind => (WORLD_STEP_KINDS as readonly string[]).includes(k))
  return { q: typeof r.q === 'string' ? r.q.slice(0, 80) : '', kinds: [...new Set(kinds)], ready: r.ready === true, quests: [...new Set(strings(r.quests))], lo: level(r.lo), hi: level(r.hi) }
}

/** A level field's text as a level end (blank: open). */
export const levelEnd = (text: string): number | null => (text.trim() === '' ? null : level(Number(text)))

/** The range the player means: ends in order. */
function range(f: WorldFilter): [number, number] | null {
  if (f.lo === null && f.hi === null) return null
  const a = f.lo ?? LEVEL_RANGE[0]
  const b = f.hi ?? LEVEL_RANGE[1]
  return a <= b ? [a, b] : [b, a]
}

/** "Around my level": the range a few levels either side of it. */
export function aroundLevel(lvl: number, by = 5): { lo: number; hi: number } {
  return { lo: Math.max(LEVEL_RANGE[0], lvl - by), hi: Math.min(LEVEL_RANGE[1], lvl + by) }
}

const words = (q: string): string[] => q.toLowerCase().split(/\s+/).filter((w) => w !== '')
const hasAll = (text: string, ws: readonly string[]): boolean => ws.every((w) => text.includes(w))

/** The plan quests a filter still names (a quest taken off the plan no longer narrows anything). */
function questsIn(f: WorldFilter, plan: readonly string[]): Set<string> {
  return new Set(f.quests.filter((q) => plan.includes(q)))
}

/** How many filters in the Filters popover are on (the search box shows itself). */
export function worldFilterCount(f: WorldFilter, plan: readonly string[]): number {
  return Number(f.kinds.length > 0) + Number(f.ready) + Number(questsIn(f, plan).size > 0) + Number(range(f) !== null)
}

/** Any filter on, the search included. */
export const worldFilterOn = (f: WorldFilter, plan: readonly string[]): boolean => words(f.q).length > 0 || worldFilterCount(f, plan) > 0

/** The step kinds the plan has, in the filter's order: only those get a chip. */
export function worldKindsPresent(steps: readonly WorldStep[]): WorldStepKind[] {
  const has = new Set(steps.map((s) => s.kind))
  return WORLD_STEP_KINDS.filter((k) => has.has(k))
}

/** Zone stem -> its typical level band, for the zones the catalog knows well enough (the Where to level floor). */
export function worldBandsByStem(bands: ReadonlyMap<string, ZoneLevelBand>): Map<string, ZoneLevelBand> {
  const out = new Map<string, ZoneLevelBand>()
  for (const [name, band] of bands) {
    const stem = zoneEntryFromCatalog(name)?.short
    if (stem !== undefined && band.n >= WORLD_MIN_EVIDENCE && !out.has(stem)) out.set(stem, band)
  }
  return out
}

export interface FilterCtx {
  plan: readonly string[]
  questName: (page: string) => string
  /** every drawn zone: stem and name */
  zones: readonly { id: string; name: string }[]
  /** zone stem -> typical level band (worldBandsByStem); needed only while a level range is set */
  bands?: ReadonlyMap<string, ZoneLevelBand>
  /** the Wish list layer, when it is on */
  wish?: ReadonlyMap<string, readonly WishHere[]>
}

export interface WorldFiltered {
  steps: WorldStep[]
  /** zones the search or the level range set aside: drawn dim */
  dim: Set<string>
  /** any filter on */
  on: boolean
}

function stepText(s: WorldStep, ctx: FilterCtx, zoneName: ReadonlyMap<string, string>): string {
  const zone = s.zone === null ? '' : (zoneName.get(s.zone) ?? '')
  return [s.verb, s.npc ?? '', s.zoneName ?? '', zone, ...s.quests.map(ctx.questName), ...s.lacks].join('\n').toLowerCase()
}

function levelOk(zone: string | null, r: [number, number] | null, bands: ReadonlyMap<string, ZoneLevelBand> | undefined): boolean {
  if (r === null || zone === null) return true
  const b = bands?.get(zone)
  return b === undefined || (b.typical[1] >= r[0] && b.typical[0] <= r[1])
}

/** The zones the search or the level range set aside, given the zones that kept a step. */
function dimmed(ctx: FilterCtx, ws: readonly string[], r: [number, number] | null, hit: ReadonlySet<string>): Set<string> {
  const dim = new Set<string>()
  for (const z of ctx.zones) {
    const named = hasAll(z.name.toLowerCase(), ws) || (ctx.wish?.get(z.id) ?? []).some((w) => hasAll(w.item.toLowerCase(), ws))
    if (!levelOk(z.id, r, ctx.bands) || (ws.length > 0 && !named && !hit.has(z.id))) dim.add(z.id)
  }
  return dim
}

/** The steps the filters keep, and the zones they dim. */
export function filterWorld(steps: readonly WorldStep[], f: WorldFilter, ctx: FilterCtx): WorldFiltered {
  const ws = words(f.q)
  const r = range(f)
  const qs = questsIn(f, ctx.plan)
  const kinds = new Set(f.kinds)
  if (ws.length === 0 && r === null && qs.size === 0 && kinds.size === 0 && !f.ready) return { steps: [...steps], dim: new Set(), on: false }
  const zoneName = new Map(ctx.zones.map((z) => [z.id, z.name]))
  const kept = steps.filter(
    (s) =>
      (kinds.size === 0 || kinds.has(s.kind)) &&
      (!f.ready || s.ready) &&
      (qs.size === 0 || s.quests.some((q) => qs.has(q))) &&
      levelOk(s.zone, r, ctx.bands) &&
      (ws.length === 0 || hasAll(stepText(s, ctx, zoneName), ws))
  )
  const hit = new Set(kept.flatMap((s) => (s.zone === null ? [] : [s.zone])))
  return { steps: kept, dim: dimmed(ctx, ws, r, hit), on: true }
}
