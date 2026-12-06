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
  ownXp,
  reincarnationMultiplier,
  xpEventFactor,
  type GuideLogInput
} from '../src/shared/levelingGuideLog'
import { buildGuide, farmRange, routeBands } from '../src/shared/levelingGuide'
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
  // below the cap (since 2026-12-06, the silent swap down): at the longest pause between experience
  // lines inside the 100% bounds, here 14 to 30 minutes
  const below = levelSpans([ding(0, 30), ding(40, 12)], [], snap)
  assert.deepEqual(
    below.map((s) => s.level),
    [29, 30, 11, 12]
  )
  assert.equal(below[1]?.t1, T0 + 30 * MIN)
})

test('from Rulers of Kunark the cap a drop splits at is 55, judged on the day of the ding (owner, 2026-11-29)', () => {
  const base = new Date(2026, 11, 9, 12).getTime()
  const samples: Sample[] = [{ t: 10 }, { t: 12 }, { t: 14 }, { t: 30, pct: 5 }, { t: 32, pct: 5 }, { t: 34, pct: 5 }]
  const snap = snapOf({ samples, zones: [['A', -1, 100]], base })
  // 50 is no longer the cap: a swap below it, at the longest pause (14 to 30 minutes)
  assert.deepEqual(
    levelSpans([ding(0, 50, base), ding(40, 12, base)], [], snap).map((s) => [s.level, s.t1]),
    [
      [49, base],
      [50, base + 30 * MIN],
      [11, base + 40 * MIN],
      [12, Infinity]
    ]
  )
  const spans = levelSpans([ding(0, 55, base), ding(40, 12, base)], [], snap)
  assert.deepEqual(
    spans.map((s) => s.level),
    [54, 55, 11, 12]
  )
  assert.equal(spans[1]?.t1, base + 30 * MIN)
})

test('every level-50 period counts at the cap: a cap that states percents keeps its night until the swap (owner, 2026-11-29)', () => {
  // The owner's three level-50 periods, from their log's timestamps (synthetic lines): 50 on Nov 17,
  // reincarnation Nov 18; 50 on Nov 22, four hours of Hate 4 on `(0.943%)` party lines, logged out,
  // 29 on another loadout on Nov 23; reincarnation Nov 25; 50 again on Nov 28.
  const base = new Date(2026, 10, 17).getTime()
  const m = (day: number, h: number, mi: number, s = 0): number => (new Date(2026, 10, day, h, mi, s).getTime() - base) / MIN
  const hate = 'The Plane of Hate 4 (Refined)'
  const each = (from: number, to: number, o: { step: number; pct: number; party: boolean }): Sample[] => {
    const out: Sample[] = []
    for (let t = from; t <= to; t += o.step) out.push({ t, pct: o.pct, party: o.party })
    return out
  }
  const samples = [
    ...each(m(17, 22, 15), m(17, 23, 15), { step: 1, pct: 0.9, party: true }), // A: at 50
    ...each(m(18, 21, 55), m(18, 22, 2), { step: 1, pct: 5, party: false }), // after the reincarnation
    ...each(m(22, 20, 16), m(22, 23, 59), { step: 1, pct: 0.943, party: true }), // B: at 50, a stated percent on every line
    ...each(m(23, 21, 20), m(23, 22, 0), { step: 2, pct: 4, party: false }), // the level-28 loadout: 84% to its ding
    ...each(m(28, 23, 30), m(29, 0, 30), { step: 1, pct: 0.9, party: true }) // C: at 50
  ]
  const snap = snapOf({
    samples,
    zones: [
      [hate, m(17, 22, 12), m(18, 0, 0)],
      ['Crushbone', m(18, 21, 54), m(18, 22, 30)],
      [hate, m(22, 20, 15, 27), m(23, 0, 0)],
      ['North Kaladim', m(23, 21, 8, 52), m(23, 23, 0)],
      [hate, m(28, 23, 29), m(29, 1, 0)]
    ],
    offline: [[m(23, 0, 1), m(23, 21, 8, 52)]],
    base
  })
  const dings = [
    ding(m(17, 22, 10, 27), 50, base),
    ding(m(18, 22, 2, 48), 2, base),
    ding(m(22, 17, 53, 11), 49, base),
    ding(m(22, 19, 26, 7), 50, base),
    ding(m(23, 22, 1, 38), 29, base),
    ding(m(25, 21, 3, 31), 2, base),
    ding(m(28, 22, 59, 33), 49, base),
    ding(m(28, 23, 28, 8), 50, base)
  ]
  const spends: AASpendEvent[] = [
    { ts: base + m(18, 21, 51, 42) * MIN, ability: 'Race Reincarnation: Iksar', cost: 0 },
    { ts: base + m(18, 21, 51, 42) * MIN, ability: 'Class Reincarnation: Warrior 2', cost: 0, rank: 2 },
    { ts: base + m(25, 20, 44, 14) * MIN, ability: 'Race Reincarnation: Iksar 2', cost: 0 },
    { ts: base + m(25, 20, 44, 14) * MIN, ability: 'Class Reincarnation: Warrior 3', cost: 0, rank: 3 }
  ]
  const mote = (day: number, h: number, mi: number, s = 0): LootEvent => ({ ts: base + m(day, h, mi, s) * MIN, item: 'Mote of Major Potential' })
  const loot: LootEvent[] = [
    ...[20, 30, 40, 50, 60].map((k) => mote(17, 22, 10 + k)),
    mote(22, 20, 19, 32),
    ...Array.from({ length: 15 }, (_, k) => mote(22, 20, 23 + 4 * k)),
    mote(22, 21, 32, 13),
    mote(23, 21, 40), // on the level-28 loadout
    ...[35, 45, 55, 65, 75, 85].map((k) => mote(28, 23, k))
  ]
  const log = guideFromLog(input({ snap, dings, spends, loot }))
  const motesAt = (zone: string, level: number): number | undefined =>
    log.data.motes.filter((r) => r[0] === zone && r[1] === level).reduce<number | undefined>((a, r) => (a ?? 0) + r[2], undefined)
  assert.equal(motesAt(hate, 50), 5 + 17 + 6, 'all three level-50 periods are summed')
  assert.equal(motesAt(hate, 28), undefined, 'none of the Nov 22 night is filed at the next loadout')
  assert.equal(motesAt('North Kaladim', 28), 1)
  const hours = log.data.gold.filter((r) => r[0] === hate && r[1] === 50).reduce((a, r) => a + r[3], 0)
  assert.ok(Math.abs(hours - (60 + 223 + 60) / 60) < 0.02, `hours at 50: ${String(hours)}`)
  const t = buildGuide(log.data, { view: 'potential', pick: 'A', by: 5, kept: true })
  assert.equal(t.best.get(farmRange(50, 5))?.zone, hate)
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
  assert.deepEqual(log.data.motes, [['A', 20, 2, 'S']])
  const t = buildGuide(log.data, { view: 'potential', pick: 'A', by: 5, kept: true, minDrops: 0 }) // "any": 2 is under MIN_DROPS
  assert.equal(t.best.get('20-25')?.motes, 2)
})

test('kept loot sold to a merchant counts at its sale, oldest copy first; unsold loot keeps the instant price (owner, 2026-12-06)', () => {
  // Malkil's shape: jewellery that never auto-sold, sold by hand in town later; before, worth nothing
  const snap = snapOf({
    samples: every2(2, 30, 1),
    zones: [
      ['Refined', -1, 40],
      ['Town', 40, 100]
    ],
    coin: [
      [6, 30, ''],
      [50, 12000, 'Gold Ring'],
      [51, 9000, 'Jade Earring']
    ]
  })
  const loot: LootEvent[] = [
    { ts: T0 + 6 * MIN, item: 'Rusty Dagger', disposition: 'sold' },
    { ts: T0 + 10 * MIN, item: 'Gold Ring' },
    { ts: T0 + 12 * MIN, item: 'Gold Ring' },
    { ts: T0 + 14 * MIN, item: 'Jade Earring', count: 3 },
    { ts: T0 + 16 * MIN, item: 'Rusty Dagger' }
  ]
  const log = guideFromLog(input({ snap, dings: [ding(0, 20)], loot }))
  const row = log.data.gold.find((r) => r[0] === 'Refined' && r[1] === 20)
  // the first Gold Ring at its sale (12,000), the second unsold and never auto-sold (nothing), the
  // Jade Earring stack at its one sale (9,000), the Rusty Dagger at its instant price (40)
  assert.ok(Math.abs((row?.[5] ?? 0) - 21.04) < 1e-9)
  assert.ok(Math.abs((row?.[4] ?? 0) - 0.03) < 1e-9, 'merchant sales are never coin')
  assert.equal(log.data.gold.find((r) => r[0] === 'Town')?.[5] ?? 0, 0, 'the sale counts where the loot dropped')
})

test("motes split solo / group by Gold's rule: the mode of the latest XP line at the loot; a stack counts by its count", () => {
  const snap = snapOf({ samples: [...every2(2, 30, 1), ...every2(32, 60, 1, true)], zones: [['A', -1, 100]] })
  const loot: LootEvent[] = [
    { ts: T0 + 1 * MIN, item: 'Mote of Major Potential' }, // before any XP line: the first line's mode
    { ts: T0 + 10 * MIN, item: 'Mote of Major Potential', count: 3 },
    { ts: T0 + 31 * MIN, item: 'Mote of Major Potential' }, // the solo line at 30 is the latest
    { ts: T0 + 40 * MIN, item: 'Fragment of Major Potential', count: 2 },
    { ts: T0 + 50 * MIN, item: 'Mote of Major Potential' }
  ]
  const log = guideFromLog(input({ snap, dings: [ding(0, 20)], loot }))
  const at = (mode: string): number | undefined => log.data.motes.find((r) => r[3] === mode)?.[2]
  assert.equal(at('S'), 5)
  assert.equal(at('G'), 3)
  // the hours split the same way, from the same gaps
  const hours = (mode: string): number => log.data.gold.find((r) => r[2] === mode)?.[3] ?? 0
  assert.ok(Math.abs(hours('S') - 28 / 60) < 1e-9 && Math.abs(hours('G') - 30 / 60) < 1e-9, `${String(hours('S'))} ${String(hours('G'))}`)
  const t = (pick: 'S' | 'G' | 'A') => buildGuide(log.data, { view: 'potential', pick, by: 5, kept: true }).best.get('20-25')
  assert.ok(Math.abs((t('S')?.rate ?? 0) - 5 / (28 / 60)) < 1e-9)
  assert.ok(Math.abs((t('G')?.rate ?? 0) - 3 / (30 / 60)) < 1e-9)
  // Either: the better side, solo, never the 8 motes over 58 min pooled (owner, 2026-11-29)
  assert.ok(Math.abs((t('A')?.rate ?? 0) - 5 / (28 / 60)) < 1e-9)
  assert.equal(t('A')?.side, 'S')
})

// Owner, 2026-11-29: "Who is helping me kill the mobs besides a pet? no one? then it's solo". The
// mode is the game's own party-experience wording; a pet and a "- Group" instance name are neither.
test('solo or group is party experience only: kills by a pet and a "- Group" instance killed alone are solo in all three views', () => {
  const zone = 'The Plane of Hate - Group 4 (Refined)'
  const snap = snapOf({ samples: [...every2(2, 30, 1), { t: 31, pct: 1, party: true }], zones: [[zone, -1, 100]] })
  // every kill credited to a bound pet, on plain "You gain experience" lines
  snap.killCredit = snap.killCredit.map(() => 1)
  const loot: LootEvent[] = [{ ts: T0 + 10 * MIN, item: 'Mote of Major Potential', count: 3 }]
  const log = guideFromLog(input({ snap, dings: [ding(0, 20), ding(20, 21)], loot }))
  assert.deepEqual([...new Set(log.data.levels.map((r) => r[2]))], ['S'])
  // gold hours: solo for the pet's 28 minutes, group only for the gap that ends on the party line
  const hours = (mode: string): number => log.data.gold.filter((r) => r[2] === mode).reduce((x, r) => x + r[3], 0)
  assert.ok(Math.abs(hours('S') - 28 / 60) < 1e-9 && Math.abs(hours('G') - 1 / 60) < 1e-9, `${String(hours('S'))} ${String(hours('G'))}`)
  assert.deepEqual(log.data.motes, [[zone, 20, 3, 'S']])
  // the one party line (another player in the group) makes that moment Group
  const late = guideFromLog(input({ snap, dings: [ding(0, 20)], loot: [{ ts: T0 + 32 * MIN, item: 'Mote of Major Potential' }] }))
  assert.deepEqual(late.data.motes, [[zone, 20, 1, 'G']])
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
  assert.ok(Math.abs(lv({ rate: 'next', nextClimb: () => 1.2 }) - 1) < 1e-9)
  assert.ok(Math.abs(lv({ rate: 'base', nextClimb: () => 1.2 }) - 1.2) < 1e-9) // only 'next' divides
})

test('party XP earned elsewhere: a hub burst with no kill of the player gives the hub nothing', () => {
  // Owner's log, 2026-11-21: zone into the New Sebilis hub, bank and sell, then 71 "You gain party
  // experience!" lines with no percent in two minutes, no kill: the group fought elsewhere.
  const hub: Sample[] = Array.from({ length: 71 }, (_v, i) => ({ t: 46 + i * 0.025, party: true, kill: false }))
  const snap = snapOf({
    samples: [...every2(2, 30, 2), ...hub],
    zones: [
      ['Kedge Keep', -100, 40],
      ['New Sebilis Expedition', 40, 200]
    ],
    coin: [[44, 1200, 'Rusty Dagger']] // the vendor sale in the hub
  })
  assert.deepEqual(
    ownXp(snap).slice(-3),
    [false, false, false]
  )
  const log = guideFromLog(input({ snap, dings: [ding(0, 46), ding(50, 47)] }))
  assert.ok(log.data.levels.every((r) => r[0] !== 'New Sebilis Expedition'))
  assert.ok(log.data.gold.every((r) => r[0] !== 'New Sebilis Expedition' || r[3] === 0))
  assert.ok(log.data.levels.some((r) => r[0] === 'Kedge Keep'))
  assert.ok(activeGaps(snap).every((g) => g.zone === 'Kedge Keep'))
  // A level earned wholly elsewhere ranks no zone.
  const away = snapOf({ samples: hub, zones: [['New Sebilis Expedition', 40, 200]] })
  const none = guideFromLog(input({ snap: away, dings: [ding(0, 46), ding(50, 47)] }))
  assert.deepEqual(none.data.levels, [])
  assert.equal(none.levelsMeasured, 0)
})

test('own XP: a credited kill in the same zone stay within 30 s makes the line the player\'s', () => {
  const snap = snapOf({
    samples: [{ t: 0, pct: 1, kill: false }, { t: 0.4, kill: true }, { t: 5, pct: 1, kill: false }, { t: 20, pct: 1, kill: false }, { t: 20.6, kill: true }],
    zones: [
      ['A', -1, 10],
      ['B', 10, 30]
    ]
  })
  // 0: a kill 24 s later in A; 5: none within 30 s; 20 (B): the kill 36 s later is outside the window.
  assert.deepEqual(ownXp(snap).slice(0, 4), [true, true, false, false])
})

test('only stated percents split a level: no-percent lines and the crawl reward count as zero', () => {
  // The owner's ding 46 to 47 (2026-11-21/22): Hate 56 lines 41.41% stated, Old Paineel 31 lines
  // 22.98% and a Dungeon Crawl reward (no amount printed), the New Sebilis hub 45 no-percent party
  // lines with no kill, South Kaladim 17 no-percent lines.
  const spread = (from: number, n: number, total: number, kill = true): Sample[] =>
    Array.from({ length: n }, (_v, i) => ({ t: from + i * 0.5, pct: total / n, kill }))
  const noPct = (from: number, n: number, kill: boolean, party: boolean): Sample[] =>
    Array.from({ length: n }, (_v, i) => ({ t: from + i * 0.04, party, kill }))
  const base = snapOf({
    samples: [...spread(2, 56, 41.41), ...spread(102, 31, 22.98), ...noPct(150, 45, false, true), ...noPct(202, 17, true, false)],
    zones: [
      ['The Plane of Hate', -10, 100],
      ['The Ruins of Old Paineel', 100, 140],
      ['New Sebilis Expedition', 140, 200],
      ['South Kaladim', 200, 300]
    ]
  })
  const snap: ProgressionSnap = { ...base, crawlTs: [T0 + 120 * MIN] }
  const log = guideFromLog(input({ snap, dings: [ding(0, 46), ding(250, 47)], rate: 'raw' }))
  const share = (zone: string): number => log.data.levels.filter((r) => r[0] === zone).reduce((a, r) => a + r[3], 0)
  assert.equal(share('New Sebilis Expedition'), 0)
  assert.equal(share('South Kaladim'), 0)
  // Owner ruling 2026-11-28: "if it doesn't show, it's so small it doesn't even matter".
  assert.ok(Math.abs(share('The Plane of Hate') - 41.41 / 64.39) < 1e-6)
  assert.ok(Math.abs(share('The Ruins of Old Paineel') - 22.98 / 64.39) < 1e-6)
  // The hub, where the player only banked and sold, adds no active time either.
  assert.ok(log.data.gold.every((r) => r[0] !== 'New Sebilis Expedition' || r[3] === 0))
})

test('a ding with no stated percent at all credits no zone: counted as not enough data', () => {
  const snap = snapOf({
    samples: [...Array.from({ length: 6 }, (_v, i) => ({ t: 2 + i * 2 })), ...Array.from({ length: 30 }, (_v, i) => ({ t: 50 + i * 0.05, party: true, kill: false }))],
    zones: [
      ['A', -10, 40],
      ['Hub', 40, 100]
    ]
  })
  const log = guideFromLog(input({ snap, dings: [ding(0, 46), ding(60, 47)], rate: 'raw' }))
  assert.deepEqual(log.data.levels, [])
  assert.equal(log.levelsUnstated, 1)
  assert.equal(log.levelsMeasured, 0)
})

test('a window measures only the dings whose whole stretch lies inside it (a log read in pieces)', () => {
  const snap = snapOf({ samples: [...every2(2, 58, 2), ...every2(62, 118, 2)], zones: [['A', -10, 200]] })
  const dings = [ding(0, 10), ding(60, 11), ding(120, 12)]
  const whole = guideFromLog(input({ snap, dings }))
  assert.equal(whole.levelsMeasured, 2)
  const piece = guideFromLog(input({ snap, dings, window: { from: T0 + 30 * MIN, to: T0 + 200 * MIN } }))
  assert.equal(piece.levelsMeasured, 1) // the ding to 11 began before the piece
  assert.deepEqual(
    piece.data.levels.map((r) => r[1]),
    [12]
  )
})
