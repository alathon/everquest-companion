// shared/levelingGuidePrefs.ts — the Leveling guide's settings kept the same objects across a change
// that does not touch them (owner, 2026-11-29: "it's also VERY SLOW to change between level, gold,
// and motes like 700ms to 1200ms slow"). Every pick rewrites the whole settings JSON
// (useGuidePrefs), and reading it back made a fresh `climbRanks`, `next` and `hidden` each time, so
// the player's whole log was folded into guide rows again (`guideFromLog`, keyed on the climbs,
// which are keyed on `climbRanks`) on a switch that changes none of them. Pure.

import type { GuidePrefs } from './levelingGuide'

const same = <T>(a: T, b: T): T => (a === b || JSON.stringify(a) === JSON.stringify(b) ? a : b)

/**
 * `next` with every list or record that reads the same as in `prev` taken from `prev`, so a memo
 * keyed on it holds; `prev` itself when nothing changed at all.
 */
export function sharePrefParts(prev: GuidePrefs | null, next: GuidePrefs): GuidePrefs {
  if (prev === null) return next
  const out: GuidePrefs = {
    ...next,
    hidden: same(prev.hidden, next.hidden),
    climbRanks: same(prev.climbRanks, next.climbRanks),
    next: same(prev.next, next.next)
  }
  return (Object.keys(out) as (keyof GuidePrefs)[]).every((k) => out[k] === prev[k]) ? prev : out
}
