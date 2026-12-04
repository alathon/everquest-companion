// components/CopyLoc.tsx — a /loc shown in the main window that copies its `/waypoint` on a click (owner,
// 2026-12-03: "all locations in the app should be copiable /way commands"). One component, so every spot
// the app prints copies the same line: the Maps tab's own copy (features/maps/MapWaypointCopy.tsx
// `useWaypointCopy`: waypoint.ts `resolveWaypoint`, the game's `/waypoint` in /loc order, the height when
// stated, else the player's own /loc beside that mob, else none) and the same "Copied ..." notice.
//
// A `span` with the button role, not a `<button>`: a spot sits inside other clickable things (a Next
// tile is a button), and a button may not hold a button. Its click stops there, so the thing around it
// does not also act. Keyboard: Tab reaches it, Enter or Space copies.

import type { JSX, ReactNode } from 'react'
import { Box } from '@mui/material'
import { zoneShortName } from '@shared/zones'
import { useWaypointCopy, WaypointNotice } from '../features/maps/MapWaypointCopy'
import { spotAtLoc } from '../features/maps/waypoint'

/** A spot in /loc's own order: north/south first, then west/east, the height when stated. */
export interface LocNumbers {
  ns: number
  ew: number
  z?: number
}

export interface CopyLocProps {
  loc: LocNumbers
  /** the mob or NPC the spot is of: the player's own /loc beside it can give a height */
  mob?: string
  /** the zone the spot is in (any spelling the zone table knows): the log's /loc points are kept per zone */
  zone?: string
  /** what the notice names in brackets ("Copied /waypoint 1, 2 (Lord Grimrot)"); the mob when absent */
  what?: string
  /** the words shown; the numbers ("11, -848") when absent */
  children?: ReactNode
  testId?: string
}

/** "11, -848" or "11, -848, 5": the numbers in /loc order, as the app prints a spot. */
export function locText(loc: LocNumbers): string {
  return [loc.ns, loc.ew, ...(loc.z === undefined ? [] : [loc.z])].map((n) => String(n)).join(', ')
}

export function CopyLoc({ loc, mob, zone, what, children, testId = 'copy-loc' }: CopyLocProps): JSX.Element {
  const w = useWaypointCopy(zoneShortName(zone))
  const copy = (): void => {
    w.copy(spotAtLoc(loc, mob), what ?? mob)
  }
  return (
    <>
      <Box
        component="span"
        role="button"
        tabIndex={0}
        data-testid={testId}
        title="Copy /waypoint"
        onClick={(e: React.MouseEvent) => {
          e.stopPropagation()
          copy()
        }}
        onKeyDown={(e: React.KeyboardEvent) => {
          if (e.key !== 'Enter' && e.key !== ' ') return
          e.preventDefault()
          e.stopPropagation()
          copy()
        }}
        sx={{ cursor: 'pointer', textDecoration: 'underline dotted', textUnderlineOffset: '2px', '&:hover': { color: 'primary.main' }, '&:focus-visible': { outline: '1px solid', outlineColor: 'primary.main' } }}
      >
        {children ?? locText(loc)}
      </Box>
      <WaypointNotice notice={w.notice} onClose={w.dismiss} />
    </>
  )
}
