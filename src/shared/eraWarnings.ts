// eraWarnings.ts — WHERE THE PLAYER'S EXPANSION CHOICE DISAGREES WITH THE DATES OR THE LOG, said
// plainly so a red "!" can show it (owner, 2026-11-28: "maybe have a WARNING or RED ! somewhere to
// indicate to them HEY, uh, this doesn't make sense!"; requirements/expansions-era.md).
//
// The choice still wins over the dates (a researcher may tick Velious) and the log still wins over
// the choice (a zone the player entered stays in era, owner ruling 2026-10-17). This file decides
// nothing; it only names the disagreements. ONE function, read by the Expansions card and by every
// "current era" display (`renderer/src/components/EraWarning.tsx`), so the two never differ.
//
// Two kinds:
//   * `unannounced`: a release that has not opened is ticked: an undated one, or a dated one ticked
//     early (2026-11-28). Research only; and it counts only once every earlier ladder step is in (the
//     ladder rule), which the text says when it is not.
//   * `log`: a released release is unticked, but the player's own log has been in one of its zones.
//     Those zones (and what was met there) stay in era anyway.
//
// Pure apart from the module state it reads (`eraScope.ts`, `metInLog.ts`); relative imports so the
// node test runner loads it.

import { ZONES } from './zones'
import { wasMet } from './metInLog'
import { eraNow, expansionPrefs } from './eraScope'
import {
  EXPANSIONS,
  earlierLadderSteps,
  expansionInPlayAt,
  expansionReleased,
  expansionTicked,
  type Expansion,
  type ExpansionId,
  type ExpansionPrefs
} from './expansions'

export interface EraDisagreement {
  id: ExpansionId
  kind: 'unannounced' | 'log'
  /** One plain sentence for a tooltip. */
  text: string
}

/** The zones a release added, as `zones.ts` names them: a ladder step's era rows, side content's list. */
export function expansionZones(x: Expansion): string[] {
  if (x.zones !== undefined) return [...x.zones]
  if (x.era === undefined) return []
  return ZONES.filter((z) => z.era === x.era).map((z) => z.name)
}

function metZonesOf(x: Expansion): string[] {
  return expansionZones(x).filter((z) => wasMet('zones', z))
}

function researchText(x: Expansion, now: Date, prefs: ExpansionPrefs): string {
  const missing = earlierLadderSteps(x.id).filter((s) => !expansionInPlayAt(s.id, now, prefs))
  const base =
    x.released === null
      ? `${x.label} has no release date yet; it is ticked for research only.`
      : `${x.label} has not opened yet; ticked for research.`
  if (missing.length === 0) return base
  return `${base} It does not count until ${missing.map((s) => s.label).join(' and ')} ${missing.length > 1 ? 'are' : 'is'} in.`
}

function logText(x: Expansion, met: readonly string[]): string {
  const more = met.length > 1 ? ` and ${String(met.length - 1)} more` : ''
  return `${x.label} is unticked, but your log has been in ${met[0] ?? 'its zones'}${more}. What your log met stays in era.`
}

/** Every disagreement today, in release order (only `only`'s when given). Empty when the choice agrees
 *  with the dates and the log. */
export function eraDisagreements(
  now: Date = eraNow(),
  prefs: ExpansionPrefs = expansionPrefs(),
  only?: ExpansionId
): EraDisagreement[] {
  const out: EraDisagreement[] = []
  for (const x of EXPANSIONS) {
    if (only !== undefined && x.id !== only) continue
    if (x.locked === true) continue
    const ticked = expansionTicked(x, now, prefs)
    const released = expansionReleased(x, now)
    if (ticked && !released) {
      out.push({ id: x.id, kind: 'unannounced', text: researchText(x, now, prefs) })
      continue
    }
    if (ticked || !released) continue
    const met = metZonesOf(x)
    if (met.length > 0) out.push({ id: x.id, kind: 'log', text: logText(x, met) })
  }
  return out
}
