// quests/QuestItemText.tsx — a line of quest text whose item names show the app's item card on hover
// (owner, 2026-12-02: "just add hover over item name to show that item detail, still want the hover on
// panel to see details"). Each visible item name is its own target (lib/KnownItemTooltip, click-through:
// opens below, takes no pointer, closes on pointerdown, so the click still reaches the node or row it
// sits in); the rest of the text stays plain, and the node's own words hover answers everywhere else.
// An item name carries `title=""`, which stops the node's native words tooltip over the name: one
// hover at a time.

import { type JSX, memo, useMemo } from 'react'
import { Box } from '@mui/material'
import { questItemCardName, questTextParts } from '@shared/quests/questItemCard'
import { KnownItemTooltip } from '../../lib/KnownItemTooltip'
import { useQuestStepView } from './questStepContext'

export interface QuestItemTextProps {
  text: string
  /** the items the text may name (questNodeItems) */
  items: readonly string[]
}

const NAME = { textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: 'rgba(255,255,255,0.35)', textUnderlineOffset: '2px' } as const

export const QuestItemText = memo(function QuestItemText({ text, items }: QuestItemTextProps): JSX.Element {
  const index = useQuestStepView().items
  const parts = useMemo(() => questTextParts(text, items), [text, items])
  return (
    <>
      {parts.map((p, i) =>
        p.item === undefined ? (
          <span key={`${String(i)}:${p.text}`}>{p.text}</span>
        ) : (
          <KnownItemTooltip key={`${String(i)}:${p.text}`} name={questItemCardName(p.item, index[p.item])} clickThrough>
            <Box component="span" title="" data-testid="quest-item-name" data-item={p.item} sx={NAME}>
              {p.text}
            </Box>
          </KnownItemTooltip>
        )
      )}
    </>
  )
})
