// quests/QuestFactionLine.tsx — one line summing what a quest or a plan does to faction (plan D20:
// "This plan lowers: X, Y. Needs: Z Warmly (you: Amiable)"), and, per quest, the hits its page states
// but ties to no step ("At some step of this quest"). Said only when the data has any.

import { type JSX, useMemo } from 'react'
import { Box } from '@mui/material'
import type { QuestEntry } from '@shared/types'
import type { QuestGraph } from '@shared/quests/questGraphTypes'
import { questFactionSummary, unpinnedWords } from '@shared/quests/questMarks'
import type { QuestDetailIndex } from '@shared/quests/types'
import { useQuestMarkColors } from './questMarkColors'
import { QuestMarkIcon } from './QuestMarkIcons'
import { useQuestStepView } from './questStepContext'

export interface QuestFactionLineProps {
  graph: QuestGraph
  quests: readonly QuestEntry[]
  details: QuestDetailIndex
  /** "This plan" or "This quest" */
  who: string
}

export function QuestFactionLine({ graph, quests, details, who }: QuestFactionLineProps): JSX.Element | null {
  const standings = useQuestStepView().evidence.standings
  const m = useQuestMarkColors()
  const s = useMemo(() => questFactionSummary({ g: graph, quests, details, standings, who }), [graph, quests, details, standings, who])
  if (s.text === '' && s.unpinned.length === 0) return null
  const one = quests.length === 1
  return (
    <Box data-testid="quest-faction-line" sx={{ fontSize: 13, my: 1, display: 'grid', gap: 0.25 }}>
      {s.text !== '' && (
        <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'baseline' }}>
          {s.lowers.length > 0 && <QuestMarkIcon kind="hurts" color={m.hurts} size={12} />}
          <span>{s.text}</span>
        </Box>
      )}
      {s.unpinned.map((u) => (
        <Box key={u.page} data-testid="quest-unpinned" sx={{ color: 'text.secondary' }}>
          At some step of {one ? 'this quest' : (quests.find((q) => q.page === u.page)?.name ?? u.page)} (the page does not say which): {unpinnedWords(u.hits)}.
        </Box>
      ))}
    </Box>
  )
}
