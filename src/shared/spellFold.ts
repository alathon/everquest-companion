// spellFold.ts — ONE SPELL, ONE ROW, however many wiki pages carry it.
//
// The wiki lists a few spells twice (Skin Like Diamond, Dustdevil, Shield of Thorns), and a surface
// that walks the catalog row by row then draws the same spell twice, under one React key, and counts
// it twice. The first record's fields win - it is the same spell - and the class pairs merge.
//
// ONE CALLER: main's `dedupeByName` (main/data/levelUnlocks.ts), on a group of same-named pages that
// print the same messages and that the client file cannot choose between. The catalog the app hands
// out is then one row per name, and nothing downstream folds again (2026-11-30: the Lines list, the
// rank hints, the combat roles, the buff candidates, the upgrade plan and the Leveling tables each
// did).
//
// Pure: no React, no Electron.

import type { UnlockSpell } from './levelUnlocks'

/** Two records' (class, level) pairs as one: each class once, at the lower level either states. */
function mergeAt(a: UnlockSpell['at'], b: UnlockSpell['at']): UnlockSpell['at'] {
  const out = [...a]
  for (const p of b) {
    const i = out.findIndex((q) => q.cls === p.cls)
    if (i < 0) out.push(p)
    else if (p.level < out[i].level) out[i] = p
  }
  return out
}

/**
 * The catalog with each name once, case folded, in first-seen order. A spell listed once is the
 * catalog's own object; only a folded one is a copy.
 */
export function foldSpellsByName(spells: readonly UnlockSpell[]): UnlockSpell[] {
  const byName = new Map<string, UnlockSpell>()
  for (const spell of spells) {
    const key = spell.name.toLowerCase()
    const seen = byName.get(key)
    byName.set(key, seen === undefined ? spell : { ...seen, at: mergeAt(seen.at, spell.at) })
  }
  return [...byName.values()]
}
