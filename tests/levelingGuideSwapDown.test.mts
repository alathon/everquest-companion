// levelingGuideSwapDown.test.mts — a silent loadout swap BELOW the cap (src/shared/levelingGuideSpans.ts
// `swapBetween`; owner, 2026-12-06, after the Dec 5 night): ding 35 at 21:52 in The Lair of the
// Splitpaw 2 (Adaptive), kills to 22:11, the New Sebilis hub, back in Splitpaw at 22:53 on a level-25
// loadout with no line saying so, 40 kills, ding 26 at 23:13. Before, the stretch ended in a lower ding
// below the cap and was filed nowhere. Synthetic lines at the night's timestamps.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { guideFromLog, levelLookup, levelSpans } from '../src/shared/levelingGuideLog'
import type { ProgressionSnap } from '../src/shared/progressionTypes'
import type { LevelEvent } from '../src/shared/types'

const dec5 = (h: number, mi: number, s = 0): number => new Date(2026, 11, 5, h, mi, s).getTime()

/** `n` XP lines (each a kill) every `stepS` seconds from `from`, each stating `pct`. */
function lines(from: number, n: number, stepS: number, pct: number): { ts: number; pct: number }[] {
  return Array.from({ length: n }, (_v, i) => ({ ts: from + i * stepS * 1000, pct }))
}

function snapOf(xp: { ts: number; pct: number }[], zones: [string, number, number][]): ProgressionSnap {
  const ts = xp.map((x) => x.ts)
  return {
    expTs: ts,
    expPct: xp.map((x) => x.pct),
    expFlag: xp.map(() => 0),
    killTs: ts,
    killZone: ts.map(() => 0),
    killCredit: ts.map(() => 0),
    witnessTs: [],
    recentKills: [],
    lootTs: [],
    zoneStart: zones.map((z) => z[1]),
    zoneEnd: zones.map((z) => z[2]),
    zoneName: zones.map((z) => z[0]),
    offlineStart: [],
    offlineEnd: [],
    offlineCamped: [],
    levelTs: [],
    levelValue: [],
    aaGainTs: [],
    aaGainAmount: [],
    lastTs: ts.at(-1) ?? 0,
    windowStart: 0,
    dropped: 0
  }
}

const SPLITPAW_2 = 'The Lair of the Splitpaw 2 (Adaptive)'
const SPLITPAW = 'The Lair of the Splitpaw'
const ZONES: [string, number, number][] = [
  [SPLITPAW_2, dec5(21, 41, 15), dec5(22, 11, 14)],
  [SPLITPAW, dec5(22, 11, 24), dec5(22, 23, 48)],
  ['New Sebilis Expedition', dec5(22, 23, 59), dec5(22, 52, 46)],
  [SPLITPAW, dec5(22, 52, 57), dec5(23, 26, 0)]
]

test("Dec 5: ding 35, a silent swap to a level-25 loadout, 40 kills, ding 26: the 40 kills are filed at 25", () => {
  const at35 = lines(dec5(21, 52, 47), 56, 20, 1.2) // to 22:11:07, 67% of level 35
  const at25 = lines(dec5(22, 58, 18), 40, 22, 2) // to 23:12:36, the last 80% of level 25
  const snap = snapOf([...at35, ...at25], ZONES)
  const dings: LevelEvent[] = [
    { ts: dec5(21, 20), level: 34 },
    { ts: dec5(21, 52, 31), level: 35 },
    { ts: dec5(23, 13, 42), level: 26 }
  ]
  const spans = levelSpans(dings, [], snap)
  assert.deepEqual(
    spans.filter((s) => s.t0 >= dec5(21, 52, 31)).map((s) => [s.level, s.t0, s.t1]),
    [
      [35, dec5(21, 52, 31), dec5(22, 58, 18)],
      [25, dec5(22, 58, 18), dec5(23, 13, 42)],
      [26, dec5(23, 13, 42), Infinity]
    ],
    'the swap is the 47-minute pause between the last kill at 35 and the first at 25'
  )
  const levelAt = levelLookup(spans)
  assert.equal(at25.filter((x) => levelAt(x.ts) === 25).length, 40)
  assert.equal(at35.filter((x) => levelAt(x.ts) === 35).length, 56)
  const gold = guideFromLog({ snap, dings, spends: [], loot: [], rate: 'base' }).data.gold
  const row = gold.find((r) => r[0] === SPLITPAW && r[1] === 25)
  assert.ok(Math.abs((row?.[3] ?? 0) - (39 * 22) / 3600) < 1e-9, '39 gaps of 22 s at 25 in Splitpaw')
  assert.ok((gold.find((r) => r[0] === SPLITPAW_2 && r[1] === 35)?.[3] ?? 0) > 0, 'the play before stays at 35')
})

test('a silent swap UP below the cap is the mirror: ding 26, a level-35 loadout, ding 36', () => {
  const at26 = lines(dec5(20, 0), 20, 30, 3) // 60% of level 26
  const at35 = lines(dec5(20, 40), 30, 30, 1.5) // 45%, ending in the ding to 36
  const snap = snapOf([...at26, ...at35], [[SPLITPAW, dec5(19, 0), dec5(23, 0)]])
  const dings: LevelEvent[] = [
    { ts: dec5(19, 50), level: 26 },
    { ts: dec5(20, 55), level: 36 }
  ]
  assert.deepEqual(
    levelSpans(dings, [], snap)
      .filter((s) => s.t0 >= dec5(19, 50))
      .map((s) => [s.level, s.t0]),
    [
      [26, dec5(19, 50)],
      [35, dec5(20, 40)],
      [36, dec5(20, 55)]
    ]
  )
})

test('more than two levels of stated percents between the dings (a ding missing from the log): no known level, left out', () => {
  const xp = lines(dec5(20, 0), 150, 20, 2) // 300%
  const snap = snapOf(xp, [[SPLITPAW, dec5(19, 0), dec5(23, 0)]])
  const dings: LevelEvent[] = [
    { ts: dec5(19, 59), level: 35 },
    { ts: dec5(21, 0), level: 26 }
  ]
  assert.deepEqual(
    levelSpans(dings, [], snap).map((s) => s.level),
    [34, 26]
  )
})

test('a line with no percent between the dings is a third loadout at the cap: left out, never filed at either side', () => {
  // the owner's Nov 29 to Dec 1 shape: ding 9, then Plane of Hate 4 party lines with no percent (a
  // level-50 loadout), then Plane of Fear lines stating percents and the ding to 47
  const xp = [...lines(dec5(18, 0), 30, 30, 1).map((x) => ({ ...x, pct: -1 })), ...lines(dec5(21, 0), 40, 30, 1.2)]
  const snap = snapOf(xp, [[SPLITPAW, dec5(17, 0), dec5(23, 0)]])
  snap.expFlag = xp.map((x) => (x.pct < 0 ? 3 : 0))
  const dings: LevelEvent[] = [
    { ts: dec5(17, 30), level: 9 },
    { ts: dec5(21, 30), level: 47 }
  ]
  assert.deepEqual(
    levelSpans(dings, [], snap).map((s) => s.level),
    [8, 47]
  )
})

test("the longest pause and the change in percent per kill disagree: left out (the owner's Aug 16 to 17 shape)", () => {
  // ding 24, Befallen at 1.9% a kill, a pause, The Estate of Unrest at 0.05% (a high loadout), a
  // night's logout, The Ruins of Old Paineel at 0.6%, ding 45: the night is the longest pause, but the
  // percents change at the first pause
  const xp = [...lines(dec5(18, 0), 40, 60, 1.9), ...lines(dec5(19, 30), 60, 60, 0.05), ...lines(dec5(23, 0), 40, 60, 0.6)]
  const snap = snapOf(xp, [[SPLITPAW, dec5(17, 0), dec5(23, 59)]])
  const dings: LevelEvent[] = [
    { ts: dec5(17, 55), level: 24 },
    { ts: dec5(23, 45), level: 45 }
  ]
  assert.deepEqual(
    levelSpans(dings, [], snap).map((s) => s.level),
    [23, 45]
  )
})
