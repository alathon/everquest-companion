// spellbookOwnership.ts — the Spellbook tab's "I have" / "I don't have" filter (PR #31, alathon, 2026-12-12).
//
// ONLY AN EXPORT PROVES A SPELL IS MISSING. The book is the last `/outputfile spellbook` with the log's
// newer scribes (ownedLog.ts `bookWithScribed`); it holds the whole character, every loadout's spells
// (outputs/spellbook.ts). With no export nothing is called missing. Keys are `spellUpgrade(..).key`, so
// a mote rank is the same spell and `Clarity II` is not `Clarity`. A spell the game renamed is owned under either
// name (shared/spellRenames.ts): an export after the 2026-12-15 patch says Circle of Skyfire Mountains, the corpus
// Wind of the North.

import { spellUpgrade } from './spellKey'
import { spellNameVariants } from './spellRenames'

/** Absent in the query = every spell. */
export type SpellbookOwnership = 'owned' | 'missing'

/** The book's spells as keys; null while there is no book to judge by. */
export function spellbookOwnedKeys(book: { names: readonly string[] } | null | undefined): ReadonlySet<string> | null {
  return book ? new Set(book.names.flatMap((name) => spellNameVariants(name).map((v) => spellUpgrade(v).key))) : null
}

export function admitsSpellOwnership(name: string, filter: SpellbookOwnership | undefined, owned: ReadonlySet<string> | null): boolean {
  if (filter === undefined) return true
  return owned !== null && owned.has(spellUpgrade(name).key) === (filter === 'owned')
}
