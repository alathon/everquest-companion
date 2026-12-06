// lib/OriginBack.tsx — "Back to <tab>", the ONE button a tab draws while a link from another tab
// parked an origin (navOrigin.ts). It was four copies (Factions, Maps, Tradeskills, Pets) until
// 2026-12-05 (RULES.md rule 21); the drills with a Back of their own (the Loot item page, the mob
// page, the spell page, the Quests nav row) keep theirs, because their Back also closes the drill.
//
// The same expression serves the button and the mouse's Back button (`useBackTarget`, JOS-201). The
// tab it returns to comes back as it was left: the history entry carries it (lib/viewHistory.ts).
// With no origin parked it draws nothing and reports that it did nothing, so the press falls through.

import type { JSX } from 'react'
import { Box, Button } from '@mui/material'
import ArrowBackIcon from '@mui/icons-material/ArrowBack'
import { useBackTarget } from '../appBack'
import type { NavBack } from '../appRouting'

export function OriginBack({ nav, testId, gapBelow = false }: { nav: NavBack; testId: string; gapBelow?: boolean }): JSX.Element | null {
  const back = (): boolean => nav.origin !== null && nav.back()
  useBackTarget(back)
  if (nav.origin === null) return null
  return (
    <Box sx={{ flexShrink: 0, ...(gapBelow ? { mb: 0.5 } : {}) }}>
      <Button size="small" startIcon={<ArrowBackIcon />} onClick={back} data-testid={testId}>
        Back to {nav.origin.label}
      </Button>
    </Box>
  )
}
