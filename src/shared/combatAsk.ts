// shared/combatAsk.ts - what a combat snapshot caller asked for that the engine is never told.
//
// THE CLASSIFIED LINES STAY HOME (resource diet, 2026-12-05; audits/2026-12-05-resource-diet.md).
// Every combat snapshot carries `recent`: the engine's last 150 classified lines, which only the
// Combat tab's processing log draws. The meter overlays, the stat line and the Overview poll the
// same snapshot up to four times a second in a fight and never read it, yet it was half of what
// crossed IPC for them (measured on the owner's log: an overlay meter's answer 28.2 KB, `recent`
// 14.0 KB of it). A caller that does not draw the lines says `recent: false`, and main hands it the
// snapshot with an empty list. App-side, like `archived`: the engine builds the snapshot as it
// always has and one engine answer still serves every caller with the same engine options.

import type { CombatSnapshot, SnapshotOpts } from './combat'

/** The snapshot as this caller asked for it: the same object unless it said `recent: false`. */
export function withAskedLines(snap: CombatSnapshot, opts: SnapshotOpts): CombatSnapshot {
  if (opts.recent !== false || snap.recent.length === 0) return snap
  return { ...snap, recent: [] }
}
