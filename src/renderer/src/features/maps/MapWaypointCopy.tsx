// MapWaypointCopy.tsx — copying a `/waypoint` line off the Maps tab, and saying that it happened.
//
// Every copy on the tab goes through `useWaypointCopy`: a pane row's copy button, a double-click
// on a pin, and a double-click anywhere else on the map. The notice states the exact line on the
// clipboard, so a user pasting it into the game knows what they are about to type, and says where
// its height came from when the spot stated none, or that it is unknown (waypoint.ts `zNote`; owner,
// 2026-11-28: the height goes in whenever it is known, never estimated).

import { useCallback, useRef, useState, type JSX } from 'react'
import { Alert, Snackbar } from '@mui/material'
import type { GapsSnap } from '@shared/gaps'
import { copyText } from '../../lib/clipboard'
import { copiedText, resolveWaypoint, zNote, type CopySpot } from './waypoint'

export interface Copied {
  ok: boolean
  text: string
  at: number
  /** The notice says something about the height: held longer, it is more to read. */
  long?: boolean
}

export interface WaypointCopy {
  /** Copy the waypoint for a map position; `what` names it in the notice. `mob` on the spot names
   *  the mob it is a spawn point of, so the player's own /loc beside it can give the height. */
  copy: (p: CopySpot, what?: string) => void
  notice: Copied | null
  dismiss: () => void
}

// `'gaps'` is GAPS_MODULE_ID, written out so the Maps chunk does not take shared/gaps.ts's values.
export const readMobLocs = async (): Promise<GapsSnap['mobLocs']> => (await window.eq.getModuleSnapshot<GapsSnap>('gaps'))?.state.mobLocs

/** Copy a spot's waypoint and hand back the notice for it (the Maps tab and components/CopyLoc.tsx). */
export function copyWaypoint(p: CopySpot, stem: string | null, what?: string): Promise<Copied> {
  return resolveWaypoint(p, stem, readMobLocs).then(({ line, pick }) =>
    copyText(line).then((ok) => ({ ok, text: copiedText(ok, line, what, pick.from), at: Date.now(), long: ok && zNote(pick.from) !== null }))
  )
}

/** `stem`: the zone on screen, read at the click (the player's /loc beside a mob is kept per zone). */
export function useWaypointCopy(stem: string | null): WaypointCopy {
  const [notice, setNotice] = useState<Copied | null>(null)
  const zone = useRef(stem)
  zone.current = stem
  const copy = useCallback((p: CopySpot, what?: string) => {
    void copyWaypoint(p, zone.current, what).then(setNotice)
  }, [])
  const dismiss = useCallback(() => {
    setNotice(null)
  }, [])
  return { copy, notice, dismiss }
}

export function WaypointNotice({ notice, onClose }: { notice: Copied | null; onClose: () => void }): JSX.Element {
  return (
    <Snackbar
      key={notice?.at}
      open={notice != null}
      autoHideDuration={notice?.long === true ? 6000 : 3000}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      <Alert data-testid="maps-waypoint-copied" severity={notice?.ok === false ? 'warning' : 'success'} variant="filled" onClose={onClose}>
        {notice?.text}
      </Alert>
    </Snackbar>
  )
}
