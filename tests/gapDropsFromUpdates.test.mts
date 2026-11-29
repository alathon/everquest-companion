// An item page that names no mob under dropsfrom, while the player looted it from one (owner,
// 2026-11-28: "let's make sure any missing data points we notify the user to get/gather"): a Drops row,
// "Add dropped-by to page", whose Copy is the field from the player's own loot lines
// (src/shared/gapDropsFromUpdates.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { dropsFromRows } from '../src/shared/gapDropsFromUpdates'
import { gapActions, onMobPage } from '../src/shared/gaps'
import { gapJob } from '../src/shared/gapJob'
import { wikiPageText } from '../src/shared/wikiPage'
import type { LootEvent } from '../src/shared/types'

const loot = (item: string, source: string | undefined, zone: string | undefined, ts: number): LootEvent => ({ ts, item, ...(source === undefined ? {} : { source }), ...(zone === undefined ? {} : { zone }) })

const itemMobs = new Map<string, readonly string[] | null>([
  ['froglok scale belt', []],
  ['listed belt', ['a froglok']],
  ['global gem', []],
  ['mote of major potential', []],
  ['rusty dagger', []]
])
const groups = { 'Rusty Weapons': ['Rusty Dagger'] }

test('A LOOTED ITEM WHOSE PAGE NAMES NO MOB IS A DROPS ROW; A NAMED, MISSING, GLOBAL OR ANY-MOB ITEM IS NOT', () => {
  const lines = [
    loot('Froglok Scale Belt', 'a froglok krup knight', 'Upper Guk', 1_000),
    loot('Froglok Scale Belt +2', 'a froglok krup knight', 'Upper Guk 3 (Refined)', 2_000),
    loot('Froglok Scale Belt', 'a froglok shin lord', 'Upper Guk', 3_000),
    // No zone, or a chest: not a line to stand on.
    loot('Froglok Scale Belt', 'a froglok noble', undefined, 4_000),
    loot('Froglok Scale Belt', 'Reward Chest', 'Upper Guk', 5_000),
    loot('Listed Belt', 'a froglok', 'Upper Guk', 6_000),
    loot('Unpaged Thing', 'a froglok', 'Upper Guk', 7_000),
    loot('Mote of Major Potential', 'a froglok', 'Upper Guk', 8_000),
    // A drop group's member: the mob pages list the group.
    loot('Rusty Dagger', 'a froglok', 'Upper Guk', 8_500),
    ...Array.from({ length: 10 }, (_, i) => loot('Global Gem', `mob ${String(i)}`, 'Upper Guk', 9_000 + i))
  ]
  const rows = dropsFromRows(lines, itemMobs, groups)
  assert.deepEqual(
    rows.map((r) => [r.domain, r.name, r.count, r.details.sources?.entries.map((e) => e.name)]),
    [['drop', 'Froglok Scale Belt', 3, ['a froglok krup knight', 'a froglok shin lord']]]
  )
  assert.deepEqual(dropsFromRows(lines, undefined), [], 'main has not answered: nothing is claimed')
  const [row] = rows
  assert.equal(onMobPage(row), false, 'an item page row, not a mob page line')
  assert.equal(gapJob(row), 'update')
  const [chip] = gapActions(row, 'unchecked')
  assert.equal(chip.label, 'Add dropped-by to page')
  assert.ok(chip.href?.includes('Froglok_Scale_Belt') && chip.href.includes('action=edit'), chip.href)
})

test("THE COPY IS THE DROPSFROM FIELD IN THE WIKI'S LAYOUT, FROM THE PLAYER'S OWN LOOT LINES WITH A ZONE AND A MOB", () => {
  const lines = [
    loot('Froglok Scale Belt', 'a froglok krup knight', 'Upper Guk', 1_000),
    loot('Froglok Scale Belt', 'a froglok shin lord', 'Lower Guk', 3_000),
    loot('Froglok Scale Belt', 'a froglok noble', undefined, 4_000)
  ]
  const [row] = dropsFromRows(lines, itemMobs)
  const text = wikiPageText(row, lines, {}, { mobPage: (n) => (n === 'a froglok shin lord' ? 'The Froglok Shin Lord' : undefined) })
  assert.equal(text, '|dropsfrom = \n\n[[Lower Guk]]\n\n* [[The Froglok Shin Lord]]\n\n[[Upper Guk]]\n\n* [[a froglok krup knight]]\n')
})
