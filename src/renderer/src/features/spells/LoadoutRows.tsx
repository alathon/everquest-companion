// spells/LoadoutRows — small pieces the suggested set draws: the dense chip and the left-out row.
//
// Once the Loadout tab's rows. That tab folded into Spells > Spell sets on 2026-11-30 (owner: "loadout
// and spell set should be combined into 1"); its set rows went with it and what the suggested set
// still draws is here. Nothing here computes, ranks or filters anything (ruling 4).
import type { JSX } from 'react'
import { Chip, Stack, Typography } from '@mui/material'
import { spellStatText } from '@shared/spellStats'
import type { LoadoutRejection } from '@shared/spellLoadout'
import { SpellTooltip } from '../../lib/SpellCard'

/** A chip that fits on a dense line. One style, so a row of them never wobbles. */
export const TINY_CHIP = { height: 18, fontSize: 10, '& .MuiChip-label': { px: 0.6 } } as const

/** A caster's name and the colour they wear. */
export interface CasterMark {
  name: string
  paint: string
}

/**
 * One buff that lost its slot, and what that cost. With a group, whose buff it was. A buff nothing
 * beat but the Buff set does not keep (`reason`: "short: 11 min", a small illusion) says why instead.
 */
export function RejectRow({ r, casters }: { r: LoadoutRejection & { reason?: string }; casters?: readonly CasterMark[] }): JSX.Element {
  return (
    <Stack
      direction="row"
      spacing={1}
      useFlexGap
      data-testid="loadout-rejected"
      data-spell={r.name}
      sx={{ alignItems: 'center', flexWrap: 'wrap', py: 0.25, opacity: 0.85 }}
    >
      <SpellTooltip name={r.name} placement="right">
        <Typography variant="body2" sx={{ fontWeight: 500, minWidth: 190 }}>
          {r.name}
        </Typography>
      </SpellTooltip>
      {(casters ?? []).map((m) => (
        <Typography key={m.name} variant="caption" data-testid="loadout-rejected-caster" sx={{ color: m.paint }}>
          {m.name}
        </Typography>
      ))}
      {r.reason === undefined ? (
        <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="loadout-beaten-by">
          {r.certainty === 'exact' ? 'loses its slot to' : 'probably contests'} {r.beatenBy}
        </Typography>
      ) : (
        <Typography variant="caption" sx={{ color: 'text.secondary' }} data-testid="loadout-left-reason">
          {r.reason}
        </Typography>
      )}
      {/* THE HALF WORTH PRINTING: what you give up by taking the winner. */}
      {r.loses.length > 0 && (
        <>
          <Typography variant="caption" sx={{ color: 'warning.main' }} data-testid="loadout-loses">
            you lose
          </Typography>
          {r.loses.map((g, i) => (
            <Chip
              key={`${g.key}-${String(i)}`}
              size="small"
              color="warning"
              variant="outlined"
              label={spellStatText(g)}
              sx={TINY_CHIP}
            />
          ))}
        </>
      )}
    </Stack>
  )
}
