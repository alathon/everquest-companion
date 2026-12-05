// questFilterWarnings.ts - the Plan's items that the saved /advl filters would sell (PR #21).
// Names are joined by the plan's own counting key, so `Drom's Champagne +1` and punctuation
// variants meet the plan's spelling (questEvidence.ts questCountKey).

import { questCountKey } from './questEvidence'
import type { QuestItemNeed } from './questLootWarn'

export interface QuestFilterWarning {
  item: string
  quests: readonly string[]
}

/** A Sell setting threatens future drops even when today's requirement is already held. */
export function questFilterWarnings(needs: ReadonlyMap<string, QuestItemNeed>, sell: readonly string[]): QuestFilterWarning[] {
  if (sell.length === 0) return []
  const sold = new Set(sell.map(questCountKey))
  const warnings: QuestFilterWarning[] = []
  for (const [key, need] of needs) {
    if (need.need > 0 && need.quests.length > 0 && sold.has(key)) warnings.push({ item: need.item, quests: need.quests })
  }
  return warnings
}
