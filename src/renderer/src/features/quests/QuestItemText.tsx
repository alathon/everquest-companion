// quests/QuestItemText.tsx — a line of quest text whose item names show the app's item card on hover
// (owner, 2026-12-02: "just add hover over item name to show that item detail, still want the hover on
// panel to see details"). Each visible item name is its own target (lib/KnownItemTooltip, click-through:
// opens below, takes no pointer, closes on pointerdown, so the click still reaches the node or row it
// sits in); the rest of the text stays plain, and the node's own words hover answers everywhere else.
// An item name carries `title=""`, which stops the node's native words tooltip over the name: one
// hover at a time.
//
// A SCROLL written where an item goes ("Spell: Gather Shadows"; owner, 2026-12-05) shows THE spell card
// of the spell it teaches instead (lib/SpellName, SpellTooltip): in text the name is a link to the spell
// (its click opens the spell and nothing else); on an anchor whose click opens the item panel it is the
// card only (`QuestItemCard`). An item is drawn by its REAL NAME, our record's (questItemShownName), which
// the text already holds; it is matched to the item's key here, so its card still opens.

import { type JSX, memo, useMemo } from 'react'
import { Box } from '@mui/material'
import type { QuestItemInfo } from '@shared/quests/types'
import { questItemCardName, questShownNames, questTextParts } from '@shared/quests/questItemCard'
import { scrollSpellName } from '@shared/scrollSpell'
import { KnownItemTooltip } from '../../lib/KnownItemTooltip'
import { SpellTooltip, type SpellTooltipProps } from '../../lib/SpellCard'
import { SpellName } from '../../lib/SpellName'
import { useQuestStepView } from './questStepContext'

export interface QuestItemTextProps {
  text: string
  /** the items the text may name (questNodeItems) */
  items: readonly string[]
}

/** An item name's look in quest text (a dotted underline: it has a card on hover); the Wiki guide's item names too. */
export const QUEST_ITEM_NAME_SX = { textDecorationLine: 'underline', textDecorationStyle: 'dotted', textDecorationColor: 'rgba(255,255,255,0.35)', textUnderlineOffset: '2px' } as const

export const QuestItemText = memo(function QuestItemText({ text, items }: QuestItemTextProps): JSX.Element {
  const index = useQuestStepView().items
  const parts = useMemo(() => questTextParts(text, items, questShownNames(items, index)), [text, items, index])
  return (
    <>
      {parts.map((p, i) => {
        const key = `${String(i)}:${p.text}`
        if (p.item === undefined) return <span key={key}>{p.text}</span>
        const spell = scrollSpellName(p.item)
        if (spell !== undefined) {
          return (
            <SpellName key={key} name={spell} title="" testId="quest-item-spell">
              {p.text}
            </SpellName>
          )
        }
        return (
          <KnownItemTooltip key={key} name={questItemCardName(p.item, index[p.item])} clickThrough>
            <Box component="span" title="" data-testid="quest-item-name" data-item={p.item} sx={QUEST_ITEM_NAME_SX}>
              {p.text}
            </Box>
          </KnownItemTooltip>
        )
      })}
    </>
  )
})

/** THE card over an item name whose own click has a job (opens the item panel, a quest): the app's item
 *  card, or for a scroll the spell card of the spell it teaches, card only (SpellTooltip `link={false}`). */
export function QuestItemCard({ item, info, children }: { item: string; info: QuestItemInfo | undefined; children: SpellTooltipProps['children'] }): JSX.Element {
  const spell = scrollSpellName(item)
  if (spell !== undefined) {
    return (
      <SpellTooltip name={spell} link={false}>
        {children}
      </SpellTooltip>
    )
  }
  return (
    <KnownItemTooltip name={questItemCardName(item, info)} clickThrough>
      {children}
    </KnownItemTooltip>
  )
}

/** The item card over one name that is not item text (a quest's name shows its reward's card, owner,
 *  relayed 2026-12-02: "Hovering over these should maybe show the item?"); no item, no card. The child
 *  should carry `title=""` when an ancestor has a words hover, so the two never show at once. */
export function QuestItemCardOn({ item, children }: { item: string | undefined; children: SpellTooltipProps['children'] }): JSX.Element {
  const index = useQuestStepView().items
  if (item === undefined) return children
  return (
    <QuestItemCard item={item} info={index[item]}>
      {children}
    </QuestItemCard>
  )
}
