// shared/hails.ts — THE `hails` MODULE'S SHAPE (owner, 2026-11-28: an interaction is a con, a hail,
// a kill or a trade). The engine folds it (`hails.rs`): each mob the player hailed, newest last, its
// newest time and spelling, the newest HAILS_CAP names, never a known player. The Zone & loot
// overlay's Interaction sort reads it (`zoneLootView.ts interactionMap`). Pure, relative imports.

export const HAILS_MODULE = 'hails'

/** `hails.rs HAILS_CAP`: how many hailed names are kept. The least recently hailed falls off. */
export const HAILS_CAP = 1_000

/** One hailed mob. `key` is the engine's `mob_key` of the name, one row per key. */
export interface HailRow {
  key: string
  name: string
  ts: number
  /** The zone the log last stated, when it had stated one. */
  zone?: string
}

/** The `hails` module's published state, oldest hail first. */
export type HailsSnap = HailRow[]
