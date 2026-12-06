// pets/usePetPlan.ts: Best gear's plan, the Pet Den's heaviest derivation (the climb over every set
// from your storage, shared/pets/petExalt.ts `bestGearPlan`), computed once and shared by Best gear
// and the Exaltations section. Kept in a one-entry cache outside React (shared/gapMemo.ts
// `memoLast`), keyed on usePets' memoized inputs, so a section switch that remounts Best gear or
// Exaltations reads the answer instead of climbing again (owner, 2026-12-06: "The pet den tab is
// RIDICULOUSLY slow switching between tabs").

import { useMemo } from 'react'
import { memoLast } from '@shared/gapMemo'
import { petSlotCount } from '@shared/pets/petFacts'
import { bestGearPlan, type BestGearPlan } from '@shared/pets/petExalt'
import type { PetsData } from './usePets'

const LAST = memoLast<BestGearPlan>()

/** The pet's current used items and Best gear's picks, for these inputs. */
export function usePetPlan(d: PetsData): BestGearPlan & { slots: number } {
  const { ctx, rule } = d.setup
  const slots = petSlotCount(d.mine)
  const { worn, storage, includeWorn, mode } = d
  return useMemo(() => {
    const plan = LAST([worn, storage, includeWorn, mode, slots, ctx, rule], () => bestGearPlan({ worn, storage, rule, includeWorn, slots, mode, ctx }))
    return { ...plan, slots }
  }, [worn, storage, includeWorn, mode, slots, ctx, rule])
}
