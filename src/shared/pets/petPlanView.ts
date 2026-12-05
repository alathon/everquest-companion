// pets/petPlanView.ts: the Best gear card's rows: each pick against what the pet wears in that
// slot now (Keep, Swap in, Add), the pet's items the plan leaves out (Take out), and the proc
// swaps a pet weapon needs when its proc is above the pet's level.

import type { PetGearRead } from '../characterTypes'
import type { EquipSlot } from '../planner/types'
import { itemValue, type PetMode, type PetScoreContext } from './petScore'
import { petUse, type PetPick, type PetWearRule, type PetWornRow } from './petPlan'
import { procSwapsFor, procTooHigh, type OwnedProcGem } from './petProcs'

export type PetDo = 'Keep' | 'Swap in' | 'Add' | 'Filler'

export interface PlanRow {
  order: number
  pick: PetPick
  /** the item alone in its slot, in the card's mode */
  score: number
  /** against the pet's current item in that slot; null for a Keep */
  vsNow: number | null
  todo: PetDo
}

/** What the pet wears in one slot now, as the plan sees it (used items only). */
function nowIn(slot: EquipSlot, worn: readonly PetWornRow[], rule: PetWearRule, taken: Set<string>): PetWornRow | undefined {
  const r = worn.find((w) => w.slot === slot && w.candidate !== null && !taken.has(w.candidate.id) && petUse(w.candidate.row, rule) !== null)
  if (r?.candidate) taken.add(r.candidate.id)
  return r
}

/** How the card scores: its mode, the pets' context, the class rule. */
export interface PlanScoring {
  mode: PetMode
  ctx: PetScoreContext
  rule: PetWearRule
}

export function planRows(picks: readonly PetPick[], worn: readonly PetWornRow[], { mode, ctx, rule }: PlanScoring): PlanRow[] {
  const taken = new Set<string>()
  return picks.map((pick, i) => {
    const score = itemValue(pick.cand.row, pick.filler ? 'tank' : mode, ctx)
    if (pick.cand.onPet) {
      taken.add(pick.cand.id)
      return { order: i + 1, pick, score, vsNow: null, todo: 'Keep' as const }
    }
    const cur = nowIn(pick.slot, worn, rule, taken)
    const curScore = cur?.candidate ? itemValue(cur.candidate.row, pick.filler ? 'tank' : mode, ctx) : 0
    const todo: PetDo = pick.filler ? 'Filler' : cur ? 'Swap in' : 'Add'
    return { order: i + 1, pick, score, vsNow: score - curScore, todo }
  })
}

/** The pet's items the plan does not keep: take them out (an unused one too). */
export function takeOuts(picks: readonly PetPick[], worn: readonly PetWornRow[]): PetWornRow[] {
  const kept = new Set(picks.map((p) => p.cand.id))
  return worn.filter((w) => w.candidate === null || !kept.has(w.candidate.id))
}

/** A weapon whose proc the pet cannot fire, and the owned gems it can, best first. */
export interface ProcSwap {
  weapon: string
  proc: string
  needs: number
  gems: OwnedProcGem[]
}

export function procSwaps(picks: readonly PetPick[], gems: readonly OwnedProcGem[], petLevel: number | null): ProcSwap[] {
  if (petLevel === null) return []
  const out: ProcSwap[] = []
  for (const p of picks) {
    const proc = p.cand.proc
    if (proc === null || !procTooHigh(proc, petLevel) || (p.slot !== 'PRIMARY' && p.slot !== 'SECONDARY')) continue
    out.push({ weapon: p.cand.label, proc: proc.effect, needs: proc.reqLevel ?? 0, gems: procSwapsFor(gems, petLevel).slice(0, 5) })
  }
  return out
}

/** True when the newest check is older than the inventory dump: the pet's list may be stale. */
export function checkOlderThanDump(gear: PetGearRead | null, dumpAt: string | null): boolean {
  if (gear === null || dumpAt === null) return false
  const t = Date.parse(dumpAt)
  return Number.isFinite(t) && gear.ts < t
}
