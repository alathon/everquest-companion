// quests/questProgressSeam.ts — THE ONE SEAM between the Quests tab's screens and the player's
// progress (plan, ticks, pins; stored per character + server in main) and the log's evidence
// (held items, hand-ins, standings). Everything below QuestsView takes both as props.

import { useMemo } from 'react'
import { EMPTY_QUEST_PROGRESS, type QuestEvidence, type QuestProgressState } from '@shared/quests/types'
import { useQuestEvidence } from './useQuestEvidence'
import { useQuestProgress } from './useQuestProgress'

export interface QuestTabProgress {
  /** empty until main answers for this character, and again right after a character switch */
  progress: QuestProgressState
  evidence: QuestEvidence
  /** add the quest page to the plan, or take it out */
  togglePlan: (page: string) => void
  /** pin the quest page to the top of the list, or unpin it */
  togglePin: (page: string) => void
  /** tick a graph node by hand (true), take a detected mark back (false), or clear (null); keys are
   *  `<page>|<node key>` tick keys (questProgressStore.ts `nodeTickKeys`) */
  setTick: (keys: readonly string[], value: boolean | null) => void
}

export function useQuestTabProgress(): QuestTabProgress {
  const { state, setTicks, togglePlan, togglePin } = useQuestProgress()
  const evidence = useQuestEvidence()
  return useMemo(
    () => ({
      progress: state ?? EMPTY_QUEST_PROGRESS,
      evidence,
      togglePlan: (page: string) => void togglePlan(page),
      togglePin: (page: string) => void togglePin(page),
      setTick: (keys: readonly string[], value: boolean | null) => void setTicks(keys, value)
    }),
    [state, evidence, setTicks, togglePlan, togglePin]
  )
}
