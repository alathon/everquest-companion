// gapSourceMoves — which modules have moved since the Gaps save last looked (gapsCharacters.ts),
// and how often each has moved in all (the drop-observations drain's idle skip, dropObs/service.ts).
//
// A leaf on purpose: serveDeltas.ts notes every engine cursor here, and gapsCharacters.ts reads the
// set before it asks the engine for anything. Without it the save pulled whole `gaps`, `loot` and
// `kills` snapshots (about 2 MB on a long log) through the one engine connection every two minutes
// only to find, by comparing seqs AFTER the fetch, that nothing had moved (perf audit, 2026-10-20:
// the test.28 regression behind a tester's "Reading log…").

const moved = new Set<string>()
/** Every cursor ever noted, per module: a reader that keeps its own mark (dropObs/service.ts) and
 *  must not take the Gaps save's set from it. */
const moves = new Map<string, number>()

/** A module's cursor moved (called for every cursor main receives). */
export function noteModuleMoved(moduleId: string): void {
  moved.add(moduleId)
  moves.set(moduleId, (moves.get(moduleId) ?? 0) + 1)
}

/** How many cursors `ids` have had in all; a reader compares it with the count it last saw. */
export function moveCount(ids: readonly string[]): number {
  let n = 0
  for (const id of ids) n += moves.get(id) ?? 0
  return n
}

/** Whether any of `ids` moved since the last `takeMoved`, clearing them. */
export function takeMoved(ids: readonly string[]): boolean {
  let any = false
  for (const id of ids) if (moved.delete(id)) any = true
  return any
}

/**
 * `ids` put back as moved: the save that took them did not land (the engine did not answer, the
 * write failed), so it is owed again on the next tick even if no cursor moves in between.
 */
export function restoreMoved(ids: readonly string[]): void {
  for (const id of ids) moved.add(id)
}
