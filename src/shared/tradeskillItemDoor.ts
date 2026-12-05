// shared/tradeskillItemDoor.ts — does the Tradeskills tab have a recipe that MAKES this item, and on
// which tradeskill's workbench (owner, 2026-12-03, on the Quests tab's panel for Bog Juice: "crafted
// items should take us to the tradeskill crafting or have a link for it or something also").
//
// The Quests tab asks this before it draws "Open in Tradeskills": an item the recipe book does not
// make gets no link, so the button never opens a workbench on some other recipe. The match is the
// book's own key (`sourceItemKey`: case folded, `+N` dropped), the one `recipeForItem` resolves the
// link with on arrival. A recipe that only USES the item does not count, and neither does one whose
// wiki word names no tradeskill (the workbench needs one).
//
// The item page's recipe icon (owner, 2026-12-05: "put it on the item page, but lets not put it
// everywhere yet") asks `itemPlanDoor`: Make an item on the item, by the rule the Tradeskills tab's
// own icon follows (any recipe in the book makes it, a no-skill combine too). A material only a
// spell makes is in no recipe, so it gets no icon.

import { sourceItemKey } from './itemSources'
import { recipeForItem, type BookIndex, type BookRecipe } from './tradeskillBook'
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

/** What the item page's recipe icon asks the Tradeskills tab for: Make an item on the item. */
export interface ItemPlanDoor {
  /** The workbench Make an item opens over; absent when only a no-skill combine makes the item (it opens over Home). */
  tradeskill?: Tradeskill
  item: string
  plan: true
}

/**
 * Make an item on `item`, or null when no recipe in the book makes it (the Tradeskills tab's
 * `canPlan`: `byItem` by the book key). Over the workbench `tradeskillItemDoor` names, the Loot
 * page's "Plan this item" route; with no tradeskill to name, over Home.
 */
export function itemPlanDoor(index: BookIndex, item: string): ItemPlanDoor | null {
  const made = index.byItem.get(sourceItemKey(item))?.at(0)
  if (made === undefined) return null
  const door = tradeskillItemDoor(index, item)
  return door === null ? { item: made.item, plan: true } : { ...door, plan: true }
}

/**
 * The recipe a link in opens: on its tradeskill, `recipeForItem`'s (the one that makes the item,
 * else one that uses it); with no tradeskill named, the first recipe that makes the item.
 */
export function linkedRecipe(index: BookIndex, item: string, tradeskill?: Tradeskill): BookRecipe | null {
  if (tradeskill !== undefined) return recipeForItem(index, tradeskill, item)
  return index.byItem.get(sourceItemKey(item))?.at(0) ?? null
}
