// EraWarning — the red "!" beside anything that shows the current era, when the player's
// Preferences > Expansions choice disagrees with the release dates or with their own log (owner,
// 2026-11-28: "maybe have a WARNING or RED ! somewhere to indicate to them HEY, uh, this doesn't make
// sense!"). The tooltip says plainly what disagrees. The disagreements come from ONE shared function,
// `shared/eraWarnings.ts eraDisagreements`, so every page and the Expansions card say the same thing.
//
// Draws nothing when the choice agrees. Redraws when the log meets more or the choice moves:
// `useMetVersion` moves with both (`shared/metInLog.ts` folds the era scope in).

import { type JSX } from 'react'
import { Box, Tooltip } from '@mui/material'
import type { ExpansionId, ExpansionPrefs } from '@shared/expansions'
import { eraDisagreements } from '@shared/eraWarnings'
import { eraNow, expansionPrefs } from '@shared/eraScope'
import { useMetVersion } from '../lib/useMetInLog'

interface Props {
  /** Only this release's disagreement (the Expansions card's rows). Absent = all of them. */
  only?: ExpansionId
  /** The choice to judge (the card's own, ahead of main's reply). Absent = the window's era scope. */
  prefs?: ExpansionPrefs
}

export function EraWarning({ only, prefs }: Props): JSX.Element | null {
  useMetVersion()
  const list = eraDisagreements(eraNow(), prefs ?? expansionPrefs(), only)
  if (list.length === 0) return null
  return (
    <Tooltip title={list.map((d) => d.text).join(' ')}>
      <Box
        component="span"
        role="img"
        aria-label={`Era setting warning: ${list.map((d) => d.text).join(' ')}`}
        data-testid={only === undefined ? 'era-warning' : `era-warning-${only}`}
        sx={{
          color: 'error.main',
          fontWeight: 700,
          px: 0.5,
          cursor: 'help',
          display: 'inline-block'
        }}
      >
        !
      </Box>
    </Tooltip>
  )
}
