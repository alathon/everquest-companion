// planner/bisObtainable.ts — "OBTAINABLE" ON THE BEST IN SLOT SHEET (owner, 2026-11-29: *"perhaps we
// should make an "obtainable" option, someone who's never been higher than level 10, doesn't care
// about best in slot level 50 items ya know?"*; plans/2026-11-24-bis-sheet.md R6).
//
// NO ITEM STATES A REQUIRED LEVEL (R6), so the stand-in is the level of the place it comes from:
//   1. a dropping mob's stated level (`GearRow.dropLevels`, the catalog's text: "56", "9-12", "~53"),
//      read by `zoneLevels.statedLevel`, whose first digit run is the LOW end of a range;
//   2. when some dropper states no level, the low end of each drop zone's profile (the lowest level
//      its mobs state, `zoneLevelProfile`), injected as `zoneLow`;
//   3. each quest that rewards it: the quest's stated minimum level, or else its start zone's low end.
// An item is reachable when ANY of those is at or under the level plus `OBTAINABLE_MARGIN`.
//
// UNKNOWN IS NEVER HIDDEN: an item none of the three states a level for (a crafted item, a vendor
// item, an unwitnessed reward) is `unknown` and is kept; the card marks it. The data has no merchant
// index on the gear row, so a vendor item lands here too, which keeps it as the ask wants. A held
// or worn copy is the sheet's own business (`bisAdmits` lets it through whatever this says).
//
// PURE, and the corpora are INJECTED (the shared/planner house rule): the renderer hands in the
// catalog folds, the tests hand in synthetic ones.

import type { GearRow } from './gear'
import { statedLevel } from './zoneLevels'

/** How far above the Level box a source may sit and still count as reachable (default for the owner to confirm). */
export const OBTAINABLE_MARGIN = 3

/** A quest that rewards the item, as the Recommended tab's quest fold carries it (`QuestSource`). */
export interface QuestLevelSource {
  zone: string
  minLevel?: number
}

/** The two catalog folds the stand-in reads. */
export interface LevelLookups {
  /** a zone's lowest stated mob level, or undefined when the catalog profiles none */
  zoneLow: (zone: string) => number | undefined
  /** the quests that reward the item key (`GearRow.key`) */
  quests: (key: string) => readonly QuestLevelSource[]
}

export type ObtainableRow = Pick<GearRow, 'key' | 'dropLevels' | 'dropZones'>

/** Every level the item's sources state, low end of each; `[]` when none states one. */
export function sourceLevels(row: ObtainableRow, lookups: LevelLookups): number[] {
  const out: number[] = []
  const mobs = row.dropLevels ?? []
  for (const text of mobs) {
    const n = statedLevel(text)
    if (n !== null) out.push(n)
  }
  // A dropper with no stated level lends the zones' low ends (the zones are not aligned to the mobs).
  if (mobs.some((t) => statedLevel(t) === null)) {
    for (const zone of row.dropZones ?? []) {
      const n = lookups.zoneLow(zone)
      if (n !== undefined) out.push(n)
    }
  }
  for (const q of lookups.quests(row.key)) {
    const n = q.minLevel ?? lookups.zoneLow(q.zone)
    if (n !== undefined) out.push(n)
  }
  return out
}

/** The lowest level any source states, or null when none states one. */
export function lowestSourceLevel(row: ObtainableRow, lookups: LevelLookups): number | null {
  const levels = sourceLevels(row, lookups)
  return levels.length === 0 ? null : Math.min(...levels)
}

export type Obtainable = 'reachable' | 'beyond' | 'unknown'

/** Can a character of `level` reach some source of this item? `unknown` when no source states a level. */
export function obtainableAt(row: ObtainableRow, level: number, lookups: LevelLookups, margin = OBTAINABLE_MARGIN): Obtainable {
  const low = lowestSourceLevel(row, lookups)
  if (low === null) return 'unknown'
  return low <= level + margin ? 'reachable' : 'beyond'
}

/** The sheet's gate: hides only `beyond`; reachable and unknown stay. */
export function obtainableAdmit(level: number, lookups: LevelLookups, margin = OBTAINABLE_MARGIN): (row: ObtainableRow) => boolean {
  return (row) => obtainableAt(row, level, lookups, margin) !== 'beyond'
}
