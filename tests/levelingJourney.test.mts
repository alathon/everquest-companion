import { test } from 'node:test'
import assert from 'node:assert/strict'
import { levelingJourney } from '../src/shared/levelingJourney.ts'
import type { ProgressionSnap } from '../src/shared/progressionTypes.ts'

const START = new Date(2026, 10, 1).getTime()
const MIN = 60_000
const at = (minute: number): number => START + minute * MIN

// Synthetic query columns, not fabricated game log lines.
function snapshot(minutes = 30): ProgressionSnap {
  return {
    expTs: Array.from({ length: minutes + 1 }, (_, i) => at(i)),
    expPct: Array.from({ length: minutes + 1 }, () => 1),
    expFlag: Array.from({ length: minutes + 1 }, () => 0),
    killTs: [], killZone: [], killCredit: [],
    witnessTs: [], recentKills: [], lootTs: [],
    zoneStart: [at(0), at(5)], zoneEnd: [at(5), 0], zoneName: ['First', 'Second'],
    offlineStart: [], offlineEnd: [], offlineCamped: [],
    levelTs: [], levelValue: [], aaGainTs: [], aaGainAmount: [],
    lastTs: at(minutes), windowStart: 0, dropped: 0
  }
}

const ding = (minute: number, level: number): { ts: number; level: number } => ({ ts: at(minute), level })

test('manual level-one start partitions active time by milestone and zone without overlap', () => {
  const rows = levelingJourney({ snap: snapshot(), startTs: START, startLevel: 1,
    levels: [ding(10, 10), ding(20, 20)] })
  assert.deepEqual(rows.map((r) => [r.fromLevel, r.toLevel, r.activeMs, r.complete, r.partial]), [
    [1, 10, 10 * MIN, true, false], [10, 20, 10 * MIN, true, false], [20, 30, 10 * MIN, false, false]
  ])
  assert.deepEqual(rows[0].zones, [
    { key: 'first', name: 'First', activeMs: 5 * MIN },
    { key: 'second', name: 'Second', activeMs: 5 * MIN }
  ])
  assert.equal(rows[1].startedTs, rows[0].endedTs)
  assert.equal(rows.reduce((sum, row) => sum + (row.activeMs ?? 0), 0), 30 * MIN)
})

test('whole gaps longer than five minutes and offline spans do not count as active', () => {
  const snap = snapshot()
  snap.expTs = [at(0), at(1), at(10), at(11), at(12), at(13), at(14), at(15)]
  snap.expPct = snap.expTs.map(() => 1)
  snap.expFlag = snap.expTs.map(() => 0)
  snap.offlineStart = [at(11)]
  snap.offlineEnd = [at(14)]
  snap.offlineCamped = [1]
  const [row] = levelingJourney({ snap, startTs: START, startLevel: 1, levels: [] })
  assert.equal(row.activeMs, 3 * MIN)
  assert.equal(row.zones.reduce((sum, zone) => sum + zone.activeMs, 0), row.activeMs)
})

test('retention clipping suppresses totals and zones but retains milestone dates', () => {
  const snap = snapshot()
  snap.windowStart = at(5)
  snap.dropped = 1
  const rows = levelingJourney({ snap, startTs: START, startLevel: 1, levels: [ding(10, 10)] })
  assert.equal(rows[0].activeMs, null)
  assert.deepEqual(rows[0].zones, [])
  assert.equal(rows[0].partial, true)
  assert.equal(rows[0].endedTs, at(10))
  assert.equal(rows[1].activeMs, 20 * MIN)
})

test('lagging snapshot ignores future dings', () => {
  const rows = levelingJourney({ snap: snapshot(5), startTs: START, startLevel: 1, levels: [ding(10, 10)] })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].complete, false)
  assert.equal(rows[0].endedTs, at(5))
})

test('skipped milestone times stay unknown until a subsequent observed boundary', () => {
  const rows = levelingJourney({ snap: snapshot(), startTs: START, startLevel: 1,
    levels: [ding(20, 20)] })
  assert.deepEqual(rows.map((r) => [r.activeMs, r.partial]), [[null, true], [null, true], [10 * MIN, false]])
})

test('downward ding stops current journey instead of including another trio', () => {
  const rows = levelingJourney({ snap: snapshot(), startTs: START, startLevel: 1,
    levels: [ding(10, 10), ding(15, 2), ding(20, 20)] })
  assert.equal(rows.length, 2)
  assert.equal(rows[1].endedTs, at(15))
  assert.equal(rows[1].activeMs, 5 * MIN)
  assert.equal(rows[1].partial, true)
  assert.equal(rows[1].stopped, true)
  assert.equal(rows[1].complete, false)
})

test('cap reached before launch excludes farming even when snapshot extends past launch', () => {
  const snap = snapshot()
  snap.lastTs = new Date(2026, 11, 10).getTime()
  const rows = levelingJourney({ snap, startTs: START, startLevel: 40, levels: [ding(10, 50)] })
  assert.equal(rows.length, 1)
  assert.equal(rows[0].toLevel, 50)
  assert.equal(rows[0].endedTs, at(10))
  assert.equal(rows[0].activeMs, 10 * MIN)
})

test('after launch the final milestone is 55', () => {
  const startTs = new Date(2026, 11, 10).getTime()
  const snap = snapshot(10)
  snap.lastTs = startTs + 10 * MIN
  snap.zoneStart = [startTs]
  snap.zoneEnd = [0]
  snap.zoneName = ['First']
  snap.expTs = Array.from({ length: 11 }, (_, i) => startTs + i * MIN)
  const [row] = levelingJourney({ snap, startTs, startLevel: 50,
    levels: [{ ts: startTs + 5 * MIN, level: 55 }] })
  assert.equal(row.toLevel, 55)
  assert.equal(row.activeMs, 5 * MIN)
  assert.equal(row.complete, true)
})

test('mid-band manual start reports only measured time and marks the row partial', () => {
  const [row] = levelingJourney({ snap: snapshot(), startTs: START, startLevel: 7, levels: [ding(10, 10)] })
  assert.equal(row.partial, true)
  assert.equal(row.activeMs, 10 * MIN)
})

test('invalid, empty, zero-duration and already capped starts produce no journey', () => {
  const base = { snap: snapshot(), startTs: START, startLevel: 1, levels: [] }
  for (const patch of [
    { startTs: NaN }, { startLevel: Infinity }, { startLevel: 1.5 }, { startLevel: 0 },
    { startLevel: 50 }, { startTs: at(30) }, { snap: { ...snapshot(), lastTs: 0 } }
  ]) assert.deepEqual(levelingJourney({ ...base, ...patch }), [])
})


test('a selected start before available history cannot claim a complete timed segment', () => {
  const snap = snapshot()
  snap.zoneStart[0] = at(2)
  snap.expTs = snap.expTs.slice(2)
  snap.expPct = snap.expPct.slice(2)
  snap.expFlag = snap.expFlag.slice(2)
  const rows = levelingJourney({ snap, startTs: START, startLevel: 1, levels: [ding(10, 10)] })
  assert.equal(rows[0].partial, true)
  assert.equal(rows[0].activeMs, null)
  assert.deepEqual(rows[0].zones, [])
  assert.equal(rows[1].activeMs, 20 * MIN)
})


test('estimated start ignores prior trio dings while preserving its full timing window', () => {
  const input = { snap: snapshot(), startTs: START, startLevel: 1,
    levels: [ding(5, 50), ding(10, 2), ding(20, 10)] }
  const rows = levelingJourney({ ...input, levelEvidenceFromTs: at(10) })
  assert.deepEqual(rows.map((row) => [row.fromLevel, row.toLevel, row.activeMs, row.complete]), [
    [1, 10, 20 * MIN, true], [10, 20, 10 * MIN, false]
  ])
  assert.equal(rows[0].startedTs, START)
  const explicit = levelingJourney(input)
  assert.equal(explicit.at(-1)?.toLevel, 50)
  assert.equal(explicit.at(-1)?.endedTs, at(5))
})

test('invalid evidence starts are refused', () => {
  const input = { snap: snapshot(), startTs: START, startLevel: 1, levels: [] }
  for (const levelEvidenceFromTs of [NaN, Infinity, START - 1]) {
    assert.deepEqual(levelingJourney({ ...input, levelEvidenceFromTs }), [])
  }
})
