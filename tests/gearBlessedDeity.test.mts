// THE 'BLESSED' SEARCH AND THE DEITY GATE (owner, 2026-12-15 23:09). On the dev app, Classes "every
// class", no other filter, searching "blessed" listed 5 rows and not Blessed Guardian Arrows, which
// Malkil's 0.1.76 listed. Cause: the Gear tab's deity gate (owner ruling 2026-12-11, merged
// 753de3895; `gearFilter.matchesIdentity` -> `deity.deityFits`). His character follows Cazic Thule
// and the page states `Deity: Karana`; Malkil wears them. Not a regression of the 2026-12-15 merges.
// What WAS wrong: `Blessed Champion Arrows` states its god as the game window prints it, a bare
// `Tunare` line, and `deitiesOf` read only the labelled line, so one arrow passed the gate its twin
// did not (`deity.deitiesOf`).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import itemsJson from '../src/main/data/items.json'
import type { ItemDbFile } from '../src/main/itemsDb'
import { buildGearIndex } from '../src/main/planner/gearIndex'
import { DEFAULT_GEAR_FILTERS, filterGearRows } from '../src/renderer/src/features/gear/gearFilter'
import { deitiesOf, deityKey } from '../src/shared/planner/deity'

const rows = buildGearIndex(itemsJson as unknown as ItemDbFile).rows
const blessed = (deity: string | null): string[] =>
  filterGearRows(rows, { ...DEFAULT_GEAR_FILTERS, text: 'blessed', eraOnly: false }, { deity })
    .map((r) => r.name)
    .filter((n) => n.endsWith('Arrows'))
    .sort()

test('a bare line of deity names is the restriction, as the game window prints it', () => {
  assert.deepEqual(deitiesOf('Slot: AMMO\n\nDMG: 11 Fire DMG: 4\n\nClass: WAR PAL RNG\n\nRace: ALL\n\nTunare'), ['TUNARE'])
  assert.deepEqual(deitiesOf('Race: ALL\n\nKarana, Tunare'), ['KARANA', 'TUNARE'])
  // A line with anything but known names is not one, and the labelled line still wins.
  assert.deepEqual(deitiesOf('Race: ALL\n\nBlessed by Tunare'), [])
  assert.deepEqual(deitiesOf('Deity: Karana\n\nTunare'), ['KARANA'])
})

test('Blessed Guardian Arrows is in the "blessed" search with no filters and no known deity', () => {
  assert.deepEqual(blessed(null), ['Blessed Champion Arrows', 'Blessed Guardian Arrows'])
})

test('a known deity keeps only the arrows of its own god: Karana, Tunare, neither for Cazic Thule', () => {
  assert.deepEqual(blessed(deityKey('Karana')), ['Blessed Guardian Arrows'])
  assert.deepEqual(blessed(deityKey('Tunare')), ['Blessed Champion Arrows'])
  assert.deepEqual(blessed(deityKey('Cazic Thule')), [])
})
