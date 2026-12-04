// waypoint.ts — a map position as the `/waypoint` command EverQuest Legends takes, ready to paste.
//
// THE COMMAND IS THE GAME'S OWN. `eqstr_us.txt` in the install, string 8326: "Usage: /waypoint
// x, y, z. This command allows you to draw a path to a specific location using x, y, and
// optionally z coordinates in your current zone. The location will also be marked on your map."
// The ask (vorpaldicepress on Discord, via the owner, 2026-10-13) called it `/way`; the game's
// string names `/waypoint`, so that is the word written. Zone is not part of it: the path is
// drawn in the zone you are standing in.
//
// THE ORDER IS /loc's: north/south, then west/east, then elevation. The usage string says "x, y"
// and /loc prints north/south first, so which of the two the game calls x is not settled by any
// file in the install. Players paste /loc output into chat as waypoints (`/waypoint 1377, 1172`
// in the owner's log, 2026-10-11), and that is the order written here. ONE constant decides it,
// so if a test in game shows the marker landing mirrored across the diagonal, the fix is here.
//
// THE CONVERSION IS `locFromMap` (mapGeometry.ts), the measured inverse of the pins' transform,
// so a waypoint copied off a pin names the same spot the wiki stated. Nothing re-derives it.
//
// THE HEIGHT IS WRITTEN WHENEVER IT IS KNOWN, AND NEVER ESTIMATED (owner, 2026-11-28: "we should
// always include the Z component in any copy commands", then "fix the Z copy to be included if it
// exists on all the other places"; never from the player's own height, never 0). Only 290 of the
// wiki's 9,264 spawn spots state one (2026-11-28), so `pickZ` takes, in order:
//   1. stated: the wiki spot's own third number, or a map label's (every map label carries one);
//   2. log: the player's own `/loc` beside that mob (gaps_locs.rs `mobLocs`; a log /loc always has
//      a height), the point nearest the spot within LOG_NEAR;
//   3. unknown: the command is the two plane numbers (the game takes z as optional) and the copy
//      confirmation says "height unknown" (`zNote`). A made-up height would draw the path to the
//      wrong floor of a multi-level zone.

import { mobKey } from '../../../../shared/mobKey'
import { zoneShortName } from '../../../../shared/zones'
import { locFromMap, mapFromLoc } from './mapGeometry'

/** Which /loc reading comes first in the command. See the header: one switch, one place. */
const NS_FIRST = true

/** A /loc point beside the mob counts for a spot this close to it (/loc units). A standing NPC's
 *  /loc points measured 36 to 50 apart (gaps_locs.rs header), a con reaches across a room. */
export const LOG_NEAR = 100

/** Where the height in a copied waypoint came from. See the header. */
export type ZFrom = 'stated' | 'log' | 'unknown'

export interface ZPick {
  /** The height written, or null when nothing gave one (the command then has two numbers). */
  z: number | null
  from: ZFrom
}

/** A map position to copy: map-file coordinates, `z` only when a source stated one. */
export interface WaypointSpot {
  x: number
  y: number
  z?: number
}

/** A spot to copy, with the mob it is the spawn point of when it is one (its name as shown). */
export type CopySpot = WaypointSpot & { mob?: string }

/** A spot a source states in /loc numbers (a mob page's spawn spot, a quest NPC's), in map-file form, the
 *  height only when stated, its mob named so the player's own /loc beside it can give one. */
export function spotAtLoc(loc: { ns: number; ew: number; z?: number }, mob?: string): CopySpot {
  const p = mapFromLoc({ ns: loc.ns, ew: loc.ew, z: 0 })
  return { x: p.x, y: p.y, ...(known(loc.z) ? { z: loc.z } : {}), ...(mob === undefined ? {} : { mob }) }
}

/** Whole numbers: the path needs no centimetres, and a short line pastes cleanly. */
function whole(n: number): string {
  const r = Math.round(n)
  // `Math.round(-0.4)` is -0, which String() prints as "0" anyway; this keeps `-0` from ever
  // reaching the clipboard through a later change of formatter.
  return String(r === 0 ? 0 : r)
}

/** The spot's two plane readings in the command's order. */
function plane(p: WaypointSpot): [number, number] {
  const loc = locFromMap({ x: p.x, y: p.y, z: 0 })
  return NS_FIRST ? [loc.ns, loc.ew] : [loc.ew, loc.ns]
}

const known = (z: number | undefined | null): z is number => z != null && Number.isFinite(z)

/** The height of the player's /loc beside the mob nearest the spot, within LOG_NEAR. */
function logZ(p: WaypointSpot, points: readonly (readonly number[])[] | undefined): number | null {
  if (points === undefined) return null
  const at = locFromMap({ x: p.x, y: p.y, z: 0 })
  let best = LOG_NEAR
  let z: number | null = null
  for (const q of points) {
    if (q.length < 3 || !known(q[2])) continue
    const d = Math.hypot(q[0] - at.ns, q[1] - at.ew)
    if (d <= best) {
      best = d
      z = q[2]
    }
  }
  return z
}

/** The spot's height and where it came from: its own, else the player's /loc beside the mob, else none. */
export function pickZ(p: WaypointSpot, logPoints?: readonly (readonly number[])[]): ZPick {
  if (known(p.z)) return { z: p.z, from: 'stated' }
  const log = logZ(p, logPoints)
  return log === null ? { z: null, from: 'unknown' } : { z: log, from: 'log' }
}

/** `/waypoint a, b, z`, or `/waypoint a, b` when no height is known. */
export function waypointLine(p: WaypointSpot, z: number | null): string {
  const parts = z === null ? plane(p) : [...plane(p), z]
  return `/waypoint ${parts.map(whole).join(', ')}`
}

/** The waypoint for a spot, with the player's /loc points beside its mob when there are any. */
export function waypointFor(p: WaypointSpot, logPoints?: readonly (readonly number[])[]): { line: string; pick: ZPick } {
  const pick = pickZ(p, logPoints)
  return { line: waypointLine(p, pick.z), pick }
}

/** The spot's own waypoint: for a caller with no log points to offer. */
export function waypointCommand(p: WaypointSpot): string {
  return waypointFor(p).line
}

/** `(613, 51, 12)`: the command's numbers in brackets, `?` for a height nobody stated (owner,
 *  2026-11-28: coordinates shown "(x, y, z)" in brackets so it is obvious what they are). */
export function coordText(p: WaypointSpot, z: number | null = known(p.z) ? p.z : null): string {
  return `(${[...plane(p).map(whole), z === null ? '?' : whole(z)].join(', ')})`
}

/** What the copy confirmation adds about the height, or null when the spot stated it. */
export function zNote(from: ZFrom): string | null {
  if (from === 'log') return 'Height from your own /loc beside it.'
  if (from === 'unknown') return 'Height unknown.'
  return null
}

/** The main window's copy notice: the exact line on the clipboard, what it is (`what`), and where its
 *  height came from (`zNote`); or that the clipboard could not be reached. One wording for the Maps
 *  tab's copies and every click-to-copy location (components/CopyLoc.tsx). */
export function copiedText(ok: boolean, line: string, what: string | undefined, from: ZFrom): string {
  if (!ok) return 'Could not reach the clipboard.'
  const note = zNote(from)
  return `Copied ${line}${what == null ? '' : ` (${what})`} - paste it in game.${note === null ? '' : ` ${note}`}`
}

/** The player's /loc points beside the named mob in the zone on screen (`mobLocs`, by name and zone). */
export function logPointsFor(
  mobLocs: readonly { mob: string; zone: string; points: number[][] }[] | undefined,
  name: string | undefined,
  stem: string | null
): number[][] {
  if (mobLocs === undefined || name === undefined || stem === null) return []
  const key = mobKey(name)
  return mobLocs.filter((m) => mobKey(m.mob) === key && zoneShortName(m.zone) === stem).flatMap((m) => m.points)
}

/** The player's /loc points the log placed each mob at (the `gaps` module's `mobLocs`). */
export type ReadMobLocs = () => Promise<readonly { mob: string; zone: string; points: number[][] }[] | undefined>

/**
 * The waypoint for a copy click. The `gaps` snapshot is read only for a mob's spot that states no
 * height, so a label, a bare map spot or a stated spot asks main nothing. `stem` is the zone on screen.
 */
export async function resolveWaypoint(spot: CopySpot, stem: string | null, readMobLocs: ReadMobLocs): Promise<{ line: string; pick: ZPick }> {
  const p = { x: spot.x, y: spot.y, ...(known(spot.z) ? { z: spot.z } : {}) }
  if (known(p.z) || spot.mob === undefined) return waypointFor(p)
  const mobLocs = await readMobLocs().catch(() => undefined)
  return waypointFor(p, logPointsFor(mobLocs, spot.mob, stem))
}
