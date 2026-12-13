// shared/droppedBy.ts: the Loot drill-down's Dropped by. A Reward Chest payout is no mob's drop
// (owner, 2026-10-21), so it is neither a mob nor `unknown`; a line naming no source stays `unknown`.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { chestOnlyNote, lootedPlaceText, lootedPlaces, rewardChestNote, stackedItemsNote, tallyDroppedBy } from '../src/shared/droppedBy'

const chest = { source: 'Reward Chest' }

test('an item only ever paid by the chest lists no mob', () => {
  const t = tallyDroppedBy([chest, chest, { source: 'reward chest' }])
  assert.deepEqual(t, { sources: [], chest: 3 })
  assert.equal(rewardChestNote(t.chest), '3 from a Reward Chest (no mob)')
  // ...and its Dropped by column says so, instead of "You have not looted this yet."
  assert.equal(chestOnlyNote(t.chest), 'Only from a Reward Chest so far (3 payouts).')
  assert.equal(chestOnlyNote(1), 'Only from a Reward Chest so far (1 payout).')
})

test('mob drops tally most-seen first beside chest payouts, a sourceless line under unknown', () => {
  const t = tallyDroppedBy([chest, { source: 'a skeleton' }, {}, { source: 'a skeleton' }, chest])
  assert.deepEqual(t, {
    sources: [
      { name: 'a skeleton', count: 2 },
      { name: 'unknown', count: 1 }
    ],
    chest: 2
  })
})

test('no chest payout, no note', () => {
  assert.equal(tallyDroppedBy([{ source: 'a skeleton' }]).chest, 0)
  assert.equal(rewardChestNote(0), undefined)
  assert.equal(chestOnlyNote(0), undefined, 'never looted: the column keeps its own line')
})

test('Times looted: stacks that make more items than loot lines say the items too, as the Loot table counts them', () => {
  // Three lines: a single, a stack of 2, a stack of 4. The card says 3 times looted; the table's 7.
  assert.equal(stackedItemsNote([{}, { count: 2 }, { count: 4 }]), '7 items, stacks counted')
  assert.equal(stackedItemsNote([{}, { count: 1 }]), undefined, 'no stacks: one number is enough')
  assert.equal(stackedItemsNote([]), undefined)
})

test('where you looted an item: one place whatever the zone tier, most often first, a destroy left out (owner 2026-12-12)', () => {
  const item = "Juggernaut's Trinket"
  const places = lootedPlaces([
    { ts: 1, item, source: 'Chest', zone: "Karnor's Castle - Group" },
    { ts: 2, item, source: 'a drolvarg', zone: "Karnor's Castle" },
    { ts: 3, item, source: 'Chest', zone: "Karnor's Castle - Group 1 (Awakened)" },
    { ts: 4, item, disposition: 'destroyed', zone: 'Cabilis' },
    { ts: 5, item }
  ])
  assert.deepEqual(places, [
    { source: 'Chest', zone: "Karnor's Castle", count: 2, lastTs: 3 },
    { source: 'a drolvarg', zone: "Karnor's Castle", count: 1, lastTs: 2 }
  ])
  const day = (ts: number): string => `day ${String(ts)}`
  assert.deepEqual(places.map((p) => lootedPlaceText(p, day)), ["Karnor's Castle \u00b7 Chest (2 times, last day 3)", "Karnor's Castle \u00b7 a drolvarg (day 2)"])
  assert.equal(lootedPlaceText({ source: undefined, zone: 'Cabilis', count: 1, lastTs: 9 }, day), 'Cabilis (day 9)')
})
