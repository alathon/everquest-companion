// levelingGuideLog.test.mts — the Leveling guide's rows from the player's own log
// (src/shared/levelingGuideLog.ts): active time, solo/group, a ding split by XP percent, base rate
// (reincarnation and XP events), the level a farm row is filed at, kept loot priced from instant
// sales, motes.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  activeGaps,
  guideFromLog,
  guideLogHasData,
  instantSales,
  levelSpans,
  reincarnationMultiplier,
  reincarnationsBefore,
  xpEventFactor,
  type GuideLogInput
} from '../src/shared/levelingGuideLog'
import { buildGuide, routeBands } from '../src/shared/levelingGuide'
import type { ProgressionSnap } from '../src/shared/progressionTypes'
import type { AASpendEvent, LevelEvent, LootEvent } from '../src/shared/types'

const MIN = 60_000
const T0 = new Date(2026, 9, 1, 12).getTime() // Oct 1: no XP event

interface Sample {
  t: number
  pct?: number
  party?: boolean
  kill?: boolean
}

/** A snapshot from XP samples (minutes after T0), zone intervals and coin. */
function snapOf(o: {
  samples: Sample[]
  zones: [string, number, number][]
  coin?: [number, number, string][]
  offline?: [number, number][]
  base?: number
}): ProgressionSnap {
  const base = o.base ?? T0
  const at = (m: number): number => base + m * MIN
  const s = [...o.samples].sort((a, b) => a.t - b.t)
  const kills = s.filter((x) => x.kill !== false)
  return {
    expTs: s.map((x) => at(x.t)),
    expPct: s.map((x) => x.pct ?? -1),
    expFlag: s.map((x) => (x.pct === undefined ? 1 : 0) | (x.party === true ? 2 : 0)),
    killTs: kills.map((x) => at(x.t)),
    killZone: kills.map(() => 0),
    killCredit: kills.map(() => 0),
    witnessTs: [],
    recentKills: [],
    lootTs: [],
    zoneStart: o.zones.map((z) => at(z[1])),
    zoneEnd: o.zones.map((z) => at(z[2])),
    zoneName: o.zones.map((z) => z[0]),
    offlineStart: (o.offline ?? []).map((x) => at(x[0])),
    offlineEnd: (o.offline ?? []).map((x) => at(x[1])),
    offlineCamped: (o.offline ?? []).map(() => 1),
    levelTs: [],
    levelValue: [],
    aaGainTs: [],
    aaGainAmount: [],
    coinTs: (o.coin ?? []).map((c) => at(c[0])),
    coinCopper: (o.coin ?? []).map((c) => c[1]),
    coinSold: (o.coin ?? []).map((c) => c[2]),
    lastTs: at(Math.max(0, ...s.map((x) => x.t))),
    windowStart: 0,
    dropped: 0
  }
}

/** XP samples every 2 minutes from `from` to `to`, each `pct`. */
function every2(from: number, to: number, pct: number, party = false): Sample[] {
  const out: Sample[] = []
  for (let t = from; t <= to; t += 2) out.push({ t, pct, party })
  return out
}

const ding = (m: number, level: number, base = T0): LevelEvent => ({ ts: base + m * MIN, level })

function input(p: Partial<GuideLogInput> & { snap: ProgressionSnap }): GuideLogInput {
  return { dings: [], spends: [], loot: [], rate: 'base', ...p }
}

test('active time: gaps of 10 minutes or less, inside one zone, not across a logout', () => {
  const snap = snapOf({
    samples: [{ t: 0 }, { t: 5 }, { t: 30 }, { t: 32 }, { t: 41 }, { t: 43 }, { t: 60 }, { t: 62 }],
    zones: [
      ['A', -10, 40],
      ['B', 40, 100]
    ]
  })
  const gaps = activeGaps(snap)
  // 0-5 and 30-32 in A; 32-41 crosses into B; 43-60 is over 10 minutes
  assert.deepEqual(
    gaps.map((g) => [g.zone, g.ms / MIN]),
    [
      ['A', 5],
      ['A', 2],
      ['B', 2],
      ['B', 2]
    ]
  )
  const snap2 = snapOf({ samples: [{ t: 0 }, { t: 4 }], zones: [['A', -1, 10]], offline: [[1, 3]] })
  assert.equal(activeGaps(snap2).length, 0)
})

test('a ding to the next level is one level, split by XP percent across zones and modes', () => {
  const snap = snapOf({
    samples: [...every2(2, 30, 2), ...every2(42, 60, 3, true)],
    zones: [
      ['A', -10, 40],
      ['B', 40, 100]
    ]
  })
  const log = guideFromLog(input({ snap, dings: [ding(0, 10), ding(60, 11)] }))
  assert.equal(log.levelsMeasured, 1)
  const a = log.data.levels.find((r) => r[0] === 'A')
  const b = log.data.levels.find((r) => r[0] === 'B')
  // A: 15 samples x 2% = 30; B: 10 x 3% = 30 -> half a level each
  assert.deepEqual([a?.[1], a?.[2], a?.[3]], [11, 'S', 0.5])
  assert.deepEqual([b?.[1], b?.[2], b?.[3]], [11, 'G', 0.5])
  assert.equal(a?.[4], 28 / 60)
  assert.equal(b?.[4], 18 / 60)
  assert.ok(guideLogHasData(log))
})

test('a ding that is not one above the previous is not measured; a ding to 2 after a reincarnation is', () => {
  const snap = snapOf({ samples: every2(2, 120, 1), zones: [['A', -10, 200]] })
  const reinc: AASpendEvent[] = [
    { ts: T0 + 61 * MIN, ability: 'Race Reincarnation: Iksar', cost: 0 },
    { ts: T0 + 61 * MIN, ability: 'Class Reincarnation: Warrior', cost: 0 }
  ]
  const log = guideFromLog(input({ snap, dings: [ding(0, 30), ding(30, 12), ding(60, 13), ding(90, 2), ding(120, 3)], spends: reinc, rate: 'raw' }))
  assert.deepEqual(
    log.data.levels.map((r) => r[1]).sort((x, y) => x - y),
    [2, 3, 13]
  )
})

test('base rate: x1.1 per reincarnation before the climb, XP-event samples divided by the boost', () => {
  const spends: AASpendEvent[] = [
    { ts: T0 - 10 * MIN, ability: 'Race Reincarnation: Iksar', cost: 0 },
    { ts: T0 - 10 * MIN, ability: 'Class Reincarnation: Warrior', cost: 0 }
  ]
  const snap = snapOf({ samples: every2(2, 60, 2), zones: [['A', -100, 200]] })
  const dings = [ding(-5, 2), ding(0, 3), ding(60, 4)]
  const base = guideFromLog(input({ snap, dings, spends })).data.levels.find((r) => r[1] === 4)
  const raw = guideFromLog(input({ snap, dings, spends, rate: 'raw' })).data.levels.find((r) => r[1] === 4)
  assert.equal(raw?.[3], 1)
  assert.ok(Math.abs((base?.[3] ?? 0) - 1.1) < 1e-9)
  const nov = new Date(2026, 10, 27, 12).getTime()
  const evSnap = snapOf({ samples: every2(2, 60, 2), zones: [['A', -100, 200]], base: nov })
  const ev = guideFromLog(input({ snap: evSnap, dings: [ding(0, 10, nov), ding(60, 11, nov)] })).data.levels[0]
  assert.ok(Math.abs((ev?.[3] ?? 0) - 1 / 1.1) < 1e-9)
  assert.equal(xpEventFactor(new Date(2026, 8, 5).getTime()), 1.25)
  assert.equal(xpEventFactor(T0), 1)
  assert.equal(reincarnationMultiplier(3), 1.3)
  assert.equal(reincarnationMultiplier(40), 4)
})

test('a level that took over 6 hours is dropped', () => {
  const samples: Sample[] = []
  for (let t = 0; t <= 400; t += 5) samples.push({ t, pct: 0.25 })
  const log = guideFromLog(input({ snap: snapOf({ samples, zones: [['A', -1, 500]] }), dings: [ding(-1, 10), ding(400, 11)] }))
  assert.equal(log.levelsMeasured, 0)
})

test('farm rows are filed at the level the player was at; a drop from the cap splits at the first stated percent', () => {
  const samples: Sample[] = [{ t: 10 }, { t: 12 }, { t: 14 }, { t: 30, pct: 5 }, { t: 32, pct: 5 }, { t: 34, pct: 5 }]
  const snap = snapOf({ samples, zones: [['A', -1, 100]] })
  const spans = levelSpans([ding(0, 50), ding(40, 12)], [], snap)
  assert.deepEqual(
    spans.map((s) => s.level),
    [49, 50, 11, 12]
  )
  assert.equal(spans[1]?.t1, T0 + 30 * MIN)
  // below the cap, a lower ding with no reincarnation says nothing about when: left out
  assert.deepEqual(
    levelSpans([ding(0, 30), ding(40, 12)], [], snap).map((s) => s.level),
    [29, 12]
  )
})

test('gold: corpse and auto-sold coin, merchant sales left out, kept loot at best-vendor price', () => {
  const snap = snapOf({
    samples: every2(2, 30, 1),
    zones: [['A', -1, 100]],
    coin: [
      [4, 5000, ''],
      [6, 30, ''],
      [8, 99999, 'Sword']
    ]
  })
  const loot: LootEvent[] = [
    { ts: T0 + 6 * MIN, item: 'Rusty Dagger', disposition: 'sold' },
    { ts: T0 + 10 * MIN, item: 'Rusty Dagger', count: 2 },
    { ts: T0 + 12 * MIN, item: 'Unpriced Thing' },
    { ts: T0 + 14 * MIN, item: 'Mote of Major Potential', count: 2 },
    { ts: T0 + 16 * MIN, item: 'Fragment of Minor Potential' }
  ]
  assert.equal(instantSales(snap, loot).get('rusty dagger'), 30)
  const log = guideFromLog(input({ snap, dings: [ding(0, 20)], loot }))
  const row = log.data.gold.find((r) => r[0] === 'A' && r[1] === 20)
  assert.equal(row?.[2], 'S')
  assert.ok(Math.abs((row?.[3] ?? 0) - 28 / 60) < 1e-9)
  assert.ok(Math.abs((row?.[4] ?? 0) - 5.03) < 1e-9) // 5,030 copper
  assert.equal(row?.[5], 0.08) // 2 x 40 copper: sale 30, base 42, vendor 40
  assert.deepEqual(log.data.motes, [['A', 20, 2]])
  const t = buildGuide(log.data, { view: 'potential', pick: 'A', by: 5, kept: true })
  assert.equal(t.best.get('20-25')?.motes, 2)
})

test('since is the first XP sample; an empty log has nothing to rank', () => {
  const empty = snapOf({ samples: [], zones: [] })
  const log = guideFromLog(input({ snap: empty }))
  assert.equal(log.since, null)
  assert.equal(guideLogHasData(log), false)
  assert.deepEqual(routeBands(log.data.levels, 'A').bands, [])
  const one = guideFromLog(input({ snap: snapOf({ samples: [{ t: 3, pct: 1 }], zones: [['A', 0, 9]] }) }))
  assert.equal(one.since, T0 + 3 * MIN)
})

test('reincarnations before an instant: the stated rank counts ones older than the record', () => {
  const done = reincarnationsBefore([
    { ts: 1000, rank: 3 },
    { ts: 2000, rank: null }
  ])
  assert.equal(done(500), 2) // before the first in the record: its rank minus one
  assert.equal(done(1000), 2) // its own second is the old climb's
  assert.equal(done(1500), 3)
  assert.equal(done(2500), 4) // a later one with no rank is one more
  assert.equal(reincarnationsBefore([])(5), 0)
  assert.equal(reincarnationsBefore([{ ts: 10, rank: null }])(5), 0)
})

test('a climb penalty edit replaces the rule for that climb; the next-climb rate divides by its multiplier', () => {
  const spends: AASpendEvent[] = [
    { ts: T0 - 10 * MIN, ability: 'Race Reincarnation: Iksar', cost: 0 },
    { ts: T0 - 10 * MIN, ability: 'Class Reincarnation: Warrior 2', cost: 0, rank: 2 }
  ]
  const snap = snapOf({ samples: every2(2, 60, 2), zones: [['A', -100, 200]] })
  const dings = [ding(-5, 2), ding(0, 3), ding(60, 4)]
  const lv = (p: Partial<GuideLogInput>): number => guideFromLog(input({ snap, dings, spends, ...p })).data.levels.find((r) => r[1] === 4)?.[3] ?? 0
  assert.ok(Math.abs(lv({}) - 1.2) < 1e-9) // rank 2 stated: x1.2
  assert.ok(Math.abs(lv({ climbRanks: { [String(T0 - 10 * MIN)]: 0 } }) - 1) < 1e-9)
  assert.ok(Math.abs(lv({ rate: 'next', nextClimb: 1.2 }) - 1) < 1e-9)
  assert.ok(Math.abs(lv({ rate: 'base', nextClimb: 1.2 }) - 1.2) < 1e-9) // only 'next' divides
})
