// levelingGuideClimbs.test.mts — the Leveling guide's climbs, next climb and crawls
// (src/shared/levelingGuideClimbs.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  climbEdits,
  crawlsFromLog,
  GUIDE_CLASSES,
  GUIDE_RACES,
  guideClimbs,
  nextClimbMultiplier,
  nextClimbRank,
  penaltyText,
  reincarnatedSoFar
} from '../src/shared/levelingGuideClimbs'
import { tokenZones } from '../src/shared/levelingGuide'
import type { ProgressionSnap } from '../src/shared/progressionTypes'
import type { AASpendEvent, LevelEvent, LootEvent } from '../src/shared/types'

const MIN = 60_000
const T0 = new Date(2026, 9, 1, 12).getTime()
const at = (m: number): number => T0 + m * MIN

function snapOf(zones: [string, number, number][] = []): ProgressionSnap {
  return {
    expTs: [],
    expPct: [],
    expFlag: [],
    killTs: [],
    killZone: [],
    killCredit: [],
    witnessTs: [],
    recentKills: [],
    lootTs: [],
    zoneStart: zones.map((z) => at(z[1])),
    zoneEnd: zones.map((z) => at(z[2])),
    zoneName: zones.map((z) => z[0]),
    offlineStart: [],
    offlineEnd: [],
    offlineCamped: [],
    levelTs: [],
    levelValue: [],
    aaGainTs: [],
    aaGainAmount: [],
    lastTs: at(1000),
    windowStart: 0,
    dropped: 0
  }
}

const reinc = (m: number, race: string, rank: number): AASpendEvent[] => [
  { ts: at(m), ability: `Race Reincarnation: ${race}`, cost: 0 },
  { ts: at(m), ability: `Class Reincarnation: Warrior ${String(rank)}`, cost: 0, rank }
]
const ding = (m: number, level: number): LevelEvent => ({ ts: at(m), level })

const spends = [...reinc(100, 'Iksar', 2), ...reinc(300, 'Half Elf', 3)]
const levels = [ding(10, 40), ding(20, 41), ding(110, 2), ding(120, 3), ding(310, 2)]
const input = { levels, spends, snap: snapOf() }

test('one row per climb, newest first, then the time before the first; default = reincarnations done', () => {
  const rows = guideClimbs(input, {})
  assert.deepEqual(
    rows.map((r) => [r.key, r.status, r.level, r.rank, r.edited]),
    [
      [String(at(300)), 'climbing', 2, 3, false],
      [String(at(100)), 'unfinished', 3, 2, false],
      ['pre', 'before', 41, 1, false]
    ]
  )
  assert.equal(rows[0]?.race, 'Half Elf')
  assert.deepEqual(rows[0]?.classes, ['Warrior'])
})

test('an edit is marked and fed to the base rate; an edit back to the rule is not', () => {
  const rows = guideClimbs(input, { [String(at(100))]: 0, pre: 1 })
  assert.deepEqual(
    rows.map((r) => [r.rank, r.edited]),
    [
      [3, false],
      [0, true],
      [1, false]
    ]
  )
  assert.deepEqual(climbEdits(rows), { [String(at(100))]: 0 })
  assert.equal(penaltyText(3), '+30%')
  assert.equal(penaltyText(99), '+300%')
})

test('next climb: every reincarnation counts when its race or a class was reincarnated, else none', () => {
  const so = reincarnatedSoFar(input)
  assert.equal(so.total, 3)
  assert.ok(so.races.has('Iksar') && so.races.has('Half Elf') && so.classes.has('Warrior'))
  assert.equal(nextClimbRank({ race: 'Iksar', classes: ['', '', ''] }, so), 3)
  assert.equal(nextClimbRank({ race: 'Human', classes: ['Bard', 'Wizard', ''] }, so), 0)
  assert.equal(nextClimbRank({ race: 'Human', classes: ['Bard', 'Warrior', ''] }, so), 3)
  assert.equal(nextClimbMultiplier({ race: 'Iksar', classes: ['', '', ''] }, so), 1.3)
  assert.equal(reincarnatedSoFar({ levels: [], spends: [], snap: snapOf() }).total, 0)
  assert.ok(GUIDE_RACES.includes('Half Dark Elf') && GUIDE_RACES.includes('Kerran'))
  assert.equal(GUIDE_CLASSES.length, 16)
})

test('crawls: the first Reward Chest loot in a zone stay is one run, timed from entering the zone', () => {
  const snap = snapOf([
    ['Kedge Keep', 0, 60],
    ['West Freeport', 60, 70],
    ['Kedge Keep', 70, 100],
    ['The Plane of Hate 4 (Refined)', 100, 200]
  ])
  const loot: LootEvent[] = [
    { ts: at(20), item: 'Shiny Thing', source: 'Reward Chest' },
    { ts: at(25), item: 'Other Thing', source: 'Reward Chest' },
    { ts: at(65), item: 'Rat Ear', source: 'a rat' },
    { ts: at(90), item: 'Shiny Thing', source: 'Reward Chest' },
    { ts: at(150), item: 'Shiny Thing', source: 'Reward Chest' }
  ]
  const dc = crawlsFromLog(snap, loot)
  assert.deepEqual(dc, [
    ['Kedge Keep', 2, 20],
    ['The Plane of Hate 4 (Refined)', 1, 50]
  ])
  const { zones } = tokenZones(dc, (z) => z === 'Kedge Keep')
  assert.equal(zones.find((z) => z.zone === 'Kedge Keep')?.pick, false) // hidden: never one of the five
  assert.equal(zones.find((z) => z.zone === 'The Plane of Hate')?.pick, true)
})
