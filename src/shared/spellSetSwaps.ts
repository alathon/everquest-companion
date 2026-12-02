// spellSetSwaps.ts - THE SUGGESTED PANE'S DIFF AS A LIST OF SWAPS: WHAT TO CHANGE IN YOUR SET (fork #13).
//
// Owner, 2026-12-01, on the "Closest saved set" diff (− only in yours, + only in the suggestion, ↑
// older rung, the same on one dimmed line): "use your best choic ebecause i don't understand your
// question, perhaps highlight the spell that's being recommended to change i dunno". So the diff reads
// as changes, one a row, "your spell → suggested spell", the incoming spell the highlighted one:
//   1. an older rung with its newer rung ("Minor Healing → Healing Light", newer rank);
//   2. what is only in yours with what is only in the suggestion, the suggestion's order (best first):
//      "Resist Cold → Chloroplast";
//   3. what is left of one side: "add Celestial Healing" or "drop Resist Poison". Only one side can
//      have leftovers once 2 has paired them. An add always has an empty gem: it means your set holds
//      fewer spells than the suggestion, which holds at most 14.
// The spells both hold are counted on one collapsed line. Each spell is on one row at most: the old
// diff named a newer rung again on every other older rung of its line ("older rung: Healing Light
// replaces it" twice beside the ↑ row); here those older rungs are plain swaps.
//
// Built on `pairSavedWithSuggested` (spellSetSuggest.ts), which matches the same spell and the older
// rungs. Pure: no React. Tests: tests/spellSetSwaps.test.mts.

import type { SpellSetPair } from './spellSetSuggest'

/** `upgrade`: an older rung to its newer rung. `swap`: one spell for another. `add` / `drop`: one side only. */
export type SpellSwapKind = 'upgrade' | 'swap' | 'add' | 'drop'

/** One change to the saved set. */
export interface SpellSwap<G> {
  kind: SpellSwapKind
  /** The saved set's spell that goes, as the file names it; absent on `add`. */
  out?: string
  /** The suggested gem that comes in; absent on `drop`. */
  in?: G
}

export interface SpellSwapList<G> {
  /** Upgrades (suggestion order), then swaps (suggestion order), then adds or drops. */
  swaps: SpellSwap<G>[]
  /** The suggested gems your set already holds, suggestion order. */
  same: G[]
}

const APOSTROPHES = /[`'’]/g
/** One spell's name: case, outer spaces and apostrophes folded; a rank suffix kept (Clarity is not Clarity II). */
const nameKey = (name: string): string => name.trim().replace(APOSTROPHES, '').toLowerCase()

/** The pairing's rows sorted by what they become: kept, upgraded, going, coming in. */
function sortRows<G extends { name: string }>(pairs: readonly SpellSetPair<G>[]) {
  const same: G[] = []
  const upgrades: SpellSwap<G>[] = []
  const outs: string[] = []
  const ins: G[] = []
  for (const r of pairs) {
    const g = r.suggested
    if (r.kind === 'same' && g !== undefined) same.push(g)
    else if (r.kind === 'older' && g !== undefined && r.saved !== undefined) upgrades.push({ kind: 'upgrade', out: r.saved, in: g })
    else if (r.saved !== undefined) outs.push(r.saved)
    else if (g !== undefined) ins.push(g)
  }
  return { same, upgrades, outs, ins }
}

/** The pairing's rows as changes to make, each spell on one row at most. */
export function swapsFromPairs<G extends { name: string }>(pairs: readonly SpellSetPair<G>[]): SpellSwapList<G> {
  const { same, upgrades, outs, ins } = sortRows(pairs)
  // A name already on a row (a set holding one spell in two gems) is not listed again.
  const seen = new Set<string>()
  const fresh = (...names: string[]): boolean => {
    const keys = names.map(nameKey)
    if (keys.some((k) => seen.has(k))) return false
    for (const k of keys) seen.add(k)
    return true
  }
  const kept = same.filter((g) => fresh(g.name))
  const swaps = upgrades.filter((s) => fresh(s.out ?? '', s.in?.name ?? ''))
  const going = outs.filter((n) => fresh(n))
  const coming = ins.filter((g) => fresh(g.name))
  const paired = Math.min(going.length, coming.length)
  for (let i = 0; i < paired; i++) swaps.push({ kind: 'swap', out: going[i], in: coming[i] })
  for (const g of coming.slice(paired)) swaps.push({ kind: 'add', in: g })
  for (const out of going.slice(paired)) swaps.push({ kind: 'drop', out })
  return { swaps, same: kept }
}

/** The line over the swaps: "To match the suggestion, change 3 spells in Gamma Heals:". */
export function swapsHeader(setName: string, changes: number): string {
  if (changes === 0) return `${setName} already matches the suggestion.`
  return `To match the suggestion, change ${String(changes)} ${changes === 1 ? 'spell' : 'spells'} in ${setName}:`
}

/** The collapsed line of what both hold: "4 spells already match". */
export function sameLine(count: number): string {
  return `${String(count)} ${count === 1 ? 'spell already matches' : 'spells already match'}`
}
