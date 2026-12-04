// liveZoneAsk.ts — when the kills merge stops asking for the live progression (efficiency review
// 2026-12-03).
//
// With archived history shown, a kills read first asks for the live `progression` to learn the live
// log's first zone line (logArchive/history.ts `wantsLiveZone`, step 3.8), and keeps asking until
// that line is known. A progression that has DROPPED rows (`windowStart` past 0, the column caps of
// a big log) can never say where its first zone line was (`carryZone.ts firstZoneLine` answers
// undefined), and dropping is not undone inside one fold. So every kills read paid a second full
// progression read (0.5 MB and more) for an answer that was never coming. Once a served
// progression has said it cannot tell, it is not asked again until the turn moves
// (`engineClientHost.ts bumpGen`): a new attach folds the log afresh.
//
// "No zone line yet" (null) is NOT settled: a live log that began mid-zone (the archive took the
// lines before it) learns its first zone line the next time the player zones.
//
// A LEAF, so `engineClientHost.ts` can forget it without importing `serveShim.ts`, which imports it.

import { firstZoneLine } from '../../shared/logArchive/carryZone'

let unknowable = false

/** Has the live progression said it can never tell where its first zone line was? */
export function liveZoneUnknowable(): boolean {
  return unknowable
}

/** One served live progression (`null` when unserved, which settles nothing). */
export function settleLiveZone(state: unknown): void {
  if (state !== null && state !== undefined && firstZoneLine(state) === undefined) unknowable = true
}

/** The turn moved: the next fold is asked again. */
export function forgetLiveZone(): void {
  unknowable = false
}
