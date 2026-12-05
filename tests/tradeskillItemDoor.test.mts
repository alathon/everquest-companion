// The Quests tab's "Open in Tradeskills" rule (src/shared/tradeskillItemDoor.ts; owner, 2026-12-03:
// "crafted items should take us to the tradeskill crafting or have a link for it"): the link shows
// only for an item the Tradeskills recipe book makes, and names the workbench it opens. The item
// page's recipe icon (owner, 2026-12-05: "put it on the item page, but lets not put it everywhere
// yet") asks `itemPlanDoor`, and the Tradeskills tab resolves either link in with `linkedRecipe`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import itemsJson from '../src/main/data/items.json' with { type: 'json' }
import questItemsJson from '../src/renderer/src/data/eqlegends/questItems.json' with { type: 'json' }
import { buildItemDbIndex, type ItemDbFile } from '../src/main/itemsDb'
import { buildTradeskillBook } from '../src/main/tradeskillBook'
import { indexBook, recipeForItem, TRADESKILL_BOOK_VERSION, type BookRecipe } from '../src/shared/tradeskillBook'
import { itemPlanDoor, linkedRecipe, tradeskillItemDoor } from '../src/shared/tradeskillItemDoor'
import type { QuestItemInfo } from '../src/shared/quests/types'

const recipe = (id: string, item: string, over: Partial<BookRecipe> = {}): BookRecipe => ({
  id,
  key: item.toLowerCase(),
  item,
  ingredients: [],
  ...over
})

const ing = (name: string): BookRecipe['ingredients'][number] => ({ name, key: name.toLowerCase() }) as BookRecipe['ingredients'][number]

const index = indexBook({
  version: TRADESKILL_BOOK_VERSION,
  materials: {},
  recipes: [
    recipe('a#1', 'Bog Juice', { tradeskill: 'Brewing', trivial: 21 }),
    recipe('b#1', 'Twice Made', { tradeskill: 'Baking' }),
    recipe('b#2', 'Twice Made', { tradeskill: 'Brewing' }),
    recipe('c#1', 'Quest Combine', { skillWord: 'Non-Tradeskill' }),
    recipe('d#1', 'Fine Ale', { tradeskill: 'Brewing', ingredients: [ing('Water Flask')] }),
    recipe('e#1', 'Embalming Fluid', { tradeskill: 'Brewing', page: 'Embalming Fluid (Item)' })
  ]
})

test('a wiki page of another title than its item is matched by that title', () => {
  assert.deepEqual(tradeskillItemDoor(index, 'Embalming Fluid (Item)', 'Brewing'), { tradeskill: 'Brewing', item: 'Embalming Fluid' })
})

test('an item the book makes opens that tradeskill on that item', () => {
  assert.deepEqual(tradeskillItemDoor(index, 'Bog Juice', 'Brewing'), { tradeskill: 'Brewing', item: 'Bog Juice' })
  assert.deepEqual(tradeskillItemDoor(index, 'Bog Juice'), { tradeskill: 'Brewing', item: 'Bog Juice' })
})

test('the match is the book key: case folded, a +N suffix dropped', () => {
  assert.deepEqual(tradeskillItemDoor(index, 'bog juice'), { tradeskill: 'Brewing', item: 'Bog Juice' })
  assert.deepEqual(tradeskillItemDoor(index, 'Bog Juice +2'), { tradeskill: 'Brewing', item: 'Bog Juice' })
})

test("the caller's tradeskill wins, in any of the wiki's spellings; else the first that makes it", () => {
  assert.equal(tradeskillItemDoor(index, 'Twice Made', 'Brewing')?.tradeskill, 'Brewing')
  assert.equal(tradeskillItemDoor(index, 'Twice Made', 'Brew Barrel')?.tradeskill, 'Brewing')
  assert.equal(tradeskillItemDoor(index, 'Twice Made', 'Tailoring')?.tradeskill, 'Baking')
  assert.equal(tradeskillItemDoor(index, 'Twice Made', 'a quest name')?.tradeskill, 'Baking')
})

test('no link: an item the book does not make, one it only uses, a recipe naming no tradeskill', () => {
  assert.equal(tradeskillItemDoor(index, 'Snake Scales', 'Brewing'), null)
  assert.equal(tradeskillItemDoor(index, 'Water Flask'), null)
  assert.equal(tradeskillItemDoor(index, 'Quest Combine'), null)
})

test("the item page's icon: Make an item over the workbench that makes the item, by the book key", () => {
  assert.deepEqual(itemPlanDoor(index, 'Bog Juice'), { tradeskill: 'Brewing', item: 'Bog Juice', plan: true })
  assert.deepEqual(itemPlanDoor(index, 'bog juice +2'), { tradeskill: 'Brewing', item: 'Bog Juice', plan: true })
  assert.deepEqual(itemPlanDoor(index, 'Twice Made'), { tradeskill: 'Baking', item: 'Twice Made', plan: true })
})

test("…over Home for an item only a no-skill combine makes: the Tradeskills tab's own icon shows there too", () => {
  assert.deepEqual(itemPlanDoor(index, 'Quest Combine'), { item: 'Quest Combine', plan: true })
})

test('…no icon for an item no recipe makes: one a recipe only uses, an unknown name', () => {
  assert.equal(itemPlanDoor(index, 'Water Flask'), null)
  assert.equal(itemPlanDoor(index, 'Snake Scales'), null)
})

test("a link in opens its tradeskill's recipe for the item; with no tradeskill, the first recipe that makes it", () => {
  assert.equal(linkedRecipe(index, 'Twice Made', 'Brewing')?.id, 'b#2')
  assert.equal(linkedRecipe(index, 'Twice Made', 'Baking')?.id, 'b#1')
  assert.equal(linkedRecipe(index, 'Quest Combine')?.id, 'c#1')
  assert.equal(linkedRecipe(index, 'Water Flask'), null)
  // On a tradeskill, a recipe that only uses the item still answers (`recipeForItem`'s fallback).
  assert.equal(linkedRecipe(index, 'Water Flask', 'Brewing')?.id, 'd#1')
})

test('on the committed data: Bog Juice opens Brewing on its own recipe', () => {
  const book = indexBook(buildTradeskillBook(buildItemDbIndex(itemsJson as unknown as ItemDbFile), new Map()))
  const door = tradeskillItemDoor(book, 'Bog Juice', 'Brewing')
  assert.deepEqual(door, { tradeskill: 'Brewing', item: 'Bog Juice' })
  assert.equal(recipeForItem(book, door.tradeskill, door.item)?.item, 'Bog Juice')
  // The item page's icon: on Bog Juice's page; none on Vial of Distilled Mana's, which only a spell makes.
  assert.deepEqual(itemPlanDoor(book, 'Bog Juice'), { tradeskill: 'Brewing', item: 'Bog Juice', plan: true })
  assert.equal(itemPlanDoor(book, 'Vial of Distilled Mana'), null)
  // Most crafted quest items are in the book; the ones that are not get no link rather than a dead one.
  const crafted = Object.entries(questItemsJson as unknown as Record<string, QuestItemInfo>).filter(([, info]) => info.recipe !== undefined)
  const linked = crafted.filter(([name, info]) => tradeskillItemDoor(book, name, info.recipe?.tradeskill) !== null)
  assert.ok(crafted.length > 0 && linked.length / crafted.length > 0.5, `${String(linked.length)} of ${String(crafted.length)} crafted quest items link`)
})
