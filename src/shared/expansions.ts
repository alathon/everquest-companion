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

/** In release order. Velious is known to the code (zones, banners) but undated: UNANNOUNCED. It is out
 *  of play unless the player ticks it under Preferences > Expansions > Unannounced, for research
 *  (owner, 2026-11-28: "put it in a section (unannounced?) that they can still toggle/play with"). */
export const EXPANSIONS: readonly Expansion[] = [
  {
    id: 'classic',
    label: 'Base game (Classic)',
    released: EQL_LAUNCH,
    era: 'classic',
    locked: true
  },
  {
    id: 'nektropos',
    label: 'Nektropos Castle',
    released: NEKTROPOS_RELEASE,
    zones: ['Lake Nerius', 'Nektropos Castle', 'Nektropos Undercrofts'],
    bannerEra: 'classic'
  },
  {
    id: 'kunark',
    label: 'Rulers of Kunark',
    released: KUNARK_LAUNCH,
    era: 'kunark'
  },
  { id: 'velious', label: 'Scars of Velious', released: null, era: 'velious' }
]

/** What the player chose: the dated releases they unticked, and the unannounced ones they ticked.
 *  Absent = none of either (every released one counts, no unannounced one does). */
export interface ExpansionPrefs {
  excluded: ExpansionId[]
  /** Unannounced (undated) releases ticked for research. Absent = none. */
  included?: ExpansionId[]
}

export const DEFAULT_EXPANSION_PREFS: ExpansionPrefs = { excluded: [] }

const BY_ID = new Map<string, Expansion>(EXPANSIONS.map((x) => [x.id, x]))

/** The ids in `list` that pass `keep`, once each; anything that is not an array is none. */
function ids(list: unknown, keep: (x: Expansion) => boolean): ExpansionId[] {
  if (!Array.isArray(list)) return []
  const ok = list.filter((id): id is ExpansionId => {
    const x = typeof id === 'string' ? BY_ID.get(id) : undefined
    return x !== undefined && keep(x)
  })
  return [...new Set(ok)]
}

/** Read through on every load and every write: unknown ids dropped, a locked release never unticked,
 *  only an undated release ticked in, no repeats. `included` is left out when empty. */
export function normalizeExpansionPrefs(raw: unknown): ExpansionPrefs {
  const r = raw as { excluded?: unknown; included?: unknown } | null | undefined
  const excluded = ids(r?.excluded, (x) => x.locked !== true && x.released !== null)
  const included = ids(r?.included, (x) => x.released === null)
  return included.length > 0 ? { excluded, included } : { excluded }
}

/** Same choice? (Order does not matter.) */
export function sameExpansionPrefs(a: ExpansionPrefs, b: ExpansionPrefs): boolean {
  const same = (x: readonly string[], y: readonly string[]): boolean =>
    x.length === y.length && x.every((v) => y.includes(v))
  return same(a.excluded, b.excluded) && same(a.included ?? [], b.included ?? [])
}

export function expansionById(id: ExpansionId): Expansion | undefined {
  return BY_ID.get(id)
}

/** Has it opened by `now`? An undated release never has. */
export function expansionReleased(x: Expansion, now: Date): boolean {
  return x.released !== null && now.getTime() >= x.released.getTime()
}

/** Is this release chosen, read on its own: a dated one released and not unticked (a locked one cannot
 *  be), an unannounced one ticked. For a ladder step, `currentEraAt` also needs every earlier step. */
export function expansionInPlayAt(id: ExpansionId, now: Date, prefs: ExpansionPrefs): boolean {
  const x = BY_ID.get(id)
  if (x === undefined) return false
  if (x.released === null) return (prefs.included ?? []).includes(id)
  if (!expansionReleased(x, now)) return false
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

/** The releases Preferences lists first: every dated one, released or still to come (Kunark before
 *  Dec 8). */
export function listedExpansions(): Expansion[] {
  return EXPANSIONS.filter((x) => x.released !== null)
}

/** The releases Preferences lists under Unannounced: the undated ones, off until ticked. */
export function unannouncedExpansions(): Expansion[] {
  return EXPANSIONS.filter((x) => x.released === null)
}

/** Is the box ticked? A dated release unless unticked (a locked one always), an undated one only when
 *  ticked in. */
export function expansionTicked(x: Expansion, prefs: ExpansionPrefs): boolean {
  if (x.released === null) return (prefs.included ?? []).includes(x.id)
  return x.locked === true || !prefs.excluded.includes(x.id)
}

/** The choice after one box moves: an undated release goes in or out of `included`, a dated one out
 *  of or into `excluded`. A locked release does not move. Normalized. */
export function toggleExpansion(prefs: ExpansionPrefs, id: ExpansionId, on: boolean): ExpansionPrefs {
  const x = BY_ID.get(id)
  if (x === undefined || x.locked === true) return normalizeExpansionPrefs(prefs)
  const without = (l: readonly ExpansionId[] | undefined): ExpansionId[] => (l ?? []).filter((e) => e !== id)
  if (x.released === null) {
    const included = without(prefs.included)
    return normalizeExpansionPrefs({
      ...prefs,
      included: on ? [...included, id] : included
    })
  }
  const excluded = without(prefs.excluded)
  return normalizeExpansionPrefs({
    ...prefs,
    excluded: on ? excluded : [...excluded, id]
  })
}

/** The ladder steps before this one, in order (empty for side content and for classic). */
export function earlierLadderSteps(id: ExpansionId): Expansion[] {
  const out: Expansion[] = []
  for (const x of EXPANSIONS) {
    if (x.id === id) return out
    if (x.era !== undefined) out.push(x)
  }
  return out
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
