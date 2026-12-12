// pets/usePetSheet.ts: the Pet Den's Best in slot sheet (shared/pets/petSheet.ts), worked out over
// the whole gear index and kept in a one-entry cache outside React like Best gear's plan
// (usePetPlan.ts), so reopening the tab with nothing changed reads the last answer.

import { memoLast } from '@shared/gapMemo'
import type { ItemUpgradeState } from '@shared/itemUpgrade'
import { petSlotCount } from '@shared/pets/petFacts'
import { petSheet, type PetSheet } from '@shared/pets/petSheet'
import type { GearRow } from '@shared/planner/gear'
import { useEraHidden } from '../gear/gearData'
import type { PetsData } from './usePets'

const LAST = memoLast<PetSheet>()
const ANY_ERA = (): boolean => true
const GATE = memoLast<(row: GearRow) => boolean>()

/** The sheet for these inputs; `eraOnly` is the Gear sheet's Current era rule (only a positive in-era, or a copy you hold). */
export function usePetSheet(d: PetsData, rows: readonly GearRow[], ask: { state: ItemUpgradeState; eraOnly: boolean; excluded: ReadonlySet<string> }): PetSheet {
  const { eraUnconfirmed } = useEraHidden()
  const { ctx, rule } = d.setup
  const { worn, storage, mode } = d
  const { state, eraOnly, excluded } = ask
  const slots = petSlotCount(d.mine)
  const inEra = GATE([eraUnconfirmed], () => (row) => !eraUnconfirmed(row))
  const admit = eraOnly ? inEra : ANY_ERA
  return LAST([rows, state.full, state.fraction, worn, storage, rule, slots, mode, ctx, admit, excluded], () => petSheet({ rows, state, worn, storage, rule, slots, mode, ctx, admit, excluded }))
}
