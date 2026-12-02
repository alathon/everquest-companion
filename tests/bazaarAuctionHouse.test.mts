// The Bazaar tab's Auction House line follows the date (Kunark plan item 20): nothing before Rulers of
// Kunark (2026-12-08 local midnight), the note from launch on. Both sides of the date.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { AUCTION_HOUSE_NOTE, auctionHouseNote, auctionHouseNoteAt } from '../src/shared/bazaarAuctionHouse'
import { setEraClock, TEST_DAY } from '../src/shared/eraScope'

test('no Auction House line before Rulers of Kunark, the note from launch', () => {
  assert.equal(auctionHouseNoteAt(new Date(2026, 11, 7, 23, 59, 59)), null)
  assert.equal(auctionHouseNoteAt(new Date(2026, 11, 8, 0, 0, 0)), AUCTION_HOUSE_NOTE)
  assert.equal(auctionHouseNoteAt(new Date(2027, 2, 1)), AUCTION_HOUSE_NOTE)
  assert.match(AUCTION_HOUSE_NOTE, /Auction House replaces the Bazaar/)
  assert.match(AUCTION_HOUSE_NOTE, /not read yet/)
})

test('the tab reads the app clock: TEST_DAY has no line, a clock set past launch has it', () => {
  assert.ok(TEST_DAY.getTime() < new Date(2026, 11, 8).getTime())
  assert.equal(auctionHouseNote(), null)
  try {
    setEraClock(() => new Date(2026, 11, 8, 0, 0, 1))
    assert.equal(auctionHouseNote(), AUCTION_HOUSE_NOTE)
  } finally {
    setEraClock(null)
  }
})
