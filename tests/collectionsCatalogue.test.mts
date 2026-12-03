// ============================================================================
// THE COLLECTIONS TAB'S DATA LAYER — the client's Collection*.txt tables, the one display-case
// layout, and where the character in play holds each item (plans/2026-12-02-collections.md).
// ============================================================================
//
// The fixture is SYNTHETIC (invented names, the real files' shapes: caret tables with a `#` header
// row, as the 2026-11-30 client writes them). The slot masks are real EQ masks.
//
// THE OWNER'S CHECK (2026-12-02: "make sure it validates that those slots actually contain items
// for the collections"): every slot the layout draws holds at least one collection item, and every
// collection item lands in a drawn slot. Charm and Ammo, which no item uses, are never drawn.
//
// Run: `node --import tsx --test tests/collectionsCatalogue.test.mts`.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  collectionLayout,
  drawnSlot,
  itemsOfPage,
  layoutProblems,
  parseCollectionCatalogue,
  placePage,
  slotsOfMask,
  type CollectionCatalogue,
  type CollectionFiles
} from '../src/shared/collections/catalogue.ts'
import { hasSpare, heldByItem, heldLine, heldPlace } from '../src/shared/collections/held.ts'
import type { OwnershipRow } from '../src/shared/planner/ownership.ts'

const HEAD = 4
const CHEST = 131072
const ARMS = 128
const WRIST = 512
const EAR = 2 | 16
const FINGER = (1 << 15) | (1 << 16)
const PRIMARY = 1 << 13
const PRIM_SEC = (1 << 13) | (1 << 14)
const BACK_WRIST = (1 << 8) | (1 << 9)

const FILES: CollectionFiles = {
  books: '#ID^TITLE^ACHIEVEMENT_ID^FEATURE_ID^\n1^Book One^^9001^\n2^Book Two^^9002^\n',
  chapters: '#ID^BOOK_ID^TITLE^ART_INDEX^ACHIEVEMENT_ID^\n1^1^Armor Chapter^1^20001001^\n2^2^Weapon Chapter^0^^\n',
  pages: '#ID^CHAPTER_ID^TITLE^ART_INDEX^ACHIEVEMENT_ID^\n1^1^Tin Armor^0^^\n2^1^Jewels^0^^\n3^2^Swords^5^^\n',
  items: [
    '#SLOT_ID^ITEM_ID^SOURCE_GEOMETRY_ID^ITEM_NAME^SLOT_MASK^',
    `0^1001^76^Tin Cap^${HEAD}^`,
    `1^1002^72^Tin Vest^${CHEST}^`,
    `2^1003^76^Tin Sleeves^${ARMS}^`,
    `3^1004^76^Tin Bracer^${WRIST}^`,
    `4^1005^76^Tin Cloak^${BACK_WRIST}^`,
    `5^2001^0^Left Earring^${EAR}^`,
    `6^2002^0^Right Earring^${EAR}^`,
    `7^2003^0^Third Earring^${EAR}^`,
    `8^2004^0^Gold Ring^${FINGER}^`,
    `9^3001^0^Long Sword^${PRIMARY}^`,
    `10^3002^0^Twin Blade^${PRIM_SEC}^`,
    `11^9999^0^Orphan Item^${HEAD}^`
  ].join('\n'),
  itemPages: [
    '#ID^COLLECTION_ITEM_SLOT_ID^COLLECTION_PAGE_ID^LAYOUT_INDEX^ACHIEVEMENT_ID^',
    '20^1^1^1^^',
    '21^0^1^0^^',
    '22^2^1^2^^',
    '23^3^1^3^^',
    '24^4^1^4^^',
    '25^5^2^0^^',
    '26^6^2^1^^',
    '27^7^2^2^^',
    '28^8^2^3^^',
    '29^9^3^0^^',
    '30^10^3^1^^',
    '31^11^99^0^^'
  ].join('\n')
}

const cat: CollectionCatalogue = parseCollectionCatalogue(FILES)

test('the five tables join: books, chapters with their achievement, pages, items in layout order', () => {
  assert.deepEqual(cat.books.map((b) => b.title), ['Book One', 'Book Two'])
  assert.equal(cat.chapters[0].achievementId, 20001001)
  assert.equal(cat.chapters[1].achievementId, null)
  assert.equal(cat.pages.length, 3)
  assert.equal(cat.items.length, 11, 'the slot on a page that does not exist is left out')
  assert.deepEqual(itemsOfPage(cat, 1).map((i) => i.name), ['Tin Cap', 'Tin Vest', 'Tin Sleeves', 'Tin Bracer', 'Tin Cloak'])
  assert.equal(cat.items[0].itemId, 1001)
})

test('a slot mask reads as the EQ slots, bit by bit; an item hangs in its first slot', () => {
  assert.deepEqual(slotsOfMask(HEAD), ['Head'])
  assert.deepEqual(slotsOfMask(CHEST), ['Chest'])
  assert.deepEqual(slotsOfMask(EAR), ['Ear'])
  assert.deepEqual(slotsOfMask(PRIM_SEC), ['Primary', 'Secondary'])
  assert.equal(drawnSlot(BACK_WRIST), 'Back')
  assert.equal(drawnSlot(1), 'Charm')
  assert.equal(drawnSlot(0), null)
})

test('a page places each item on its slot; a third earring goes to the rack', () => {
  const jewels = placePage(itemsOfPage(cat, 2))
  assert.deepEqual(jewels.body.map((b) => b.spot.key), ['Ear', 'Ear2', 'Finger'])
  assert.deepEqual(jewels.rack.map((r) => r.item.name), ['Third Earring'])
  const swords = placePage(itemsOfPage(cat, 3))
  assert.equal(swords.body.length, 0)
  assert.deepEqual(swords.rack.map((r) => r.slot), ['Primary', 'Primary'])
})

test('the layout draws only what the data fills, and never Charm or Ammo', () => {
  const layout = collectionLayout(cat)
  assert.deepEqual(layout.body.map((s) => s.key), ['Ear', 'Head', 'Ear2', 'Back', 'Arms', 'Chest', 'Wrist', 'Finger'])
  assert.deepEqual(layout.rack, ['Primary', 'Ear'])
  assert.ok(!layout.rack.includes('Charm') && !layout.rack.includes('Ammo'))
})

test("the owner's check: every drawn slot has an item, every item lands in a drawn slot", () => {
  const layout = collectionLayout(cat)
  assert.deepEqual(layoutProblems(cat, layout), [])
  // and the check bites both ways
  const extra = { body: [...layout.body, { key: 'Feet', slot: 'Feet' as const, row: 7, col: 3 }], rack: [...layout.rack, 'Charm' as const] }
  assert.deepEqual(layoutProblems(cat, extra), ['spot Feet is drawn but no item uses it', 'rack slot Charm is drawn but no item uses it'])
  const missing = { body: layout.body.filter((s) => s.key !== 'Chest'), rack: layout.rack }
  assert.deepEqual(layoutProblems(cat, missing), ['Tin Vest: spot Chest is not drawn'])
})

function row(over: Partial<OwnershipRow>): OwnershipRow {
  return {
    key: 'x', name: 'x', rawName: 'x', place: 'inventory', location: 'General 1', count: 1, section: 'Location',
    exaltation: false, containment: 'top', itemId: 0, line: 1, ...over
  }
}

test('held places join by item id, name only when the dump has no id; sockets are not copies', () => {
  const held = heldByItem(cat, [
    row({ itemId: 1002, place: 'bank', tier: 4, location: 'Bank2-Slot16', containment: 'bag' }),
    row({ itemId: 1002, place: 'equipped', tier: 10, location: 'Chest' }),
    row({ itemId: 0, key: 'gold ring', name: 'Gold Ring', place: 'unknown', location: 'Hoard 3', basePlace: { kind: 'unknown', raw: 'Hoard 3' } }),
    row({ itemId: 3001, place: 'equipped', location: 'Primary-Slot2', containment: 'socket' }),
    row({ itemId: 5555, key: 'tin cap', name: 'Tin Cap' })
  ])
  assert.equal(heldLine(held.get(1002)), 'Wearing +10, In bank +4')
  assert.equal(heldPlace(held.get(1002)), 'worn')
  assert.ok(hasSpare(held.get(1002)))
  assert.equal(heldPlace(held.get(2004)), 'hoard')
  assert.equal(held.get(3001), undefined, 'a socketed row is not a held copy')
  assert.equal(held.get(1001), undefined, 'a row with another id is not matched by name')
  assert.equal(heldLine(undefined), 'Missing')
})

test('search finds rewards by achievement name, pages and items, each saying where it lives', async () => {
  const { searchCollections } = await import('../src/shared/collections/search.ts')
  assert.deepEqual(searchCollections(cat, 'a'), [], 'one letter searches nothing')
  const reward = searchCollections(cat, 'collections: weapon')
  assert.deepEqual(reward.map((h) => [h.kind, h.label, h.chapterId]), [['reward', 'Collections: Weapon Chapter', 2]])
  const items = searchCollections(cat, 'earring')
  assert.deepEqual(items.map((h) => [h.kind, h.label, h.where]), [
    ['item', 'Left Earring', 'Jewels, Armor Chapter'],
    ['item', 'Right Earring', 'Jewels, Armor Chapter'],
    ['item', 'Third Earring', 'Jewels, Armor Chapter']
  ])
  assert.deepEqual(searchCollections(cat, 'swords').map((h) => [h.kind, h.pageId]), [['page', 3]])
  assert.deepEqual(searchCollections(cat, 'cloak', (id) => (id === 2 ? 'a cloak' : '')).map((h) => h.kind), ['reward', 'item'])
})

test('the view counts held per chapter, marks done from the dump, and filters pages', async () => {
  const { chapterPages, collectionsSummary, exampleItemFor } = await import('../src/shared/collections/view.ts')
  const held = heldByItem(cat, [row({ itemId: 1002, place: 'equipped', tier: 10 }), row({ itemId: 1002, place: 'bank', tier: 4 }), row({ itemId: 2001 })])
  const sum = collectionsSummary(cat, held, new Map([[1, false]]))
  assert.deepEqual(sum.chapters.map((c) => [c.chapter.title, c.held, c.total, c.done]), [['Armor Chapter', 2, 9, false], ['Weapon Chapter', 0, 2, undefined]])
  assert.deepEqual([sum.held, sum.total, sum.done], [2, 11, 0])
  assert.deepEqual(sum.books.map((b) => b.chapters.length), [1, 1])
  const tin = chapterPages(cat, 1, held, 'have')[0]
  assert.deepEqual(tin.shown.map((v) => [v.item.name, v.topTier]), [['Tin Vest', 10]])
  assert.equal(tin.body.find((b) => b.view.item.name === 'Tin Vest')?.view.shows, true)
  assert.equal(tin.body.find((b) => b.view.item.name === 'Tin Cap')?.view.shows, false, 'a case dims what the filter leaves out')
  assert.deepEqual(chapterPages(cat, 1, held, 'spare')[0].shown.map((v) => v.item.name), ['Tin Vest'])
  assert.equal(exampleItemFor(cat, 'Head'), 'Tin Cap')
  assert.equal(exampleItemFor(cat, 'Charm'), null)
})
