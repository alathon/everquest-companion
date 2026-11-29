// The leveling guide's "Where to obtain mats:" notes as player tips (src/shared/guideTips.ts; owner,
// 2026-11-28): read out of a ladder's side tables, matched to the ladder's lines by name only, the
// rest kept as written. Then the same on the committed guide file.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import guidesJson from '../src/main/data/tradeskillGuides.json' with { type: 'json' }
import type { GuideAside, GuideStep, TradeskillGuidesFile } from '../src/shared/guideData'
import { guideTipsOf, ladderNames, ladderTips, lineTips, spellingKeys, tipNames, tipsByItem } from '../src/shared/guideTips'

const aside = (col: string, ...cells: string[]): GuideAside => ({ col, cells })
const step = (item: string, materials: GuideStep['materials']): GuideStep => ({ from: 1, to: 10, item, materials })

/** The shapes the 2026-11-28 pull has: a table before the heading, two-cell and one-cell lines, a sub-recipe table after. */
const BAKING: GuideAside[] = [
  aside('I', 'Egg', '# of noodles'),
  aside('I', 'snake egg', '1'),
  aside('H', 'Where to obtain mats:'),
  aside('H', 'bear meat', 'east and west commonlands are great locations for bears'),
  aside('H', 'lion meat', 'north and south karana are great locations for lions'),
  aside('H', 'flour', 'any baking supplies merchant'),
  aside('H', 'kiola nut - obtained on sister island in OOT'),
  aside('H', 'for the first 4 items, new sebilis has all of the mats'),
  aside('H', 'bear meat', 'east and west commonlands are great locations for bears'),
  aside('H', 'tradeskill recipes:'),
  aside('H', 'cream'),
  aside('I', 'bottle of milk x2', 'any baking supplies merchant'),
  aside('I', 'dairy spoon')
]

test('the tips start at the "Where to obtain mats:" heading: two cells, "name - where", free text, each line once', () => {
  assert.deepEqual(guideTipsOf(BAKING), [
    { name: 'bear meat', where: 'east and west commonlands are great locations for bears', text: 'bear meat: east and west commonlands are great locations for bears' },
    { name: 'lion meat', where: 'north and south karana are great locations for lions', text: 'lion meat: north and south karana are great locations for lions' },
    { name: 'flour', where: 'any baking supplies merchant', text: 'flour: any baking supplies merchant' },
    { name: 'kiola nut', where: 'obtained on sister island in OOT', text: 'kiola nut - obtained on sister island in OOT' },
    { where: 'for the first 4 items, new sebilis has all of the mats', text: 'for the first 4 items, new sebilis has all of the mats' },
    // After the sub-table heading only a line that states a place is a tip; its count is not part of the name.
    { name: 'bottle of milk', where: 'any baking supplies merchant', text: 'bottle of milk x2: any baking supplies merchant' }
  ])
})

test('no heading, no tips: a side table of gems or a potion list is not a tip', () => {
  assert.deepEqual(guideTipsOf([aside('J', 'Rose quartz', 'Erolissi Marr'), aside('I', 'Useful items:')]), [])
  assert.deepEqual(guideTipsOf(undefined), [])
  assert.deepEqual(guideTipsOf([]), [])
})

test('a slash list stands for each of its names, and a guide spelling for the wiki name it resolves to', () => {
  assert.deepEqual(spellingKeys('bear/lion meat'), ['bear/lion meat', 'bear meat', 'lion meat'])
  assert.deepEqual(spellingKeys('Fresh fish', { 'fresh fish': 'Fresh Fish' }), ['fresh fish'])
  assert.deepEqual(spellingKeys('Gold jade', { 'gold jade': 'Gold Jade Ring' }), ['gold jade', 'gold jade ring'])
})

test('a tip names a line by key, by a name in a slash list, or as the "<x> of <name>" of a material; nothing looser', () => {
  assert.equal(tipNames('bear meat', 'bear/lion/mammoth/wolf meat'), true)
  assert.equal(tipNames('flour', 'cup of flour'), true)
  assert.equal(tipNames('Spices', 'spices'), true)
  assert.equal(tipNames('spices', 'algae spices'), false)
  assert.equal(tipNames('meat', 'bear meat'), false)
  assert.equal(tipNames('scalar mold', 'scaler mold'), false, "the guide's own two spellings stay two")
})

const LADDER: GuideStep[] = [
  step('Fish Rolls', [{ name: 'Bat wing' }]),
  step('Filleted bear/lion/mammoth/wolf', [{ name: 'bear/lion/mammoth/wolf meat' }]),
  step('Cream sauce', [{ name: 'Cream Fennel Sauce', materials: [{ name: 'cup of flour' }, { name: 'Bat wing' }] }])
]

test("the ladder's names: step items and materials at every depth, each once, in ladder order", () => {
  assert.deepEqual(ladderNames(LADDER), ['Fish Rolls', 'Bat wing', 'Filleted bear/lion/mammoth/wolf', 'bear/lion/mammoth/wolf meat', 'Cream sauce', 'Cream Fennel Sauce', 'cup of flour'])
})

test('a named tip sits on every line it names; free text and names on no line are loose', () => {
  const tips = ladderTips(LADDER, guideTipsOf(BAKING))
  assert.deepEqual(
    lineTips(tips, 'bear/lion/mammoth/wolf meat').map((t) => t.name),
    ['bear meat', 'lion meat']
  )
  assert.deepEqual(lineTips(tips, 'Cup of Flour').map((t) => t.where), ['any baking supplies merchant'])
  assert.deepEqual(lineTips(tips, 'Bat wing'), [])
  assert.deepEqual(
    tips.loose.map((t) => t.text),
    ['kiola nut - obtained on sister island in OOT', 'for the first 4 items, new sebilis has all of the mats', 'bottle of milk x2: any baking supplies merchant']
  )
  assert.deepEqual(ladderTips(LADDER, []).loose, [])
})

test("by item key, for a material's Where cell: the tip's own name and the whole name of each line it names, never a slash list's other names", () => {
  const tips = guideTipsOf(BAKING)
  const byItem = tipsByItem([{ steps: LADDER, tips }, { steps: [], tips: [{ name: 'flour', where: 'Any baking supplies merchant', text: 'x' }] }])
  assert.deepEqual(byItem.get('bear meat')?.map((t) => t.name), ['bear meat'])
  assert.deepEqual(byItem.get('lion meat')?.map((t) => t.name), ['lion meat'])
  assert.deepEqual(byItem.get('cup of flour')?.map((t) => t.where), ['any baking supplies merchant'], 'the same place said in two tradeskills is kept once')
  assert.equal(byItem.has('mammoth meat'), false)
  assert.equal(byItem.has(''), false, 'free text files under no item')
})

// ---- the committed guide file ----------------------------------------------------------------------

const committed = (guidesJson as unknown as TradeskillGuidesFile).leveling.tradeskills

test('the committed guide: every tradeskill with a "Where to obtain mats:" table yields tips, the rest none', () => {
  const counts = Object.fromEntries(
    Object.entries(committed)
      .map(([skill, ladder]) => [skill, guideTipsOf(ladder.asides).length] as const)
      .filter(([, n]) => n > 0)
  )
  assert.deepEqual(Object.keys(counts).sort(), ['Baking', 'Blacksmithing', 'Brewing', 'Fletching', 'Jewelcrafting', 'Pottery'])
  // Floors, so an honest edit that adds a line does not turn this red.
  assert.ok(counts.Baking >= 13, `Baking ${String(counts.Baking)}`)
  assert.ok(counts.Brewing >= 3, `Brewing ${String(counts.Brewing)}`)
})

test('the committed guide: bear meat sits on the Baking ladder line it names, and Pottery says where in free text', () => {
  const baking = committed.Baking!
  const tips = ladderTips([...baking.steps, ...baking.alternates], guideTipsOf(baking.asides))
  assert.ok(lineTips(tips, 'bear/lion/mammoth/wolf meat').some((t) => t.name === 'bear meat'))
  assert.ok(lineTips(tips, 'spices').length > 0)
  const pottery = committed.Pottery!
  const loose = ladderTips(pottery.steps, guideTipsOf(pottery.asides)).loose
  assert.ok(loose.some((t) => /hogcaller inn/i.test(t.text)))
})
