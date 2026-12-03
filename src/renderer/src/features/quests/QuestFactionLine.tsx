// quests/QuestFactionLine.tsx — one line summing what a quest or a plan does to faction (plan D20:
// "This plan lowers these factions: X, Y. Needs: Z Warmly (you: Amiable)"), and, per quest, the hits its page states
// but ties to no step ("At some step of this quest"). Said only when the data has any. Each lowered
// faction is its ignore toggle (plan D32); ignored ones leave the sum and are listed apart, dimmed,
// so a click can care again.

import { type JSX, useMemo } from 'react'
import { Box } from '@mui/material'
import type { QuestEntry } from '@shared/types'
import type { QuestGraph } from '@shared/quests/questGraphTypes'
import { questFactionSummary, unpinnedWords } from '@shared/quests/questMarks'
import type { QuestDetailIndex } from '@shared/quests/types'
import { FactionCareButton, useIgnoredFactions, type IgnoredFactions } from './QuestFactionCare'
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

function Names({ names, care }: { names: readonly string[]; care: IgnoredFactions }): JSX.Element {
  return (
    <>
      {names.map((f, i) => (
        <span key={f}>
          {i > 0 && ', '}
          <FactionCareButton faction={f} care={care} />
        </span>
      ))}
    </>
  )
}

export function QuestFactionLine({ graph, quests, details, who }: QuestFactionLineProps): JSX.Element | null {
  const standings = useQuestStepView().evidence.standings
  const m = useQuestMarkColors()
  const care = useIgnoredFactions()
  const s = useMemo(() => questFactionSummary({ g: graph, quests, details, standings, who, ignored: care.ignored }), [graph, quests, details, standings, who, care.ignored])
  const needs = s.needs.map((x) => `${x.faction ?? ''} ${x.standing} (you: ${x.mine ?? '?'})`).join(', ')
  if (s.lowers.length + s.ignoredLowers.length + s.needs.length + s.unpinned.length === 0) return null
  const one = quests.length === 1
  return (
    <Box data-testid="quest-faction-line" sx={{ fontSize: 13, my: 1, display: 'grid', gap: 0.25 }}>
      <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'baseline', flexWrap: 'wrap' }}>
        {s.lowers.length > 0 && <QuestMarkIcon kind="hurts" color={m.hurts} size={12} />}
        <span data-testid="quest-faction-sum">
          {s.lowers.length > 0 && (
            <>
              {who} lowers these factions: <Names names={s.lowers} care={care} />.{' '}
            </>
          )}
          {needs !== '' && `Needs: ${needs}.`}
          {s.ignoredLowers.length > 0 && (
            <Box component="span" sx={{ color: 'text.secondary' }}>
              {' '}
              Ignored: <Names names={s.ignoredLowers} care={care} />.
            </Box>
          )}
        </span>
      </Box>
      {s.unpinned.map((u) => (
        <Box key={u.page} data-testid="quest-unpinned" sx={{ color: 'text.secondary' }}>
          At some step of {one ? 'this quest' : (quests.find((q) => q.page === u.page)?.name ?? u.page)} (the page does not say which): {unpinnedWords(u.hits, care.ignored)}.
        </Box>
      ))}
    </Box>
  )
}
