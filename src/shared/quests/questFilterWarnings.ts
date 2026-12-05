// questFilterWarnings.ts - the Plan's items that the saved /advl filters would sell (PR #21).
// Names are joined by the plan's own counting key, so `Drom's Champagne +1` and punctuation
// variants meet the plan's spelling (questEvidence.ts questCountKey), and the game's name of an item
// the pack found under another spelling (`Head of Sir Edwin Motte` for the page's `Head`,
// questLootWarn.ts questItemAliases) meets the plan's too. The epic keep list's half is
// questEpicKeep.ts `epicFilterWarnings`.

import { questCountKey } from './questEvidence'
import type { QuestItemNeed } from './questLootWarn'

export interface QuestFilterWarning {
  item: string
  quests: readonly string[]
}

/** A Sell setting threatens future drops even when today's requirement is already held. */
export function questFilterWarnings(needs: ReadonlyMap<string, QuestItemNeed>, sell: readonly string[], aliases?: ReadonlyMap<string, readonly string[]>): QuestFilterWarning[] {
  if (sell.length === 0) return []
  const sold = new Set(sell.map(questCountKey))
  for (const k of [...sold]) for (const a of aliases?.get(k) ?? []) sold.add(a)
  const warnings: QuestFilterWarning[] = []
  for (const [key, need] of needs) {
    if (need.need > 0 && need.quests.length > 0 && sold.has(key)) warnings.push({ item: need.item, quests: need.quests })
  }
  return warnings
}

/** The keys of the items the plan's open steps still take: what the plan's own Sell warning speaks for. */
export function questNeedKeys(needs: ReadonlyMap<string, QuestItemNeed>): Set<string> {
  const out = new Set<string>()
  for (const [key, need] of needs) if (need.need > 0) out.add(key)
  return out
}
