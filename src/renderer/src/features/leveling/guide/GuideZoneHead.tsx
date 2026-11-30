// leveling/guide/GuideZoneHead.tsx — a heatmap row's zone cell: the difficulty tag (hidden while
// versions are merged), the printed name (gold when it wins a range), a diamond counting the
// wished items that drop there, and an always-visible hide button whose label shows on hover or
// focus (owner, 2026-11-28: "a hide icon next to each zone, not only a picker"). A click on the
// name lights the whole row for 5 seconds (owner, 2026-11-29); the hide button does not.

import type { JSX, MouseEvent } from 'react'
import { Box, ButtonBase, TableCell, type Theme } from '@mui/material'
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined'
import { zoneKind } from '@shared/levelingGuide'
import type { WishDrop } from '@shared/levelingGuideZones'
import { ROW_FLASH_COLOR, ROW_FLASH_WASH } from './guideColors'

/** The heatmap's `border-spacing`: the see-through gap around every cell. */
export const CELL_GAP = 2

/**
 * The sticky zone column. THE BLEED (owner, 2026-11-29: "the levvels are bleeding through udner the
 * zone names"): the table is `border-collapse: separate` with a 2px spacing, and a cell's box stops
 * at its border, so the gaps above, below and right of each zone cell were holes. A level cell
 * scrolled under the column showed through them: the winner's 2px white ring as rounded slivers
 * above and below each name, its glow and its left edge at the column's right side. The cell's own
 * opaque fill only covered its box. So: a solid ring in the panel colour as wide as the gap
 * (`boxShadow`, painted at this cell's z-index) closes the holes, and a 1px divider in the gap on
 * the right (`::after`, spanning the row gaps so the line is unbroken) marks where scrolled cells
 * go under. `zIndex` 5 sits over the winner cell's 2; the header's corner is 6.
 */
export const ZONE_SX = {
  position: 'sticky',
  left: 0,
  zIndex: 5,
  bgcolor: 'background.paper',
  boxShadow: (t: Theme) => `0 0 0 ${String(CELL_GAP)}px ${t.palette.background.paper}`,
  '&::after': {
    content: '""',
    position: 'absolute',
    top: -CELL_GAP,
    bottom: -CELL_GAP,
    right: -CELL_GAP,
    width: '1px',
    bgcolor: 'divider',
    pointerEvents: 'none'
  },
  border: 0,
  py: 0.5,
  px: 1,
  whiteSpace: 'nowrap',
  minWidth: 190,
  maxWidth: 320
} as const

/**
 * The lit row's layer, one pseudo-element per cell (`useRowFlash`): a teal rail in the gap above and
 * below (each cell's layer also covers the gap on its left, so the rails run unbroken across the
 * row), a faint wash, and on the ends a bar: 3px on the zone name's left, a closing rail after the
 * last cell. It sits over the gold fill and the silver / bronze rings without replacing them, and
 * fades out rather than vanishing. A lit cell takes `zIndex` 4 (`LIT_Z`), over the winner glows of
 * the rows around it (2) and under the sticky zone column (5), so the column still covers the cells
 * scrolled under it. The lit zone cell itself takes 6.
 */
export const LIT_Z = 4

export function rowFlashLayer(on: boolean, end: 'zone' | 'last' | null) {
  const rail = `${String(CELL_GAP)}px solid ${ROW_FLASH_COLOR}`
  return {
    content: '""',
    position: 'absolute',
    top: -CELL_GAP,
    bottom: -CELL_GAP,
    left: -CELL_GAP,
    right: end === null ? 0 : -CELL_GAP,
    borderTop: rail,
    borderBottom: rail,
    borderLeft: end === 'zone' ? `3px solid ${ROW_FLASH_COLOR}` : 0,
    borderRight: end === 'last' ? rail : 0,
    bgcolor: ROW_FLASH_WASH,
    opacity: on ? 1 : 0,
    transition: on ? 'opacity .15s' : 'opacity .8s',
    pointerEvents: 'none'
  } as const
}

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
  /** this row is lit (`useRowFlash`) */
  flashed: boolean
  onFlash: (zone: string) => void
}): JSX.Element {
  const { zone, wishes } = props
  return (
    <TableCell
      component="th"
      scope="row"
      onClick={() => {
        props.onFlash(zone)
      }}
      data-testid={props.flashed ? 'guide-zone-lit' : undefined}
      // lit, 6: over the next zone cell's ring (5, later in the page), which would paint over the rail
      sx={{ ...ZONE_SX, zIndex: props.flashed ? 6 : 5, cursor: 'pointer', '&::before': rowFlashLayer(props.flashed, 'zone') }}
    >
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
          onClick={(e: MouseEvent) => {
            e.stopPropagation()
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
