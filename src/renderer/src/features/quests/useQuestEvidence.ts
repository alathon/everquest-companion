// quests/useQuestEvidence.ts — what the log and the dumps say, as one memoized `QuestEvidence`.
//
// NOTHING IS RECOUNTED HERE. It composes the hooks the other tabs already run:
//   held      the Plane of Sky tab's reconcile rows (`useInventoryRows`, which is `useProgressCore`:
//             loot fold + inventory dump, under the one "Count items from" pick, `useCountSource`).
//             That reconcile subtracts only Plane of Sky turn-ins, destroys and auto-sold loot, so the
//             other hand-ins the log proved are taken off here (`heldFromRows`, questEvidence.ts),
//             less what the Sky ledger already took. A Sky item reads the same in both tabs.
//   hand-ins  the served `turnins` module, settled the way the Sky tab settles it (`settleRefusals`).
//   looted    the served `loot` history (read through the same rows hook).
//   inventory the last export's own counts and date (the rows' `inv`, `inventorySource`), so a count
//             can say which witness it is (plan D25, shared/quests/questHeld.ts).
//   sales     this launch's sales to merchants (useQuestSales.ts, plan D31), taken off the held count
//             too: an item sold away no longer reads held.
//   standings the Factions tab's own rows (`useFactionData`: dump + log receipts), each standing
//             number resolved to its /con rung word by `factionTier`.
// The pure folds are shared/quests/questEvidence.ts.

import { useMemo } from 'react'
import type { TurnInEvent, TurnInSnap } from '@shared/types'
import type { QuestEvidence } from '../../../../shared/quests/types'
import { buildQuestEvidence, handInsFrom, heldFromRows, inventoryExportFrom, standingsFrom } from '../../../../shared/quests/questEvidence'
import { getPoskyData } from '../../data'
import { itemCountKey } from '../../lib/itemName'
import { useModule } from '../../lib/useModule'
import { useFactionData } from '../factions/useFactionRows'
import { factionTier } from '../factions/factionTiers'
import { useInventoryRows } from '../posky/useProgress'
import { settleRefusals } from '../posky/turnInCelebration'
import { useQuestSales } from './useQuestSales'

const EMPTY_TRADES: TurnInEvent[] = []
const posky = getPoskyData()

/** The evidence as it stands now; empty-shaped (never null) while the modules load. */
export function useQuestEvidence(): QuestEvidence {
  const { lootHistory, inventoryRows, countSource, inventoryInfo } = useInventoryRows()
  const turnInsRaw = useModule<TurnInSnap>('turnins')
  const factions = useFactionData()
  const sales = useQuestSales()

  const trades = useMemo(() => settleRefusals(turnInsRaw ?? EMPTY_TRADES, posky.quests), [turnInsRaw])
  // `log` and `handins` never read the dump, so a count under them is the loot history's.
  const readsDump = countSource !== 'log' && countSource !== 'handins'
  const dumpAt = inventoryInfo?.generatedAt
  const held = useMemo(() => {
    const handIns = handInsFrom(trades, itemCountKey)
    return heldFromRows(inventoryRows, readsDump, { handIns, itemKey: itemCountKey, counted: countSource === 'handins', sales, ...(dumpAt === undefined ? {} : { dumpAt }) })
  }, [inventoryRows, readsDump, trades, countSource, dumpAt, sales])
  const inventory = useMemo(() => inventoryExportFrom(inventoryRows, inventoryInfo, readsDump), [inventoryRows, inventoryInfo, readsDump])
  const standings = useMemo(
    () => standingsFrom((factions.rows ?? []).map((r) => ({ name: r.name, tier: factionTier(r.standing) }))),
    [factions.rows]
  )
  return useMemo(
    () =>
      buildQuestEvidence({
        held: held.held,
        heldFrom: held.heldFrom,
        turnIns: trades,
        loot: lootHistory,
        standings,
        itemKey: itemCountKey,
        ...(inventory === undefined ? {} : { inventory })
      }),
    [held, trades, lootHistory, standings, inventory]
  )
}
