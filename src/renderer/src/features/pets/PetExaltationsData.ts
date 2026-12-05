// pets/PetExaltationsData.ts: the Exaltations section's inputs: the pet items (Best gear's picks or
// what the pet wears), their sockets from your inventory dump, the exaltations you own and the
// proc advice. Every derivation is in shared/pets/petExalt*.ts.

import { useMemo } from 'react'
import type { CarryRow } from '@shared/carryAll'
import { petSlotCount } from '@shared/pets/petFacts'
import { gearByKey } from '@shared/pets/petPlan'
import { exaltPicks, ownedGems, petExaltItems, type ExaltView, type OwnedGem, type PetExaltItem } from '@shared/pets/petExalt'
import { procAdvice, type AdviceContext, type ProcAdvice } from '@shared/pets/petExaltAdvice'
import { useRawPref } from '../combat/useCombatPrefs'
import { useCharacterSheet } from '../character/useCharacterSheet'
import { useGearIndex } from '../gear/gearData'
import type { PetsData } from './usePets'

const NO_ROWS: readonly CarryRow[] = []

export interface PetExaltData {
  view: ExaltView
  setView: (v: ExaltView) => void
  items: PetExaltItem[]
  gems: OwnedGem[]
  procs: ProcAdvice[]
  ac: AdviceContext
}

/** Which pet items the section shows, remembered: Best gear's (the default) or what the pet wears. */
function useExaltView(): [ExaltView, (v: ExaltView) => void] {
  const [raw, setRaw] = useRawPref('eq.pets.exaltView')
  return [raw === 'now' ? 'now' : 'best', (v) => setRaw(v)]
}

export function usePetExalt(d: PetsData): PetExaltData {
  const [view, setView] = useExaltView()
  const { sheet } = useCharacterSheet()
  const index = useGearIndex()
  const byKey = useMemo(() => gearByKey(index.rows), [index.rows])
  const carry = sheet?.carry.rows ?? NO_ROWS
  const gems = useMemo(() => ownedGems(carry, byKey), [carry, byKey])
  const { ctx, rule, petLevel } = d.setup
  const slots = petSlotCount(d.mine)
  const items = useMemo(() => {
    const picks = exaltPicks({ worn: d.worn, storage: d.storage, rule, includeWorn: d.includeWorn, slots, mode: d.mode, ctx }, view)
    return petExaltItems(picks, carry, gems)
  }, [d.worn, d.storage, rule, d.includeWorn, slots, d.mode, ctx, view, carry, gems])
  const ac = useMemo<AdviceContext>(() => ({ petLevel, rule, dualWield: ctx.dw > 0 }), [petLevel, rule, ctx.dw])
  const procs = useMemo(() => procAdvice(items, gems, ac), [items, gems, ac])
  return { view, setView, items, gems, procs, ac }
}
