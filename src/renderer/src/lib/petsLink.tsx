// petsLink: the one door INTO the Pets tab (the Pet Den) from the places pets show: the Combat
// PET row and the Overview DPS card (both draw PetBar), the Buffs tab's pet group, the Pet chip of
// a suggested spell set (owner, 2026-12-04: "make sure it cross links to things that relate to
// pets in / out"). A context, by `lib/factionLink.tsx`'s argument: published once by App
// (`lib/appLinks.tsx`); where no app published one (an overlay, a unit harness) nothing is drawn.
// The link is anchored, so the Pets tab shows a Back to where it came from.

import { createContext, useContext, type JSX, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react'
import { Box } from '@mui/material'
import CheckroomIcon from '@mui/icons-material/Checkroom'
import { Tooltip } from './Tooltip'

const PetsLinkContext = createContext<(() => void) | null>(null)

export function PetsLinkProvider({ open, children }: { open: () => void; children: ReactNode }): JSX.Element {
  return <PetsLinkContext.Provider value={open}>{children}</PetsLinkContext.Provider>
}

export function usePetsLink(): (() => void) | null {
  return useContext(PetsLinkContext)
}

/**
 * A quiet link to the Pet Den: a small icon, or words when `text` is given. A span, not a button,
 * so it can sit inside a clickable row; its click does not reach the row.
 */
export function PetsLink({ text, testid = 'pets-link' }: { text?: string; testid?: string }): JSX.Element | null {
  const open = usePetsLink()
  if (open === null) return null
  const go = (e: MouseEvent | KeyboardEvent): void => {
    e.stopPropagation()
    open()
  }
  return (
    <Tooltip title="Gear your pet in the Pet Den">
      <Box
        component="span"
        role="link"
        tabIndex={0}
        aria-label="Open the Pet Den"
        data-testid={testid}
        onClick={go}
        onKeyDown={(e: KeyboardEvent) => {
          if (e.key === 'Enter' || e.key === ' ') go(e)
        }}
        sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.25, ml: 0.75, cursor: 'pointer', color: 'text.disabled', fontSize: 11, '&:hover': { color: 'primary.main' } }}
      >
        <CheckroomIcon sx={{ fontSize: 13 }} />
        {text}
      </Box>
    </Tooltip>
  )
}
