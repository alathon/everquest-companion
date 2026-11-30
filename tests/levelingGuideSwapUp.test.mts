// levelingGuideSwapUp.test.mts — the silent swap UP before a reincarnation (src/shared/
// levelingGuideLog.ts `swapUpAt`): a reincarnation needs a level-50 loadout, so play after a lower
// last ding is at the cap from the swap on (owner, 2026-11-29: Nov 8 and 11 Hate 4 (Refined) filed
// at 20, Nov 24 Permafrost Caverns - Group filed at 36). Synthetic lines at the owner's timestamps.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { guideFromLog, levelSpans } from '../src/shared/levelingGuideLog'
import type { ProgressionSnap } from '../src/shared/progressionTypes'
import type { AASpendEvent, LevelEvent, LootEvent } from '../src/shared/types'

const at = (month: number, day: number, h: number, mi: number): number => new Date(2026, month, day, h, mi).getTime()
const nov = (day: number, h: number, mi: number): number => at(10, day, h, mi)

interface Line {
  ts: number
  pct: number | null
  party: boolean
}

/** XP lines every minute from `from` to `to`, each stating `pct` (null: no percent). */
function lines(from: number, to: number, pct: number | null, party: boolean): Line[] {
  const out: Line[] = []
  for (let t = from; t <= to; t += 60_000) out.push({ ts: t, pct, party })
  return out
}

function snapOf(xp: Line[], zones: [string, number, number][], offline: [number, number][]): ProgressionSnap {
  const s = [...xp].sort((a, b) => a.ts - b.ts)
  const ts = s.map((x) => x.ts)
  return {
    expTs: ts,
    expPct: s.map((x) => x.pct ?? -1),
    expFlag: s.map((x) => (x.pct === null ? 1 : 0) | (x.party ? 2 : 0)),
    killTs: ts,
    killZone: ts.map(() => 0),
    killCredit: ts.map(() => 0),
    witnessTs: [],
    recentKills: [],
    lootTs: [],
    zoneStart: zones.map((z) => z[1]),
    zoneEnd: zones.map((z) => z[2]),
    zoneName: zones.map((z) => z[0]),
    offlineStart: offline.map((o) => o[0]),
    offlineEnd: offline.map((o) => o[1]),
    offlineCamped: offline.map(() => 1),
    levelTs: [],
    levelValue: [],
    aaGainTs: [],
    aaGainAmount: [],
    lastTs: ts.at(-1) ?? 0,
    windowStart: 0,
    dropped: 0
  }
}

const reincAt = (ts: number, rank: number): AASpendEvent[] => [
  { ts, ability: `Race Reincarnation: Iksar ${String(rank)}`, cost: 0 },
  { ts, ability: `Class Reincarnation: Warrior ${String(rank)}`, cost: 0, rank }
]
const mote = (ts: number): LootEvent => ({ ts, item: 'Mote of Major Potential' })
const hate = 'The Plane of Hate 4 (Refined)'

test('20 on Nov 7, then Nektropos and Hate 4 on no-percent lines before the Nov 12 reincarnation: at the cap from the first such line', () => {
  const xp = [
    ...lines(nov(7, 22, 30), nov(7, 22, 37), 14, false), // the climb to 20
    ...lines(nov(7, 22, 45), nov(8, 0, 7), null, true), // Nektropos Castle, party, no percent
    ...lines(nov(8, 1, 56), nov(8, 2, 48), null, false), // Hate 4, solo, no percent
    ...lines(nov(11, 23, 16), nov(11, 23, 55), 2.2, false), // Hate 4 again: the cap states a percent
    ...lines(nov(12, 18, 10), nov(12, 18, 18), 13, false) // the new climb
  ]
  const snap = snapOf(
    xp,
    [
      ['Permafrost Keep 4 (Refined)', nov(7, 22, 0), nov(7, 22, 44)],
      ['Nektropos Castle', nov(7, 22, 44), nov(8, 0, 8)],
      [hate, nov(8, 1, 55), nov(8, 2, 50)],
      [hate, nov(11, 23, 15), nov(11, 23, 56)],
      ['Crushbone', nov(12, 18, 9), 0]
    ],
    [
      [nov(8, 0, 8), nov(8, 1, 55)],
      [nov(8, 2, 50), nov(11, 23, 15)]
    ]
  )
  const dings: LevelEvent[] = [{ ts: nov(7, 22, 30), level: 19 }, { ts: nov(7, 22, 37), level: 20 }, { ts: nov(12, 18, 18), level: 2 }]
  const spends = reincAt(nov(12, 18, 8), 1)
  const spans = levelSpans(dings, [nov(12, 18, 8)], snap)
  const at20 = spans.find((s) => s.t0 === nov(7, 22, 37))
  assert.equal(at20?.level, 20)
  assert.equal(at20?.t1, nov(7, 22, 45), 'the first no-percent line is the swap')
  assert.equal(spans.find((s) => s.t0 === nov(7, 22, 45))?.level, 50)
  const loot = [mote(nov(8, 2, 10)), mote(nov(8, 2, 30)), mote(nov(11, 23, 30))]
  const motes = guideFromLog({ snap, dings, spends, loot, rate: 'base' }).data.motes
  assert.deepEqual(motes, [[hate, 50, 3, 'S']])
})

test('36 on Nov 23, a login on Nov 24 and Permafrost Caverns - Group on stated party lines before the Nov 25 reincarnation: at the cap from the login', () => {
  const caverns = 'The Permafrost Caverns - Group 4 (Refined)'
  const xp = [...lines(nov(23, 23, 10), nov(23, 23, 18), 12, false), ...lines(nov(24, 19, 15), nov(24, 19, 29), 0.64, true)]
  const snap = snapOf(
    xp,
    [
      ['Kaesora', nov(23, 23, 0), nov(23, 23, 20)],
      [caverns, nov(24, 19, 14), 0]
    ],
    [[nov(23, 23, 20), nov(24, 19, 10)]]
  )
  const dings: LevelEvent[] = [{ ts: nov(23, 23, 10), level: 35 }, { ts: nov(23, 23, 18), level: 36 }]
  const spends = reincAt(nov(25, 20, 44), 3)
  const spans = levelSpans(dings, [nov(25, 20, 44)], snap)
  assert.deepEqual(
    spans.filter((s) => s.t0 >= nov(23, 23, 18)).map((s) => [s.level, s.t0]),
    [
      [36, nov(23, 23, 18)],
      [50, nov(24, 19, 10)],
      [1, nov(25, 20, 44)]
    ]
  )
  const gold = guideFromLog({ snap, dings, spends, loot: [], rate: 'base' }).data.gold
  assert.ok(gold.some((g) => g[0] === caverns && g[1] === 50 && g[3] > 0))
  assert.ok(!gold.some((g) => g[0] === caverns && g[1] === 36))
})

test('play that earns XP fitting the lower level, with no login, stays at the ding; past 100% stated it is the cap', () => {
  const xp = [...lines(nov(5, 20, 0), nov(5, 20, 10), 10, false), ...lines(nov(5, 20, 11), nov(5, 20, 30), 4, false)]
  const snap = snapOf(xp, [['Crushbone', nov(5, 19, 0), 0]], [])
  const dings: LevelEvent[] = [{ ts: nov(5, 20, 10), level: 12 }]
  // 20 lines of 4%: 80%, under a level, so the stretch to the reincarnation stays at 12
  assert.deepEqual(
    levelSpans(dings, [nov(5, 21, 0)], snap).map((s) => s.level),
    [11, 12, 1]
  )
  // 5% a line: the 21st line passes 100%, where the lower loadout would have dinged
  const more = snapOf([...lines(nov(5, 20, 11), nov(5, 20, 40), 5, false)], [['Crushbone', nov(5, 19, 0), 0]], [])
  const spans = levelSpans(dings, [nov(5, 21, 0)], more)
  assert.deepEqual(
    spans.map((s) => s.level),
    [11, 12, 50, 1]
  )
  assert.equal(spans[2]?.t0, nov(5, 20, 31))
  // at the cap already: nothing to swap up to
  assert.deepEqual(
    levelSpans([{ ts: nov(5, 20, 10), level: 50 }], [nov(5, 21, 0)], snap).map((s) => s.level),
    [49, 50, 1]
  )
})
