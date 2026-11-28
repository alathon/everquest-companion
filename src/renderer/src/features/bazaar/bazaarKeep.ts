// bazaarKeep — which items a Bazaar search keeps beyond its text, direction and price floor: the
// Show picker (all, the wish list, the watchlist) and the facts filters (Hide No Drop, Tradeskill,
// Quest). Shared by the tab and the Overview's saved-search widget, so both keep the same items.

import { itemTierKey } from '@shared/itemStats'
import { findWatch, type BazaarWatchlist } from '@shared/bazaarWatch'
import { factsAsked, factsPass, type FactsFilter } from '@shared/bazaarFacts'
import type { BazaarShow } from '@shared/bazaarSavedSearch'
import type { BazaarSnap } from '@shared/bazaar'
import { kept, type Kept } from '../../lib/kept'
import type { ItemFacts } from './useItemFacts'

export type BazaarKeep = ((item: string, tier: number) => boolean) | undefined

/** Which items the Show picker keeps; undefined keeps all. */
export function keeperOf(show: BazaarShow, wished: ReadonlySet<string>, watch: BazaarWatchlist): BazaarKeep {
  if (show === 'all') return undefined
  if (show === 'wish') return (item) => wished.has(itemTierKey(item))
  return (item, tier) => findWatch(watch, item, tier) !== null
}

/** The Show picker's keep, and the facts filters' (Hide No Drop, Tradeskill, Quest), as one. */
export function keepOf(show: BazaarKeep, f: FactsFilter, factsOf: (name: string) => ItemFacts | undefined): BazaarKeep {
  if (!factsAsked(f)) return show
  return (item, tier) => factsPass(factsOf(item), f) && (show === undefined || show(item, tier))
}

/** The distinct item names in the snapshot, kept across visits (one walk per snapshot). */
const namesSlot: Kept<string[]> = { last: null }

export function bazaarNames(snap: BazaarSnap | null): string[] {
  return kept(namesSlot, [snap], () => [...new Set((snap?.rows ?? []).map((r) => r.item))])
}
