// factionSavedPick.ts — a chosen list of factions and their live standings: the settings an
// Overview "Factions" widget stores, and the rows it draws. Pure.
//
// Plan Phase 2 (plans/2026-11-27-overview-widgets.md): "Factions narrowed to the ones being worked"
// (owner, 2026-11-28: built as the fourth addable type; nobody gets one until they add it). The
// standings are the Factions tab's own rows (dump + the log's receipts since), so a number here
// cannot read differently from the tab.

import { factionNameKey } from './outputs/factions'

export interface FactionSavedPick {
  /** The name the player gave the widget; '' names it from the pick. */
  title: string
  /** Faction join keys (`factionNameKey`), in the order the player ticked them. */
  factions: string[]
}

const MAX_FACTIONS = 40
const MAX_TITLE = 40

export function defaultFactionSavedPick(): FactionSavedPick {
  return { title: '', factions: [] }
}

/** Any stored value to a pick. Never throws. Names fold through `factionNameKey`, kept once each. */
export function normalizeFactionSavedPick(raw: unknown): FactionSavedPick {
  const r = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {}
  const factions: string[] = []
  if (Array.isArray(r.factions)) {
    for (const f of r.factions as unknown[]) {
      if (typeof f !== 'string') continue
      const key = factionNameKey(f).slice(0, 80)
      if (key !== '' && !factions.includes(key) && factions.length < MAX_FACTIONS) factions.push(key)
    }
  }
  return { title: typeof r.title === 'string' ? r.title.slice(0, MAX_TITLE) : '', factions }
}

/** The widget's name: the player's own, else "Factions" with how many it follows. */
export function factionPickLabel(s: FactionSavedPick): string {
  if (s.title.trim() !== '') return s.title.trim()
  if (s.factions.length === 0) return 'Factions'
  return `Factions: ${String(s.factions.length)}`
}

/** What the widget needs of one Factions-tab row. */
export interface FactionStandingRow {
  key: string
  name: string
  standing: number
  /** Distance from the standing to the faction's own cap. */
  toMax: number
  /** The consider word (`Amiable`) and its colour. */
  label: string
  color: string
  /** The tab's bar, 0 to 100 from the scale floor to the cap. */
  pct: number
}

export interface FactionPickView {
  /** The picked factions the dump holds, in the player's order. */
  rows: FactionStandingRow[]
  /** Picked factions the dump does not hold (another character's, or a name gone from the server). */
  missing: number
}

/** The picked factions' rows, in the order the player ticked them. */
export function factionPickView(rows: readonly FactionStandingRow[], s: FactionSavedPick): FactionPickView {
  const byKey = new Map(rows.map((r) => [r.key, r]))
  const out: FactionStandingRow[] = []
  for (const key of s.factions) {
    const row = byKey.get(key)
    if (row !== undefined) out.push(row)
  }
  return { rows: out, missing: s.factions.length - out.length }
}

/** The factions to pick from, by name; a search narrows them by part of the name, any case. The
 *  picked ones stay listed whatever the search, so a tick can always be taken back, even one the
 *  file no longer holds (listed under its key). */
export function factionPickChoices(rows: readonly FactionStandingRow[], picked: readonly string[], search: string): { key: string; name: string }[] {
  const needle = search.trim().toLowerCase()
  const keep = new Set(picked)
  const listed = rows.filter((r) => keep.has(r.key) || needle === '' || r.name.toLowerCase().includes(needle)).map((r) => ({ key: r.key, name: r.name }))
  const held = new Set(rows.map((r) => r.key))
  const gone = picked.filter((k) => !held.has(k)).map((k) => ({ key: k, name: k }))
  return [...listed, ...gone].sort((a, b) => a.name.localeCompare(b.name))
}

/** Tick or untick one faction: a tick joins the end of the list. */
export function toggleFactionPick(s: FactionSavedPick, key: string, on: boolean): FactionSavedPick {
  const factions = s.factions.filter((k) => k !== key)
  return { ...s, factions: on ? [...factions, key] : factions }
}
