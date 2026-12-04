// quests/questEvidenceStore.ts — the Quests evidence, one answer per window (efficiency review
// 2026-12-03, #5).
//
// The Quests tab, its overlay feed and the quest item warning each built the evidence from scratch on
// every loot push: the Sky reconcile, the hand-ins, the held counts, the looted map. Here it is one
// chain of module-scope slots (lib/kept.ts) over the window's shared snapshots (the loot and turn-ins
// modules, the held progress, the one count source, the sales ledger, the faction rows), so the first
// reader of a push computes and every other reader takes the same objects. Not a hook: the item
// warning asks it only when news arrives (QuestItemWatcher.tsx), outside any render.
//
// THE SAME FOLDS AS BEFORE, in the same order (useQuestEvidence.ts's header names each witness):
//   held      the Sky tab's reconcile (`heldItemsOf`, `turnInLedgerOf`: the very slots the Sky and Loot
//             tabs read), less the other hand-ins and the sales (`heldFromRows`)
//   hand-ins  the served `turnins` module, settled the way the Sky tab settles it
//   looted    the loot history
//   inventory the last export's own counts and date
//   standings the Factions rows, each standing number resolved to its /con rung word

import type { CountSource, LootEvent, ProgressState, TurnInSnap } from '@shared/types'
import type { QuestSale } from '@shared/quests/questLootLines'
import type { QuestEvidence } from '../../../../shared/quests/types'
import { buildQuestEvidence, handInsFrom, heldFromRows, inventoryExportFrom, questCountKey, standingsFrom } from '../../../../shared/quests/questEvidence'
import { itemCountKey } from '../../lib/itemName'
import { kept, type Kept } from '../../lib/kept'
import { factionTier } from '../factions/factionTiers'
import type { FactionRowVm } from '../factions/useFactionRows'
import { heldItemsOf, itemOverridesOf, turnInLedgerOf } from '../posky/progressFolds'

/** Everything the evidence is built from: the window's shared snapshots, as the hooks hand them out. */
export interface QuestEvidenceInputs {
  loot: readonly LootEvent[]
  progress: ProgressState | null
  countSource: CountSource
  turnIns: TurnInSnap | null
  sales: readonly QuestSale[]
  factionRows: readonly FactionRowVm[] | null
}

const NO_ROWS: readonly FactionRowVm[] = []

const SLOT = {
  handIns: { last: null } as Kept<ReturnType<typeof handInsFrom>>,
  held: { last: null } as Kept<ReturnType<typeof heldFromRows>>,
  inventory: { last: null } as Kept<ReturnType<typeof inventoryExportFrom>>,
  standings: { last: null } as Kept<Record<string, string>>,
  evidence: { last: null } as Kept<QuestEvidence>
}

/** The standings the evidence carries, from the Factions rows (kept on the rows' identity). */
export function questStandingsOf(rows: readonly FactionRowVm[] | null): Record<string, string> {
  return kept(SLOT.standings, [rows], () => standingsFrom((rows ?? NO_ROWS).map((r) => ({ name: r.name, tier: factionTier(r.standing) }))))
}

/** The evidence as it stands for these inputs; empty-shaped (never null) while the modules load. */
export function questEvidenceOf(x: QuestEvidenceInputs): QuestEvidence {
  const { progress, countSource, sales } = x
  // the loot module's snapshot is never mutated: the reconcile's folds read it as their own type
  const lootHistory = x.loot as LootEvent[]
  const ledger = turnInLedgerOf(progress, x.turnIns)
  const { inventoryRows } = heldItemsOf({
    lootHistory,
    progress,
    countSource,
    turnIns: ledger.turnIns,
    detectedTurnIns: ledger.detected,
    trades: ledger.trades,
    overrides: itemOverridesOf(progress)
  })
  const trades = ledger.trades
  const inventoryInfo = progress?.inventorySource
  // `log` and `handins` never read the dump, so a count under them is the loot history's.
  const readsDump = countSource !== 'log' && countSource !== 'handins'
  const dumpAt = inventoryInfo?.generatedAt
  const handIns = kept(SLOT.handIns, [trades], () => handInsFrom(trades, itemCountKey))
  const held = kept(SLOT.held, [inventoryRows, readsDump, handIns, countSource, dumpAt, sales], () =>
    heldFromRows(inventoryRows, readsDump, { handIns, itemKey: itemCountKey, fold: questCountKey, counted: countSource === 'handins', sales, ...(dumpAt === undefined ? {} : { dumpAt }) })
  )
  const inventory = kept(SLOT.inventory, [inventoryRows, inventoryInfo, readsDump], () => inventoryExportFrom(inventoryRows, inventoryInfo, readsDump, questCountKey))
  const standings = questStandingsOf(x.factionRows)
  return kept(SLOT.evidence, [held, trades, handIns, lootHistory, standings, inventory], () =>
    buildQuestEvidence({
      held: held.held,
      heldFrom: held.heldFrom,
      turnIns: trades,
      handIns,
      loot: lootHistory,
      standings,
      // the tab's evidence is filed under its own key: the wiki's and the game's spellings join
      itemKey: questCountKey,
      ...(inventory === undefined ? {} : { inventory })
    })
  )
}
