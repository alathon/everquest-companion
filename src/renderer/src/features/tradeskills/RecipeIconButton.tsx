// tradeskills/RecipeIconButton.tsx — the small tradeskill icon that opens an item's recipe in Make an
// item (owner, 2026-12-04: "Sometimes I want to go to the tradeskill for an item, not to the item
// page"). The Tradeskills nav row's own icon, tooltip "Open recipe".
//
// Only the button lives here; who draws it and what it opens is the caller's. The section draws it
// after every craftable item name (tradeskillLinks.tsx `RecipeButton`); the item page draws it after
// its title (loot/ItemDetailPane.tsx; owner, 2026-12-05: "put it on the item page, but lets not put
// it everywhere yet"). Kept apart from tradeskillLinks.tsx so the item page wears the same button
// without the section's link module and the catalogs it reads.

import type { JSX, MouseEvent } from 'react'
import { IconButton } from '@mui/material'
import ConstructionIcon from '@mui/icons-material/Construction'
import { Tooltip } from '../../lib/Tooltip'

export const RECIPE_TIP = 'Open recipe'

const RECIPE_BUTTON_SX = {
  p: 0.25,
  flexShrink: 0,
  color: 'text.secondary',
  '&:hover': { color: 'primary.main' },
  '& .MuiSvgIcon-root': { fontSize: 14 }
} as const

interface RecipeIconButtonProps {
  /** The item's name as drawn, for the button's accessible name. */
  name: string
  onOpen: () => void
  testId?: string
}

/**
 * The button. The click stops here, so a row the name sits in (a recipe table line, a route step)
 * does not also take it.
 */
export function RecipeIconButton({ name, onOpen, testId = 'tradeskill-recipe-open' }: RecipeIconButtonProps): JSX.Element {
  return (
    <Tooltip title={RECIPE_TIP}>
      <IconButton
        size="small"
        aria-label={`Open the recipe for ${name}`}
        data-testid={testId}
        onClick={(e: MouseEvent) => {
          e.stopPropagation()
          onOpen()
        }}
        sx={RECIPE_BUTTON_SX}
      >
        <ConstructionIcon />
      </IconButton>
    </Tooltip>
  )
}
