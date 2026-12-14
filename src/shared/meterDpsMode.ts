// METER DPS MODE: what a damage meter row's DPS is divided by (owner, 2026-12-13; requirements/
// meter-dps-clock.md). Three values, one setting, every damage meter:
//
//   fight  (the default) Every row's damage over the WHOLE FIGHT's length: the fight's first damage
//          by anyone to its last, the same span the fight's own headline (`SegmentView.outDps`)
//          already divides by. Everyone in the fight shares one divisor, so a "You + pet" row is a
//          true sum and the rows add up to the fight's rate. While the fight is open the span grows
//          with every damage line in it, so a pet that died keeps its damage and its rate falls.
//          This is the definition other MMO meters use (EQLogParser's SDPS), without its +1 s: the
//          fight's length on every other surface is plain last-minus-first, floored at a second.
//   active Each row over its OWN clock, first to last action of that row (`SourceView.dps`, engine
//          `ownclock.rs`): the meter as it was before this setting, numbers unchanged.
//   both   Two figures per row: the fight rate first (the rows rank on it), the own-clock rate
//          beside it as `activeDps`. A drill's skill lanes print the fight figure only: a lane has
//          no clock of its own (`petRows.laneRow`).
//
// The rows come from the engine with the own-clock rate in `dps`. `withDpsMode` is the one place the
// fight rate is put there instead, before the shared row builder (`petRows.meterPanel`) folds pets,
// packs owners and ranks, so every sum and every order downstream follows the mode by construction.
//
// IN SHARED, NOT THE RENDERER, because it is list derivation over domain rows (meterRank.ts says why).

import type { SegmentView } from './combat'

export type DpsMode = 'fight' | 'active' | 'both'
export const DPS_MODES: readonly DpsMode[] = ['fight', 'active', 'both']

/** Fight is the default after tester feedback (owner, 2026-12-13). */
export const DEFAULT_DPS_MODE: DpsMode = 'fight'

export function isDpsMode(v: unknown): v is DpsMode {
  return (DPS_MODES as readonly unknown[]).includes(v)
}

/** What the row builder needs to apply a mode: the mode, and the fight's shared divisor. */
export interface DpsClock {
  mode: DpsMode
  /** the whole fight's length in seconds, at least 1 (`fightClockSec`). */
  fightSec: number
}

/**
 * THE FIGHT DIVISOR for one direction of a segment, in seconds.
 *
 * Outgoing: the time `SegmentView.outDps` was taken over, read back off it (`outTotal / outDps`).
 * For a fight that is its length, last damage minus first damage by anyone, floored at a second
 * (`lifecycle.rs enc_summary`); for a zone stay it is the stay's own divisor (its fights' spans plus
 * the stretches others fought with no fight of yours open, `lifecycle.rs StayRate`). Reading it off
 * the headline rather than recomputing it is what makes the Fight rows sum to the headline exactly.
 * Incoming: the segment's length, which is what `inDps` divides by.
 */
export function fightClockSec(seg: Pick<SegmentView, 'outTotal' | 'outDps' | 'durationSec'>, dir: 'out' | 'in'): number {
  const dur = Math.max(1, seg.durationSec)
  if (dir === 'in' || !(seg.outDps > 0) || !(seg.outTotal > 0)) return dur
  return Math.max(1, seg.outTotal / seg.outDps)
}

/** The clock a meter hands the row builder for one direction of a segment. */
export function dpsClock(mode: DpsMode, seg: Pick<SegmentView, 'outTotal' | 'outDps' | 'durationSec'>, dir: 'out' | 'in'): DpsClock {
  return { mode, fightSec: fightClockSec(seg, dir) }
}

/** A row the mode can re-rate: its total, its rate, and (Both only) its own-clock rate. */
export interface ModeRated {
  total: number
  dps: number
  activeDps?: number
}

/**
 * The rows with the mode's rate in `dps`. Active (or no clock at all) hands the SAME ARRAY back by
 * reference: nothing moved, and no memo downstream churns. Fight puts `total / fightSec` in `dps`;
 * Both does the same and keeps the own-clock rate as `activeDps`.
 */
export function withDpsMode<T extends ModeRated>(rows: T[], clock: DpsClock | null | undefined): T[] {
  if (!clock || clock.mode === 'active') return rows
  const sec = Math.max(1, clock.fightSec)
  return rows.map((r) =>
    clock.mode === 'both' ? { ...r, dps: r.total / sec, activeDps: r.dps } : { ...r, dps: r.total / sec }
  )
}

/**
 * `{ activeDps }` summed over rows that carry it (Both), else `{}`: spread into a combined row (your
 * bar with the pet inside, a pack, a pair's total box) so its own-clock figure is the members' sum,
 * as its `dps` is. Active rates on different clocks add as they always have.
 */
export function activeSum(rows: readonly ModeRated[]): { activeDps?: number } {
  if (!rows.some((r) => r.activeDps !== undefined)) return {}
  return { activeDps: rows.reduce((n, r) => n + (r.activeDps ?? r.dps), 0) }
}

/**
 * THE MODE'S BUTTON WORD, one spelling for every place the mode is chosen: the damage overlay's
 * tools row, the Combat tab's lens line and Preferences > Combat (owner, 2026-12-13: "i expected
 * buttons like on our other overlays like the quest overlay").
 */
export const DPS_MODE_LABEL: Record<DpsMode, string> = { fight: 'Fight', active: 'Active', both: 'Both' }

/** What each mode means, in a sentence: Preferences' caption and the Combat tab switch's hover. */
export const DPS_MODE_HINT: Record<DpsMode, string> = {
  fight:
    'Each row’s damage over the whole fight, from its first damage by anyone to its end. Everyone shares one clock, so rows add up to the fight’s rate, and a pet that died keeps its damage while its DPS falls. This is how most meters count.',
  active:
    'Each row’s damage over its own time attacking, from its first to its last action in the fight. Someone who joined late is not held back by the time before they started.',
  both: 'Two figures on every row: the fight DPS first (rows rank on it), then the active DPS over that row’s own time attacking.'
}

/** The mode's name for a rate: the paste's rate column header (`dpsColumns`), and the words
 *  `DPS_ROWS_TAG` puts after "Rows:". */
export const DPS_MODE_TAG: Record<DpsMode, string> = {
  fight: 'Fight DPS',
  active: 'Active DPS',
  both: 'DPS · Active DPS'
}

/**
 * THE CAPTION A METER SHOWS FOR ITS ROWS' RATE, so a screenshot says which DPS the rows are: the
 * Combat tab header (right, above the rows' rate column), the overlay crumb (while locked: unlocked, its
 * lit Fight | Active | Both button says it), the Overview card.
 *
 * It names the ROWS, never the headline (2026-12-13 review): under the Group and Everyone scopes,
 * and for incoming, the headline is the fight-length share in every mode (BRANCH_NOTES, "DPS
 * mode"), so a bare "Active DPS" beside it would mislabel it. Both names the two figures each row
 * prints, fight first.
 */
export const DPS_ROWS_TAG: Record<DpsMode, string> = {
  fight: 'Rows: Fight DPS',
  active: 'Rows: Active DPS',
  both: 'Rows: Fight · Active DPS'
}

/** The rate column headers a table prints for the mode (the paste's level-1 table). */
export function dpsColumns(mode: DpsMode): string[] {
  return mode === 'both' ? ['Fight DPS', 'Active DPS'] : [DPS_MODE_TAG[mode]]
}
