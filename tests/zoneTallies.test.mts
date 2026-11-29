// Per-zone coin, kill factions and kills (owner, 2026-11-28): the archive and All characters joins
// carry each zone's tally, and a tally from before zones were kept adds none (src/shared/zoneTallies.ts,
// logArchive/mergeGaps.ts, logArchive/mergeKills.ts, kills.ts killIndex).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { coinInZone, factionInZone, killsInZone, joinFactionSide } from '../src/shared/zoneTallies'
import { mergeGaps } from '../src/shared/logArchive/mergeGaps'
import { mergeKills } from '../src/shared/logArchive/mergeKills'
import { killIndex, type KillInfo, type KillsSnap } from '../src/shared/kills'
import { zoneBaseName } from '../src/shared/zones'

const rathe = (zone: string | undefined): boolean => zone !== undefined && zoneBaseName(zone) === 'The Rathe Mountains'

const snap = (extra: object): object => ({ rows: [], totals: {}, seen: {}, ...extra })

test('the archive join adds each zone\'s coin and widens its range; an older entry with no zones adds none', () => {
  const older = snap({ mobCoin: [{ mob: 'a kobold', n: 19, min: [0, 0, 0, 0], max: [0, 2, 7, 9] }] })
  const mid = snap({ mobCoin: [{ mob: 'A kobold', n: 5, min: [0, 0, 0, 4], max: [0, 0, 3, 8], zones: [{ zone: 'The Rathe Mountains', n: 5, min: [0, 0, 0, 4], max: [0, 0, 3, 8] }] }] })
  const newer = snap({ mobCoin: [{ mob: 'a kobold', n: 2, min: [0, 0, 1, 2], max: [0, 0, 5, 2], zones: [{ zone: 'the rathe mountains', n: 2, min: [0, 0, 1, 2], max: [0, 0, 5, 2] }] }] })
  const once = mergeGaps(older, mid)
  const coin = mergeGaps(once, newer)?.mobCoin?.[0]
  assert.equal(coin?.n, 26)
  assert.deepEqual(coin?.zones, [{ zone: 'The Rathe Mountains', n: 7, min: [0, 0, 0, 2], max: [0, 0, 5, 8] }])
  assert.deepEqual(coinInZone(coin ?? { mob: '' }, rathe), { mob: 'a kobold', n: 7, min: [0, 0, 0, 2], max: [0, 0, 5, 8] })
  assert.equal(coinInZone({ mob: 'a kobold' }, rathe), undefined, 'no zones: nothing placed')
})

test('the archive join adds each zone\'s faction side, the amount most of that zone\'s lines stated', () => {
  const pair = (zones: object[] | undefined, n: number, adjust: number): object => ({ mob: 'a kobold', faction: 'Heretics', n, zone: 'The Warrens', adjust, raised: adjust > 0, adjusts: [[adjust, n]], ...(zones === undefined ? {} : { zones }) })
  const older = snap({ killFactions: [pair(undefined, 19, 5)] })
  const newer = snap({ killFactions: [pair([{ zone: 'The Rathe Mountains', n: 3, adjust: 3, raised: true, adjusts: [[3, 3]] }, { zone: 'The Rathe Mountains 2 (Adaptive)', n: 1, adjust: 2, raised: true, adjusts: [[2, 1]] }], 4, 3)] })
  const p = mergeGaps(older, newer)?.killFactions?.[0]
  assert.equal(p?.n, 23)
  assert.equal(p?.zones?.length, 2, 'the older side, with no zones, adds none')
  assert.deepEqual(factionInZone(p ?? {}, rathe), { zone: 'The Rathe Mountains', n: 4, adjust: 3, raised: true, adjusts: [[3, 3], [2, 1]] })
  assert.equal(factionInZone(p ?? {}, (z) => z === 'The Warrens'), undefined)
  assert.deepEqual(joinFactionSide({ n: 1, raised: false }, { n: 2, raised: true }), { n: 3, raised: true }, 'no amount on either side: the newer direction')
})

const info = (count: number, zones?: Record<string, number>): KillInfo => ({
  count,
  bestTier: -1,
  firstTs: 1,
  lastTs: 2,
  credited: 0,
  display: 'a kobold',
  tiers: { [-1]: { count, firstTs: 1, lastTs: 2, credited: 0, lastCreditedTs: 0 } },
  ...(zones === undefined ? {} : { zones })
})

test('kills join per zone across the archive and two spellings; a kill in no zone leaves the zone count unsaid', () => {
  const older: KillsSnap = { v: 5, mobs: { 'a kobold': info(19) } }
  const newer: KillsSnap = { v: 5, mobs: { 'a kobold': info(118, { 'The Rathe Mountains': 115, 'The Rathe Mountains 2 (Adaptive)': 3 }) } }
  const merged = mergeKills(older, newer)?.mobs['a kobold']
  assert.equal(merged?.count, 137)
  assert.deepEqual(merged?.zones, { 'The Rathe Mountains': 115, 'The Rathe Mountains 2 (Adaptive)': 3 })
  assert.equal(killsInZone(merged, rathe), undefined, '19 archived kills have no zone: none is guessed')
  assert.equal(killsInZone(newer.mobs['a kobold'], rathe), 118, 'every kill placed: the tiers fold into the zone')
  assert.equal(killsInZone(info(4), rathe), undefined)
  const index = killIndex({ 'a kobold': info(2, { 'The Warrens': 2 }), 'A kobold': info(3, { 'The Rathe Mountains': 3 }) })
  assert.deepEqual(index['a kobold'].zones, { 'The Warrens': 2, 'The Rathe Mountains': 3 })
  assert.equal(killsInZone(index['a kobold'], rathe), 3)
})
