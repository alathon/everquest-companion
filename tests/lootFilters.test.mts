// The /advl loot filter file's parse (shared/lootFilters.ts). Rows in the shape of the owner's own
// LF_Drywrought_oggok.ini (2026-12-04): header, then ITEM_ID^FILTER_ID^ICON_ID^ITEM_NAME, CRLF.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LOOT_FILTER_SELL, lootFilterResultKey, parseLootFilters, sellNames } from '../src/shared/lootFilters'

const header = '#ITEM_ID^FILTER_ID^ICON_ID^ITEM_NAME'

test('only FILTER_ID 4 counts as Sell; 1 to 3 are read but not interpreted; others are unread', () => {
  assert.equal(LOOT_FILTER_SELL, 4)
  const result = parseLootFilters(
    `${header}\r\n148591^1^10254^Mote of Minor Potential\r\n10^2^0^Jade\r\n11^3^0^Lizardscale Mantle\r\n12^4^0^Froglok Meat\r\n13^5^0^Unknown\r\n`
  )
  assert.ok(result)
  assert.equal(result.entries.length, 4)
  assert.equal(result.skippedRows, 1)
  assert.deepEqual(sellNames(result.entries), ['Froglok Meat'])
})

test('accepts BOM, CRLF and an empty rules file, but rejects other formats', () => {
  assert.deepEqual(parseLootFilters(`\ufeff${header}\r\n12^4^33^Words with spaces\r\n`), {
    entries: [{ itemId: 12, filterId: 4, name: 'Words with spaces' }], skippedRows: 0
  })
  assert.deepEqual(parseLootFilters(header), { entries: [], skippedRows: 0 })
  for (const text of ['', 'ITEM_ID^FILTER_ID^ICON_ID^ITEM_NAME', '#other\n12^4^33^Item']) assert.equal(parseLootFilters(text), null)
})

test('malformed rows make the result incomplete and cannot be mistaken for safe rules', () => {
  const rows = ['0^4^0^Zero', '-1^4^0^Negative', '1^4^no^Bad icon', '1^4^0^', '1^4^0^Bad^Extra', '9007199254740993^4^0^Large', '2^4^0^Bad\u0000name']
  assert.deepEqual(parseLootFilters([header, ...rows, '3^4^0^Valid'].join('\n')), {
    entries: [{ itemId: 3, filterId: 4, name: 'Valid' }], skippedRows: rows.length
  })
})

test('conflicting duplicate rules retain any Sell action regardless of row order', () => {
  for (const rows of [['1^4^0^Item', '1^1^0^Item'], ['1^1^0^Item', '1^4^0^Item']]) {
    assert.deepEqual(parseLootFilters([header, ...rows].join('\n')), {
      entries: [{ itemId: 1, filterId: 4, name: 'Item' }], skippedRows: 1
    })
  }
  assert.equal(parseLootFilters(`${header}\n1^4^0^Item\n1^4^0^Item`)?.skippedRows, 0)
})

test('bounds row count and item-name length', () => {
  assert.equal(parseLootFilters(`${header}\n${'1^4^0^X\n'.repeat(50_001)}`), null)
  assert.equal(parseLootFilters(`${header}\n1^4^0^${'x'.repeat(513)}`)?.skippedRows, 1)
})

test('the result key changes with the file stamp and the character, not with an identical re-read', () => {
  const ready = { status: 'ready' as const, character: 'A@s', file: 'LF_A_s.ini', stamp: '1:10', sell: ['X'], skippedRows: 0 }
  assert.equal(lootFilterResultKey(ready), lootFilterResultKey({ ...ready, sell: ['X'] }))
  assert.notEqual(lootFilterResultKey(ready), lootFilterResultKey({ ...ready, stamp: '2:10' }))
  assert.notEqual(lootFilterResultKey(ready), lootFilterResultKey({ ...ready, character: 'B@s' }))
  assert.notEqual(lootFilterResultKey(ready), lootFilterResultKey({ status: 'unavailable', reason: 'missing', character: 'A@s' }))
})
