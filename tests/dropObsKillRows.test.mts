// The player's own kills for the wiki's kill events (src/main/dropObs/killRows.ts; requirements/
// drop-db-submit.md, 2026-11-29 row): progression's credited-kill columns, checked against the kills
// module's mob list (players slain and the player's pets are not on it). Pure; no network.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { killedMobKeys, killRows } from '../src/main/dropObs/killRows'

const PROGRESSION = {
  killTs: [1000, 2000, 3000, 4000, 5000, 6000],
  killZone: [0, 0, -1, 1, 1, 1],
  killCredit: [0, 1, 0, 0, 0, 0],
  killName: [0, 1, 0, 2, -1, 3],
  killNames: ['a rat', 'A Gnoll Pup', 'Gobekn', 'a bat'],
  zoneName: ['Befallen 4 (Refined)', 'Qeynos Hills']
}
const KILLS = { v: 5, mobs: { 'a rat': {}, 'a gnoll pup': {}, 'a bat': {} } }

test('ONE ROW PER CREDITED KILL with its name and zone line; the pet credit kept, the zone as printed', () => {
  assert.deepEqual(killRows(PROGRESSION, killedMobKeys(KILLS)), [
    { ts: 1000, npc: 'a rat', zone: 'Befallen 4 (Refined)' },
    { ts: 2000, npc: 'A Gnoll Pup', zone: 'Befallen 4 (Refined)' },
    { ts: 6000, npc: 'a bat', zone: 'Qeynos Hills' }
  ])
})

test('LEFT OUT: no zone yet (-1), no name (-1, an older archive), and a name the kills module did not count (a pet, a player)', () => {
  const rows = killRows(PROGRESSION, killedMobKeys(KILLS))
  assert.ok(!rows.some((r) => r.ts === 3000), 'before the first zone line')
  assert.ok(!rows.some((r) => r.ts === 5000), 'no name')
  assert.ok(!rows.some((r) => r.npc === 'Gobekn'), 'not on the kills list')
})

test('NOTHING when either read is missing or not the shape: no guess at what is a mob', () => {
  assert.deepEqual(killRows(PROGRESSION, null), [])
  assert.deepEqual(killRows(null, killedMobKeys(KILLS)), [])
  assert.deepEqual(killRows({ killTs: [1], killZone: [0], zoneName: ['Befallen'] }, killedMobKeys(KILLS)), [], 'an archive folded before killName')
  assert.equal(killedMobKeys(null), null)
  assert.equal(killedMobKeys({ v: 5 }), null)
  assert.equal(killedMobKeys({ mobs: [] }), null)
})
