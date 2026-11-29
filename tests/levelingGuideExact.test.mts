// levelingGuideExact.test.mts — the Leveling guide over the engine's exact columns (2026-11-28):
// XP event boosts by the bonus bit (src/shared/levelingGuideXp.ts), crawls from completion lines
// (levelingGuideClimbs.ts playerCrawls), each climb's penalty measured from XP per kill
// (levelingGuideMeasure.ts).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { xpBoosts, EXP_BONUS } from '../src/shared/levelingGuideXp'
import { playerCrawls, guideClimbs } from '../src/shared/levelingGuideClimbs'
import { dropCapped, measureFactor } from '../src/shared/levelingGuideMeasure'
import type { ProgressionSnap } from '../src/shared/progressionTypes'
import type { AASpendEvent, LevelEvent } from '../src/shared/types'

const MIN = 60_000
const OCT = new Date(2026, 9, 1, 12).getTime()
const NOV = new Date(2026, 10, 27, 12).getTime() // inside the Nov 25-30 +10% event
const SEP = new Date(2026, 8, 5, 12).getTime() // inside the Sep 3-7 +25% event

function snap(over: Partial<ProgressionSnap>): ProgressionSnap {
  return {
    expTs: [], expPct: [], expFlag: [], killTs: [], killZone: [], killCredit: [], witnessTs: [], recentKills: [],
    lootTs: [], zoneStart: [], zoneEnd: [], zoneName: [], offlineStart: [], offlineEnd: [], offlineCamped: [],
    levelTs: [], levelValue: [], aaGainTs: [], aaGainAmount: [], lastTs: OCT + 10_000 * MIN, windowStart: 0, dropped: 0,
    ...over
  }
}

test('XP events: a bonus line is divided by its event; a plain line only where the window has no bonus line', () => {
  const b = xpBoosts(snap({ expTs: [NOV, NOV + MIN, SEP, OCT], expFlag: [EXP_BONUS, 0, 0, EXP_BONUS] }))
  assert.equal(b.factor(NOV, EXP_BONUS), 1.1)
  assert.equal(b.factor(NOV + MIN, 0), 1) // the Nov window has bonus lines: a plain line there is plain
  assert.equal(b.factor(SEP, 0), 1.25) // the Sep window has none (folded before the bit): dates decide
  assert.equal(b.factor(OCT, EXP_BONUS), 1) // a bonus outside every known event is left as recorded...
  assert.equal(b.unknown, 1) // ...and counted
  assert.equal(b.unknownFirst, OCT)
})

test('crawls: each completion timed from entering its zone; a task update marks it counted, a held line held', () => {
  const s = snap({
    zoneStart: [OCT, OCT + 30 * MIN, OCT + 60 * MIN],
    zoneEnd: [OCT + 30 * MIN, OCT + 60 * MIN, 0],
    zoneName: ['Kedge Keep', 'West Freeport', "Nagafen's Lair"],
    crawlTs: [OCT + 20 * MIN, OCT + 74 * MIN, OCT + 90 * MIN],
    tokenTs: [OCT + 20 * MIN, OCT + 74 * MIN + 1000, OCT + 90 * MIN],
    tokenStep: ['updated', 'held', 'given']
  })
  const c = playerCrawls(s, [])
  assert.equal(c.exact, true)
  assert.deepEqual([c.runs, c.counted, c.held, c.tokens], [3, 1, 1, 1])
  assert.deepEqual(c.rows, [
    ['Kedge Keep', 1, 20],
    ["Nagafen's Lair", 2, 22]
  ])
  // A snapshot from before the completion column falls back to the Reward Chest proxy.
  const old = playerCrawls(snap({ zoneStart: [OCT], zoneEnd: [0], zoneName: ['Kedge Keep'] }), [{ ts: OCT + 15 * MIN, item: 'x', source: 'Reward Chest' }])
  assert.equal(old.exact, false)
  assert.deepEqual(old.rows, [['Kedge Keep', 1, 15]])
})

const kill = (mob: string, level: number, pct: number) => ({ key: `${mob}|${String(level)}|Befallen`, pct })

test('measure: the +10% step with the most exact pairs wins with a clear margin; capped kills are left out', () => {
  const ref = [kill('a ghoul', 11, 5.5), kill('a ghoul', 11, 6.6), kill('a rat', 11, 2.2), kill('a skeleton', 12, 4.4)]
  const climb = [kill('a ghoul', 11, 5), kill('a ghoul', 11, 6), kill('a rat', 11, 2), kill('a skeleton', 12, 4)]
  const few = measureFactor(ref, climb)
  assert.equal(few.factor, null) // 4 pairs on x1.10: under the bar
  const many = (list: typeof ref, n: number) => Array.from({ length: n }, () => list).flat()
  const m = measureFactor(many(ref, 3), many(climb, 3))
  assert.equal(m.factor, 1.1)
  assert.ok(m.matches >= 10 && m.runnerUp * 3 <= m.matches)
  // The same percent from two different mobs at one level is the cap: it says nothing.
  const capped = dropCapped([kill('a ghoul', 11, 9.36), kill('a rat', 11, 9.36), kill('a ghoul', 11, 5)])
  assert.deepEqual(capped.map((k) => k.pct), [5])
  // A reference at +20% scales the ratio: x1.3 / x1.2 pairs read as +30%.
  const r20 = measureFactor(many([kill('a ghoul', 11, 6.5)], 4), many([kill('a ghoul', 11, 6)], 4), 1.2)
  assert.equal(r20.factor, 1.3)
})

test('measure: a stronger ratio off the steps is reported beside the step, never as the factor', () => {
  const ref = Array.from({ length: 12 }, () => kill('a ghoul', 11, 11))
  const climb = [...Array.from({ length: 2 }, () => kill('a ghoul', 11, 10)), ...Array.from({ length: 3 }, () => kill('a ghoul', 11, 8.75))]
  const m = measureFactor(ref, climb)
  assert.equal(m.factor, 1.1) // 24 pairs on x1.10
  assert.deepEqual(m.offStep, { ratio: 1.257, pairs: 36 }) // 11 / 8.75
})

test('climbs: the measured penalty sits beside the detected one, from the per-kill columns', () => {
  const R = OCT + 1000 * MIN
  const spends: AASpendEvent[] = [
    { ts: R, ability: 'Race Reincarnation: Iksar', cost: 0 },
    { ts: R, ability: 'Class Reincarnation: Warrior', cost: 0 }
  ]
  const levels: LevelEvent[] = [{ ts: OCT, level: 11 }, { ts: OCT + 900 * MIN, level: 12 }, { ts: R + MIN, level: 2 }, { ts: R + 2 * MIN, level: 11 }]
  // 12 reference kills at level 11 paying 5.5, 12 in the climb (after its ding to 11) paying 5.
  const ref = Array.from({ length: 12 }, (_v, i) => OCT + (10 + i) * MIN)
  const clm = Array.from({ length: 12 }, (_v, i) => R + (10 + i) * MIN)
  const s = snap({
    zoneStart: [OCT - MIN],
    zoneEnd: [0],
    zoneName: ['Befallen'],
    killTs: [...ref, ...clm],
    killZone: [...ref, ...clm].map(() => 0),
    killCredit: [...ref, ...clm].map(() => 0),
    killName: [...ref, ...clm].map(() => 0),
    killNames: ['a ghoul'],
    killExpPct: [...ref.map(() => 5.5), ...clm.map(() => 5)],
    killExpFlag: [...ref, ...clm].map(() => 0),
    lastTs: R + 100 * MIN
  })
  const rows = guideClimbs({ levels, spends, snap: s }, {})
  const climb = rows.find((r) => r.ts === R)
  assert.equal(climb?.measured?.factor, 1.1)
  assert.equal(climb?.measuredRank, 1)
  assert.equal(climb?.defaultRank, 1)
  assert.equal(rows.find((r) => r.ts === null)?.measured, null)
  // Without the per-kill columns nothing is measured.
  const bare = guideClimbs({ levels, spends, snap: snap({ zoneStart: [OCT - MIN], zoneEnd: [0], zoneName: ['Befallen'] }) }, {})
  assert.equal(bare.find((r) => r.ts === R)?.measured, null)
})
