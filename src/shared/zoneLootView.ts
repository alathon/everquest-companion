// shared/zoneLootView.ts — what the Zone & loot overlay shows of its pack, and when (owner,
// 2026-11-28). PURE: the sections after the chips and the filter, the 10-second reveal of a mob the
// log named while it was hidden, the con and kill events read off the modules, and the short tags.

import type { ConColor } from './conColor'
import { conColorOf } from './conColor'
import type { BoughtRow, MerchantRow, SoldRow } from './crafting'
import type { HailRow } from './hails'
import type { KillMap } from './kills'
import { mobKey } from './planner/itemSupply'
import type { ConsiderRow, TurnInEvent } from './types'
import { ZONE_LOOT_SECTIONS, type ZoneLootConfig, type ZoneLootListId, type ZoneLootMob, type ZoneLootPack, type ZoneLootSort } from './zoneLoot'

/** How long a hidden mob the log just named stays shown (owner: "for 10 s with a countdown"). */
export const REVEAL_MS = 10_000

/** A hidden mob shown for a while because the log named it. */
export interface ZoneLootReveal {
  key: string
  until: number
}

export type HiddenReason = 'hidden' | 'out of era' | 'raid off' | 'rare off' | 'trash off' | 'filter'

/** The filter matches a mob's name or any of its drops' names. Blank matches all. */
export function matchesFilter(m: ZoneLootMob, q: string): boolean {
  const f = q.trim().toLowerCase()
  if (f === '') return true
  return m.name.toLowerCase().includes(f) || m.drops.some((d) => d.name.toLowerCase().includes(f))
}

/** A drop the filter names, so its row opens to show it. */
export function filterHitsDrop(m: ZoneLootMob, q: string): boolean {
  const f = q.trim().toLowerCase()
  return f !== '' && m.drops.some((d) => d.name.toLowerCase().includes(f))
}

/** Why a mob is not drawn in its section, or null when it is. Pins and reveals are the caller's. */
export function hiddenReason(m: ZoneLootMob, cfg: ZoneLootConfig, q: string): HiddenReason | null {
  if (cfg.hidden.includes(m.key)) return 'hidden'
  if (!cfg.showOoe && m.outOfEra) return 'out of era'
  if (!cfg.showRaid && m.section === 'raid') return 'raid off'
  if (!cfg.showRare && m.section === 'rare') return 'rare off'
  if (!cfg.showTrash && m.section === 'trash') return 'trash off'
  if (!matchesFilter(m, q)) return 'filter'
  return null
}

/**
 * How long a kill lights its row. NO EVENT JUMPS (owner, 2026-11-28: "the thing jumping to the mob I
 * kill in the list is annoying"; then no jump on any interaction): a /con or a kill never scrolls
 * the list, opens a row or unfolds a section; it lights the row, and a kill tags it.
 */
export const KILL_LIGHT_MS = 3000

/** Seconds left on a reveal, whole and rounded up; 0 when it is over or there is none. */
export function revealLeft(reveal: ZoneLootReveal | null, now: number): number {
  return reveal ? Math.max(0, Math.ceil((reveal.until - now) / 1000)) : 0
}

/** The reveal a /con or a kill starts: only for a mob that is hidden and not pinned. */
export function revealFor(m: ZoneLootMob, cfg: ZoneLootConfig, q: string, now: number): ZoneLootReveal | null {
  if (cfg.pins.includes(m.key) || hiddenReason(m, cfg, q) === null) return null
  return { key: m.key, until: now + REVEAL_MS }
}

/** A reveal still running at `now`, else null. */
export function liveReveal(reveal: ZoneLootReveal | null, now: number): ZoneLootReveal | null {
  return reveal && reveal.until > now ? reveal : null
}

export interface ZoneLootView {
  /** The four sections in order, or with Categories off the one flat list `all`; an empty one is left out. */
  sections: { id: ZoneLootListId; rows: ZoneLootMob[] }[]
  /** The Hidden list, at the very bottom. */
  hidden: ZoneLootMob[]
  /** Rows shown across the sections (or in the flat list). */
  shown: number
  /** How many of the zone's mobs are out of era (the chip's count). */
  outOfEra: number
}

/**
 * What the log shows the player doing with a mob, from the modules that keep it: `consider` (each
 * mob's newest con; the ring keeps 50 mobs), `kills` (each mob's newest kill), `hails` (each
 * mob's newest hail; the newest 1,000 names), `turnins` (each completed trade window with an NPC)
 * and `crafting`'s merchant rows (each merchant's newest buy or sell). The bought and sold rows
 * count too, for an engine older than the merchant rows: each keeps only its item's newest merchant.
 */
export interface ZoneLootInteractions {
  kills: KillMap
  cons: readonly ConsiderRow[] | null
  hails?: readonly HailRow[]
  trades?: readonly TurnInEvent[]
  bought?: readonly BoughtRow[]
  sold?: readonly SoldRow[]
  merchants?: readonly MerchantRow[]
}

/** Each mob key's newest interaction (log time, ms), under its folded name. */
export function interactionMap(src: ZoneLootInteractions): Map<string, number> {
  const out = new Map<string, number>()
  const put = (name: string, ts: number): void => {
    const k = mobKey(name)
    if (k !== '' && ts > (out.get(k) ?? 0)) out.set(k, ts)
  }
  for (const [k, info] of Object.entries(src.kills)) {
    put(k, info.lastTs)
    if (info.display) put(info.display, info.lastTs)
  }
  for (const r of src.cons ?? []) put(r.mob, r.ts)
  for (const h of src.hails ?? []) put(h.name, h.ts)
  for (const t of src.trades ?? []) put(t.npc, t.ts)
  for (const r of [...(src.bought ?? []), ...(src.sold ?? []), ...(src.merchants ?? [])]) put(r.merchant, r.ts)
  return out
}

/** A mob's newest interaction under its key or any of its other names; 0 when none. */
function lastInteractionOf(m: ZoneLootMob, seen: ReadonlyMap<string, number>): number {
  return Math.max(seen.get(m.key) ?? 0, ...m.aliases.map((a) => seen.get(a) ?? 0))
}

/** Name order on the mob key: article and case folded, so "a fire giant" files under F. */
const byName = (a: ZoneLootMob, b: ZoneLootMob): number => a.key.localeCompare(b.key) || a.name.localeCompare(b.name)

/**
 * THE SORT INSIDE A SECTION (owner, 2026-11-28: "sort the lists by name, level or killed and the
 * user chooses"; then Interaction in place of killed). Out of era always sinks last (the dimmed
 * rows). Level is the top of the range, highest first unless `levelAsc`; a mob with no level sits
 * after those with one either way. Interaction is the newest con, hail, kill or trade first (any zone,
 * `interactionMap`), mobs with none after, by name. Ties fall to name.
 */
export function sortZoneMobs(mobs: readonly ZoneLootMob[], sort: ZoneLootSort, levelAsc: boolean, seen: ReadonlyMap<string, number>): ZoneLootMob[] {
  const keyed = mobs.map((m) => ({ m, k: sort === 'interaction' ? lastInteractionOf(m, seen) : 0 }))
  keyed.sort((x, y) => {
    const a = x.m
    const b = y.m
    if (a.outOfEra !== b.outOfEra) return a.outOfEra ? 1 : -1
    if (sort === 'interaction' && x.k !== y.k) return y.k - x.k
    if (sort === 'level' && a.hi !== b.hi) {
      if (a.hi === null || b.hi === null) return a.hi === null ? 1 : -1
      return levelAsc ? a.hi - b.hi : b.hi - a.hi
    }
    return byName(a, b)
  })
  return keyed.map((x) => x.m)
}

/** What the log is doing to the list right now: a running reveal, and each mob's newest interaction. */
export interface ZoneLootLive {
  reveal: ZoneLootReveal | null
  /** `interactionMap`: the Interaction sort reads it. */
  seen?: ReadonlyMap<string, number>
}

/**
 * The sections and the Hidden list after the chips, the filter, the pins and a running reveal, each
 * in the config's sort. CATEGORIES OFF (owner, 2026-11-28: "if they don't want, it will just lump it
 * all together in a single category"): the same rows as one list `all` in the same sort, so a
 * section no longer groups them; each row keeps its kind as a tag (`flatTag`). A mob on the Hidden
 * list stays out of the flat list too: the Hidden fold at the bottom stays.
 */
export function zoneLootView(pack: ZoneLootPack, cfg: ZoneLootConfig, q: string, live: ZoneLootLive = { reveal: null }): ZoneLootView {
  const { reveal, seen = new Map<string, number>() } = live
  const revealed = (m: ZoneLootMob): boolean => reveal?.key === m.key
  const shows = (m: ZoneLootMob): boolean => (!cfg.hidden.includes(m.key) || revealed(m)) && (cfg.pins.includes(m.key) || revealed(m) || hiddenReason(m, cfg, q) === null)
  const sorted = sortZoneMobs(pack.mobs, cfg.sort, cfg.levelAsc, seen)
  const lists: ZoneLootListId[] = cfg.categories ? [...ZONE_LOOT_SECTIONS] : ['all']
  const sections = lists
    .map((id) => ({ id, rows: sorted.filter((m) => (id === 'all' || m.section === id) && shows(m)) }))
    .filter((s) => s.rows.length > 0)
  return {
    sections,
    hidden: sorted.filter((m) => cfg.hidden.includes(m.key) && !revealed(m)),
    shown: sections.reduce((n, s) => n + s.rows.length, 0),
    outOfEra: pack.mobs.filter((m) => m.outOfEra).length
  }
}

/**
 * The kind a row carries as a small tag in the flat list, where no section header says it (owner,
 * 2026-11-28: rows keep their tags, "rare, PH, raid can show as a small tag"). Trash carries none.
 */
export function flatTag(m: ZoneLootMob): 'raid' | 'rare' | 'PH' | null {
  if (m.section === 'raid') return 'raid'
  if (m.section === 'rare') return 'rare'
  return m.section === 'ph' ? 'PH' : null
}

/** The mob a log line names: its key or one of its other names. */
export function findZoneMob(pack: ZoneLootPack, name: string): ZoneLootMob | null {
  const k = mobKey(name)
  return pack.mobs.find((m) => m.key === k || m.aliases.includes(k)) ?? null
}

/** The con the module just took: the row whose time moved past the last one seen. */
export function newestCon(rows: readonly ConsiderRow[], since: number): { mob: string; color: ConColor | null; level?: number; ts: number } | null {
  let best: ConsiderRow | null = null
  for (const r of rows) if (r.ts > since && (!best || r.ts > best.ts)) best = r
  if (!best) return null
  return { mob: best.mob, color: conColorOf(best.difficulty) ?? null, ...(best.level === undefined ? {} : { level: best.level }), ts: best.ts }
}

/** The newest con time in the module, so the first snapshot is a baseline and not an event. */
export function lastConTs(rows: readonly ConsiderRow[]): number {
  return rows.reduce((t, r) => Math.max(t, r.ts), 0)
}

/** The kills since the last snapshot: each mob whose last kill moved, newest last. */
export function newKills(prev: KillMap | null, next: KillMap): { name: string; ts: number }[] {
  if (prev === null) return []
  const out: { name: string; ts: number }[] = []
  for (const [k, info] of Object.entries(next)) {
    const was = prev[k] as (typeof info) | undefined
    if (info.lastTs > (was?.lastTs ?? 0)) out.push({ name: info.display || k, ts: info.lastTs })
  }
  return out.sort((a, b) => a.ts - b.ts)
}

/** How many times the log saw this mob die, any zone. */
export function killCount(kills: KillMap, m: ZoneLootMob): number {
  const hit = Object.entries(kills).find(([k, info]) => mobKey(k) === m.key || mobKey(info.display) === m.key)
  return hit?.[1].count ?? 0
}

/** "8h", "45m": a respawn as one short tag. */
export function shortRespawn(sec: number): string {
  if (sec >= 3600) return `${String(+(sec / 3600).toFixed(1))}h`
  return `${String(Math.max(1, Math.round(sec / 60)))}m`
}

/** "7:59:12", "4:05": a countdown. */
export function clockText(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return h > 0 ? `${String(h)}:${pad(m)}:${pad(s % 60)}` : `${String(m)}:${pad(s % 60)}`
}

/** A killed mob's tag: "back in 7:59:12" while its known respawn runs, "slain" otherwise. */
export function slainTag(m: ZoneLootMob, killedAt: number, now: number): { text: string; back: boolean } {
  if (m.respawnSec === undefined) return { text: 'slain', back: false }
  const left = m.respawnSec - (now - killedAt) / 1000
  return left > 0 ? { text: `back in ${clockText(left)}`, back: true } : { text: 'may be up', back: true }
}

/**
 * THE LEVEL'S COLOUR IS AN ESTIMATE from your level and the mob's top level, on the con bands the
 * mockup drew; a /con's own colour wins on the row it lights. Null when either level is unknown.
 */
export function levelConColor(myLevel: number | null, mobLevel: number | null): ConColor | null {
  if (myLevel === null || mobLevel === null) return null
  const d = mobLevel - myLevel
  if (d >= 4) return 'red'
  if (d >= 1) return 'yellow'
  if (d === 0) return 'white'
  if (d >= -5) return 'blue'
  if (d >= -10) return 'lightBlue'
  if (d >= -15) return 'green'
  return 'gray'
}

/**
 * The open row's quiet line: "(-1552, -385, ?) · 10% here · ×5 killed". `spot` is the Maps tab's
 * own bracketed form (features/maps/waypoint.ts `coordText`, "?" for a height the data lacks).
 */
export function metaLine(m: ZoneLootMob, kills: number, spot: string | null): string {
  const parts: string[] = []
  if (spot !== null) parts.push(spot)
  if (m.loc?.pct !== undefined && m.loc.pct < 100) parts.push(`${String(m.loc.pct)}% here`)
  if (m.phFor && m.phFor.length > 0) parts.push(`PH for ${m.phFor.join(', ')}`)
  if (m.respawnSec === undefined && m.respawnText) parts.push(m.respawnText.replace(/\[\[|\]\]/g, '').replace(/\s*\(.*$/, '').toLowerCase())
  if (m.outOfEra) parts.push(`${m.era ?? 'other'} era`)
  parts.push(`×${String(kills)} killed`)
  return parts.join(' · ')
}
