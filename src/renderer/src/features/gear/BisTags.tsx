// gear/BisTags.tsx: THE SMALL CHIPS UNDER A SHEET CARD'S ITEM (worn, Lore, owned, "$", Legends revamp, one-hander ...),
// shared by the Gear tab's sheet (BisCells.tsx) and the Pet Den's (pets/PetsBis.tsx, through BisParts.tsx). Each sheet
// picks its own tags; the look and the shared ones live here. Moved out of BisParts.tsx on 2026-12-14 when the "$"
// came (that file stands at the 440 code-line ceiling).

import type { JSX } from 'react'
import { Chip, Stack } from '@mui/material'
import { actionSentence, type OwnedNote } from '@shared/owned'
import { PLAYER_MARKET_MARK, playerMarketTitle, rowPlayerMarket } from '@shared/itemTrade'
import type { GearRow } from '@shared/planner/gear'
import { useQuietHandlers } from '../../lib/quietHover'

export interface CardTag {
  label: string
  color: 'warning' | 'success' | 'info' | 'error' | 'default'
  title?: string
  /** for the specs */
  testId?: string
}

/** The owned tag: "owned", or its place's own words ("in collection") with the take-out sentence (shared/owned.ts). */
export function ownedTag(note: OwnedNote | null, where?: string): CardTag {
  return note === null ? { label: 'owned', color: 'success', ...(where ? { title: where } : {}) } : { label: note.source.toLowerCase(), color: 'success', title: `${actionSentence(note)}. ${note.why}` }
}

/**
 * THE "$" (owner, 2026-12-14: *"can we add a dollar sign to indicate the item is purchaseable from bazaar or other
 * players and dropable?"*): tradeable (Attunable counts) and a mob drops it, by shared/itemTrade.ts. A chip on the card,
 * the same mark after the name on a Next best row (`NextBestRow`'s `badge`); null when the item does not qualify.
 */
export function tradeTag(row: Pick<GearRow, 'flags' | 'dropMobs'>): CardTag | null {
  const m = rowPlayerMarket(row)
  return m === null ? null : { label: PLAYER_MARKET_MARK, color: 'default', title: playerMarketTitle(m), testId: 'bis-tradeable' }
}

/** The tags in a wrapping row. A tag with a hover of its own keeps the card's compare shut while the pointer is on it (lib/quietHover.tsx). */
export function CardTags({ tags }: { tags: readonly CardTag[] }): JSX.Element | null {
  const quiet = useQuietHandlers()
  if (tags.length === 0) return null
  return (
    <Stack direction="row" spacing={0.5} sx={{ flexWrap: 'wrap' }} useFlexGap>
      {tags.map((t) => (
        <Chip key={t.label} size="small" variant="outlined" color={t.color} label={t.label} title={t.title} data-testid={t.testId} {...(t.title === undefined ? {} : quiet)} sx={{ height: 18, fontSize: 11 }} />
      ))}
    </Stack>
  )
}
