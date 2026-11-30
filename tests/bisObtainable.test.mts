// The Best in slot sheet's Obtainable filter (src/shared/planner/bisObtainable.ts; owner, 2026-11-29:
// "someone who's never been higher than level 10, doesn't care about best in slot level 50 items").
// Synthetic rows and folds: the stand-in level (mob, else zone, quest), the low end of a range, the
// margin, unknown kept, and the sheet's own gate keeping a held copy whatever the filter says.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { OBTAINABLE_MARGIN, lowestSourceLevel, obtainableAdmit, obtainableAt, sourceLevels, type LevelLookups, type QuestLevelSource } from '../src/shared/planner/bisObtainable'
import { bisAdmits } from '../src/shared/planner/bisSheet'
import type { GearRow } from '../src/shared/planner/gear'
import { sanitizeBisPrefs, defaultBisPrefs } from '../src/renderer/src/features/gear/bisPrefs'

const ZONES: Record<string, number> = { crushbone: 4, 'plane of sky': 43, 'lower guk': 18 }
const QUESTS: Record<string, QuestLevelSource[]> = {
  'quest reward': [{ zone: 'Qeynos', minLevel: 45 }],
  'sky reward': [{ zone: 'Plane of Sky' }],
  'blank quest': [{ zone: '' }]
}
const lookups: LevelLookups = {
  zoneLow: (zone) => ZONES[zone.toLowerCase()],
  quests: (key) => QUESTS[key] ?? []
}

function row(key: string, extra: Partial<GearRow> = {}): GearRow {
  return { key, name: key, searchKey: key, slots: ['CHEST'], classes: ['WAR'], races: ['ALL'], flags: [], quest: false, playerCrafted: false, stats: {}, effects: [], ...extra } as GearRow
}

const orcBelt = row('orc belt', { dropMobs: ['an orc pawn'], dropLevels: ['2-4'], dropZones: ['Crushbone'] })
const vox = row('vox scale', { dropMobs: ['Lady Vox'], dropLevels: ['55'], dropZones: ['Permafrost'] })
const ranged = row('ranged drop', { dropMobs: ['a ghoul'], dropLevels: ['12-30'], dropZones: ['Lower Guk'] })
const crafted = row('crafted plate', { playerCrafted: true })
const vendor = row('vendor cloak')

test('the stand-in: a mob range reads its low end; levels from mobs, quests and zones', () => {
  assert.deepEqual(sourceLevels(ranged, lookups), [12], 'the low end of 12-30; the zone is not read while every mob states a level')
  assert.equal(lowestSourceLevel(orcBelt, lookups), 2)
  assert.equal(lowestSourceLevel(row('quest reward'), lookups), 45, 'a quest states its minimum level')
  assert.equal(lowestSourceLevel(row('sky reward'), lookups), 43, 'no minimum: the start zone low end')
  assert.equal(lowestSourceLevel(row('blank quest'), lookups), null, 'no level and no zone: nothing stated')
  const pageOnly = row('page only', { dropMobs: ['a froglok', 'Lady Vox'], dropLevels: ['', '55'], dropZones: ['Lower Guk', 'Permafrost'] })
  assert.deepEqual(sourceLevels(pageOnly, lookups), [55, 18], 'a dropper with no level lends the zones it is listed in (an unprofiled zone lends nothing)')
})

test('kept and hidden at level 10 and at level 50, with the margin', () => {
  assert.equal(OBTAINABLE_MARGIN, 3)
  assert.equal(obtainableAt(orcBelt, 10, lookups), 'reachable')
  assert.equal(obtainableAt(vox, 10, lookups), 'beyond', 'a level-55 dragon is not for a level 10')
  assert.equal(obtainableAt(vox, 50, lookups), 'beyond', '55 is past 50 + 3')
  assert.equal(obtainableAt(vox, 52, lookups), 'reachable', '55 is within 52 + 3')
  assert.equal(obtainableAt(ranged, 9, lookups), 'reachable', 'the low end 12 is within 9 + 3')
  assert.equal(obtainableAt(ranged, 8, lookups), 'beyond')
  assert.equal(obtainableAt(ranged, 8, lookups, 4), 'reachable', 'the margin is a parameter')
  assert.equal(obtainableAt(row('quest reward'), 10, lookups), 'beyond')
  assert.equal(obtainableAt(row('quest reward'), 50, lookups), 'reachable')
  const either = row('either', { dropMobs: ['Lady Vox', 'an orc pawn'], dropLevels: ['55', '3'], dropZones: [] })
  assert.equal(obtainableAt(either, 10, lookups), 'reachable', 'any one reachable source keeps it')
})

test('unknown is never hidden: crafted and vendor items with no stated level stay', () => {
  for (const r of [crafted, vendor]) {
    assert.equal(obtainableAt(r, 1, lookups), 'unknown')
    assert.equal(obtainableAdmit(1, lookups)(r), true)
  }
  const admit = obtainableAdmit(10, lookups)
  assert.deepEqual([orcBelt, vox, ranged, crafted, vendor].filter(admit).map((r) => r.key), ['orc belt', 'ranged drop', 'crafted plate', 'vendor cloak'])
})

test('a held or worn copy is never hidden: the sheet lets it through the gate', () => {
  const admit = obtainableAdmit(10, lookups)
  assert.equal(bisAdmits(vox, { classes: ['WAR'], admit }), false, 'not held: hidden at level 10')
  assert.equal(bisAdmits(vox, { classes: ['WAR'], admit, held: new Map([['vox scale', 1]]) }), true, 'held: kept')
})

test('the stored checkbox: off by default, an old store reads as off', () => {
  assert.equal(defaultBisPrefs().obtainable, false)
  assert.equal(sanitizeBisPrefs({ level: 10 }).obtainable, false, 'written before the field existed')
  assert.equal(sanitizeBisPrefs({ obtainable: 'yes' }).obtainable, false)
  assert.equal(sanitizeBisPrefs({ obtainable: true }).obtainable, true)
})
