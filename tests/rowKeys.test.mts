// lib/rowKeys.ts: content keys for a sliding list (the Combat log ring, the Overview kill feed).
// What matters is that a row keeps its key when the window slides, and that repeats stay unique.
import test from 'node:test'
import assert from 'node:assert/strict'
import { occurrenceKeys } from '../src/renderer/src/lib/rowKeys'

const base = (s: string): string => s

test('every key in a list with repeats is unique', () => {
  const keys = occurrenceKeys(['hit', 'hit', 'miss', 'hit'], base)
  assert.deepEqual(keys, ['hit', 'hit#1', 'miss', 'hit#2'])
  assert.equal(new Set(keys).size, keys.length)
})

test('a row keeps its key when the window drops its oldest row and appends one', () => {
  // The ring at its cap: oldest first, the front drops as the back grows.
  const before = ['a', 'b', 'hit', 'hit', 'c']
  const after = ['b', 'hit', 'hit', 'c', 'hit']
  const k0 = occurrenceKeys(before, base)
  const k1 = occurrenceKeys(after, base)
  // Every row present in both windows has the same key in both.
  assert.deepEqual(k1.slice(0, 4), k0.slice(1))
  assert.equal(k1[4], 'hit#2')
})

test('newest first: the count runs from the oldest row, so a new kill renumbers nothing', () => {
  const before = ['gnoll', 'orc', 'gnoll'] // newest first
  const after = ['gnoll', 'gnoll', 'orc', 'gnoll']
  const k0 = occurrenceKeys(before, base, true)
  const k1 = occurrenceKeys(after, base, true)
  assert.deepEqual(k0, ['gnoll#1', 'orc', 'gnoll'])
  assert.deepEqual(k1.slice(1), k0)
  assert.equal(k1[0], 'gnoll#2')
})

test('an empty list has no keys', () => {
  assert.deepEqual(occurrenceKeys([], base), [])
})
