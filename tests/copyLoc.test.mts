// Every location the app shows is a click that copies its /waypoint line (owner, 2026-12-03: "all
// locations in the app should be copiable /way commands"). The pure half of components/CopyLoc.tsx:
// a /loc reading's spot, its shown text, a guide's written loc read as a reading, and the notice.
// The line itself is waypoint.ts's (tests/waypointZ.test.mts); these pin that CopyLoc goes through it.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { locFromText, locText, spotOfLoc } from '../src/renderer/src/components/copyLocText'
import { copiedText, waypointFor } from '../src/renderer/src/features/maps/waypoint'

test('a /loc reading is shown in /loc order, "?" for a height nobody stated', () => {
  assert.equal(locText({ y: 2841, x: -3457 }), '(2841, -3457, ?)')
  assert.equal(locText({ y: -176, x: 207, z: 17 }), '(-176, 207, 17)')
  assert.equal(locText({ y: 11, x: -848 }), '(11, -848, ?)')
})

test('its copy is the /waypoint line in /loc order, the height only when stated', () => {
  assert.equal(waypointFor(spotOfLoc({ y: 2841, x: -3457 })).line, '/waypoint 2841, -3457')
  assert.equal(waypointFor(spotOfLoc({ y: -176, x: 207, z: 17 })).line, '/waypoint -176, 207, 17')
  assert.equal(waypointFor(spotOfLoc({ y: 0.4, x: -0.4 })).line, '/waypoint 0, 0')
})

test('who stands there rides on the spot, so the player\'s own /loc beside it can give a height', () => {
  assert.equal(spotOfLoc({ y: 1, x: 2 }, 'Sven Felligan').mob, 'Sven Felligan')
  assert.equal('mob' in spotOfLoc({ y: 1, x: 2 }), false)
  assert.equal('mob' in spotOfLoc({ y: 1, x: 2 }, ''), false)
  const near = waypointFor(spotOfLoc({ y: 2841, x: -3457 }, 'Sven Felligan'), [[2848, -3454, -37]])
  assert.equal(near.line, '/waypoint 2841, -3457, -37')
})

test("a guide's written loc reads as a reading: commas, spaces, a stray full stop, a height", () => {
  assert.deepEqual(locFromText('2841, -3457'), { y: 2841, x: -3457 })
  assert.deepEqual(locFromText('413,319'), { y: 413, x: 319 })
  assert.deepEqual(locFromText('234 , 4731'), { y: 234, x: 4731 })
  assert.deepEqual(locFromText('2888. -3400'), { y: 2888, x: -3400 })
  assert.deepEqual(locFromText('61,-175,-39'), { y: 61, x: -175, z: -39 })
  assert.deepEqual(locFromText('loc 11, -848'), { y: 11, x: -848 })
})

test('words, one number or four are not a location: the guide\'s text stays as written', () => {
  assert.equal(locFromText('near the bank'), null)
  assert.equal(locFromText('100'), null)
  assert.equal(locFromText('1, 2, 3, 4'), null)
  assert.equal(locFromText('100, 200 by the tree'), null)
  assert.equal(locFromText(''), null)
})

test('the notice states the exact line, who it is, and where the height came from', () => {
  assert.equal(copiedText(true, '/waypoint 2841, -3457', 'Sven Felligan', 'unknown'), 'Copied /waypoint 2841, -3457 (Sven Felligan) - paste it in game. Height unknown.')
  assert.equal(copiedText(true, '/waypoint 1, 2, 3', undefined, 'stated'), 'Copied /waypoint 1, 2, 3 - paste it in game.')
  assert.equal(copiedText(true, '/waypoint 1, 2, 3', 'x', 'log'), 'Copied /waypoint 1, 2, 3 (x) - paste it in game. Height from your own /loc beside it.')
  assert.equal(copiedText(false, '/waypoint 1, 2', 'x', 'unknown'), 'Could not reach the clipboard.')
})
