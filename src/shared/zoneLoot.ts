// shared/zoneLoot.ts — the Zone & loot overlay's shapes and its own knobs (owner, 2026-11-28: "and
// then, build it", after seven mockup revisions; docs/community/requirements/zone-loot-overlay.md).
//
// The pack is what main sends for one zone (main/zoneLootPack.ts builds it with
// shared/zoneLootBuild.ts): every mob of the zone, its section, its drops with their stats. The
// config rides `overlays.zoneLoot` like the respawn overlay's knobs ride theirs: the chips, the
// folded sections, and the mobs the player hid or pinned, kept per install. Type-only imports, so
// shared/types.ts can name the config without a cycle.

import type { MobLoc, OverlayConfig, OverlayKind } from './types'

/** The four sections a zone's mobs fall in, in screen order. Hidden is drawn after them. */
export const ZONE_LOOT_SECTIONS = ['raid', 'rare', 'ph', 'trash'] as const
export type ZoneLootSection = (typeof ZONE_LOOT_SECTIONS)[number]
/** A section header the player can fold: the four, and the Hidden list at the bottom. */
export type ZoneLootFold = ZoneLootSection | 'hidden'

export const ZONE_LOOT_SECTION_LABEL: Readonly<Record<ZoneLootFold, string>> = {
  raid: 'Raid',
  rare: 'Rare / Named',
  ph: 'Placeholders',
  trash: 'Trash',
  hidden: 'Hidden'
}

export interface ZoneLootStat {
  key: string
  value: string
}

export interface ZoneLootDrop {
  name: string
  /** `sourceItemKey(name)`: the loot ledger's and the wish list's key. */
  key: string
  /** The item's slot word as the data writes it ("BACK", "PRIMARY SECONDARY"), when it has one. */
  slot?: string
  /** AC, the stats and the saves, in the data's order. */
  stats: ZoneLootStat[]
  /** No drop-rate data is committed, so a magic item counts as rare (zoneLootBuild.ts isMagicItem). */
  magic: boolean
  /** The loot group it is shown under, when it has one. */
  group?: string
  /** True when that group is the app's guess, not a wiki drop group. */
  guess?: boolean
  /** The item has no record in the committed data. */
  missing?: boolean
}

export interface ZoneLootMob {
  /** `mobKey(name)`: article and case folded. The hidden and pinned lists, and the event match. */
  key: string
  name: string
  /** Other keys a log line may name it by (the catalog's other names). */
  aliases: string[]
  /** The level as the catalog writes it ("36-40"), and its ends when it has digits. */
  level: string
  lo: number | null
  hi: number | null
  section: ZoneLootSection
  /** The rare or named mobs it shares a spawn spot with in the catalog (placeholders only). */
  phFor?: string[]
  outOfEra: boolean
  era?: string
  respawnSec?: number
  /** The wiki's respawn words, when they are not a plain duration. */
  respawnText?: string
  /** The catalog's first spawn spot. */
  loc?: MobLoc
  merchant?: boolean
  /** A con of the player's called it "a rare creature" in this zone (shared/zoneLootRare.ts): shown in Rare / Named with a "rare" tag. */
  rareSpawn?: true
  drops: ZoneLootDrop[]
}

export interface ZoneLootPack {
  /** The zone as the log names it (the request), and the mobs the catalog places there. */
  zone: string
  mobs: ZoneLootMob[]
}

export const EMPTY_ZONE_LOOT_PACK: ZoneLootPack = { zone: '', mobs: [] }

/** How the rows inside each section are ordered (owner, 2026-11-28): by name, level, or the newest interaction (a con, kill, trade). */
export const ZONE_LOOT_SORTS = ['name', 'level', 'interaction'] as const
export type ZoneLootSort = (typeof ZONE_LOOT_SORTS)[number]

/** The S..F letters the stat slider spans. */
export const ZONE_LOOT_TIERS = ['S', 'A', 'B', 'C', 'D', 'F'] as const

export interface ZoneLootConfig {
  /** Mob keys the eye hid: under Hidden, kept across zone-ins (per install). */
  hidden: string[]
  /** Mob keys kept shown through every filter. */
  pins: string[]
  /** Folded section headers. Hidden starts folded. */
  closed: ZoneLootFold[]
  raidOnly: boolean
  hideTrash: boolean
  showOoe: boolean
  showDrops: boolean
  rareOnly: boolean
  stats: boolean
  /** The worst tier the stats show: 0 = S only .. 5 = down to F. */
  tierMax: number
  /** The order inside each section; the section order never changes. */
  sort: ZoneLootSort
  /** Level sort lowest first; off (the default) is highest first. */
  levelAsc: boolean
}

export const DEFAULT_ZONE_LOOT_CONFIG: ZoneLootConfig = {
  hidden: [],
  pins: [],
  closed: ['hidden'],
  raidOnly: false,
  hideTrash: false,
  showOoe: false,
  showDrops: true,
  rareOnly: false,
  // On, as the approved mockup opens.
  stats: true,
  tierMax: 1,
  // Level, highest first: the order the overlay had before the sort choice.
  sort: 'level',
  levelAsc: false
}

/** A list of mob keys, made safe: strings only, each once, at most 500. */
function keyList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return []
  const out: string[] = []
  for (const v of raw) if (typeof v === 'string' && v !== '' && v.length <= 128 && !out.includes(v)) out.push(v)
  return out.slice(0, 500)
}

const FOLDS: readonly ZoneLootFold[] = [...ZONE_LOOT_SECTIONS, 'hidden']

/** A stored blob, read back as a config: an unknown or missing field takes the default. */
export function normalizeZoneLootConfig(raw: unknown): ZoneLootConfig {
  const o = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const d = DEFAULT_ZONE_LOOT_CONFIG
  const flag = (k: keyof ZoneLootConfig, def: boolean): boolean => (typeof o[k] === 'boolean' ? o[k] : def)
  const tier = typeof o.tierMax === 'number' && Number.isFinite(o.tierMax) ? Math.round(o.tierMax) : d.tierMax
  return {
    hidden: keyList(o.hidden),
    pins: keyList(o.pins),
    closed: Array.isArray(o.closed) ? FOLDS.filter((f) => (o.closed as unknown[]).includes(f)) : [...d.closed],
    raidOnly: flag('raidOnly', d.raidOnly),
    hideTrash: flag('hideTrash', d.hideTrash),
    showOoe: flag('showOoe', d.showOoe),
    showDrops: flag('showDrops', d.showDrops),
    rareOnly: flag('rareOnly', d.rareOnly),
    stats: flag('stats', d.stats),
    tierMax: Math.max(0, Math.min(ZONE_LOOT_TIERS.length - 1, tier)),
    sort: ZONE_LOOT_SORTS.find((v) => v === o.sort) ?? d.sort,
    levelAsc: flag('levelAsc', d.levelAsc)
  }
}

/** The store's reader and writer: the zoneLoot kind carries the blob, normalized; no other kind grows one. */
export function applyZoneLootKnobs(kind: OverlayKind, cfg: OverlayConfig): void {
  if (kind === 'zoneLoot') cfg.zoneLoot = normalizeZoneLootConfig(cfg.zoneLoot)
  else delete cfg.zoneLoot
}

/** Add a key to a list or take it off. */
export function toggleKey(list: readonly string[], key: string): string[] {
  return list.includes(key) ? list.filter((k) => k !== key) : [...list, key]
}

/** Hide or un-hide a mob. Hiding also drops its pin, so the two never fight. */
export function toggleHidden(cfg: ZoneLootConfig, key: string): ZoneLootConfig {
  const hiding = !cfg.hidden.includes(key)
  return { ...cfg, hidden: toggleKey(cfg.hidden, key), pins: hiding ? cfg.pins.filter((k) => k !== key) : cfg.pins }
}
