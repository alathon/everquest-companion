// SpellFigureCell — a Spell figures row's third cell (fork #13; shared/gapSpellFigures.ts): such a row
// has no zone, so the Zone column, renamed and widened on that tab, says what the page should say,
// short (`L49: tick dmg 55 → 146, cast dmg 60 → 144`), linked to the spell's wiki page; the hover and
// the details pane have it in words (`Damage per tick: wiki 55 → game 146`).

import type { JSX } from 'react'
import { Box, TableCell } from '@mui/material'
import { figureCellText, figureRowText, type SpellFigureFix } from '@shared/gapSpellFigures'
import { wikiPageUrl } from '@shared/wiki'

/** The Zone column's header on the Spell figures tab. */
export const ZONE_LABEL_FIGURES = 'Wiki → game'
/** The column widths that tab changes: the Zone column takes the room of First and Last, empty on its rows. */
export const FIGURE_WIDTHS: Readonly<Partial<Record<string, number | string>>> = { zone: '24%', first: 48, last: 48 }

const CLIP = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as const

export function SpellFigureCell({ fix }: { fix: SpellFigureFix }): JSX.Element {
  return (
    <TableCell sx={{ ...CLIP, color: 'text.secondary' }} title={`${figureRowText(fix)}. Opens the spell's wiki page.`} data-testid="gaps-figures">
      <Box component="a" href={wikiPageUrl(fix.page)} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} sx={{ color: 'inherit', textDecoration: 'underline dotted' }}>
        {figureCellText(fix)}
      </Box>
    </TableCell>
  )
}
