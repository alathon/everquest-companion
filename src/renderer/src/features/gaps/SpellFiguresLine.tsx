// SpellFiguresLine — on the Spell figures tab of Wiki Gaps, what the rows were compared with: the
// game spell file, or why there is none (no file, or one that could not be read), in which case
// the tab has no rows to show (shared/gapSpellFigures.ts `spellFigureNotice`).

import type { JSX } from 'react'
import { Typography } from '@mui/material'
import { spellFigureNotice } from '@shared/gapSpellFigures'
import { useSpellFigures } from './useSpellFigureRows'

export function SpellFiguresLine(): JSX.Element {
  const { report } = useSpellFigures()
  const notice = spellFigureNotice(report)
  if (notice !== null) {
    return (
      <Typography variant="body2" sx={{ color: report?.state === 'loading' || report === null ? 'text.secondary' : 'warning.main' }} data-testid="gaps-figures-notice">
        {notice}
      </Typography>
    )
  }
  return (
    <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="gaps-figures-source">
      Compared with your game's own {report?.file ?? 'spells_us.txt'}, at the lowest level a class gains each spell. The file stays on your PC.
    </Typography>
  )
}
