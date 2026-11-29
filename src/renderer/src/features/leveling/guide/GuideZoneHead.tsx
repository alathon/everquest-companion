// leveling/guide/GuideZoneHead.tsx — a heatmap row's zone cell: the difficulty tag (hidden while
// versions are merged), the printed name (gold when it wins a range), a diamond counting the
// wished items that drop there, and an always-visible hide button whose label shows on hover or
// focus (owner, 2026-11-28: "a hide icon next to each zone, not only a picker").

import type { JSX } from 'react'
import { Box, ButtonBase, TableCell } from '@mui/material'
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined'
import { zoneKind } from '@shared/levelingGuide'
import type { WishDrop } from '@shared/levelingGuideZones'

export const ZONE_SX = {
  position: 'sticky',
  left: 0,
  zIndex: 3,
  bgcolor: 'background.paper',
  border: 0,
  py: 0.5,
  px: 1,
  whiteSpace: 'nowrap',
  minWidth: 190,
  maxWidth: 320
} as const

const WISH_COLOR = '#c77dff'

const HIDE_SX = {
  color: 'text.disabled',
  borderRadius: 0.5,
  px: 0.5,
  gap: 0.5,
  fontSize: 11,
  '& .hide-label': { display: 'none' },
  '&:hover, &:focus-visible': { color: 'text.primary', bgcolor: 'action.hover' },
  '&:hover .hide-label, &:focus-visible .hide-label': { display: 'inline' }
} as const

export default function GuideZoneHead(props: {
  zone: string
  winner: boolean
  merged: boolean
  wishes: readonly WishDrop[]
  onHide: (zone: string) => void
}): JSX.Element {
  const { zone, wishes } = props
  return (
    <TableCell component="th" scope="row" sx={ZONE_SX}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
        <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', flex: '1 1 auto' }} title={zone}>
          {!props.merged && (
            <Box
              component="span"
              sx={{ fontSize: 10, fontWeight: 700, color: 'text.secondary', border: 1, borderColor: 'divider', borderRadius: 0.5, px: 0.5, mr: 0.75 }}
            >
              {zoneKind(zone)}
            </Box>
          )}
          <Box component="span" sx={props.winner ? { color: 'primary.main', fontWeight: 700 } : { fontWeight: 500 }}>
            {zone}
          </Box>
        </Box>
        {wishes.length > 0 && (
          <Box
            component="span"
            title={`Wishlist drops here: ${wishes.map((w) => `${w.item} (${w.mob})`).join(', ')}`}
            sx={{ color: WISH_COLOR, fontSize: 11, fontWeight: 700, whiteSpace: 'nowrap' }}
            data-testid="guide-zone-wishes"
          >
            {'◆'} {wishes.length}
          </Box>
        )}
        <ButtonBase
          aria-label={`Hide ${zone}`}
          title="Hide this zone"
          onClick={() => {
            props.onHide(zone)
          }}
          sx={HIDE_SX}
          data-testid="guide-zone-hide"
        >
          <VisibilityOffOutlinedIcon sx={{ fontSize: 15 }} />
          <span className="hide-label">Hide</span>
        </ButtonBase>
      </Box>
    </TableCell>
  )
}
