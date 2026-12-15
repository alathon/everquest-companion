// THE SHARED COLUMN FIT (lib/columnFit.ts; owner, 2026-12-12: "just allow things to increase to maximums
// if they need to (set some max)"). A column is as wide as its header and its widest cell, up to its kind's
// max, never under its header's longest word; a user's width wins inside the same bounds. The measure is a
// stub (7px a character), so every number below is visible arithmetic.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  FIT_MAX_PX,
  FIT_MIN_PX,
  HEADER_MAX_PX,
  MUI_TABLE_METRICS,
  SAMPLE,
  SORT_ARROW_PX,
  clampColumnPx,
  fitColumnPx,
  fitColumns,
  fitGridTemplate,
  headerFloorPx,
  type FitColumn
} from '../src/renderer/src/lib/columnFit'

const measure = (text: string): number => text.length * 7
const PAD = MUI_TABLE_METRICS.pad

interface Row {
  name: string
  n: number
}
const rows = (names: readonly string[]): Row[] => names.map((name, i) => ({ name, n: i }))
const NAME: FitColumn<Row> = { id: 'name', label: 'Name', kind: 'name', cell: (r) => r.name }

test('a column is its widest cell plus padding and what sits beside the text', () => {
  assert.equal(fitColumnPx(NAME, rows(['Short', 'A longer name']), measure), 13 * 7 + PAD)
  assert.equal(fitColumnPx({ ...NAME, extra: 22 }, rows(['Short']), measure), Math.max(5 * 7 + PAD + 22, headerFloorPx(NAME, measure)))
  // pieces side by side: a name then a chip at 11px with its own padding
  const chips: FitColumn<Row> = { ...NAME, cell: (r) => [{ text: r.name }, { text: 'LORE', size: 11, pad: 20 }] }
  assert.equal(fitColumnPx(chips, rows(['Sword']), measure), 5 * 7 + 4 * 7 + 20 + PAD)
})

test('it grows only to its kind`s max, and the max is per kind', () => {
  assert.equal(fitColumnPx(NAME, rows(['x'.repeat(200)]), measure), FIT_MAX_PX.name)
  assert.equal(fitColumnPx({ ...NAME, kind: 'place' }, rows(['x'.repeat(200)]), measure), FIT_MAX_PX.place)
  assert.equal(fitColumnPx({ ...NAME, max: 100 }, rows(['x'.repeat(200)]), measure), 100)
  assert.ok(FIT_MAX_PX.number < FIT_MAX_PX.place && FIT_MAX_PX.place < FIT_MAX_PX.name)
})

test('a header is never cut: whole when it fits HEADER_MAX_PX, else down to its longest word', () => {
  const count: FitColumn<Row> = { id: 'n', label: 'Times looted', kind: 'number', sortable: true, cell: (r) => String(r.n) }
  // "Times looted" + arrow + padding is wider than the one-digit cells: the header sets the width, on one line
  assert.equal(fitColumnPx(count, rows(['a']), measure), Math.ceil(12 * 7 + SORT_ARROW_PX + MUI_TABLE_METRICS.headPad))
  // even past the kind's max
  const long: FitColumn<Row> = { ...count, label: 'In inventory (est.)', max: 60 }
  assert.ok(fitColumnPx(long, rows(['a']), measure) > 60)
  // a header longer than HEADER_MAX_PX wraps at its spaces: the floor is its longest word
  const huge: FitColumn<Row> = { ...count, label: 'word '.repeat(20).trim(), max: 60 }
  assert.ok(19 * 7 * 5 > HEADER_MAX_PX)
  assert.equal(headerFloorPx(huge, measure), 4 * 7 + SORT_ARROW_PX + MUI_TABLE_METRICS.headPad)
})

test('a user width wins, inside the min and the max; the total is the sum', () => {
  const cols: FitColumn<Row>[] = [NAME, { id: 'n', label: 'N', kind: 'number', cell: (r) => String(r.n) }]
  const fit = fitColumns(cols, rows(['Sword']), measure, { user: { name: 5000, n: 1 } })
  assert.equal(fit.widths.name, FIT_MAX_PX.name)
  assert.equal(fit.widths.n, FIT_MIN_PX)
  assert.equal(fit.total, FIT_MAX_PX.name + FIT_MIN_PX)
  assert.equal(clampColumnPx(NAME, 150.4), 150)
})

test('a big table measures only its longest texts, and still finds the widest', () => {
  const many = rows([...Array.from({ length: 5000 }, (_, i) => `n${String(i % 10)}`), 'the very longest name here'])
  let calls = 0
  const counting = (text: string): number => {
    calls++
    return measure(text)
  }
  assert.equal(fitColumnPx(NAME, many, counting), 26 * 7 + PAD)
  assert.ok(calls <= SAMPLE + 1, `${String(calls)} texts measured`)
})

test('a grid list gets a template: fitted px, and the flex column minmax(fit, 1fr)', () => {
  const fit = { widths: { a: 100, b: 40 }, total: 140 }
  assert.equal(fitGridTemplate(['a', 'b'], fit, 'a'), 'minmax(100px, 1fr) 40px')
  assert.equal(fitGridTemplate(['a', 'b'], fit), '100px 40px')
})

test('a list in sections is measured as one table, every section counted', () => {
  const sections = { sections: [rows(['Short']), rows(['The longest of them all'])] }
  assert.equal(fitColumnPx(NAME, sections, measure), 23 * 7 + PAD)
  assert.equal(fitColumns([NAME], sections, measure).total, 23 * 7 + PAD)
})

test('cover: a big table fits a share of its non-empty cells, so a rare long tail does not widen every row', () => {
  const tail = rows([...Array.from({ length: 99 }, () => 'n65'), 'x'.repeat(30)])
  const m = { ...MUI_TABLE_METRICS, cover: 0.95 }
  assert.equal(fitColumnPx({ ...NAME, max: 1000 }, tail, measure), 30 * 7 + PAD, 'without cover the widest cell wins')
  assert.equal(fitColumnPx({ ...NAME, label: '', max: 1000 }, tail, measure, m), 3 * 7 + PAD, 'with it, the 1% tail ellipsizes')
  const empty = rows(['', '', ''])
  assert.equal(fitColumnPx({ ...NAME, label: 'Own' }, empty, measure, m), headerFloorPx({ ...NAME, label: 'Own' }, measure), 'an all-empty column is its header')
})

test("a column's own cover wins over the table's: a side column fits its typical text, the rest keep the table's", () => {
  // 70 short, 30 long: the table's 0.95 holds the long ones, a column's own 0.7 the short ones.
  const mixed = rows([...Array.from({ length: 70 }, () => 'abc'), ...Array.from({ length: 30 }, () => 'x'.repeat(20))])
  const m = { ...MUI_TABLE_METRICS, cover: 0.95 }
  assert.equal(fitColumnPx({ ...NAME, label: '', max: 1000 }, mixed, measure, m), 20 * 7 + PAD, "the table's cover")
  assert.equal(fitColumnPx({ ...NAME, label: '', max: 1000, cover: 0.7 }, mixed, measure, m), 3 * 7 + PAD, 'its own')
  assert.equal(fitColumnPx({ ...NAME, label: '', max: 1000, cover: 0.7 }, mixed, measure), 3 * 7 + PAD, 'its own, with no table cover at all')
})
