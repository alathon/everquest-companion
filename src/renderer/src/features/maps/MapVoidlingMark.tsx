// maps/MapVoidlingMark.tsx — the zone map's voidling (owner, 2026-12-08): a pin at the `/loc` your log read beside
// it when there is one, else a badge over the map's top-left corner, "Voidling here (seen <date>)". Both hover the
// spot's summary (shared/voidlings.ts `voidlingSummary`: when, the loc, what it opens, the wiki's words). The same
// spots as the World map's V and the Voidlings list (`useVoidlingsByStem`). Takes no pointer events but its own.

import { useMemo, type JSX } from 'react'
import { Box, Typography } from '@mui/material'
import type { ZoneShort } from '@shared/maps'
import { voidlingDay, voidlingSummary } from '@shared/voidlings'
import { Tooltip } from '../../lib/Tooltip'
import { VoidlingGlyph } from '../../lib/VoidlingGlyph'
import { mapFromLoc } from './mapGeometry'
import type { MapViewport } from './useMapViewport'
import { useVoidlingsByStem } from './useVoidlings'

const PIN_PX = 22

export function MapVoidlingMark({ zone, vp }: { zone: ZoneShort; vp: MapViewport }): JSX.Element | null {
  const spot = useVoidlingsByStem().get(zone)
  const { toScreen } = vp
  const at = useMemo(() => {
    if (spot?.loc === undefined) return null
    const p = mapFromLoc({ ns: spot.loc[0], ew: spot.loc[1], z: spot.loc[2] })
    return toScreen(p.x, p.y)
  }, [spot, toScreen])
  if (spot === undefined) return null
  const title = voidlingSummary(spot)
  const words = spot.lastTs !== undefined ? `Voidling here (seen ${voidlingDay(spot.lastTs)})` : spot.seedLast !== '' ? `Voidling here (the app's maintainer, ${spot.seedLast})` : 'Voidling here (wiki)'
  return (
    <>
      <Tooltip title={title}>
        <Box data-testid="maps-voidling-badge" sx={{ position: 'absolute', left: 8, top: 8, zIndex: 2, display: 'flex', alignItems: 'center', gap: 0.5, px: 0.75, py: 0.25, borderRadius: 1, bgcolor: 'background.paper', border: '1px solid #e05a6b', cursor: 'help' }}>
          <VoidlingGlyph size={18} />
          <Typography variant="caption" sx={{ fontWeight: 700 }}>
            {words}
          </Typography>
        </Box>
      </Tooltip>
      {at !== null && (
        <Tooltip title={title}>
          <Box data-testid="maps-voidling-pin" sx={{ position: 'absolute', left: at.px, top: at.py, transform: 'translate(-50%, -50%)', zIndex: 2, cursor: 'help', filter: 'drop-shadow(0 0 2px #000)' }}>
            <VoidlingGlyph size={PIN_PX} />
          </Box>
        </Tooltip>
      )}
    </>
  )
}
