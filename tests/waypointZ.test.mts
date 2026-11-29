// A copied /waypoint carries its height whenever one is known, and never an estimate (owner, 2026-11-28:
// "we should always include the Z component in any copy commands"; then "fix the Z copy to be included
// if it exists on all the other places"). A shown spot reads "(x, y, z)", "?" for a height nobody
// stated (src/renderer/src/features/maps/waypoint.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LOG_NEAR, coordText, logPointsFor, pickZ, resolveWaypoint, waypointFor, zNote } from '../src/renderer/src/features/maps/waypoint'

// Transan on the wiki: /loc (613, 51), map (-51, -613) (tests/mapTrack.test.mts).
const SPOT = { x: -51, y: -613 }

test('a Z from the wiki: the spot states it, so it is written and nothing is said about it', () => {
  const w = waypointFor({ ...SPOT, z: 12.4 }, [[613, 51, -40]])
  assert.equal(w.line, '/waypoint 613, 51, 12')
  assert.deepEqual(w.pick, { z: 12.4, from: 'stated' })
  assert.equal(zNote(w.pick.from), null)
})

test("a Z from the log: the player's own /loc beside that mob, the point nearest the spot", () => {
  const far = [613 + LOG_NEAR * 2, 51, 7]
  const w = waypointFor(SPOT, [far, [640, 60, -3.6], [700, 90, 50]])
  assert.equal(w.line, '/waypoint 613, 51, -4')
  assert.equal(w.pick.from, 'log')
  assert.equal(zNote('log'), 'Height from your own /loc beside it.')
  // A /loc beside the mob but nowhere near this spawn point is another spot: not used.
  assert.equal(pickZ(SPOT, [far]).from, 'unknown')
})

test('an unknown Z: the height is left off, never estimated, and the confirmation says so', () => {
  const w = waypointFor(SPOT)
  assert.equal(w.line, '/waypoint 613, 51')
  assert.deepEqual(w.pick, { z: null, from: 'unknown' })
  assert.equal(zNote('unknown'), 'Height unknown.')
  // Rounded to whole numbers, no -0.
  assert.equal(waypointFor({ x: 0.2, y: -0.3 }).line, '/waypoint 0, 0')
})

test('a spot is shown "(x, y, z)" in the command\'s order, "?" for a height nobody stated', () => {
  assert.equal(coordText(SPOT), '(613, 51, ?)')
  assert.equal(coordText({ ...SPOT, z: 3.7 }), '(613, 51, 4)')
  assert.equal(coordText(SPOT, -12), '(613, 51, -12)')
})

test("the log's /loc points are the named mob's in the zone on screen only", () => {
  const mobLocs = [
    { mob: 'Transan', zone: 'Oasis of Marr', points: [[613, 51, 2]] },
    { mob: 'Transan', zone: 'Lake Rathetear', points: [[1, 1, 1]] },
    { mob: 'a sand giant', zone: 'Oasis of Marr', points: [[5, 5, 5]] }
  ]
  assert.deepEqual(logPointsFor(mobLocs, 'transan', 'oasis'), [[613, 51, 2]])
  assert.deepEqual(logPointsFor(mobLocs, undefined, 'oasis'), [])
  assert.deepEqual(logPointsFor(undefined, 'Transan', 'oasis'), [])
})

test("a copy click reads the log's mob /locs only for a mob's spot with no stated height", async () => {
  let reads = 0
  const read = () => {
    reads += 1
    return Promise.resolve([{ mob: 'Transan', zone: 'Oasis of Marr', points: [[612, 50, 22]] }])
  }
  assert.equal((await resolveWaypoint({ ...SPOT, z: 3, mob: 'Transan' }, 'oasis', read)).line, '/waypoint 613, 51, 3')
  assert.equal((await resolveWaypoint(SPOT, 'oasis', read)).line, '/waypoint 613, 51')
  assert.equal(reads, 0, 'neither a stated spot nor an unnamed one asks for the gaps snapshot')
  const mob = await resolveWaypoint({ ...SPOT, mob: 'Transan' }, 'oasis', read)
  assert.equal(reads, 1)
  assert.equal(mob.line, '/waypoint 613, 51, 22')
  assert.equal(mob.pick.from, 'log')
  // Another zone on screen, or a failed read: no height, never a guess.
  assert.equal((await resolveWaypoint({ ...SPOT, mob: 'Transan' }, 'freporte', read)).pick.from, 'unknown')
  const failed = await resolveWaypoint({ ...SPOT, mob: 'Transan' }, 'oasis', () => Promise.reject(new Error('no engine')))
  assert.equal(failed.line, '/waypoint 613, 51')
})
