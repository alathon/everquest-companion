// quests/QuestRecipeDoor.tsx — "Open in Tradeskills" on a crafted item (owner, 2026-12-03, on the
// item panel for Bog Juice: "crafted items should take us to the tradeskill crafting or have a link
// for it or something also"). The Tradeskills tab opens on that tradeskill's workbench with the
// recipe picked (`appRouting.openTradeskills`), and its Back returns here with the panel still open.
//
// Drawn only when the Tradeskills recipe book makes the item (shared/tradeskillItemDoor.ts): a quest
// combine the book does not hold gets no button, never a dead one. The book is the Tradeskills tab's
// own read (one fetch per window), asked only once a panel that could show the button is open.

import type { JSX } from 'react'
import { Button } from '@mui/material'
import { tradeskillItemDoor } from '@shared/tradeskillItemDoor'
import { useBookIndex } from '../tradeskills/tradeskillData'
import type { QuestLinks } from './questPlaces'

/** The button, or nothing while the book loads, when it does not make the item, or with no door to the tab. */
export function QuestRecipeDoor({ item, skill, links }: { item: string; skill?: string; links: QuestLinks }): JSX.Element | null {
  // The whole book, era-hidden recipes too: the workbench opens a linked recipe whatever the era setting.
  const index = useBookIndex(false)
  const open = links.onOpenTradeskills
  const door = index === null || open === undefined ? null : tradeskillItemDoor(index, item, skill)
  if (door === null || open === undefined) return null
  return (
    <Button size="small" variant="outlined" onClick={() => open(door)} data-testid="quests-open-tradeskills" sx={{ flexShrink: 0 }}>
      Open in Tradeskills
    </Button>
  )
}
