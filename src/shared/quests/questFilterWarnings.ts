import { LOOT_FILTER_SELL, type LootFilterEntry } from '../lootFilters'
import { questCountKey } from './questEvidence'
import type { QuestItemNeed } from './questLootWarn'

export interface QuestFilterWarning {
  item: string
  quests: readonly string[]
}

/** A Sell setting threatens future drops even when today's requirement is already held. */
export function questFilterWarnings(
  needs: ReadonlyMap<string, QuestItemNeed>,
  entries: readonly LootFilterEntry[]
): QuestFilterWarning[] {
  const sold = new Set(entries.filter((entry) => entry.filterId === LOOT_FILTER_SELL).map((entry) => questCountKey(entry.name)))
  const warnings: QuestFilterWarning[] = []
  for (const [key, need] of needs) {
    if (need.need > 0 && need.quests.length > 0 && sold.has(key)) warnings.push({ item: need.item, quests: need.quests })
  }
  return warnings
}
