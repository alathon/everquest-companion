// CopyLoc.tsx — a location shown in the main window, as a click that copies its `/waypoint` line
// (owner, 2026-12-03: "all locations in the app should be copiable /way commands").
//
// `<CopyLoc loc={{ y, x, z? }} who? zone? />`: the reading in `/loc` order. The text is the Maps
// tab's own "(y, x, z)" (`coordText`, "?" for a height nobody stated); a click copies through the
// Maps tab's own path (`copyWaypoint`: `resolveWaypoint`, so `who`, the mob or NPC standing there,
// and `zone` let the player's own /loc beside it give a missing height) and says so in the Maps
// tab's own notice (`WaypointNotice`, its exact line and where the height came from).
//
// ONE NOTICE AT A TIME. Each CopyLoc draws its own snackbar, but they share one slot: a second copy
// takes the notice over and the first closes, so two notices never stack at the bottom edge.
//
// Main window only (it is MUI). An overlay draws its own plain element under its own click rules
// (overlay/zoneLootRows.tsx `Spot`).

import { useCallback, useId, useSyncExternalStore, type JSX } from 'react'
import { createPortal } from 'react-dom'
import { Box } from '@mui/material'
import { zoneShortName } from '@shared/zones'
import { CELL_LINK_SX } from '../lib/CellLink'
import { Tooltip } from '../lib/Tooltip'
import { copyWaypoint, WaypointNotice, type Copied } from '../features/maps/MapWaypointCopy'
import { locText, spotOfLoc, type LocYX } from './copyLocText'

export const COPY_LOC_HINT = 'Copy /waypoint'

/** The one notice slot: whose copy it is, and what it says. */
let slot: { owner: string; notice: Copied } | null = null
const listeners = new Set<() => void>()
const setSlot = (next: typeof slot): void => {
  slot = next
  for (const l of listeners) l()
}
const subscribe = (l: () => void): (() => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}
const readSlot = (): typeof slot => slot

export function CopyLoc({ loc, who, zone }: { loc: LocYX; who?: string | undefined; zone?: string | undefined }): JSX.Element {
  const me = useId()
  const shown = useSyncExternalStore(subscribe, readSlot)
  const copy = useCallback(
    (e: { stopPropagation: () => void }) => {
      // The host row's own click (a recipe line, a plan node) never sees it.
      e.stopPropagation()
      void copyWaypoint(spotOfLoc(loc, who), zoneShortName(zone), who).then((notice) => {
        setSlot({ owner: me, notice })
      })
    },
    [loc, who, zone, me]
  )
  const close = useCallback(() => {
    if (slot?.owner === me) setSlot(null)
  }, [me])
  return (
    <>
      <Tooltip title={COPY_LOC_HINT}>
        <Box
          component="span"
          role="button"
          tabIndex={0}
          data-testid="copy-loc"
          onClick={copy}
          onKeyDown={(e: React.KeyboardEvent) => {
            if (e.key !== 'Enter' && e.key !== ' ') return
            e.preventDefault()
            copy(e)
          }}
          sx={CELL_LINK_SX}
        >
          {locText(loc)}
        </Box>
      </Tooltip>
      {/* In the body, not in the host line: a snackbar's div inside a caption's p is invalid HTML. */}
      {createPortal(<WaypointNotice notice={shown?.owner === me ? shown.notice : null} onClose={close} />, document.body)}
    </>
  )
}
