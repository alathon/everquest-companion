// locFromText.ts — a location written as words (a tradeskill guide's "2841, -3457") read as the /loc
// numbers CopyLoc.tsx copies (owner, 2026-12-03: "all locations in the app should be copiable /way
// commands"). /loc order: north/south first, then west/east, then the height when written.

import type { LocNumbers } from './CopyLoc'

/** A number as a guide writes one: "2888." (a full stop typed for a comma) counts. */
const NUMBER = /[+-]?(?:\d+(?:\.\d*)?|\.\d+)/g

/** "2841, -3457", "-176, 207, 17", "2888. -3400", "loc 11, -848" as /loc numbers; null when the text
 *  does not hold exactly two or three numbers and nothing else (the guide's words then stay as written). */
export function locFromText(text: string): LocNumbers | null {
  const rest = text.replace(/^\s*\/?loc\b\s*:?/i, '')
  const nums = rest.match(NUMBER) ?? []
  if (nums.length !== 2 && nums.length !== 3) return null
  // Anything left once the numbers, commas, full stops, brackets and spaces are gone is words.
  if (rest.replace(NUMBER, '').replace(/[\s,.()]/g, '') !== '') return null
  const [ns, ew, z] = nums.map(Number) as [number, number, number?]
  if (!Number.isFinite(ns) || !Number.isFinite(ew)) return null
  return z !== undefined && Number.isFinite(z) ? { ns, ew, z } : { ns, ew }
}
