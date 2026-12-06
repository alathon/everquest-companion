// aa/AaNavBadge.tsx — the Alt. Adv. nav row's "!" (owner, 2026-11-25): from 45 unspent AA points,
// so the player spends some before the cap at 50 stops their points and experience. Not when nothing
// is left to buy, nor once the player ignored it for this character (2026-12-05; the Points card's
// Ignore, shared/aaPointsWarn.ts `aaPointsWarnFor`).

import type { JSX } from 'react'
import { Chip } from '@mui/material'
import { aaPointsWarnOf } from '@shared/aaPointsWarn'
import { Tooltip } from '../../lib/Tooltip'
import { useAaOwnOpen, useAaPointsWarn, useAaUnspent } from './useAaUnspent'

const IGNORE_HINT = "Not spending? Ignore it on the Alt. Adv. tab's Points card."

/** Below 45 nothing is read but the count; the AA board is built only when the "!" may show. */
export default function AaNavBadge(): JSX.Element | null {
  const unspent = useAaUnspent()
  return aaPointsWarnOf(unspent) === null ? null : <AaNavBadgeNear unspent={unspent} />
}

function AaNavBadgeNear({ unspent }: { unspent: number | null }): JSX.Element | null {
  const { character, open } = useAaOwnOpen()
  const { warn } = useAaPointsWarn(unspent, character, open)
  if (warn?.state !== 'warn') return null
  return (
    <Tooltip title={`${warn.tip} ${IGNORE_HINT}`}>
      <Chip
        size="small"
        label="!"
        color={warn.cap ? 'error' : 'warning'}
        sx={{ height: 18, minWidth: 18, fontSize: 11, fontWeight: 700, '& .MuiChip-label': { px: 0.75 } }}
        data-testid="nav-aa-warn"
      />
    </Tooltip>
  )
}
