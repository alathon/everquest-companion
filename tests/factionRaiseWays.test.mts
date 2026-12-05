// The ways to raise a faction and the switch over them (src/shared/factionRaiseWays.ts). Owner, 2026-12-04:
// "B with a BOTH or ALL option (if we end up with a 3rd way to raise factions in the future? perhaps
// purchasable things in the shop?)". All first and the default; each way a button with its count; All draws
// every way in order; a stored choice the tab no longer has reads as All.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_RAISE_VIEW, RAISE_WAYS, raiseSegments, sanitizeRaiseView, waysIn } from '../src/shared/factionRaiseWays'

test('the switch: All first, then each way with its count (none while a list loads)', () => {
  assert.deepEqual(raiseSegments({ quests: 8, kills: 89 }), [
    { view: 'all', label: 'All', count: null },
    { view: 'quests', label: 'Quests', count: 8 },
    { view: 'kills', label: 'Kills', count: 89 }
  ])
  assert.equal(raiseSegments({ quests: 0, kills: null })[2]?.count, null)
})

test('All draws every way, in the list\'s order; one way draws itself', () => {
  assert.deepEqual(waysIn('all'), RAISE_WAYS)
  assert.deepEqual(waysIn('kills'), ['kills'])
  assert.deepEqual(waysIn('quests'), ['quests'])
})

test('the default is All, and a stored choice the tab no longer has reads as All', () => {
  assert.equal(DEFAULT_RAISE_VIEW, 'all')
  assert.equal(sanitizeRaiseView('kills'), 'kills')
  assert.equal(sanitizeRaiseView('quests'), 'quests')
  assert.equal(sanitizeRaiseView('all'), 'all')
  for (const raw of ['shop', '', null, undefined, 3, { view: 'kills' }]) assert.equal(sanitizeRaiseView(raw), 'all', String(raw))
})

test('a new way is one more entry: the switch and All pick it up with no other change', () => {
  // The list is what both read: every way in RAISE_WAYS has a button after All and a section under All.
  const segs = raiseSegments(Object.fromEntries(RAISE_WAYS.map((w) => [w, 1])) as Record<(typeof RAISE_WAYS)[number], number>)
  assert.deepEqual(segs.slice(1).map((s) => s.view), [...RAISE_WAYS])
  assert.equal(segs.length, RAISE_WAYS.length + 1)
})
