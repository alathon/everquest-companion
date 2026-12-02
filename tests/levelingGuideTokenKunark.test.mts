// The Dungeon Crawler's Reincarnation Token zone list follows the date (Kunark plan item 8): the classic
// eight until Rulers of Kunark (2026-12-08 local midnight), the Kunark FAQ's eight from it, and the
// card's rules line with it. Both sides of the date.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  CLASSIC_TOKEN_CRAWL_ZONES,
  KUNARK_TOKEN_CRAWL_ZONES,
  tokenCrawlZones,
  tokenCrawlZonesAt,
  tokenRulesText,
  tokenZones
} from '../src/shared/levelingGuideToken'
import { setEraClock } from '../src/shared/eraScope'

test('token: the zone list follows the date, the classic eight until Rulers of Kunark, the FAQ eight from it', () => {
  const eve = new Date(2026, 11, 7, 23, 59, 59)
  const launch = new Date(2026, 11, 8, 0, 0, 0)
  assert.equal(tokenCrawlZonesAt(eve), CLASSIC_TOKEN_CRAWL_ZONES)
  assert.equal(tokenCrawlZonesAt(launch), KUNARK_TOKEN_CRAWL_ZONES)
  assert.equal(tokenCrawlZonesAt(new Date(2027, 0, 2)), KUNARK_TOKEN_CRAWL_ZONES)
  assert.equal(KUNARK_TOKEN_CRAWL_ZONES.length, 8)
  assert.equal(new Set([...KUNARK_TOKEN_CRAWL_ZONES, ...CLASSIC_TOKEN_CRAWL_ZONES]).size, 16) // no zone on both
  // the default reads the app's clock: tests stand on TEST_DAY (Nov 28), a set clock moves it
  assert.equal(tokenCrawlZones(), CLASSIC_TOKEN_CRAWL_ZONES)
  const dc = [
    ['Kedge Keep', 2, 20],
    ['Chardok', 1, 30],
    ["Karnor's Castle 4 (Refined)", 1, 40],
    ['Old Sebilis', 1, 25],
    ['Howling Stones - Group', 1, 50],
    ['Kaesora', 1, 35]
  ] as const
  try {
    setEraClock(() => eve)
    const before = tokenZones(dc)
    assert.deepEqual(before.zones.map((z) => z.zone).sort(), [...CLASSIC_TOKEN_CRAWL_ZONES].sort())
    assert.equal(before.zonesRun, 1) // only Kedge Keep counts before launch
    assert.equal(before.hoursPerToken, null)
    setEraClock(() => launch)
    assert.equal(tokenCrawlZones(), KUNARK_TOKEN_CRAWL_ZONES)
    const after = tokenZones(dc)
    assert.equal(after.zonesRun, 5) // Kedge Keep no longer counts
    assert.equal(after.zones.find((z) => z.zone === 'Kedge Keep'), undefined)
    assert.deepEqual(
      after.zones.filter((z) => z.pick).map((z) => z.zone),
      ['Old Sebilis', 'Chardok', 'Kaesora', "Karnor's Castle", 'Howling Stones']
    )
    assert.equal(after.hoursPerToken, (25 + 30 + 35 + 40 + 50) / 60)
  } finally {
    setEraClock(null)
  }
  // a caller may pass the day's own list
  assert.equal(tokenZones(dc, () => false, KUNARK_TOKEN_CRAWL_ZONES).zonesRun, 5)
})

test('token: the rules line names Kunark only from the day, and drops the New Sebilis finding then', () => {
  assert.match(tokenRulesText(false), /^Until Rulers of Kunark \(Dec 8\)/)
  assert.match(tokenRulesText(false), /New Sebilis does not count/)
  assert.match(tokenRulesText(true), /^Since Rulers of Kunark \(Dec 8\).* these Kunark zones/)
  assert.doesNotMatch(tokenRulesText(true), /New Sebilis/)
  for (const kunark of [false, true]) assert.match(tokenRulesText(kunark), /5 different zones/)
})
