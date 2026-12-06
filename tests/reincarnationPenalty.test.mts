// reincarnationPenalty.test.mts — the reincarnation XP penalty is per race and class, not per
// character (src/shared/reincarnationPenalty.ts; owner, 2026-12-05, after Amonti; requirements/
// leveling-zones.md, last row). Each case is the owner's words, Amonti's, the Kunark FAQ's, or
// Malkil's screenshot (Froglok, Ranger, Wizard, Magician: detected +40% where XP per kill measured +30%).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { penaltyBook, climbRankAt, RACE_COUNTS } from '../src/shared/reincarnationPenalty'
import { reincarnations } from '../src/shared/reincarnationClimbs'
import { guideClimbs, nextClimbRank, reincarnatedSoFar } from '../src/shared/levelingGuideClimbs'
import type { ProgressionSnap } from '../src/shared/progressionTypes'
import type { AASpendEvent, LevelEvent } from '../src/shared/types'

const MIN = 60_000
const DAY = 86_400_000
const OCT = new Date(2026, 9, 1, 12).getTime()
const NOV = new Date(2026, 10, 1, 12).getTime()
const DEC_9 = new Date(2026, 11, 9, 12).getTime() // after Rulers of Kunark (Dec 8): the cap is 55

/** One reincarnation's lines as the game prints them: a first has no number, a later one its rank. */
function lines(ts: number, race: [string, number], classes: [string, number][]): AASpendEvent[] {
  const line = (kind: string, name: string, rank: number): AASpendEvent =>
    rank > 1 ? { ts, ability: `${kind} Reincarnation: ${name} ${String(rank)}`, cost: 0, rank } : { ts, ability: `${kind} Reincarnation: ${name}`, cost: 0 }
  return [line('Race', race[0], race[1]), ...classes.map(([c, r]) => line('Class', c, r))]
}

const WMS = (rank: number): [string, number][] => [
  ['Warrior', rank],
  ['Monk', rank],
  ['Shaman', rank]
]

/** The record's reincarnations, oldest first, as the guide reads them (each followed by a ding to 2). */
function bookOf(spends: AASpendEvent[]): ReturnType<typeof penaltyBook> {
  const starts = [...new Set(spends.map((s) => s.ts))]
  const dings = starts.map((ts) => ({ ts: ts + MIN, level: 2 }))
  return penaltyBook(reincarnations(dings, spends).sort((a, b) => a.ts - b.ts))
}

test('owner: Iksar Warrior/Monk/Shaman reincarnated 3 times pay 30% from that 3rd reincarnation', () => {
  const book = bookOf([...lines(NOV, ['Iksar', 1], WMS(1)), ...lines(NOV + DAY, ['Iksar', 2], WMS(2)), ...lines(NOV + 2 * DAY, ['Iksar', 3], WMS(3))])
  assert.deepEqual([book.rank(0), book.rank(1), book.rank(2)], [1, 2, 3])
})

test('owner: Half Elf Wizard/Druid/Magician reincarnated for the first time pay 10%, whatever the Iksar loadout is at', () => {
  const iksar = [...lines(NOV, ['Iksar', 1], WMS(1)), ...lines(NOV + DAY, ['Iksar', 2], WMS(2)), ...lines(NOV + 2 * DAY, ['Iksar', 3], WMS(3))]
  const halfElf = lines(NOV + 3 * DAY, ['Half Elf', 1], [['Wizard', 1], ['Druid', 1], ['Magician', 1]])
  const book = bookOf([...iksar, ...halfElf])
  assert.equal(book.rank(3), 1, 'the 4th reincarnation of the character, the 1st of this loadout: +10%')
  // the Iksar loadout is still at 30% when leveled again
  assert.equal(book.loadout({ race: 'Iksar', classes: ['Warrior', 'Monk', 'Shaman'] }), 3)
  assert.equal(book.loadout({ race: 'Half Elf', classes: ['Wizard', 'Druid', 'Magician'] }), 1)
})

test('Amonti: all at 1 is 10%; swap in one class at 3 and the loadout is at 30% (the most reincarnated counts)', () => {
  const book = bookOf([...lines(NOV, ['Iksar', 1], WMS(1)), ...lines(NOV + DAY, ['Iksar', 2], WMS(2)), ...lines(NOV + 2 * DAY, ['Iksar', 3], WMS(3)), ...lines(NOV + 3 * DAY, ['Half Elf', 1], [['Wizard', 1], ['Druid', 1], ['Magician', 1]])])
  assert.equal(book.loadout({ race: 'Half Elf', classes: ['Wizard', 'Druid', 'Monk'] }), 3)
  assert.equal(book.loadout({ race: 'Human', classes: ['Bard', 'Rogue', 'Cleric'] }), 0, 'never reincarnated: base rate')
})

test('OPEN, taken: the race joins the highest count (FAQ: "Each class AND race")', () => {
  assert.equal(RACE_COUNTS, true)
  // Half Elf already reincarnated once with Warrior/Monk/Shaman, then again with fresh classes: Half Elf 2
  const book = bookOf([...lines(NOV, ['Half Elf', 1], WMS(1)), ...lines(NOV + DAY, ['Half Elf', 2], [['Wizard', 1], ['Druid', 1], ['Magician', 1]])])
  assert.equal(book.rank(1), 2)
})

test('owner: from 50 the penalty stops at 50; 51-55 level at base after Rulers of Kunark', () => {
  const book = bookOf([...lines(NOV, ['Iksar', 1], WMS(1)), ...lines(NOV + DAY, ['Iksar', 2], WMS(2))])
  assert.equal(book.rank(1, 50), 2)
  assert.equal(book.rank(1, 51), 0)
  assert.equal(book.rank(1, 55), 0)
  assert.equal(book.loadout({ race: 'Iksar', classes: ['Warrior', '', ''] }, 52), 0, 'the next climb is cut too')
  // the climbs table says so for a climb from 50 that goes on past launch
  const levels: LevelEvent[] = [{ ts: NOV + MIN, level: 2 }, { ts: NOV + DAY + MIN, level: 2 }]
  const spends = [...lines(NOV, ['Iksar', 1], WMS(1)), ...lines(NOV + DAY, ['Iksar', 2], WMS(2))]
  const rows = guideClimbs({ levels, spends, snap: snapOf({ lastTs: DEC_9 }) }, {})
  assert.equal(rows[0]?.basis, 'Iksar, Warrior, Monk, Shaman each reincarnated 2 times; levels 1-50, none for 51-55')
  assert.equal(rows[0]?.defaultRank, 2)
})

test('owner: a reincarnation from 55 after Kunark pays from 1 to 55; one from 50 still only to 50', () => {
  const fresh = bookOf(lines(DEC_9, ['Half Elf', 1], [['Wizard', 1], ['Druid', 1], ['Magician', 1]]))
  assert.deepEqual([fresh.rank(0, 2), fresh.rank(0, 50), fresh.rank(0, 51), fresh.rank(0, 55)], [1, 1, 1, 1])
  // Iksar 3 times at 50, then a 4th at 55: 40% up to 50, 10% for 51-55 (only the one made at 55)
  const book = bookOf([...lines(NOV, ['Iksar', 1], WMS(1)), ...lines(NOV + DAY, ['Iksar', 2], WMS(2)), ...lines(NOV + 2 * DAY, ['Iksar', 3], WMS(3)), ...lines(DEC_9, ['Iksar', 4], WMS(4))])
  assert.deepEqual([book.rank(3, 50), book.rank(3, 51), book.rank(3, 55)], [4, 1, 1])
  // an override is cut by the same amount
  assert.equal(climbRankAt(book, 3, 50, 2), 2)
  assert.equal(climbRankAt(book, 3, 53, 2), 0)
})

test('the stated rank counts reincarnations older than the record; the time before it is its highest less one', () => {
  const book = penaltyBook([
    { ts: 1000, lines: [{ kind: 'Race', name: 'Iksar', rank: null }, { kind: 'Class', name: 'Warrior', rank: 3 }] },
    { ts: 2000, lines: [{ kind: 'Class', name: 'Warrior', rank: null }] }
  ])
  assert.equal(book.before, 2)
  assert.equal(book.rank(-1), 2)
  assert.equal(book.rank(0), 3)
  assert.equal(book.rank(1), 4, 'a later line with no rank is one more than the record knows')
  assert.equal(penaltyBook([]).before, 0)
})

test("the owner's own three climbs (log lines of Nov 12, 18 and 25): 10%, 20%, 30%, as his XP per kill measured", () => {
  const nov = (d: number, h: number, m: number): number => new Date(2026, 10, d, h, m).getTime()
  const spends = [
    ...lines(nov(12, 18, 8), ['Iksar', 1], WMS(1)),
    ...lines(nov(18, 21, 51), ['Half Elf', 1], WMS(2)),
    ...lines(nov(25, 20, 44), ['Iksar', 2], WMS(3))
  ]
  const book = bookOf(spends)
  assert.deepEqual([book.rank(0), book.rank(1), book.rank(2)], [1, 2, 3])
  assert.equal(book.before, 0)
  const so = reincarnatedSoFar({ levels: [], spends, snap: snapOf({}) })
  assert.equal(nextClimbRank({ race: 'Half Elf', classes: ['Wizard', 'Druid', 'Magician'] }, so), 1, 'his Half Elf was reincarnated once (Nov 18)')
})

function snapOf(over: Partial<ProgressionSnap>): ProgressionSnap {
  return {
    expTs: [], expPct: [], expFlag: [], killTs: [], killZone: [], killCredit: [], witnessTs: [], recentKills: [],
    lootTs: [], zoneStart: [], zoneEnd: [], zoneName: [], offlineStart: [], offlineEnd: [], offlineCamped: [],
    levelTs: [], levelValue: [], aaGainTs: [], aaGainAmount: [], lastTs: OCT + 10_000 * MIN, windowStart: 0, dropped: 0,
    ...over
  }
}

test("Malkil's row: Froglok, Ranger, Wizard, Magician (his 4th reincarnation) detects +30%, as XP per kill measured", () => {
  // His five reincarnations' race and class sets with their ranks (read from his log 2026-12-05; times
  // made up): the 4th mixes Froglok 1, Ranger 3, Wizard 2, Magician 2. His climbs after it paid x1.30
  // (the most reincarnated, Ranger), not x1.40 (the character's 4th) nor x1.80 (the sum).
  const R = [OCT + 1000 * MIN, OCT + 2000 * MIN, OCT + 3000 * MIN, OCT + 4000 * MIN, OCT + 6000 * MIN]
  const spends = [
    ...lines(R[0], ['Iksar', 1], [['Ranger', 1], ['Bard', 1], ['Beastlord', 1]]),
    ...lines(R[1], ['Erudite', 1], [['Ranger', 2], ['Wizard', 1], ['Magician', 1]]),
    ...lines(R[2], ['Erudite', 2], [['Paladin', 1], ['Druid', 1], ['Beastlord', 2]]),
    ...lines(R[3], ['Froglok', 1], [['Ranger', 3], ['Wizard', 2], ['Magician', 2]]),
    ...lines(R[4], ['Froglok', 2], [['Wizard', 3], ['Magician', 3], ['Beastlord', 3]])
  ]
  const levels: LevelEvent[] = [
    { ts: OCT, level: 11 },
    { ts: OCT + 900 * MIN, level: 12 },
    ...R.map((t) => ({ ts: t + MIN, level: 2 })),
    { ts: R[3] + 2 * MIN, level: 11 }
  ].sort((a, b) => a.ts - b.ts)
  // 12 reference kills at level 11 (before the first reincarnation) paying 6.5, 12 in the 4th climb paying 5: x1.30
  const ref = Array.from({ length: 12 }, (_v, i) => OCT + (10 + i) * MIN)
  const clm = Array.from({ length: 12 }, (_v, i) => R[3] + (10 + i) * MIN)
  const all = [...ref, ...clm]
  const s = snapOf({
    zoneStart: [OCT - MIN],
    zoneEnd: [0],
    zoneName: ['Befallen'],
    killTs: all,
    killZone: all.map(() => 0),
    killCredit: all.map(() => 0),
    killName: all.map(() => 0),
    killNames: ['a ghoul'],
    killExpPct: [...ref.map(() => 6.5), ...clm.map(() => 5)],
    killExpFlag: all.map(() => 0),
    lastTs: R[4] + 100 * MIN
  })
  const rows = guideClimbs({ levels, spends, snap: s }, {})
  const row = rows.find((r) => r.ts === R[3])
  assert.equal(row?.defaultRank, 3, 'was 4 (the character count)')
  assert.equal(row?.basis, 'Ranger reincarnated 3 times, the highest in this loadout (Froglok 1, Ranger 3, Wizard 2, Magician 2); levels 1-50')
  assert.equal(row?.measured?.factor, 1.3)
  assert.equal(row?.measuredRank, row?.defaultRank, 'measured and detected agree')
  assert.deepEqual(
    rows.map((r) => r.defaultRank),
    [3, 3, 2, 2, 1, 0],
    'newest first: Wizard/Magician/Beastlord 3, Ranger 3, Erudite and Beastlord 2, Ranger 2, all once, before none (was 5, 4, 3, 2, 1, 0)'
  )
})
