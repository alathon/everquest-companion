// quests/questStepContext.ts — what the steps drawn on the graph and the list read beside the graph
// itself: the stored ticks and the one write door for their Done boxes (plan D22, the same ones the
// node panel's Done switch uses), and the evidence for a held count's source (plan D25). A context so
// the memoized graph and list do not thread progress through every prop.

import { createContext, useContext } from 'react'
import { EMPTY_QUEST_EVIDENCE, type QuestEvidence, type QuestItemIndex } from '@shared/quests/types'

export interface QuestStepView {
  ticks: Readonly<Record<string, boolean>>
  /** a new tick would be refused (`ticksFull`) */
  full: boolean
  /** true until main answers: the boxes wait */
  loading: boolean
  setTick: (keys: readonly string[], value: boolean | null) => void
  evidence: QuestEvidence
  /** the quest pack's items, for the item card's lookup name (questItemCardName) */
  items: QuestItemIndex
  /** the log's replies for the ticks are not in yet (useQuestEvidence.ts useQuestEvidenceServed): a
   *  count of steps done would read as final, so it says the ticks are still coming (owner, 2026-12-05) */
  logPending?: boolean
}

/** What a steps-done count says in its place while the log's ticks are still coming. */
export const QUEST_TICKS_PENDING = 'ticks still coming from your log'

const NO_TICKS: Readonly<Record<string, boolean>> = {}

/** No provider: every box waits (loading), so nothing is written from a tree that cannot store it. */
export const QuestStepContext = createContext<QuestStepView>({ ticks: NO_TICKS, full: false, loading: true, setTick: () => undefined, evidence: EMPTY_QUEST_EVIDENCE, items: {} })

export function useQuestStepView(): QuestStepView {
  return useContext(QuestStepContext)
}
