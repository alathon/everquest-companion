// quests/questMarksUi.ts — every node's faction and danger marks for a graph (plan D20), from the
// player's standings in the step context; the rules are shared/quests/questMarks.ts.

import { useMemo } from 'react'
import type { QuestGraph } from '@shared/quests/questGraphTypes'
import { questGraphMarks, type QuestNodeMarks } from '@shared/quests/questMarks'
import { useQuestStepView } from './questStepContext'

export function useGraphMarks(g: QuestGraph): ReadonlyMap<string, QuestNodeMarks> {
  const standings = useQuestStepView().evidence.standings
  return useMemo(() => questGraphMarks(g, standings), [g, standings])
}
