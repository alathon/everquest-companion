// The Zone & loot overlay's rare spawns (src/shared/zoneLootRare.ts, src/main/rareSpawnCons.ts): a mob a
// con of the player's called "a rare creature" in this zone joins Rare / Named with a "rare" tag; named
// stays the data's. Owner, 2026-11-28: "named will also say Rare Creature in cons btw".

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ringRareCons, withRareSpawns } from '../src/shared/zoneLootRare'
import { rareConsOfSaved, savedRareCons } from '../src/main/rareSpawnCons'
import { SAVED_GAPS_VERSION } from '../src/shared/gapsAllCharacters'
import type { ZoneLootMob, ZoneLootPack, ZoneLootSection } from '../src/shared/zoneLoot'
import type { ConsiderRow } from '../src/shared/types'

const mob = (name: string, key: string, section: ZoneLootSection, extra: Partial<ZoneLootMob> = {}): ZoneLootMob => ({
  key,
  name,
  aliases: [],
  level: '20',
  lo: 20,
  hi: 20,
  section,
  outOfEra: false,
  drops: [],
  ...extra
})

const guk = (): ZoneLootPack => ({
  zone: 'The Ruins of Old Guk',
  mobs: [
    mob('a ghoul sage', 'ghoul sage', 'trash'),
    mob('a ghoul', 'ghoul', 'ph', { phFor: ['The ghoul lord'] }),
    mob('The ghoul lord', 'ghoul lord', 'rare'),
    mob('Raster of Guk', 'raster of guk', 'raid')
  ]
})

test('A RARE CREATURE CON MOVES A COMMON MOB INTO RARE / NAMED WITH THE TAG; NAMED AND RAID STAY', () => {
  const cons = [
    { mob: 'A ghoul sage', zone: 'The Ruins of Old Guk 4 (Refined)', n: 3, rare: true },
    { mob: 'A ghoul', zone: 'The Ruins of Old Guk', n: 1, rare: true },
    { mob: 'Raster of Guk', zone: 'The Ruins of Old Guk', n: 3, rare: true }
  ]
  const out = withRareSpawns(guk(), cons)
  const by = new Map(out.mobs.map((m) => [m.key, m]))
  assert.equal(by.get('ghoul sage')?.section, 'rare')
  assert.equal(by.get('ghoul sage')?.rareSpawn, true)
  // A placeholder that is itself conned rare is a rare spawn: its placeholder tag goes.
  assert.equal(by.get('ghoul')?.section, 'rare')
  assert.equal(by.get('ghoul')?.phFor, undefined)
  // Raid stays raid, tagged.
  assert.equal(by.get('raster of guk')?.section, 'raid')
  assert.equal(by.get('raster of guk')?.rareSpawn, true)
  assert.equal(by.get('ghoul lord')?.rareSpawn, undefined)
})

test('A CON WITHOUT THE MARKER, OR A MARKED CON IN ANOTHER ZONE, MOVES NOTHING (THE SAME PACK BACK)', () => {
  const pack = guk()
  assert.equal(withRareSpawns(pack, [{ mob: 'The ghoul lord', zone: 'The Ruins of Old Guk', n: 9 }]), pack)
  assert.equal(withRareSpawns(pack, [{ mob: 'A ghoul sage', zone: 'Befallen', n: 2, rare: true }]), pack)
  assert.equal(withRareSpawns(pack, []), pack)
})

test('THE LIVE CONSIDER LIST GIVES ITS MARKED CONS', () => {
  const row = (mob: string, rare: boolean, zone?: string): ConsiderRow => ({ id: mob.toLowerCase(), mob, ts: 1, rare, faction: 'dubious', difficulty: '', cons: 2, ...(zone ? { zone } : {}) }) as ConsiderRow
  assert.deepEqual(ringRareCons([row('A ghoul sage', true, 'The Ruins of Old Guk'), row('a ghoul', false, 'The Ruins of Old Guk'), row('A kobold champion', true)]), [
    { mob: 'A ghoul sage', zone: 'The Ruins of Old Guk', n: 2, rare: true },
    { mob: 'A kobold champion', zone: '', n: 2, rare: true }
  ])
  assert.deepEqual(ringRareCons(null), [])
})

const saved = (mobCons: unknown): unknown => ({
  v: SAVED_GAPS_VERSION,
  character: 'drywrought_oggok',
  name: 'Drywrought',
  server: 'oggok',
  savedAt: '2026-11-28T00:00:00Z',
  log: { headBytes: 10, headSha256: 'x', firstStamp: null },
  modules: { gaps: { seq: 1, state: { rows: [], mobCons } }, loot: { seq: 1, state: [] }, kills: { seq: 1, state: {} } }
})

test("EVERY SAVED CHARACTER'S MARKED CONS ARE READ; A BAD FILE OR AN OLD SNAPSHOT GIVES NONE", async () => {
  assert.deepEqual(rareConsOfSaved(saved([{ mob: 'A guano harvester', zone: "Nagafen's Lair", min: 30, max: 30, n: 2, rare: true }, { mob: 'a kobold', zone: "Nagafen's Lair", min: 20, max: 22, n: 9 }])), [
    { mob: 'A guano harvester', zone: "Nagafen's Lair", n: 2, rare: true }
  ])
  assert.deepEqual(rareConsOfSaved(saved(undefined)), [])
  assert.deepEqual(rareConsOfSaved({ v: 0 }), [])
  const dir = mkdtempSync(join(tmpdir(), 'rare-cons-'))
  try {
    writeFileSync(join(dir, 'a.json'), JSON.stringify(saved([{ mob: 'A noxious spider', zone: "Nagafen's Lair", min: 1, max: 1, n: 1, rare: true }])))
    writeFileSync(join(dir, 'b.json'), '{ not json')
    assert.deepEqual(await savedRareCons(dir), [{ mob: 'A noxious spider', zone: "Nagafen's Lair", n: 1, rare: true }])
    assert.deepEqual(await savedRareCons(join(dir, 'missing')), [])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
