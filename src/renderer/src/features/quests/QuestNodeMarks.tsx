// quests/QuestNodeMarks.tsx — a step's faction and danger marks where the step is drawn (plan D20):
// the badge row at a graph node's bottom right (icons and counts, the words one hover away on the
// node), and the same badges with their words on a list row. Both read `questMarkBadges`, so the graph
// and the list never disagree. The node corner with the Done box stays clear (coordinator, 2026-12-02).

import { type JSX, memo } from 'react'
import { Box } from '@mui/material'
import { QUEST_BADGE_ICON, questMarkBadges, questMarkLines, type QuestNodeMarks } from '@shared/quests/questMarks'
import type { QuestMarkColors } from '@shared/quests/questLegend'
import { QuestMarkChip } from './QuestMarkIcons'

/** The node's badge row, bottom right, left of the plan dots. */
export const QuestNodeBadges = memo(function QuestNodeBadges({ marks, colors, right }: { marks: QuestNodeMarks; colors: QuestMarkColors; right: number }): JSX.Element | null {
  const badges = questMarkBadges(marks)
  if (badges.length === 0) return null
  return (
    <Box component="span" data-testid="quest-node-marks" sx={{ position: 'absolute', right, bottom: 6, display: 'flex', gap: '3px', alignItems: 'center' }}>
      {badges.map((b) => (
        <QuestMarkChip key={b.kind} kind={b.kind} color={colors[b.kind]} size={QUEST_BADGE_ICON} count={b.count} quiet={b.quiet === true} {...(b.need === undefined ? {} : { need: b.need })} />
      ))}
    </Box>
  )
})

/** A list row's marks: each badge with its words, loud first. */
export const QuestRowMarks = memo(function QuestRowMarks({ marks, colors }: { marks: QuestNodeMarks; colors: QuestMarkColors }): JSX.Element | null {
  const lines = questMarkLines(marks)
  if (lines.length === 0) return null
  return (
    <Box component="span" data-testid="quest-row-marks" sx={{ display: 'inline-flex', flexWrap: 'wrap', gap: '2px 10px', ml: 1, verticalAlign: 'baseline' }}>
      {lines.map((l, i) =>
        // the quiet note is the small "i" only; its words are its hover (and the row's)
        l.kind === 'note' ? (
          <QuestMarkChip key={`${l.kind}:${String(i)}`} kind="note" color={colors.note} title={l.words} />
        ) : (
          <QuestMarkChip key={`${l.kind}:${String(i)}`} kind={l.kind} color={colors[l.kind]} text={l.words} quiet={l.quiet === true} {...(l.need === undefined ? {} : { need: l.need })} />
        )
      )}
    </Box>
  )
})
