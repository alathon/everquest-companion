// shared/mobPlace.ts: where a DROPPER drops its loot, by the wiki, the raid roster and the player's own loot (owner,
// 2026-12-15: "perhaps by the mob that they drop from"). Nothing states a place: nothing is drawn.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mobPlaces, seenPlacesByMob } from '../src/shared/mobPlace'
import { mobKey } from '../src/shared/planner/itemSupply'
import type { LootEvent } from '../src/shared/types'

const roster = { mobs: new Set(['knight of sathir'].map(mobKey)) }
const caller = { name: 'caller of Sathir', zones: ["Karnor's Castle"] }

test('caller of Sathir: open world by the wiki, and a Dungeon Crawl by his Dec 13 loot (instance 2062)', () => {
  const rows: LootEvent[] = [{ ts: 2, item: 'Cobalt Boots', source: 'caller of Sathir', zone: "Karnor's Castle", place: 'instance', stay: 1 }]
  const seen = seenPlacesByMob(rows, new Set([1]))
  const at = mobPlaces('caller of Sathir', { mob: caller, roster, seen: seen.get(mobKey('caller of Sathir')) })
  assert.deepEqual(at.places, ['open', 'crawl'])
  assert.equal(at.titles.crawl, 'Dungeon Crawl: you looted it in a Dungeon Crawl')
  assert.equal(at.titles.open, "Open world: the wiki lists it in Karnor's Castle and marks no raid target")
})

test('a raid target is Raid only: the roster, or the wiki Raid Encounters category', () => {
  assert.deepEqual(mobPlaces('Knight of Sathir', { mob: { name: 'Knight of Sathir', zones: ["Karnor's Castle"] }, roster, seen: undefined }).places, ['raid'])
  const inno = mobPlaces('Innoruuk', { mob: { name: 'Innoruuk', zones: ['Plane of Hate'], raidTarget: true }, roster, seen: undefined })
  assert.deepEqual(inno.places, ['raid'])
  assert.equal(inno.titles.raid, 'Raid: the wiki files it under Raid Encounters')
})

test("the owner's exception: Hand of the Maestro is in the Raid Encounters category but spawns outside the raid", () => {
  const at = mobPlaces('Hand of the Maestro', { mob: { name: 'Hand of the Maestro', zones: ['The Plane of Hate'], raidTarget: true }, roster: { mobs: new Set() }, seen: undefined })
  assert.deepEqual(at.places, ['open'])
})

test("a raid instance's listed trash is Raid and the open world; looted in a raid and outside, its tier is in the hover", () => {
  const guardian = { name: 'a drolvarg guardian', zones: ["Karnor's Castle"], raidZones: ["Karnor's Castle"] }
  assert.deepEqual(mobPlaces('drolvarg guardian', { mob: guardian, roster, seen: undefined }).places, ['open', 'raid'])
  const rows: LootEvent[] = [
    { ts: 2, item: 'Fine Steel Dagger', source: 'a drolvarg guardian', zone: "Karnor's Castle - Group 2 (Adaptive)", place: 'raid', stay: 1 },
    { ts: 4, item: 'Bone Chips', source: 'a drolvarg guardian', zone: "Karnor's Castle", place: 'open', stay: 3 }
  ]
  const at = mobPlaces('drolvarg guardian', { mob: guardian, roster, seen: seenPlacesByMob(rows, new Set()).get(mobKey('drolvarg guardian')) })
  assert.deepEqual(at.places, ['open', 'raid'])
  assert.equal(at.titles.raid, "Raid: the wiki lists it in the raid instance of Karnor's Castle; you looted it in a raid instance (Group 2 (Adaptive))")
  assert.equal(at.titles.open, "Open world: you looted it in the open world; the wiki lists it in Karnor's Castle and marks no raid target")
})

test('a mob the player only ever looted in raids is not called open world by the wiki alone', () => {
  const rows: LootEvent[] = [{ ts: 2, item: 'Bone Chips', source: 'royal library guard', zone: 'Chardok - Group', place: 'raid', stay: 1 }]
  const seen = seenPlacesByMob(rows, new Set())
  assert.deepEqual(mobPlaces('royal library guard', { mob: { name: 'royal library guard', zones: ['Chardok'] }, roster, seen: seen.get(mobKey('royal library guard')) }).places, ['raid'])
})

test('nothing states a place: no catalog row and no loot of it, or a catalog row with no zone', () => {
  assert.deepEqual(mobPlaces('a stranger', { mob: undefined, roster, seen: undefined }).places, [])
  assert.deepEqual(mobPlaces('a drifter', { mob: { name: 'a drifter', zones: [] }, roster, seen: undefined }).places, [])
})

test('the corpse map: a chest, a destroy, an unstamped row and a non-crawl instance place nothing', () => {
  const rows: LootEvent[] = [
    { ts: 1, item: 'x', source: 'Reward Chest', zone: 'Kedge Keep', place: 'instance', stay: 9 },
    { ts: 2, item: 'y', source: 'a seahorse', zone: 'Kedge Keep', disposition: 'destroyed', place: 'open', stay: 1 },
    { ts: 3, item: 'z', source: 'a seahorse', zone: 'Kedge Keep' },
    { ts: 4, item: 'w', source: 'a seahorse', zone: 'Kedge Keep', place: 'instance', stay: 4 }
  ]
  const seen = seenPlacesByMob(rows, new Set([9]))
  assert.deepEqual([...(seen.get(mobKey('Reward Chest'))?.places ?? [])], ['crawl'])
  assert.equal(seen.get(mobKey('a seahorse')), undefined)
})
