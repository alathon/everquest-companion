// A combine the page states and the item it makes that is handed in (scripts/sources/questCombine.ts,
// questHandIns.ts withCombines), the hand-in bracket that says how an item is made, the giver's
// position in the giver's own sentence (questInfo.ts), and a combine's ingredients as its needs from
// its result's recipe (withRecipeNeeds; recipes shaped as items.json's). Wiki quest page text, not game log.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { handedCombines, recipeNeeds, withRecipeNeeds, withoutMadeVia } from '../scripts/sources/questCombine'
import type { Recipe, RecipeSource } from '../scripts/sources/questCombine'
import type { QuestStep } from '../src/shared/quests/types'
import { splitHandIns } from '../scripts/sources/questHandIns'
import type { HandInSources } from '../scripts/sources/questHandIns'
import { giverLoc } from '../scripts/sources/questInfo'

const ITEMS = new Set(['honeycomb', 'wooly fungus', 'jar of fungus', 'muffin', 'full muffin crate', 'full gathering satchel', "shestar's unfinished coif", 'loose scale', "shestar's scaled coif"])
const isItem = (n: string): boolean => ITEMS.has(n.toLowerCase())

test('a combine whose result the page then says to hand in: its result and what its line consumes', () => {
  const cigar = 'Go hunt bixies in various zones and collect their [[honeycomb]]. Combine six in the jar to craft a Full Honeycomb Jar, which you should return to Dok.'
  assert.deepEqual(handedCombines(cigar, isItem), [{ result: 'Full Honeycomb Jar', consumed: new Set(['honeycomb']) }])
  const wooly = 'Combine 8x (1 per container slot) [[Wooly Fungus]] (dropped from [[A Wooly Spiderling|a wooly spiderling]] in [[Everfrost Peaks]]) in the Empty Jar to produce a [[Jar of Fungus]] and hand it over to Waltor.'
  assert.deepEqual(handedCombines(wooly, isItem), [{ result: 'Jar of Fungus', consumed: new Set(['wooly fungus', 'empty jar']) }])
  // the hand-in on one of the next lines, before any quote
  const yuio = "Combine into a [[Full Gathering Satchel]].\n\nWhen you return the bag to Khonza, Khonza Ayssla says 'I thought the kobolds would have you for dinner.'"
  assert.deepEqual(handedCombines(yuio, isItem).map((c) => c.result), ['Full Gathering Satchel'])
  const muffins = "'''Take the Box and fill it with 10 UNSTACKED baked [[Muffin]]s and combine. It becomes [[Full Muffin Crate]].'''\n\n'''Give the box back to Karn for some gold.'''"
  assert.deepEqual(handedCombines(muffins, isItem), [{ result: 'Full Muffin Crate', consumed: new Set(['muffin']) }])
})

test('no hand-in of the result: the combine ends the quest, or the next line warns against handing it in', () => {
  const shestar = "'''In any forge combine 1x [[Shestar's Unfinished Coif]] + 3x [[Loose Scale]]s to create [[Shestar's Scaled Coif]]. This completes the quest.'''\n\n''Giving the coif to Shestar after crafting it causes you to lose the coif with no dialog.''"
  assert.deepEqual(handedCombines(shestar, isItem), [])
  // an NPC's speech that says to combine is no combine line, and a heading is no hand-in
  assert.deepEqual(handedCombines(": Dok says, 'Combine them into a Full Jar and return it to me.'", isItem), [])
  assert.deepEqual(handedCombines('The second kind involves Baking them and combining into a Muffin Crate.\n==Vendor purchased Muffin Hand-in==\n', isItem), [])
})

const sources = (more: Partial<HandInSources>): HandInSources => ({
  required: [],
  steps: [],
  fromChecklist: false,
  turnIns: [],
  prose: () => [],
  speech: () => [],
  ingredientsOf: () => [],
  ...more
})

test('the hand-ins: the result replaces what it consumed; speech items go when the page combines into one container', () => {
  const cigar = splitHandIns(sources({ speech: () => [{ item: 'honeycomb' }], combines: () => [{ result: 'Full Honeycomb Jar', consumed: new Set(['honeycomb']) }] }))
  assert.deepEqual(cigar.handIns, [{ item: 'Full Honeycomb Jar' }])
  const yuio = splitHandIns(sources({ speech: () => [{ item: 'Panda Claws', count: 2 }, { item: 'Bamboo Shoot' }], combines: () => [{ result: 'Full Gathering Satchel', consumed: new Set() }] }))
  assert.deepEqual(yuio.handIns, [{ item: 'Full Gathering Satchel' }])
  // hand-ins the page's sentences state stay unless the combine line consumed them
  const prose = splitHandIns(sources({ prose: () => [{ item: 'Note' }, { item: 'Wooly Fungus' }], combines: () => [{ result: 'Jar of Fungus', consumed: new Set(['wooly fungus']) }] }))
  assert.deepEqual(prose.handIns, [{ item: 'Note' }, { item: 'Jar of Fungus' }])
  // a page whose steps hand items over, or a checklist page, is left alone
  const stepped = splitHandIns(sources({ steps: [{ id: 'a', order: 0, kind: 'give', text: 'Give X', gives: [{ item: 'Muffin' }] }], combines: () => [{ result: 'Full Muffin Crate', consumed: new Set(['muffin']) }] }))
  assert.deepEqual(stepped.handIns, [{ item: 'Muffin' }])
})

test('a hand-in bracket that says how the item is made is no hand-in, closed or not', () => {
  const line = 'Upon handing Crusader Iktra (4) [[Metal Bits]] (made via [[Blacksmithing]] 2 [[Small Pieces of Ore]] & 1 [[Water Flask]] - both available from [[Klok Rento]].'
  assert.equal(withoutMadeVia(line).includes('Small Pieces of Ore'), false)
  assert.equal(withoutMadeVia(line).includes('[[Metal Bits]]'), true)
  assert.equal(withoutMadeVia('Give [[A]] (made from [[B]]) and [[C]].'), 'Give [[A]]   and [[C]].')
})

test("the giver's position in the giver's own sentence: located at, found at, in brackets", () => {
  assert.deepEqual(giverLoc("''[[Camlend Serbold]] is located at -206, -677 in the Temple of Life Guild Hall.''", 'Camlend Serbold'), { y: -206, x: -677 })
  assert.deepEqual(giverLoc("''[[Maesyn Trueshot]] is located at -462, 525, 118 in the Faydark's Champions Guild Hall.''", 'Maesyn Trueshot'), { y: -462, x: 525, z: 118 })
  assert.deepEqual(giverLoc("''Noclin Saah may be found at 981.29, -101.52, just to the left as you enter the Paineel newbie yard.''", 'Noclin Saah'), { y: 981.29, x: -101.52 })
  assert.deepEqual(giverLoc('Chef Dooga is located at (201,-243) in Oggok.', 'Chef Dooga'), { y: 201, x: -243 })
  // a position in a later sentence, or on a line about someone else, is not the giver's
  assert.equal(giverLoc('Chef Dooga is in Oggok. The pickles are found at 1, 2.', 'Chef Dooga'), undefined)
  assert.equal(giverLoc('The froglok is located at 5, 6.', 'Chef Dooga'), undefined)
})

// ---- a combine's ingredients are its needs (audit 2026-12-05 B9, owner F6) ------------------------

const RECIPES: Record<string, Recipe[]> = {
  'Magically Locked Tome': [{ container: 'Tome Binder', ingredients: [{ name: 'Page of a Tome', qty: 1 }, { name: 'Page of a Tome', qty: 8 }, { name: 'Page of a Tome', qty: 1 }] }],
  'Greenmist Khukri Blade': [{ container: 'Dalnir Forge', ingredients: [{ name: 'Chunk of Tynnonium', qty: 1 }, { name: 'Hammer of 1406', qty: 1 }] }],
  'Two Ways': [{ ingredients: [{ name: 'A' }] }, { ingredients: [{ name: 'B' }] }]
}
const SRC: RecipeSource = { recipesOf: (n) => RECIPES[n] ?? [], isItem: (n) => n !== 'Dalnir Forge' }
const step = (over: Partial<QuestStep>): QuestStep => ({ id: 'x', order: 0, kind: 'craft', text: 'Combine', ...over })

test("a recipe's needs: ingredients summed by name, its container when that is an item one holds, never a station; none for two recipes", () => {
  assert.deepEqual(recipeNeeds('Magically Locked Tome', SRC), [{ item: 'Page of a Tome', count: 10 }, { item: 'Tome Binder' }])
  assert.deepEqual(recipeNeeds('Greenmist Khukri Blade', SRC), [{ item: 'Chunk of Tynnonium' }, { item: 'Hammer of 1406' }])
  assert.equal(recipeNeeds('Two Ways', SRC), undefined)
  assert.equal(recipeNeeds('Unknown', SRC), undefined)
})

test("a combine step takes its result's one recipe when its line's ingredients are in it; a line naming another keeps its own", () => {
  const [tome, other, own, plain] = withRecipeNeeds([
    step({ text: 'Combine all pages in the binder to get Magically Locked Tome', needs: [{ item: 'A Page of A Tome' }], receives: ['Magically Locked Tome'] }),
    step({ kind: 'other', text: 'In the Dalnir Grand Forge combine the four to receive the blade', receives: ['Greenmist Khukri Blade'] }),
    step({ text: 'Combine it with a feather', needs: [{ item: 'Hammer of 1406' }, { item: 'Feather' }], receives: ['Greenmist Khukri Blade'] }),
    step({ kind: 'other', text: 'Hand the blade to the smith', receives: ['Greenmist Khukri Blade'] })
  ], SRC)
  assert.deepEqual(tome.needs, [{ item: 'Page of a Tome', count: 10 }, { item: 'Tome Binder' }], '"A Page of A Tome" is the Page of a Tome of the recipe')
  assert.deepEqual([other.kind, other.needs], ['craft', [{ item: 'Chunk of Tynnonium' }, { item: 'Hammer of 1406' }]], 'a plain line that says combine is a combine')
  assert.deepEqual(own.needs, [{ item: 'Hammer of 1406' }, { item: 'Feather' }])
  assert.deepEqual([plain.kind, plain.needs], ['other', undefined], 'no combine word: no combine')
})
