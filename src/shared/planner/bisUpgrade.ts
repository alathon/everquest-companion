// shared/planner/bisUpgrade.ts — DOES THIS ITEM BEAT WHAT THE CHARACTER WEARS, and by how much (owner, 2026-12-14, the
// Zone page: "what loots are important that drop here"; requirements/map-improvements.md).
//
// It is Best in slot's own worn compare, asked of an item the sheet did not pick: the item's `cellScore` in a cell
// against the worn item's `cellScore` in the same cell, both beside the sheet's cell (`BisCell`: the other cells' haste,
// what they give towards the caps, the targets when the sheet aims). BisCompare.tsx makes the same two calls for its
// "Worn:" score, so the gain said here and the scores on the Best in slot tab can never disagree.
//
// THE RULES, stated once:
//   - only cells the item fits (`fitsCell`); never Ammo (no worn stats count there, owner 2026-12-13) and never an Any
//     cell (gearCompare.ts decision 3: a cell that constrains no slot is not "the slot this item occupies");
//   - a bare cell is worn score 0, so anything that scores there is an upgrade (the dump says the place is empty);
//   - a two-hander in Primary replaces both hands, so the worn side is Primary's score plus Secondary's;
//   - the item already worn in that cell is no upgrade there;
//   - the best cell wins; a gain under `MIN_GAIN` points is no upgrade (scores are kept to three places).
// WHO MAY HAVE IT is the sheet's own row gate (`sheetUpgrade` -> `bisAdmits`: classes, deity, the excluded list, the
// Era menu, Obtainable, Owned only), so nothing is called an upgrade that the sheet itself would hide (coordinator,
// 2026-12-15). The caller decides that a dump exists at all: with no `/outputfile inventory` nothing is known to be
// worn, and every item would look like an upgrade.
//
// PURE, relative value imports (the shared/planner house rule) so the node test runner loads it.

import type { GearRow } from './gear'
import { bisAdmits, cellScore, fitsCell, type BisCell, type BisOptions } from './bisSheet'
import { gearHandedness } from './roleWeights'
import { equipSlotOf, isAnyCell, type PlanSlotId } from './types'

/** Below this many points over what is worn, an item is not called an upgrade. */
export const MIN_GAIN = 0.05

export interface WornUpgrade {
  cell: PlanSlotId
  /** the item's score in that cell minus what is worn there */
  gain: number
  score: number
  wornScore: number
  /** the worn item's name; absent when the cell is bare */
  worn?: string
}

/** What the compare reads: the sheet's cells, what is worn in each, and the board. */
export interface UpgradeAsk {
  cells: readonly BisCell[]
  wornIn: (cell: PlanSlotId) => GearRow | undefined
  opts: Pick<BisOptions, 'setup' | 'model' | 'classes' | 'hasteRoom'>
}

/** The worn side's score in one cell: what is there, and for a two-hander in Primary the off hand too. */
function wornScoreIn(c: BisCell, twoHander: boolean, ask: UpgradeAsk): { score: number; worn?: string } {
  const worn = ask.wornIn(c.cell)
  let score = worn === undefined ? 0 : cellScore(worn, c.cell, c, ask.opts).score
  if (twoHander && equipSlotOf(c.cell) === 'PRIMARY') {
    const off = ask.cells.find((x) => equipSlotOf(x.cell) === 'SECONDARY')
    const offWorn = off === undefined ? undefined : ask.wornIn(off.cell)
    if (off !== undefined && offWorn !== undefined) score += cellScore(offWorn, off.cell, off, ask.opts).score
  }
  return { score, ...(worn === undefined ? {} : { worn: worn.name }) }
}

/** The cell where the item beats what is worn by the most, or undefined when it beats it nowhere. */
export function wornUpgrade(row: GearRow, ask: UpgradeAsk): WornUpgrade | undefined {
  const twoHander = gearHandedness(row.skill) === '2h'
  let best: WornUpgrade | undefined
  for (const c of ask.cells) {
    if (c.cell === 'AMMO' || isAnyCell(c.cell) || !fitsCell(row, c.cell)) continue
    if (ask.wornIn(c.cell)?.key === row.key) continue
    const score = cellScore(row, c.cell, c, ask.opts).score
    const worn = wornScoreIn(c, twoHander, ask)
    const gain = Math.round((score - worn.score) * 1000) / 1000
    if (gain < MIN_GAIN || (best !== undefined && gain <= best.gain)) continue
    best = { cell: c.cell, gain, score, wornScore: worn.score, ...(worn.worn === undefined ? {} : { worn: worn.worn }) }
  }
  return best
}

/** The sheet's own row gate, the same `BisOptions` fields the sheet is searched with. */
export type SheetGate = Pick<BisOptions, 'classes' | 'deity' | 'admit' | 'owned' | 'held' | 'excluded' | 'listed'>

/** `wornUpgrade` for an item the sheet may use at all (`bisAdmits`); undefined for one it would hide. */
export function sheetUpgrade(row: GearRow, gate: SheetGate, ask: UpgradeAsk): WornUpgrade | undefined {
  return bisAdmits(row, gate) ? wornUpgrade(row, ask) : undefined
}
