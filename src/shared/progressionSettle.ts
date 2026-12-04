// progressionSettle.ts — DID THIS PUSH MOVE ANYTHING A RATE CAN READ, OR ONLY THE CLOCK?
//
// The `progression` module's `lastTs` moves on every active second of the log (2026-10-29
// measurement: 12.1 moves per kill window, every one of them `lastTs`). A surface that folds rates
// over the snapshot — the XP overlay's `rangeStats` over every column — paid that fold per second
// for columns that had not gained a sample. This answers the one question such a surface needs
// before it refolds: apart from `lastTs`, does the new snapshot read the same as the one already
// folded?
//
// THE CLOCK RIDES ITS OWN MODULE (efficiency review 2026-12-03 #2). Until then every `lastTs`
// advance moved progression's cursor, and every reader re-fetched the whole snapshot (0.6 MB live,
// 3.2 MB with log history merged in main) to learn one integer. The engine now announces that
// advance on `logClock`, whose state is `{ lastTs }` alone, and progression's cursor moves only
// when a column does. `withLogClock` puts the clock back into the progression snapshot a window
// holds, so every reader sees the `lastTs` it saw before the split: the main window's module store
// does it for every `useModule('progression')` (lib/moduleStore.ts), and the overlays that read
// the clock do it themselves (overlay/XpOverlay.tsx useSettledProgression).
//
// THE TEST IS STRUCTURAL AND CHEAP: every column is append-only and capped from the front, so two
// columns with the same length and the same last entry are the same column (the met-in-log feed
// compares its ring the same way). Scalars compare by value; the few object-valued entries (a
// `recentKills` row) by their JSON, which is a handful of fields. Nothing here reads the whole
// column.

import type { ProgressionSnap } from './progressionTypes'

/** The engine module that carries the log's clock (`engine/crates/fold/src/modules/log_clock.rs`). */
export const LOG_CLOCK_MODULE = 'logClock'

/** `logClock`'s state: the newest event time folded, epoch millis; 0 before the first. */
export interface LogClockSnap {
  lastTs: number
}

/** A window that reads no clock yet: no newer `lastTs` than the snapshot's own. */
export const NO_LOG_CLOCK: LogClockSnap = { lastTs: 0 }

/** The modules whose `lastTs` is announced by `logClock` rather than by their own cursor. */
const CLOCKED: ReadonlySet<string> = new Set(['progression'])

/** The clock module that keeps `moduleId`'s `lastTs` current, or null when it keeps its own. */
export function clockOf(moduleId: string): string | null {
  return CLOCKED.has(moduleId) ? LOG_CLOCK_MODULE : null
}

/**
 * `snap` with the log's clock put back: the same object while the clock says nothing newer than its
 * own `lastTs` (or nothing at all), else a shallow copy with the newer `lastTs`. The newer of the
 * two, because each is read at its own moment: a snapshot taken after the clock was last read
 * already carries the later time. A history-merged snapshot's `lastTs` is the newer of the archive's
 * and the live log's, so the same rule gives what the merge would have given.
 */
export function withLogClock<T>(snap: T, clock: unknown): T {
  if (snap === null || typeof snap !== 'object') return snap
  const ts = clock !== null && typeof clock === 'object' ? (clock as Partial<LogClockSnap>).lastTs : undefined
  if (typeof ts !== 'number') return snap
  const own = (snap as { lastTs?: unknown }).lastTs
  if (typeof own === 'number' && ts <= own) return snap
  return { ...snap, lastTs: ts }
}

/** The last entries read the same? Primitives by value, an object row by its JSON. */
function sameEntry(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false
  return JSON.stringify(a) === JSON.stringify(b)
}

/** Two columns that could only differ by having grown: same length, same last entry. */
function sameColumn(a: readonly unknown[], b: readonly unknown[]): boolean {
  if (a.length !== b.length) return false
  return a.length === 0 || sameEntry(a[a.length - 1], b[b.length - 1])
}

/**
 * Does `next` read the same as `prev` in every field but `lastTs`? True for a push that only
 * moved the clock (and for an identical snapshot), so the caller can keep the fold it has.
 */
export function sameButLastTs(prev: ProgressionSnap, next: ProgressionSnap): boolean {
  if (prev === next) return true
  const a = prev as unknown as Record<string, unknown>
  const b = next as unknown as Record<string, unknown>
  const keys = new Set([...Object.keys(a), ...Object.keys(b)])
  for (const key of keys) {
    if (key === 'lastTs') continue
    const x = a[key]
    const y = b[key]
    if (Array.isArray(x) && Array.isArray(y)) {
      if (!sameColumn(x, y)) return false
      continue
    }
    if (!sameEntry(x, y)) return false
  }
  return true
}
