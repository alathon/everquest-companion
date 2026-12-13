// The rows in view of a table whose rows differ in height (lib/rowOffsets.ts, lib/useMeasuredRows.ts), and
// the cells the Pet Den's storage table keeps so its columns hold their widths (pets/storageWidths.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rowOffsets, rowRange } from '../src/renderer/src/lib/rowOffsets'
import { withMeasured } from '../src/renderer/src/lib/useMeasuredRows'
import { asRows, widestRows, type CellText } from '../src/renderer/src/features/pets/storageWidths'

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

test('the widest cells: the longest line, the longest piece, and a name only against names with the same chips', () => {
  const rows = [['Rod of the Long Winding Road'], ['Supercalifragilistic Rod'], ['Axe'], ['Long Club', 'your class']]
  const texts = ([name, note]: string[]): CellText[] => [{ text: name, group: `name ${note ?? ''}` }, ...(note === undefined ? [] : [{ text: note, group: 'chip', size: 11, whole: true }])]
  const widest = widestRows(rows, texts, (t, size) => t.length * size)
  assert.deepEqual(new Set(widest), new Set([rows[0], rows[1], rows[3]]))
  assert.deepEqual(widestRows(rows, () => [{ text: '', group: 'ac' }], (t) => t.length), [], 'an empty column holds nothing')
  assert.deepEqual(asRows([[1, 2], [], [3]]), [[1, undefined, 3], [2, undefined, undefined]])
})
