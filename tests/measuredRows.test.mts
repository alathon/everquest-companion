// The rows in view of a table whose rows differ in height (lib/rowOffsets.ts, lib/useMeasuredRows.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rowOffsets, rowRange } from '../src/renderer/src/lib/rowOffsets'
import { withMeasured } from '../src/renderer/src/lib/useMeasuredRows'

test('the rows any part of which is in the range, and the pads make up the rest', () => {
  const at = rowOffsets([33, 53, 115, 53])
  assert.deepEqual(rowRange(at, 0, 33), { start: 0, end: 1 })
  assert.deepEqual(rowRange(at, 40, 90), { start: 1, end: 3 })
  assert.deepEqual(rowRange(at, 250, 9000), { start: 3, end: 4 })
  assert.deepEqual(rowRange(rowOffsets([]), 0, 800), { start: 0, end: 0 })
  for (let y = 0; y < 254; y += 7) {
    const { start, end } = rowRange(at, y, y + 100)
    assert.ok(at[start] <= y && (at[end] >= Math.min(254, y + 100)), String(y))
  }
})

test('a measured height replaces the guess; the same heights keep the map, so nothing draws again', () => {
  const first = withMeasured(new Map(), [['a', 53.03], ['b', 73.05]])
  assert.deepEqual([...first], [['a', 53.03], ['b', 73.05]])
  assert.equal(withMeasured(first, [['a', 53.2], ['b', 73.05]]), first)
  assert.deepEqual([...withMeasured(first, [['b', 33]])], [['a', 53.03], ['b', 33]])
})
