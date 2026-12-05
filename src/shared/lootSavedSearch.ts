// lootSavedSearch.ts — a saved loot search: part of an item name, a zone, part of a mob name.
// The settings an Overview "Loot search" widget stores, and what it draws: how many matching items
// you have looted, and the newest few. Pure.
//
// Plan Phase 2 (plans/2026-11-27-overview-widgets.md): "Loot filtered to one zone". The Recent
// drops card shows everything; this widget follows one item, one zone or one mob, so a farmer can
// keep "Bone Chips" or "everything in Crushbone" in view. A destroy is not a drop (as on Recent
// drops), and stacks count by their size.

import { lootItemMatcher, lootSearchTerms, type LootSearchClauses } from './lootSearch'
import type { LootEvent } from './types'
import { isDestroyed } from './lootDisposition'

export interface LootSavedSearch extends LootSearchClauses {
  /** The name the player gave the widget; '' names it from the search. */
  title: string
  /** Part of an item name, any case; '' is any item. */
  item: string
  /** A zone, exactly as the log names it (any case); '' is any zone. */
  zone: string
  /** Part of a mob name, any case; '' is any mob. */
  mob: string
  /** How many drops the widget lists. */
  rows: number
}

export const LOOT_SEARCH_ROW_CHOICES = [3, 5, 8, 12] as const
const DEFAULT_ROWS = 5
const MAX_TEXT = 80
const MAX_TITLE = 40

export function defaultLootSavedSearch(): LootSavedSearch {
  return { title: '', item: '', zone: '', mob: '', rows: DEFAULT_ROWS }
}

const textOf = (v: unknown, max: number): string => (typeof v === 'string' ? v.slice(0, max) : '')

/** Any stored value to a loot search. Never throws. */
export function normalizeLootSavedSearch(raw: unknown): LootSavedSearch {
  const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const rows = typeof r.rows === 'number' && Number.isFinite(r.rows) ? Math.min(12, Math.max(1, Math.round(r.rows))) : DEFAULT_ROWS
  const clauses = Array.isArray(r.clauses) ? r.clauses.filter((v): v is string => typeof v === 'string').map((v) => textOf(v, MAX_TEXT)) : undefined
  const search = clauses === undefined ? {} : { clauses, mode: r.mode === 'all' ? 'all' as const : 'any' as const }
  return { ...search, title: textOf(r.title, MAX_TITLE), item: textOf(r.item, MAX_TEXT), zone: textOf(r.zone, MAX_TEXT), mob: textOf(r.mob, MAX_TEXT), rows }
}

/**
 * The Loot tab's current filters as a new widget's settings ("Pin to Overview", owner 2026-11-28):
 * its search box as the item, and the zone its slice is cut to (null: any zone). The slice's time
 * range has no field here, so the widget counts the whole log, as every Loot search does.
 */
export function lootSearchFromTab(tab: { query: string; zoneName: string | null } & LootSearchClauses): LootSavedSearch {
  return normalizeLootSavedSearch({ ...defaultLootSavedSearch(), item: tab.query.trim(), clauses: tab.clauses, mode: tab.mode, zone: (tab.zoneName ?? '').trim() })
}

/** The widget's name: the player's own, else the words of the search ("Loot: bone chips in Crushbone"). */
export function lootSearchLabel(s: LootSavedSearch): string {
  if (s.title.trim() !== '') return s.title.trim()
  const item = lootSearchTerms(s.item, s.clauses).join(s.mode === 'all' ? ' AND ' : ' OR ')
  const parts: string[] = [item === '' ? 'all items' : item]
  if (s.mob.trim() !== '') parts.push(`from ${s.mob.trim()}`)
  if (s.zone.trim() !== '') parts.push(`in ${s.zone.trim()}`)
  return item === '' && parts.length === 1 ? 'Loot' : `Loot: ${parts.join(' ')}`
}

export interface LootSearchRow {
  id: string
  ts: number
  item: string
  source?: string
  zone?: string
  count: number
}

export interface LootSearchView {
  /** Items looted that match, stacks counted by their size. */
  looted: number
  /** The newest matches, newest first. */
  rows: LootSearchRow[]
}

/**
 * The matching drops: every loot event (oldest first, the `loot` module's order) whose item, zone
 * and mob match; destroys left out. One pass from the newest.
 */
export function lootSearchView(history: readonly LootEvent[], s: LootSavedSearch): LootSearchView {
  const matchesItem = lootItemMatcher(s.item, s)
  const zone = s.zone.trim().toLowerCase()
  const mob = s.mob.trim().toLowerCase()
  const rows: LootSearchRow[] = []
  let looted = 0
  for (let i = history.length - 1; i >= 0; i--) {
    const e = history[i]
    if (isDestroyed(e)) continue
    if (!matchesItem(e.item)) continue
    if (zone !== '' && (e.zone ?? '').toLowerCase() !== zone) continue
    if (mob !== '' && !(e.source ?? '').toLowerCase().includes(mob)) continue
    const count = e.count ?? 1
    looted += count
    if (rows.length < s.rows) rows.push({ id: `${String(e.ts)}|${String(i)}`, ts: e.ts, item: e.item, source: e.source, zone: e.zone, count })
  }
  return { looted, rows }
}

/** Every zone the loot history names, once each whatever its case (the first spelling), by name:
 *  the Zone box's choices. */
export function lootZonesOf(history: readonly LootEvent[]): string[] {
  const zones = new Map<string, string>()
  for (const e of history) {
    if (e.zone === undefined || e.zone === '') continue
    const k = e.zone.toLowerCase()
    if (!zones.has(k)) zones.set(k, e.zone)
  }
  return [...zones.values()].sort((a, b) => a.localeCompare(b))
}
