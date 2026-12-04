// ============================================================================
// logArchiveFoldKept.test.mts — the archived side folded once and joined to each later live state
// (efficiency review 2026-12-03 #3, `mergeRules.ts foldArchived` / `joinArchived` / `shapeKey`).
// ============================================================================
//
// history.ts keeps one fold of the archived states per module for as long as the live state keeps
// its shape, and joins every new live state to it. That is only right if a kept fold joined to the
// newer live state reads exactly as a whole merge of the newer live state would, and if the shape
// key moves whenever a rule's shape test could answer differently. The fixtures are the split-log
// ones logArchiveMergeMore.test.mts reads.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { foldArchived, joinArchived, mergeModule, shapeKey } from '../src/shared/logArchive/mergeRules'
import type { ItemTiersSnap, LootSnap, ProgressionSnap } from '../src/shared/types'

interface Recorded {
  loot: LootSnap
  itemTiers: ItemTiersSnap
  progression: ProgressionSnap
}

const fixture = (name: string): Recorded =>
  JSON.parse(readFileSync(new URL(`fixtures/logArchive/${name}.json`, import.meta.url), 'utf8')) as Recorded

const WL = { a: fixture('wl40-a'), b: fixture('wl40-b') }
const LA = { a: fixture('la2-a'), b: fixture('la2-b'), whole: fixture('la2-whole') }

test('a kept archived fold joins a later live state exactly as a whole merge does', () => {
  // Folded against an earlier live state of the same shape (only its clock differs), then joined
  // to the newer one: what history.ts does on every cursor move after the first.
  const earlier = { ...LA.b.progression, lastTs: 1 }
  const folded = foldArchived('progression', [LA.a.progression], earlier)
  assert.equal(folded.used, 1)
  assert.deepEqual(joinArchived('progression', folded, LA.b.progression), mergeModule('progression', [LA.a.progression], LA.b.progression))
  assert.deepEqual(joinArchived('progression', folded, LA.b.progression).state, LA.whole.progression)
  const loot = foldArchived('loot', [WL.a.loot], [])
  assert.deepEqual(joinArchived('loot', loot, WL.b.loot).state, mergeModule('loot', [WL.a.loot], WL.b.loot).state)
})

test('a fold with nothing usable, or for a module with no rule, hands the live state back as the same object', () => {
  const live = LA.b.progression
  assert.equal(joinArchived('progression', foldArchived('progression', [], live), live).state, live)
  assert.equal(joinArchived('progression', foldArchived('progression', [{ not: 'a snapshot' }], live), live).state, live)
  assert.equal(joinArchived('roster', foldArchived('roster', [{}], live), live).state, live)
})

test('shapeKey: a clock or a count moving keeps the shape; a version stamp, a string or a missing column changes it', () => {
  const p = LA.b.progression
  assert.equal(shapeKey({ ...p, lastTs: p.lastTs + 1000, dropped: 7 }), shapeKey(p))
  assert.equal(shapeKey({ ...p, killTs: [...p.killTs, 1] }), shapeKey(p))
  const { zoneStart: _gone, ...noZones } = p
  assert.notEqual(shapeKey(noZones), shapeKey(p))
  assert.notEqual(shapeKey({ v: 5, mobs: {} }), shapeKey({ v: 6, mobs: {} }))
  assert.notEqual(shapeKey({ zone: 'A', level: 1 }), shapeKey({ zone: 'B', level: 1 }))
  assert.equal(shapeKey({ zone: 'A', level: 1 }), shapeKey({ zone: 'A', level: 2 }))
  assert.equal(shapeKey([]), shapeKey(WL.a.loot))
  assert.equal(shapeKey({}), shapeKey(WL.a.itemTiers), 'a map of rows is a map, whatever its keys')
  assert.notEqual(shapeKey(null), shapeKey({}))
})
