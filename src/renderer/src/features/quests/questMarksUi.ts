// quests/questMarksUi.ts — every node's faction and danger marks for a graph (plan D20), from the
// player's standings in the step context and the ignored factions (the Factions tab's don't-care
// marks, plan D32); the rules are shared/quests/questMarks.ts.

import { useMemo } from 'react'
import type { QuestGraph } from '@shared/quests/questGraphTypes'
import { questGraphMarks, type QuestNodeMarks } from '@shared/quests/questMarks'
import { useDontCareFactions } from '../factions/useDontCareFactions'
import { useQuestStepView } from './questStepContext'

export function useGraphMarks(g: QuestGraph): ReadonlyMap<string, QuestNodeMarks> {
  const standings = useQuestStepView().evidence.standings
  const ignored = useDontCareFactions().keys
  return useMemo(() => questGraphMarks(g, standings, ignored), [g, standings, ignored])
}
