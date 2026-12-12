import type { SpellbookSnapshot } from './outputs/spellbook'
import { bookWithScribed, type OwnedLogSnap } from './ownedLog'
import { spellUpgrade } from './spellKey'

export type SpellbookOwnershipFilter = 'all' | 'owned' | 'missing'

/** An export proves absence; log sightings alone never do. Numbered spells keep their identity. */
export function spellbookOwnedKeys(book: SpellbookSnapshot | null | undefined, log: OwnedLogSnap | null): ReadonlySet<string> | null {
  if (book == null || !Number.isFinite(Date.parse(book.at))) return null
  const current = bookWithScribed(book, log)
  return new Set(current?.names.map((name) => spellUpgrade(name).key))
}

export function admitsSpellOwnership(name: string, filter: SpellbookOwnershipFilter | undefined, owned: ReadonlySet<string> | null): boolean {
  if (filter === undefined || filter === 'all') return true
  if (owned === null) return false
  return owned.has(spellUpgrade(name).key) === (filter === 'owned')
}
