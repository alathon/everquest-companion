// The Dungeon Crawl kill tracker's app half (src/shared/crawlKills.ts): how many kills a crawl
// needs (measured, then learned), the line the overlay and Overview show, the hover's breakdown,
// the past-runs rows and their sort, and the archive merge (owner, 2026-12-04).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  MEASURED_CRAWLS_THROUGH_MS,
  asCrawlKillsSnap,
  crawlBreakdown,
  crawlBreakdownLines,
  crawlDuration,
  crawlNeed,
  crawlNeedNote,
  crawlPlace,
  crawlRunRows,
  crawlStatus,
  crawlTitle,
  sortCrawlRunRows,
  type CrawlRun
} from '../src/shared/crawlKills'
import { mergeCrawlKills } from '../src/shared/logArchive/mergeCrawlKills'

const SEB = 'New Sebilis Expedition 4 (Refined)'
const LATER = MEASURED_CRAWLS_THROUGH_MS + 86_400_000

function run(zone: string, count: number, doneTs?: number, extra: Partial<CrawlRun> = {}): CrawlRun {
  return { zone, evidence: 'created', startTs: (doneTs ?? 1_000_000) - 434_000, doneTs, count, you: count, pet: 0, group: 0, guards: 0, other: 0, petsExcluded: 0, ...extra }
}

test('New Sebilis 4 needs 37: the measured runs finished there 32 times in 39', () => {
  const need = crawlNeed(SEB, [])
  assert.deepEqual(need, { required: 37, runs: 39, min: 36, max: 39 })
  assert.equal(crawlNeedNote(need), 'Needs 37: most often, over 39 finished runs (36 to 39 seen).')
})

test('a zone never finished is learning; its first completed run sets the count', () => {
  const zone = 'Befallen 4 (Refined)'
  assert.deepEqual(crawlNeed(zone, []), { required: null, runs: 0, min: null, max: null })
  assert.equal(crawlNeedNote(crawlNeed(zone, [])), 'No finished crawl here yet: the first one sets the count.')
  const need = crawlNeed(zone, [run(zone, 88, 5_000)])
  assert.equal(need.required, 88)
  assert.equal(crawlNeedNote(need), 'Needs 88: 1 finished run.')
  assert.equal(crawlNeed(zone, [run(zone, 88)]).required, null, 'an unfinished run teaches nothing')
})

test('own runs after the measurement join a measured zone; earlier ones are already in it', () => {
  const before = Array.from({ length: 40 }, () => run(SEB, 40, MEASURED_CRAWLS_THROUGH_MS - 1))
  assert.equal(crawlNeed(SEB, before).required, 37)
  const after = Array.from({ length: 40 }, () => run(SEB, 40, LATER))
  assert.deepEqual(crawlNeed(SEB, after), { required: 40, runs: 79, min: 36, max: 40 })
})

test('a tie goes to the lower count', () => {
  const zone = 'Lake Nerius'
  assert.equal(crawlNeed(zone, [run(zone, 61, 9), run(zone, 60, 10)]).required, 60)
  assert.equal(crawlNeed("Nagafen's Lair", []).required, 59)
})

test('the zone line names the zone and the tier; no tier is Normal', () => {
  assert.deepEqual(crawlPlace(SEB), { zone: 'New Sebilis Expedition', tier: 'Refined', group: false })
  assert.equal(crawlTitle(SEB), 'New Sebilis Expedition (Refined)')
  assert.equal(crawlTitle('Kedge Keep'), 'Kedge Keep (Normal)')
  assert.equal(crawlTitle('The Plane of Fear - Group 4 (Refined)'), 'The Plane of Fear (Refined, group)')
})

test('a run time reads m:ss, and h:mm:ss past an hour', () => {
  assert.equal(crawlDuration(434_000), '7:14')
  assert.equal(crawlDuration(3_729_000), '1:02:09')
  assert.equal(crawlDuration(-5), '0:00')
})

test('the line says kills out of the count needed, and done with the time it took', () => {
  const live = { ...run(SEB, 23), inside: true }
  delete live.doneTs
  const going = crawlStatus({ live, runs: [] })
  assert.equal(going?.text, 'Dungeon Crawl: 23 / 37 kills')
  assert.equal(going?.title, 'New Sebilis Expedition (Refined)')
  assert.equal(going?.done, false)
  const done = crawlStatus({ live: { ...run(SEB, 37, 2_000_000), inside: false }, runs: [] })
  assert.equal(done?.text, 'Dungeon Crawl done: 37 / 37 kills in 7:14')
  assert.equal(done?.took, '7:14')
  assert.equal(going?.took, null)
  const learning = crawlStatus({ live: { ...run('Befallen', 5), inside: true, doneTs: undefined }, runs: [] })
  assert.equal(learning?.text, 'Dungeon Crawl: 5 / ? (learning) kills')
  assert.equal(crawlStatus({ live: null, runs: [] }), null)
})

test('the breakdown names you, your pet, the group and the guards, and the NPC pets left out', () => {
  const r = run(SEB, 37, 1, { you: 35, guards: 2, petsExcluded: 1 })
  assert.deepEqual(crawlBreakdown(r), [
    { label: 'You', n: 35 },
    { label: 'Your pet', n: 0 },
    { label: 'Group', n: 0 },
    { label: 'Guards', n: 2 },
    { label: 'NPC pets (not counted)', n: 1 }
  ])
  assert.ok(crawlBreakdown({ ...r, other: 1 }).some((row) => row.label === 'Other' && row.n === 1))
  assert.deepEqual(crawlBreakdownLines(r), ['You 35 · Your pet 0 · Group 0 · Guards 2', 'NPC pets not counted: 1'])
})

test('past runs: completed only, newest first, each with its zone need; sorted by any column', () => {
  const runs = [run(SEB, 37, 10_000, { instance: 2404 }), run('Kedge Keep', 55, 20_000, { instance: 3271 }), run(SEB, 12)]
  const rows = crawlRunRows(runs)
  assert.deepEqual(
    rows.map((r) => [r.zone, r.tier, r.instance, r.kills, r.needed]),
    [
      ['Kedge Keep', 'Normal', 3271, 55, 55],
      ['New Sebilis Expedition', 'Refined', 2404, 37, 37]
    ]
  )
  assert.deepEqual(sortCrawlRunRows(rows, { key: 'kills', dir: 'asc' }).map((r) => r.kills), [37, 55])
  assert.deepEqual(sortCrawlRunRows(rows, { key: 'zone', dir: 'desc' }).map((r) => r.zone), ['New Sebilis Expedition', 'Kedge Keep'])
  assert.deepEqual(sortCrawlRunRows(rows, { key: 'durationMs', dir: 'asc' }).map((r) => r.doneTs), [20_000, 10_000], 'a tie goes newest first')
  assert.deepEqual(sortCrawlRunRows(rows, null).map((r) => r.doneTs), [20_000, 10_000])
})

test('the archive merge keeps the older runs before the newer, once each, and the newer live run', () => {
  const a = { live: { ...run('Kedge Keep', 3), inside: false }, runs: [run(SEB, 37, 1), run(SEB, 38, 2)] }
  const b = { live: { ...run(SEB, 4), inside: true }, runs: [run(SEB, 38, 2), run(SEB, 37, 3)] }
  const m = mergeCrawlKills(a, b)
  assert.deepEqual(m?.runs.map((r) => r.doneTs), [1, 2, 3])
  assert.equal(m?.live?.count, 4)
  assert.equal(mergeCrawlKills(a, null), null)
  assert.deepEqual(asCrawlKillsSnap(undefined), { live: null, runs: [] })
})
