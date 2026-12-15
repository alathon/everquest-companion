// HiddenByFiltersNote — "N items hidden by filters": the one line a list says when a filter that is set once and
// remembered (a tab's Era chip) keeps rows off it that the player would look for (owner, 2026-12-14, on his own
// looted and held items leaving a list when their expansion is unticked: "just say N items hidden by filters or
// something"). Draws nothing at 0. One look for every list that says it: Gear, Loot, the Wish list, Tradeskills.
// The count leads the line, after the dot when asked (the Wish list e2e reads it back as a number).

import type { JSX } from 'react'
import { Typography } from '@mui/material'

export interface HiddenByFiltersNoteProps {
  count: number
  /** What is hidden, one and many: "item"/"items" unless said ("of your items", "recipes"). */
  one?: string
  many?: string
  /** The hover: which filter, and how to list them again. */
  title?: string
  testId?: string
  /** In a line of "·"-separated pieces (the Gear count line): lead with the dot. */
  dot?: boolean
}

export function HiddenByFiltersNote({ count, one = 'item', many = 'items', title, testId, dot = false }: HiddenByFiltersNoteProps): JSX.Element | null {
  if (count <= 0) return null
  return (
    <Typography variant="caption" title={title} data-testid={testId} sx={{ color: 'text.secondary', flexShrink: 0, whiteSpace: 'nowrap' }}>
      {`${dot ? '· ' : ''}${String(count)} ${count === 1 ? one : many} hidden by filters`}
    </Typography>
  )
}
