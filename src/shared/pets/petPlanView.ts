// pets/petPlanView.ts: the Best gear card's rows: each pick against what the pet wears in that
// slot now (Keep, Swap in, Add), the pet's items the plan leaves out (Take out), and the proc
// swaps a pet weapon needs when its proc is above the pet's level.

import type { PetGearRead } from '../characterTypes'
import type { EquipSlot } from '../planner/types'
import type { PetMode, PetScoreContext } from './petScore'
import { petUse, planValue, type PetPick, type PetWearRule, type PetWornRow } from './petPlan'
import { procSwapsFor, procTooHigh, type OwnedProcGem } from './petProcs'
import type { ProcWorthOf } from './petProcWorth'

export type PetDo = 'Keep' | 'Swap in' | 'Add'

export interface PlanRow {
  order: number
  pick: PetPick
  /** what the item adds to the planned set, in the card's mode (the set without it scores this much less) */
  score: number
  /** what the set gains over keeping the pet's current item in that slot; null for a Keep */
  vsNow: number | null
  todo: PetDo
}

/** How the card scores: its mode, the pets' context, the class rule. */
export interface PlanScoring {
  mode: PetMode
  ctx: PetScoreContext
  rule: PetWearRule
}

/** The pet's current used item in this wear slot that the plan does not keep, if any. */
function replacedIn(slot: EquipSlot, worn: readonly PetWornRow[], rule: PetWearRule, taken: Set<string>): PetWornRow | undefined {
  const r = worn.find((w) => w.slot === slot && w.candidate !== null && !taken.has(w.candidate.id) && petUse(w.candidate.row, rule) !== null)
  if (r?.candidate) taken.add(r.candidate.id)
  return r
}

/** Each pick's row: Keep, Swap in or Add, with what it adds inside the whole set (haste does not stack, so an item alone says little). */
export function planRows(picks: readonly PetPick[], worn: readonly PetWornRow[], { mode, ctx, rule }: PlanScoring): PlanRow[] {
  const total = planValue(picks, mode, ctx)
  const taken = new Set<string>(picks.filter((p) => p.cand.onPet).map((p) => p.cand.id))
  return picks.map((pick, i) => {
    const without = picks.filter((p) => p !== pick)
    const score = total - planValue(without, mode, ctx)
    if (pick.cand.onPet) return { order: i + 1, pick, score, vsNow: null, todo: 'Keep' as const }
    const cur = replacedIn(pick.slot, worn, rule, taken)
    const back = cur?.candidate && cur.slot ? [...without, { cand: cur.candidate, slot: cur.slot }] : without
    return { order: i + 1, pick, score, vsNow: total - planValue(back, mode, ctx), todo: cur ? ('Swap in' as const) : ('Add' as const) }
  })
}

/** True when the plan is the pet's current gear as it stands: nothing to give, nothing to take out. */
export function planIsCurrent(rows: readonly PlanRow[], outs: readonly PetWornRow[]): boolean {
  return outs.length === 0 && rows.every((r) => r.todo === 'Keep')
}

/** The pet's items the plan does not keep: take them out (an unused one too). */
export function takeOuts(picks: readonly PetPick[], worn: readonly PetWornRow[]): PetWornRow[] {
  const kept = new Set(picks.map((p) => p.cand.id))
  return worn.filter((w) => w.candidate === null || !kept.has(w.candidate.id))
}

/** An owned gem offered for a swap: `copies` of it sit in that one place. */
export type ProcSwapGem = OwnedProcGem & { copies: number }

/** A weapon whose proc the pet cannot fire, and the owned gems it can, best first. */
export interface ProcSwap {
  /** the hand: one weapon in both hands is two swaps */
  slot: EquipSlot
  weapon: string
  proc: string
  needs: number
  gems: ProcSwapGem[]
}

/**
 * Copies of one gem in one place are one line, `x2` (the owner's errors.log, 2026-12-05: two
 * Earthshaker in Exaltations storage drew two identical lines under one key). Kept in the order
 * given, so the first copy (a spare before one in use) speaks for the place.
 */
export function gemsByPlace(gems: readonly OwnedProcGem[]): ProcSwapGem[] {
  const byPlace = new Map<string, ProcSwapGem>()
  for (const g of gems) {
    const key = `${g.name}\n${g.location}`
    const had = byPlace.get(key)
    if (had === undefined) byPlace.set(key, { ...g, copies: 1 })
    else had.copies++
  }
  return [...byPlace.values()]
}

export function procSwaps(picks: readonly PetPick[], gems: readonly OwnedProcGem[], petLevel: number | null, worthOf: ProcWorthOf): ProcSwap[] {
  if (petLevel === null) return []
  const out: ProcSwap[] = []
  for (const p of picks) {
    const proc = p.cand.proc
    if (proc === null || !procTooHigh(proc, petLevel) || (p.slot !== 'PRIMARY' && p.slot !== 'SECONDARY')) continue
    out.push({ slot: p.slot, weapon: p.cand.label, proc: proc.effect, needs: proc.reqLevel ?? 0, gems: gemsByPlace(procSwapsFor(gems, petLevel, worthOf)).slice(0, 5) })
  }
  return out
}

/** True when the newest check is older than the inventory dump: the pet's list may be stale. */
export function checkOlderThanDump(gear: PetGearRead | null, dumpAt: string | null): boolean {
  if (gear === null || dumpAt === null) return false
  const t = Date.parse(dumpAt)
  return Number.isFinite(t) && gear.ts < t
}
