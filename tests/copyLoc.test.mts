// Every location the app shows is a click that copies its /waypoint line (owner, 2026-12-03: "all
// locations in the app should be copiable /way commands"). A tradeskill guide's written loc read as
// /loc numbers (components/locFromText.ts), the line CopyLoc copies for them (waypoint.ts `spotAtLoc`),
// and the one notice wording (`copiedText`). The line itself is pinned by tests/waypointZ.test.mts.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { locFromText } from '../src/renderer/src/components/locFromText'
import { copiedText, spotAtLoc, waypointFor } from '../src/renderer/src/features/maps/waypoint'

test("a guide's written loc reads as /loc numbers: commas, spaces, a stray full stop, a height", () => {
  assert.deepEqual(locFromText('2841, -3457'), { ns: 2841, ew: -3457 })
  assert.deepEqual(locFromText('413,319'), { ns: 413, ew: 319 })
  assert.deepEqual(locFromText('234 , 4731'), { ns: 234, ew: 4731 })
  assert.deepEqual(locFromText('2888. -3400'), { ns: 2888, ew: -3400 })
  assert.deepEqual(locFromText('61,-175,-39'), { ns: 61, ew: -175, z: -39 })
  assert.deepEqual(locFromText('loc 11, -848'), { ns: 11, ew: -848 })
})

test("words, one number or four are not a location: the guide's text stays as written", () => {
  assert.equal(locFromText('near the bank'), null)
  assert.equal(locFromText('100'), null)
  assert.equal(locFromText('1, 2, 3, 4'), null)
  assert.equal(locFromText('100, 200 by the tree'), null)
  assert.equal(locFromText(''), null)
})

test('its copy is the /waypoint line in /loc order, the height only when written', () => {
  const line = (t: string): string => {
    const loc = locFromText(t)
    assert.ok(loc)
    return waypointFor(spotAtLoc(loc)).line
  }
  assert.equal(line('2841, -3457'), '/waypoint 2841, -3457')
  assert.equal(line('-176, 207, 17'), '/waypoint -176, 207, 17')
  assert.equal(line('2888. -3400'), '/waypoint 2888, -3400')
})

test("the merchant rides on the spot, so the player's own /loc beside it can give a height", () => {
  const spot = spotAtLoc({ ns: 2841, ew: -3457 }, 'Sven Felligan')
  assert.equal(spot.mob, 'Sven Felligan')
  assert.equal(waypointFor(spot, [[2848, -3454, -37]]).line, '/waypoint 2841, -3457, -37')
})

test('the notice states the exact line, who it is, and where the height came from', () => {
  assert.equal(copiedText(true, '/waypoint 2841, -3457', 'Sven Felligan', 'unknown'), 'Copied /waypoint 2841, -3457 (Sven Felligan) - paste it in game. Height unknown.')
  assert.equal(copiedText(true, '/waypoint 1, 2, 3', undefined, 'stated'), 'Copied /waypoint 1, 2, 3 - paste it in game.')
  assert.equal(copiedText(true, '/waypoint 1, 2, 3', 'x', 'log'), 'Copied /waypoint 1, 2, 3 (x) - paste it in game. Height from your own /loc beside it.')
  assert.equal(copiedText(false, '/waypoint 1, 2', 'x', 'unknown'), 'Could not reach the clipboard.')
})
