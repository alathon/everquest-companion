// useBazaarSavedSearch — a saved Bazaar search's items, for an Overview widget: the tab's own
// pipeline (the kept entry numbers, then the pick and order, with the same Show and facts keep),
// over the settings the widget stores instead of the tab's live controls. So a price on the widget
// and the same search on the tab cannot disagree.

import { useMemo } from 'react'
import { BAZAAR_MODULE_ID, selectBazaarItems, type BazaarItem, type BazaarSnap } from '@shared/bazaar'
import type { BazaarSavedSearch } from '@shared/bazaarSavedSearch'
import { useModule } from '../../lib/useModule'
import { useWishlist } from '../wishlist/useWishlist'
import { bazaarNames, keepOf, keeperOf } from './bazaarKeep'
import { keptBazaarItems } from './useBazaarSummary'
import { useBazaarWatch } from './useBazaarWatch'
import { useItemFacts } from './useItemFacts'

export interface BazaarSavedRows {
  /** False until the Bazaar module has answered once. */
  ready: boolean
  /** The first `rows` matches, in the saved order. */
  items: BazaarItem[]
  /** Every match, for "and N more". */
  total: number
  /** Any offer in the log at all, so an empty widget says "match" or "yet" rightly. */
  anyOffers: boolean
}

export function useBazaarSavedSearch(s: BazaarSavedSearch): BazaarSavedRows {
  const snap = useModule<BazaarSnap>(BAZAAR_MODULE_ID)
  const wishes = useWishlist()
  const { list: watch } = useBazaarWatch()
  const wished = useMemo(() => new Set(wishes.ready ? wishes.list.entries.map((e) => e.itemKey) : []), [wishes])
  const factsOf = useItemFacts(bazaarNames(snap))
  const { combineTiers, priceTier, sinceDays, ignoreOutliers } = s
  // Held per widget as well as in the tab's slot, so two widgets of different shapes do not
  // rebuild each other's entries on every render of the page.
  const all = useMemo(
    () => keptBazaarItems(snap, { combineTiers, priceTier, sinceDays, ignoreOutliers }),
    [snap, combineTiers, priceTier, sinceDays, ignoreOutliers]
  )
  const keep = useMemo(
    () => keepOf(keeperOf(s.show, wished, watch), { hideNoTrade: s.hideNoTrade, tradeskill: s.tradeskill, quest: s.quest }, factsOf),
    [s.show, s.hideNoTrade, s.tradeskill, s.quest, wished, watch, factsOf]
  )
  return useMemo(() => {
    const sum = selectBazaarItems(all, { text: s.text, dir: s.dir, sort: s.sort, keep, minPrice: s.minPrice })
    return { ready: snap !== null, items: sum.items.slice(0, s.rows), total: sum.items.length, anyOffers: all.items.length > 0 }
  }, [all, keep, snap, s.text, s.dir, s.sort, s.minPrice, s.rows])
}
