// quests/QuestPanelMarks.tsx — the node panel's "Faction and danger" section (plan D20): every mark the
// step carries in words with its icon, loud first; on a quest's final step also the hits the quest's
// page states but ties to no step ("At some step of this quest"), never pinned to a guessed step.

import type { JSX } from 'react'
import { Box, Typography } from '@mui/material'
import type { QuestGraph, QuestGraphNode } from '@shared/quests/questGraphTypes'
import { graphNeeds, questMarkLines, questNodeMarks, questUnpinnedHits, unpinnedWords } from '@shared/quests/questMarks'
import type { QuestEvidence } from '@shared/quests/types'
import type { QuestTabData } from './questData'
import { useQuestMarkColors } from './questMarkColors'
import { QuestMarkChip } from './QuestMarkIcons'

const dim = { color: 'text.secondary' }

/** The final step of each quest it ends: the hits its page ties to no step. */
function unpinnedFor(n: QuestGraphNode, g: QuestGraph, data: QuestTabData): { name: string; words: string }[] {
  const pages = Object.entries(g.questRoots).filter(([, key]) => key === n.key).map(([page]) => page)
  return pages.flatMap((page) => {
    const q = data.byPage.get(page)
    const words = q === undefined ? '' : unpinnedWords(questUnpinnedHits(q, data.details[page]?.steps))
    return words === '' ? [] : [{ name: q?.name ?? page, words }]
  })
}

export function QuestPanelMarks({ n, graph, evidence, data }: { n: QuestGraphNode; graph: QuestGraph; evidence: QuestEvidence; data: QuestTabData }): JSX.Element | null {
  const m = useQuestMarkColors()
  const marks = questNodeMarks(n, graph, evidence.standings, graphNeeds(graph))
  const lines = questMarkLines(marks)
  const unpinned = unpinnedFor(n, graph, data)
  if (lines.length === 0 && unpinned.length === 0) return null
  return (
    <Box sx={{ mt: 1.5 }} data-testid="quest-node-marks-panel">
      <Typography variant="caption" component="h4" sx={{ ...dim, fontWeight: 600 }}>
        Faction and danger
      </Typography>
      {lines.map((l, i) => (
        <Box key={`${l.kind}:${String(i)}`} sx={{ fontSize: 13, my: 0.25 }}>
          <QuestMarkChip kind={l.kind} color={m[l.kind]} size={13} fontSize={13} text={l.words} {...(l.need === undefined ? {} : { need: l.need })} />
        </Box>
      ))}
      {unpinned.map((u) => (
        <Box key={u.name} sx={{ fontSize: 13, my: 0.25 }} data-testid="quest-node-unpinned">
          <Box component="span" sx={dim}>At some step of {u.name}: </Box>
          {u.words}
        </Box>
      ))}
    </Box>
  )
}
