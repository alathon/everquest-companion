// aa/AaNavBadge.tsx — the Alt. Adv. nav row's "!" (owner, 2026-11-25): from 45 unspent AA points,
// so the player spends some before the cap at 50 stops their points and experience. Not while the
// player has switched it off for this character (2026-12-05; the Points card's switch,
// shared/aaPointsWarn.ts `aaPointsWarnFor`).

import type { JSX } from 'react'
import { Chip } from '@mui/material'
import { aaPointsWarnOf } from '@shared/aaPointsWarn'
import { Tooltip } from '../../lib/Tooltip'
import { useAaCharacter, useAaPointsWarn, useAaUnspent } from './useAaUnspent'

const OFF_HINT = "Not spending them? Switch this warning off on the Alt. Adv. tab's Points card."

/** Below 45 nothing is read but the count. */
export default function AaNavBadge(): JSX.Element | null {
  const unspent = useAaUnspent()
  return aaPointsWarnOf(unspent) === null ? null : <AaNavBadgeNear unspent={unspent} />
}

function AaNavBadgeNear({ unspent }: { unspent: number | null }): JSX.Element | null {
  const { warn } = useAaPointsWarn(unspent, useAaCharacter())
  if (warn?.state !== 'warn') return null
  return (
    <Tooltip title={`${warn.tip} ${OFF_HINT}`}>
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
