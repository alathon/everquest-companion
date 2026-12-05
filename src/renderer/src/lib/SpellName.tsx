// lib/SpellName.tsx — a spell's NAME where a surface prints one in text or a table cell: THE spell card on
// hover (SpellTooltip, lib/SpellCard.tsx), the spell's page on click where the app publishes the opener
// (lib/spellLink.tsx), and the look of a link (lib/CellLink) only then; plain words where nothing opens
// (an overlay: owner ruling, no hover cards there). One piece for every such name (RULES.md rule 21; first
// written in the Tradeskills material line, MaterialOrigin.tsx).
//
// THE CLICK IS KEPT FROM THE HOST (CellLink's rule): a spell named inside a quest node, a list row or a
// table row opens the spell and nothing else, so one click does one thing. With `link={false}` the card
// stays and the click is the host's (an anchor whose own click opens something else).

import type { JSX, ReactNode } from 'react'
import { Box } from '@mui/material'
import { SpellTooltip, type SpellTooltipProps } from './SpellCard'
import { useSpellLink } from './spellLink'

/** The look of a link (lib/CellLink), on the span the spell card makes clickable. */
export const SPELL_LINK_SX = {
  textDecoration: 'underline dotted',
  textUnderlineOffset: 2,
  '&:hover': { color: 'primary.main' },
  '&:focus-visible': { outline: '1px solid', outlineColor: 'primary.main', borderRadius: 0.5 }
} as const

export interface SpellNameProps {
  /** the spell to show, as SpellTooltip takes it (the name as displayed, rank suffix intact) */
  name: string
  /** the words printed, when they are not the name ("Spell: Gather Shadows", a scroll) */
  children?: ReactNode
  /** false: the card only; the click stays the host's (SpellTooltip `link`) */
  link?: boolean
  placement?: SpellTooltipProps['placement']
  /** one line about the spell in this place, on the card (SpellTooltip `note`) */
  note?: string
  testId?: string
  /** `""` under an ancestor with a words hover (a quest node), so the two never show at once */
  title?: string
}

export function SpellName({ name, children, link = true, placement, note, testId = 'spell-name', title }: SpellNameProps): JSX.Element {
  const linked = useSpellLink() !== null && link
  const anchor = (
    <SpellTooltip name={name} link={link} {...(placement === undefined ? {} : { placement })} {...(note === undefined ? {} : { note })}>
      <Box component="span" data-testid={testId} data-spell={name} {...(title === undefined ? {} : { title })} sx={linked ? SPELL_LINK_SX : undefined}>
        {children ?? name}
      </Box>
    </SpellTooltip>
  )
  if (!linked) return anchor
  return (
    <Box component="span" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
      {anchor}
    </Box>
  )
}
