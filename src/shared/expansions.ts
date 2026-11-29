// expansions.ts — THE ONE LIST OF EQ LEGENDS CONTENT RELEASES, each with its release date, and the
// player's choice of which to leave out of the current era (owner, 2026-11-28: "Lets flip it
// automatically on Dec 8, but put a section somewhere in prefernces where they can have checkbox to
// include expansions like base, nektroplos castle, kunark, etc with the dates they were released";
// docs/community/requirements/expansions-era.md).
//
// TWO KINDS OF RELEASE, and the difference is the whole design:
//   * A LADDER STEP (`era` set): classic -> Kunark -> Velious. The planner ranks these (an expansion
//     never retires the content before it), so the eras in play are the ladder up to the first step
//     that is unreleased or left out. Leaving Kunark out also leaves out every later step.
//   * SIDE CONTENT (`zones` set): Nektropos Castle. It is not a step on the ladder; it is three zones
//     EQ Legends added during classic. Leaving it out puts those zones out of era, nothing else.
//
// THE BASE GAME CANNOT BE LEFT OUT (`locked`): without it nothing is in era at all. Default taken
// 2026-11-28, written in the Kunark readiness plan for the owner.
//
// PURE: no Node, no Electron, no clock. Every function takes `now` and the prefs, so a test can stand
// on either side of 2026-12-08. The ambient state (today's clock, the stored prefs) is
// `shared/eraScope.ts`. The data build (scripts) never reads either: it bakes against
// `DATA_BUILD_ERA` in `planner/era.ts`.

import { KUNARK_LAUNCH } from './planner/statCaps'
import type { Era } from './planner/era'

export type ExpansionId = 'classic' | 'nektropos' | 'kunark' | 'velious'

export interface Expansion {
  id: ExpansionId
  /** How Preferences names it. */
  label: string
  /** Local midnight of the day it opened, or null when the game has not dated it. */
  released: Date | null
  /** The ladder step this release opens, when it is one (header). */
  era?: Era
  /** Side content: the zones it added, as `zones.ts` names them (header). */
  zones?: readonly string[]
  /** The wiki banner era of its pages, for side content (it has no ladder step of its own). */
  bannerEra?: Era
  /** Always in once released: the player cannot untick it. */
  locked?: true
}

/** EQ Legends' launch, 2026-07-28 (pre-order beta 07-01 to 07-21; massivelyop.com 2026-07-30 and
 *  eqlwiki Patch_Notes). Local midnight, as `KUNARK_LAUNCH` is. */
export const EQL_LAUNCH = new Date(2026, 6, 28)

/** The 2026-10-21/22 patch: Lake Nerius, Nektropos Castle, Nektropos Undercrofts. */
export const NEKTROPOS_RELEASE = new Date(2026, 9, 22)

/** In release order. Velious is known to the code (zones, banners) but undated, so it is never in play
 *  and Preferences does not list it. */
export const EXPANSIONS: readonly Expansion[] = [
  { id: 'classic', label: 'Base game (Classic)', released: EQL_LAUNCH, era: 'classic', locked: true },
  {
    id: 'nektropos',
    label: 'Nektropos Castle',
    released: NEKTROPOS_RELEASE,
    zones: ['Lake Nerius', 'Nektropos Castle', 'Nektropos Undercrofts'],
    bannerEra: 'classic'
  },
  { id: 'kunark', label: 'Rulers of Kunark', released: KUNARK_LAUNCH, era: 'kunark' },
  { id: 'velious', label: 'Scars of Velious', released: null, era: 'velious' }
]

/** What the player chose: the releases they unticked. Absent = none (every released one counts). */
export interface ExpansionPrefs {
  excluded: ExpansionId[]
}

export const DEFAULT_EXPANSION_PREFS: ExpansionPrefs = { excluded: [] }

const BY_ID = new Map<string, Expansion>(EXPANSIONS.map((x) => [x.id, x]))

/** Read through on every load and every write: unknown ids and locked ones dropped, no repeats. */
export function normalizeExpansionPrefs(raw: unknown): ExpansionPrefs {
  const list = (raw as { excluded?: unknown } | null | undefined)?.excluded
  if (!Array.isArray(list)) return { excluded: [] }
  const ok = list.filter((id): id is ExpansionId => typeof id === 'string' && BY_ID.has(id) && BY_ID.get(id)?.locked !== true)
  return { excluded: [...new Set(ok)] }
}

export function expansionById(id: ExpansionId): Expansion | undefined {
  return BY_ID.get(id)
}

/** Has it opened by `now`? An undated release never has. */
export function expansionReleased(x: Expansion, now: Date): boolean {
  return x.released !== null && now.getTime() >= x.released.getTime()
}

/** Released, and not unticked (a locked one cannot be). */
export function expansionInPlayAt(id: ExpansionId, now: Date, prefs: ExpansionPrefs): boolean {
  const x = BY_ID.get(id)
  if (x === undefined || !expansionReleased(x, now)) return false
  return x.locked === true || !prefs.excluded.includes(id)
}

/** The latest ladder era in play: the ladder walked in order, stopping at the first step that is
 *  unreleased or unticked. Classic at the least (the base game is locked and EQL launched). */
export function currentEraAt(now: Date, prefs: ExpansionPrefs): Era {
  let era: Era = 'classic'
  for (const x of EXPANSIONS) {
    if (x.era === undefined) continue
    if (!expansionInPlayAt(x.id, now, prefs)) break
    era = x.era
  }
  return era
}

/** The side-content release a zone belongs to, by its `zones.ts` name, if any. */
export function sideExpansionOfZone(zoneName: string, fold: (s: string) => string): Expansion | undefined {
  const key = fold(zoneName)
  return EXPANSIONS.find((x) => x.zones?.some((z) => fold(z) === key))
}

/** The releases Preferences lists: every dated one, released or still to come (Kunark before Dec 8). */
export function listedExpansions(): Expansion[] {
  return EXPANSIONS.filter((x) => x.released !== null)
}

/** The next release time after `now`, or Infinity: when the in-play answer can next change. */
export function nextReleaseAfter(now: Date): number {
  let next = Infinity
  for (const x of EXPANSIONS) {
    const t = x.released?.getTime()
    if (t !== undefined && t > now.getTime() && t < next) next = t
  }
  return next
}
