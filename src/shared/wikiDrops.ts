// shared/wikiDrops.ts — the wiki's drop database as the app reads it: GET `action=eqldrops`, read
// schema 2 (owner, 2026-11-29: "sure we can consume that data, just as long as we don't lose value";
// requirements/drop-db-submit.md). Shown NEXT TO the app's own per-kill figures, never instead of
// them. Main parses and folds (main/wikiDrops.ts); the mob page renders (features/mobs/MobWikiDrops.tsx).
//
// WHAT A ROW IS (the wiki's EQLClientData source, `DropObservationSummary::project`, read
// 2026-11-29): explicit-corpse loot reports grouped by zone, NPC, item and instance (normal / raid /
// unknown apart; server and tier merged). `reports` is this item's report count, `totalReports`
// every eligible report for the same zone/NPC/instance. Their ratio (`reportShare`) is a SHARE OF
// REPORTED LOOT, not a chance per kill: kills feed no public number, and a corpse with three items
// is three reports. The screen says so in its words ("Wiki: 12% of 340 reported drops").
//
// THE NPC FILTER IS EXACT and the wiki stores the name with its first letter upper-cased
// (`titleClaim`: underscores to spaces, runs of space folded, first letter upper), so the log's
// `a gnoll pup` is asked as `A gnoll pup`.
//
// WHICH ROWS COUNT: the database keeps each zone, NPC name and instance apart, and an EQ name can be
// nine mobs in nine zones ("a bandit"). When the mob page knows its zone and the database has
// reports there, only those count; otherwise every zone's reports for the name count, and the
// caption names the zones. Within the kept rows an item's reports and the denominators add up (each
// zone/NPC/instance's total once), so the share stays "this item's reports over all loot reported
// off it". An item's `+N` variants fold onto one line, as the page's own rows do (`itemTierKey`,
// the shared twin of the renderer's `itemCountKey`). Electron-free.

import { itemTierKey } from './itemStats'
import { zoneKey } from './zones'

/** One public drop-database entry, the fields the app uses. */
export interface WikiDropRow {
  zone: string
  npc: string
  item: string
  /** `normal`, `raid` or `unknown` (the log cannot tell the first two apart). */
  instance: string
  /** Reports of this item in its zone/NPC/instance. */
  reports: number
  /** Every eligible report in the same zone/NPC/instance: the share's denominator. */
  totalReports: number
  /** Distinct wiki accounts that reported it. */
  contributors: number
}

/** One item's figure on the mob page. */
export interface WikiShare {
  /** The item as the first report spelled it. */
  item: string
  /** The counting key (`+N` stripped, lower case), the same key the page's own rows fold by. */
  key: string
  reports: number
  /** All loot reported off this mob in the kept zones: the share's denominator. */
  total: number
}

/** The mob's whole answer, render-ready. */
export interface WikiDropShares {
  total: number
  /** The zones whose reports count, as the wiki names them. */
  zones: string[]
  /** Zones with reports for this name left out because the page names another zone. */
  otherZones: number
  /** Every item, most reported first. */
  items: WikiShare[]
}

/**
 * What main answers the mob page. `off`: the player's switch is off, nothing was asked. `ok`: the
 * folded figures for the asked names (total 0: nobody reported loot off this mob yet).
 * `unavailable`: the wiki could not be reached or said its database is unavailable, and nothing
 * was cached.
 */
export type WikiDropsReply =
  | { state: 'off' }
  | { state: 'ok'; shares: WikiDropShares; fetchedAt: number }
  | { state: 'unavailable' }

/** The names main accepts in one read: the mob's own name and its wiki page title. */
export const WIKI_DROPS_MAX_NAMES = 2
/** The wiki's filter limit, in characters; also the cap on the page zone main is handed. */
export const WIKI_DROPS_NAME_MAX = 256

/** A name as the wiki's drop database stores it: `a gnoll pup` -> `A gnoll pup`. */
export function wikiNpcTitle(name: string): string {
  const s = name.replace(/_/g, ' ').replace(/ +/g, ' ').trim()
  return s === '' ? '' : s.charAt(0).toUpperCase() + s.slice(1)
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)
const count = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null)

/** One wire row, or null when a field is missing or the counts cannot be a share. */
function parseRow(raw: unknown): WikiDropRow | null {
  if (raw === null || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const zone = str(r.zone)
  const npc = str(r.npc)
  const item = str(r.item)
  const reports = count(r.reports)
  const totalReports = count(r.totalReports)
  if (zone === null || npc === null || item === null || reports === null || totalReports === null) return null
  if (reports < 1 || totalReports < reports) return null
  return { zone, npc, item, instance: str(r.instance) ?? 'unknown', reports, totalReports, contributors: count(r.contributors) ?? 0 }
}

/**
 * The rows of one `action=eqldrops` answer, or null when it is no usable schema-2 summary (an API
 * error such as `eqldrops-unavailable`, `available: false`, another schema). A row missing a field
 * or with counts that cannot be a share is skipped, never guessed at.
 */
export function parseWikiDrops(json: unknown): WikiDropRow[] | null {
  const body = json !== null && typeof json === 'object' ? (json as { eqldrops?: unknown }).eqldrops : null
  if (body === null || typeof body !== 'object') return null
  const b = body as { schemaVersion?: unknown; available?: unknown; rows?: unknown }
  if (b.schemaVersion !== 2 || b.available !== true || !Array.isArray(b.rows)) return null
  const out: WikiDropRow[] = []
  for (const raw of b.rows as unknown[]) {
    const row = parseRow(raw)
    if (row !== null) out.push(row)
  }
  return out
}

/** The page's zone field, split: `Lower Guk`, `Befallen, Lake Rathetear`; `Various` names none. */
function pageZoneKeys(zone: string | undefined): Set<string> {
  const out = new Set<string>()
  for (const z of (zone ?? '').split(',')) {
    const k = zoneKey(z.trim())
    if (k !== '' && z.trim().toLowerCase() !== 'various') out.add(k)
  }
  return out
}

/** The rows for one mob, folded to one figure per item (see the header, "WHICH ROWS COUNT"). */
export function wikiDropShares(rows: readonly WikiDropRow[], pageZone?: string): WikiDropShares {
  const want = pageZoneKeys(pageZone)
  const here = rows.filter((r) => want.has(zoneKey(r.zone)))
  const kept = here.length > 0 ? here : rows
  const allZones = new Set(rows.map((r) => r.zone))
  const zones = [...new Set(kept.map((r) => r.zone))]
  const scopes = new Map<string, number>()
  for (const r of kept) scopes.set(JSON.stringify([r.zone, r.npc, r.instance]), r.totalReports)
  let total = 0
  for (const t of scopes.values()) total += t
  const byKey = new Map<string, WikiShare>()
  for (const r of kept) {
    const key = itemTierKey(r.item)
    const had = byKey.get(key)
    if (had) had.reports += r.reports
    else byKey.set(key, { item: r.item, key, reports: r.reports, total })
  }
  const items = [...byKey.values()].sort((a, b) => b.reports - a.reports || a.item.localeCompare(b.item))
  return { total, zones, otherZones: allZones.size - zones.length, items }
}

/** `12%`, `2.5%`, `<0.1%`: whole numbers from 10%, one decimal below, as the wiki writes rates. */
export function formatShare(reports: number, total: number): string {
  if (total <= 0) return '0%'
  const pct = (100 * reports) / total
  if (pct >= 10) return `${Math.round(pct)}%`
  if (pct < 0.1) return '<0.1%'
  return `${pct.toFixed(1)}%`
}

/** The row's words: `Wiki: 12% of 340 reported drops`. Never a per-kill claim. */
export function wikiShareText(s: Pick<WikiShare, 'reports' | 'total'>): string {
  return `Wiki: ${formatShare(s.reports, s.total)} of ${s.total.toLocaleString('en-US')} reported drops`
}

/** The tooltip under it: what was counted, and what it is not. */
export function wikiShareTooltip(s: Pick<WikiShare, 'reports' | 'total'>, zones: readonly string[]): string {
  const where = zones.length > 0 ? ` in ${zones.join(', ')}` : ''
  return `${s.reports.toLocaleString('en-US')} of ${s.total.toLocaleString('en-US')} loot reports off this mob${where} in the wiki's drop database - a share of reported loot, not a chance per kill`
}
