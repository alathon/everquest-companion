// Where each card of a packed grid goes (lib/masonry.ts; Best in slot's cards, lib/MasonryGrid.tsx).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { masonryColumns, placeMasonry } from '../src/renderer/src/lib/masonry'

const OPTS = { cols: 4, unit: 2, gap: 8, slack: 24 }

test('the column count is CSS auto-fill minmax(220px, 1fr)', () => {
  assert.equal(masonryColumns(219, 220, 8), 1)
  assert.equal(masonryColumns(220, 220, 8), 1)
  assert.equal(masonryColumns(447, 220, 8), 1)
  assert.equal(masonryColumns(448, 220, 8), 2)
  assert.equal(masonryColumns(1140, 220, 8), 5)
  assert.equal(masonryColumns(0, 220, 8), 1)
})

test('cards of about one height read left to right, top to bottom', () => {
  const h = [90, 110, 92, 90, 100, 90, 95, 90]
  const cols = placeMasonry(h, h, OPTS).map((p) => p.col)
  assert.deepEqual(cols, [1, 2, 3, 4, 1, 2, 3, 4])
})

test('a column shorter by more than the slack takes the next card', () => {
  const h = [200, 90, 90, 90, 90]
  assert.deepEqual(
    placeMasonry(h, h, OPTS).map((p) => p.col),
    [1, 2, 3, 4, 2]
  )
})

test('rows: each card starts where its column ends and spans its height and gap', () => {
  const h = [90, 90, 90, 90, 101]
  const p = placeMasonry(h, h, OPTS)
  assert.deepEqual(p[0], { col: 1, row: 1, span: 49 })
  assert.deepEqual(p[4], { col: 1, row: 50, span: 55 })
})

test('opening a card moves no other card to another column, and only its own column down', () => {
  const closed = [90, 100, 95, 90, 92, 90, 110, 90, 90, 95, 90, 90]
  const shut = placeMasonry(closed, closed, OPTS)
  const drawn = closed.map((h, i) => (i === 1 ? h + 260 : h))
  const open = placeMasonry(closed, drawn, OPTS)
  assert.deepEqual(
    open.map((p) => p.col),
    shut.map((p) => p.col)
  )
  open.forEach((p, i) => {
    if (p.col !== shut[1].col || i <= 1) assert.equal(p.row, shut[i].row, `card ${String(i)} kept its row`)
    else assert.ok(p.row > shut[i].row, `card ${String(i)}, under the open one, moved down`)
  })
})

test('one column stacks every card in order', () => {
  const h = [50, 60, 70]
  assert.deepEqual(placeMasonry(h, h, { ...OPTS, cols: 1 }), [
    { col: 1, row: 1, span: 29 },
    { col: 1, row: 30, span: 34 },
    { col: 1, row: 64, span: 39 }
  ])
})
