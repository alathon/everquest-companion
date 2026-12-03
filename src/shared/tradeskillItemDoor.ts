// shared/tradeskillItemDoor.ts — does the Tradeskills tab have a recipe that MAKES this item, and on
// which tradeskill's workbench (owner, 2026-12-03, on the Quests tab's panel for Bog Juice: "crafted
// items should take us to the tradeskill crafting or have a link for it or something also").
//
// The Quests tab asks this before it draws "Open in Tradeskills": an item the recipe book does not
// make gets no link, so the button never opens a workbench on some other recipe. The match is the
// book's own key (`sourceItemKey`: case folded, `+N` dropped), the one `recipeForItem` resolves the
// link with on arrival. A recipe that only USES the item does not count, and neither does one whose
// wiki word names no tradeskill (the workbench needs one).

import { sourceItemKey } from './itemSources'
import type { BookIndex } from './tradeskillBook'
import { tradeskillOf, type Tradeskill } from './tradeskills'

/** What the link asks the Tradeskills tab for: `appRouting.openTradeskills`'s focus. */
export interface TradeskillItemDoor {
  tradeskill: Tradeskill
  item: string
}

/**
 * The workbench and item for a link to the recipe that makes `item`, or null when the book has none.
 * `skillWord` is the tradeskill the caller's own data names (a quest page's "Brewing"); a recipe on
 * that tradeskill wins, else the first that makes the item on any tradeskill.
 */
export function tradeskillItemDoor(index: BookIndex, item: string, skillWord?: string): TradeskillItemDoor | null {
  const key = sourceItemKey(item)
  // A quest names an item by its wiki page; a page of another title than its item ("Embalming
  // Fluid (Item)") is matched by that title.
  const made = index.byItem.get(key) ?? [...index.byId.values()].filter((r) => r.page !== undefined && sourceItemKey(r.page) === key)
  const want = tradeskillOf(skillWord)
  const hit = (want === undefined ? undefined : made.find((r) => r.tradeskill === want)) ?? made.find((r) => r.tradeskill !== undefined)
  return hit?.tradeskill === undefined ? null : { tradeskill: hit.tradeskill, item: hit.item }
}
