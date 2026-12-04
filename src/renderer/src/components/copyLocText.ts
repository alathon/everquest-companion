// copyLocText.ts — the pure half of CopyLoc.tsx: a `/loc` reading as the spot the Maps tab copies, the
// text it is shown as, and a location written as words (a guide's "2841, -3457") read as a reading.
//
// A LOCATION IS `/loc` ORDER: `y` is north/south, printed first, `x` west/east, `z` the height when
// a source stated one. The waypoint and the shown text come from features/maps/waypoint.ts, the one
// /waypoint builder (`coordText`, `resolveWaypoint`), through `mapFromLoc`, so a spot reads and
// copies the same here as on the Maps tab (owner, 2026-12-03: "all locations in the app should be
// copiable /way commands").

import { mapFromLoc } from '../features/maps/mapGeometry'
import { coordText, type CopySpot } from '../features/maps/waypoint'

/** A `/loc` reading: `y` north/south, `x` west/east, `z` the height when one is known. */
export interface LocYX {
  y: number
  x: number
  z?: number
}

const known = (z: number | undefined): z is number => z !== undefined && Number.isFinite(z)

/** The Maps tab's spot for a reading; `who` names the mob or NPC standing there, so the player's own
 *  /loc beside it can give a height the reading lacks (waypoint.ts `pickZ`). */
export function spotOfLoc(loc: LocYX, who?: string): CopySpot {
  const p = mapFromLoc({ ns: loc.y, ew: loc.x, z: 0 })
  return { x: p.x, y: p.y, ...(known(loc.z) ? { z: loc.z } : {}), ...(who === undefined || who === '' ? {} : { mob: who }) }
}

/** The reading as the app shows a spot: "(2841, -3457, ?)", "?" for a height nobody stated. */
export function locText(loc: LocYX): string {
  return coordText(spotOfLoc(loc))
}

/** A number as a guide writes one: "2888." (a full stop typed for a comma) counts. */
const NUMBER = /[+-]?(?:\d+(?:\.\d*)?|\.\d+)/g

/** A location written as words ("2841, -3457", "-176, 207, 17", "2888. -3400") as a reading, or
 *  null when it does not hold exactly two or three numbers and nothing else. */
export function locFromText(text: string): LocYX | null {
  const rest = text.replace(/^\s*\/?loc\b\s*:?/i, '')
  const nums = rest.match(NUMBER) ?? []
  if (nums.length !== 2 && nums.length !== 3) return null
  // Anything left once the numbers, commas, full stops and spaces are gone is words: not a location.
  if (rest.replace(NUMBER, '').replace(/[\s,.()]/g, '') !== '') return null
  const [y, x, z] = nums.map(Number) as [number, number, number?]
  if (!Number.isFinite(y) || !Number.isFinite(x)) return null
  return known(z) ? { y, x, z } : { y, x }
}
