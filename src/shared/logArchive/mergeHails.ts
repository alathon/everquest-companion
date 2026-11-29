// shared/logArchive/mergeHails.ts — the `hails` module across an archive and the live log.
//
// One row per mob key, oldest hail first, capped at HAILS_CAP, as the fold (`hails.rs`) keeps it: a
// re-hail moves the row to the end with its newer time and spelling, so a mob hailed on both sides
// takes the newer side's row. Rows only the older side has keep their place before the newer
// side's: every one of them is older. The cap then drops the least recently hailed.

import { HAILS_CAP, type HailRow, type HailsSnap } from '../hails'

function isRow(x: unknown): x is HailRow {
  if (x === null || typeof x !== 'object') return false
  const r = x as { key?: unknown; name?: unknown; ts?: unknown }
  return typeof r.key === 'string' && typeof r.name === 'string' && typeof r.ts === 'number'
}

function isHailsSnap(x: unknown): x is HailsSnap {
  return Array.isArray(x) && x.every(isRow)
}

/** `older` then `newer`, or null when either is not a hails list. */
export function mergeHails(older: unknown, newer: unknown): HailsSnap | null {
  if (!isHailsSnap(older) || !isHailsSnap(newer)) return null
  const newerKeys = new Set(newer.map((r) => r.key))
  const rows = [...older.filter((r) => !newerKeys.has(r.key)), ...newer]
  return rows.slice(Math.max(0, rows.length - HAILS_CAP)).map((r) => ({ ...r }))
}
