// Synthetic format fixture based on the EQL tooling's parser (not a game-log fixture):
// https://github.com/terry-wilkerson/EQL-Loot-Filter-Manager/blob/59a3e906084b841a247bb8ada62b1f483579d5c3/src-tauri/src/lib.rs#L483-L501
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LOOT_FILTER_MAX_BYTES, LOOT_FILTER_SELL, parseLootFilters } from '../src/shared/lootFilters'

const header = '#ITEM_ID^FILTER_ID^ICON_ID^ITEM_NAME'

test('EQL scalar 4 means Sell; 1 Store, 2 Loot and 3 Merge do not', () => {
  const result = parseLootFilters(`${header}\n1^1^0^Store\n2^2^0^Loot\n3^3^0^Merge\n4^4^0^Sell\n5^5^0^Unknown`)
  assert.deepEqual(result?.entries.filter((entry) => entry.filterId === LOOT_FILTER_SELL).map((entry) => entry.name), ['Sell'])
  assert.equal(result?.entries.length, 4)
  assert.equal(result?.skippedRows, 1)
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

test('bounds text size, row count and item-name length', () => {
  assert.equal(parseLootFilters('x'.repeat(LOOT_FILTER_MAX_BYTES + 1)), null)
  assert.equal(parseLootFilters(`${header}\n${'1^4^0^X\n'.repeat(50_001)}`), null)
  assert.equal(parseLootFilters(`${header}\n1^4^0^${'x'.repeat(513)}`)?.skippedRows, 1)
})
