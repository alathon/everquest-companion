// bazaarSeed — a search for the Bazaar tab to open with, set by an Overview saved-search widget's
// "Open Bazaar" just before the tab switch. The tab reads it in its state initializers and clears
// it in a mount effect: a peek, not a take, so a second initializer call (React's StrictMode)
// reads the same search.

import { bazaarSearchFieldsOf, type BazaarSavedSearch, type BazaarSearchFields } from '@shared/bazaarSavedSearch'
import type { BazaarSort } from '@shared/bazaar'

export interface BazaarSeed {
  fields: BazaarSearchFields
  sort: BazaarSort
}

let pending: BazaarSeed | null = null

export function seedBazaarSearch(s: BazaarSavedSearch): void {
  pending = { fields: bazaarSearchFieldsOf(s), sort: { ...s.sort } }
}

export function peekBazaarSeed(): BazaarSeed | null {
  return pending
}

export function clearBazaarSeed(): void {
  pending = null
}
