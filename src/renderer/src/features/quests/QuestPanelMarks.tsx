// quests/QuestPanelMarks.tsx — the node panel's "Faction and danger" section (plan D20): every mark the
// step carries in words with its icon, loud first; on a quest's final step also the hits the quest's
// page states but ties to no step ("At some step of this quest"), never pinned to a guessed step. A
// lowers / raises line is the faction's ignore toggle (plan D32); an ignored loss reads dimmed with
// "(ignored)". A need is never ignored, so its line is no toggle.

import type { JSX } from 'react'
import { Box, Typography } from '@mui/material'
import type { QuestGraph, QuestGraphNode } from '@shared/quests/questGraphTypes'
import { graphNeeds, questNodeMarks, questPanelMarkLines, questUnpinnedFor, unpinnedWords } from '@shared/quests/questMarks'
import type { QuestEvidence } from '@shared/quests/types'
import type { QuestTabData } from './questData'
import { FactionCareButton, useIgnoredFactions } from './QuestFactionCare'
import { useQuestMarkColors } from './questMarkColors'
import { QuestMarkChip } from './QuestMarkIcons'

const dim = { color: 'text.secondary' }

/** The final step of each quest it ends: the hits its page ties to no step. */
function unpinnedFor(n: QuestGraphNode, g: QuestGraph, data: QuestTabData, ignored: ReadonlySet<string>): { name: string; words: string }[] {
  const pages = Object.entries(g.questRoots).filter(([, key]) => key === n.key).map(([page]) => page)
  return pages.flatMap((page) => {
    const q = data.byPage.get(page)
    // a hit this player's log pinned to a step is on that step's marks, not here (questLogHits.ts)
    const words = q === undefined ? '' : unpinnedWords(questUnpinnedFor(g, q, data.details), ignored)
    return words === '' ? [] : [{ name: q?.name ?? page, words }]
  })
}

export function QuestPanelMarks({ n, graph, evidence, data }: { n: QuestGraphNode; graph: QuestGraph; evidence: QuestEvidence; data: QuestTabData }): JSX.Element | null {
  const m = useQuestMarkColors()
  const care = useIgnoredFactions()
  const marks = questNodeMarks(n, graph, evidence.standings, { needed: graphNeeds(graph), ignored: care.ignored })
  // the note has its own "Note" line in the panel (QuestNodePanel), not one under "Faction and danger"
  const lines = questPanelMarkLines(marks)
  const unpinned = unpinnedFor(n, graph, data, care.ignored)
  if (lines.length === 0 && unpinned.length === 0) return null
  return (
    <Box sx={{ mt: 1.5 }} data-testid="quest-node-marks-panel">
      <Typography variant="caption" component="h4" sx={{ ...dim, fontWeight: 600 }}>
        Faction and danger
      </Typography>
      {lines.map((l, i) => {
        const chip = <QuestMarkChip kind={l.kind} color={m[l.kind]} size={13} fontSize={13} text={l.words} quiet={l.quiet === true} {...(l.need === undefined ? {} : { need: l.need })} />
        return (
          <Box key={`${l.kind}:${String(i)}`} sx={{ fontSize: 13, my: 0.25 }}>
            {l.faction !== undefined && l.kind !== 'needs' ? (
              <FactionCareButton faction={l.faction} care={care}>
                {chip}
              </FactionCareButton>
            ) : (
              chip
            )}
          </Box>
        )
      })}
      {unpinned.map((u) => (
        <Box key={u.name} sx={{ fontSize: 13, my: 0.25 }} data-testid="quest-node-unpinned">
          <Box component="span" sx={dim}>At some step of {u.name}: </Box>
          {u.words}
        </Box>
      ))}
    </Box>
  )
}
