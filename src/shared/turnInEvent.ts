// shared/turnInEvent.ts — a completed NPC trade, as the engine's `turnins` module serves it
// (engine/crates/fold/src/modules/turnins.rs). Re-exported from types.ts (which sits at its line
// budget), so every `import type { TurnInEvent } from '@shared/types'` keeps working unchanged.

/** A completed NPC trade / quest turn-in ("You offered … / complete the trade"). */
export interface TurnInEvent {
  ts: number
  npc: string
  items: string[]
  /** What the trade really took, with stack counts: no cancelled or refused offer. Absent on a
   *  row folded before it existed (an older archive segment). */
  given?: { item: string; count: number }[]
  /** What the NPC's refusals took out of `given`, read as its last offers because the log never
   *  names the item handed back (`settleRefusals` corrects that from the quest list). Absent on a
   *  trade with no refusal and on a row folded before it existed. */
  back?: { item: string; count: number }[]
  /** What the trade moved: the faction lines printed in its own window (turnins.rs `FACTION_MS`), one
   *  per faction, `amount` summed (absent for a cap line). Absent when none and on older rows. */
  factions?: { faction: string; up: boolean; amount?: number }[]
}
