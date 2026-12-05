// quests/QuestFavoriteStar.tsx - THE ONE FAVORITE STAR (owner, 2026-12-04: "make it so i can make a quest
// favorite"): the Quests tab's list rows and quest page header, and every quest line the Factions tab lists.
// A favorite is the Quests tab's pin, one stored list (shared/quests/questFavorites.ts).
//
// A real button (Tab reaches it, Enter or Space toggles it), its state in `aria-pressed`, its name saying
// what a click does with the quest's name in it. Filled when on, outlined when off, the same box either way,
// so a click moves nothing. The click stops at the star: a Factions quest line sits inside a row that opens
// and shuts on a click. While progress is still loading the click does nothing (it could invert).

import { type JSX } from 'react'
import { IconButton } from '@mui/material'
import StarIcon from '@mui/icons-material/Star'
import StarBorderIcon from '@mui/icons-material/StarBorder'
import { FAVORITE_HOVER_OFF, FAVORITE_HOVER_ON, favoriteActionLabel } from '@shared/quests/questFavorites'

/** `row`: the list's own small icon button; `inline`: no padding, sized to sit in a line of body text. */
type StarSize = 'row' | 'inline' | 'header'

const ICON_PX: Record<StarSize, number> = { row: 20, inline: 18, header: 24 }

export function QuestFavoriteStar({
  name,
  on,
  busy = false,
  onToggle,
  testId,
  size = 'row'
}: {
  /** the quest's name, for the button's accessible name */
  name: string
  on: boolean
  /** progress has not arrived: the click is held back */
  busy?: boolean
  onToggle: () => void
  testId: string
  size?: StarSize
}): JSX.Element {
  const px = ICON_PX[size]
  const Icon = on ? StarIcon : StarBorderIcon
  return (
    <IconButton
      size="small"
      onClick={(e) => {
        e.stopPropagation()
        if (!busy) onToggle()
      }}
      aria-label={favoriteActionLabel(name, on)}
      aria-pressed={on}
      aria-disabled={busy ? true : undefined}
      title={on ? FAVORITE_HOVER_ON : FAVORITE_HOVER_OFF}
      data-testid={testId}
      sx={{
        color: on ? 'primary.main' : 'text.disabled',
        flexShrink: 0,
        ...(size === 'inline' ? { p: 0, mr: 0.75, verticalAlign: 'text-bottom' } : {}),
        '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 1 }
      }}
    >
      <Icon sx={{ fontSize: px, display: 'block' }} />
    </IconButton>
  )
}
