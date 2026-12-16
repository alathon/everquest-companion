// planner/bisHidden.ts — WHAT THE BEST IN SLOT SHEETS' SWITCHABLE RULES KEEP OFF (owner, 2026-12-15: "we need to make
// sure nothing is ever hidden if we don't have a filter to bring it back"). The sheet's row gate (`bisSheet.bisAdmits`)
// drops replaced items and items for other deities; each rule is a switch on the tab, and this counts what each one
// alone hides, for the "N hidden: <reason> · Show" line beside it (AGENTS.md "UI conventions").

import { deityFits } from './deity'
import type { GearRow } from './gear'
import { bisAdmits, isReplaced, type BisGate } from './bisSheet'

/** How many rows each switchable rule alone keeps off the sheet. */
export interface BisHidden {
  /** replaced by a newer item, not held (the "Hide replaced items" switch) */
  replaced: number
  /** naming deities the character does not follow (the Deity switch); 0 while the deity is unknown or the switch is off */
  deity: number
}

/**
 * Rows the rest of the gate would admit, counted per rule. A row both rules refuse is counted under neither:
 * switching one off would not bring it back.
 */
export function bisHidden(rows: readonly GearRow[], gate: BisGate): BisHidden {
  const out: BisHidden = { replaced: 0, deity: 0 }
  const deity = gate.deity ?? null
  const rules: { key: keyof BisHidden; hits: (row: GearRow) => boolean; off: BisGate }[] = []
  if (gate.keepReplaced !== true) rules.push({ key: 'replaced', hits: isReplaced, off: { ...gate, keepReplaced: true } })
  if (deity !== null) rules.push({ key: 'deity', hits: (row) => !deityFits(row.deities ?? [], deity), off: { ...gate, deity: null } })
  if (rules.length === 0) return out
  for (const row of rows) {
    const hit = rules.filter((r) => r.hits(row))
    if (hit.length === 0 || bisAdmits(row, gate)) continue
    for (const r of hit) if (bisAdmits(row, r.off)) out[r.key]++
  }
  return out
}
