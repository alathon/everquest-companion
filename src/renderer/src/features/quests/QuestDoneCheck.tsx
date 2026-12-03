// quests/QuestDoneCheck.tsx — the Done box on a graph node and a list row (plan D22: "a done/complete
// checkbox should be on the steps without having to click to view the step details"). A real checkbox,
// in the tab order, with its own name; it sits BESIDE the node's button, never inside it, so a click
// ticks without opening the panel. The tick law is the panel's (questDoneBox, questNodeLog.ts).

import { type JSX, memo } from 'react'
import { Box } from '@mui/material'
import type { QuestGraphNode } from '@shared/quests/questGraphTypes'
import { questDoneBox } from '@shared/quests/questNodeLog'
import { useQuestStepView } from './questStepContext'

export interface QuestDoneCheckProps {
  node: Pick<QuestGraphNode, 'key' | 'kind' | 'state' | 'own' | 'qs' | 'lines'>
  /** the tick colour (the theme's green) */
  color: string
  /** placed by the caller (absolute on a node, inline in a row) */
  sx?: Record<string, unknown>
}

export const QUEST_DONE_BOX = 14

export const QuestDoneCheck = memo(function QuestDoneCheck({ node, color, sx }: QuestDoneCheckProps): JSX.Element | null {
  const t = useQuestStepView()
  const box = questDoneBox(node, t.ticks, { full: t.full, loading: t.loading })
  if (box === null) return null
  const hover = box.disabled && !t.loading ? 'Too many ticks are stored. Clear some old steps to tick more.' : box.checked ? 'Done. Untick to mark it not done.' : 'Mark done'
  return (
    <Box
      component="input"
      type="checkbox"
      checked={box.checked}
      disabled={box.disabled}
      onChange={() => t.setTick(box.keys, box.next)}
      aria-label={box.label}
      title={hover}
      data-testid="quest-done-box"
      data-key={node.key}
      sx={{ width: QUEST_DONE_BOX, height: QUEST_DONE_BOX, m: 0, flex: 'none', cursor: box.disabled ? 'default' : 'pointer', accentColor: color, '&:focus-visible': { outline: `2px solid ${color}`, outlineOffset: '1px' }, ...sx }}
    />
  )
})
