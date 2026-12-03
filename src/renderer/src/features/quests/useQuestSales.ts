// quests/useQuestSales.ts — this launch's sales to merchants for the active character (plan D31), as
// main books them from the live log (main/questLootWatch.ts). One copy per window: asked on the first
// subscriber, replaced by main's push on every new sale, asked again after a character switch. The
// Quests evidence takes them off the held count (useQuestEvidence.ts); the item warning reads new ones.

import { useSyncExternalStore } from 'react'
import type { QuestSale } from '@shared/quests/questLootLines'

const NONE: QuestSale[] = []
let held: QuestSale[] = NONE
let listening = false
const subs = new Set<() => void>()

function publish(next: QuestSale[]): void {
  held = next
  for (const s of subs) s()
}

function ask(): void {
  void window.eq.getQuestSales().then(publish, () => undefined)
}

function subscribe(onChange: () => void): () => void {
  if (!listening) {
    listening = true
    window.eq.onQuestSales(publish)
    window.eq.onCharacter(() => {
      publish(NONE)
      ask()
    })
    ask()
  }
  subs.add(onChange)
  return () => {
    subs.delete(onChange)
  }
}

export function useQuestSales(): readonly QuestSale[] {
  return useSyncExternalStore(subscribe, () => held)
}
