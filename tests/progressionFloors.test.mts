// progressionFloors.test.mts — each capped column group of `progression` has its own floor
// (src/shared/progressionFloors.ts), so one cut column no longer condemns the rest (audit,
// 2026-11-29: the coin cap set Oct 13 for every reader on the owner's log).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { floorOf, floorOfAll, joinedFloors } from '../src/shared/progressionFloors'
import { mergeProgression } from '../src/shared/logArchive/mergeProgression'
import { rangeStats } from '../src/shared/progressionStats'
import { guideFromLog } from '../src/shared/levelingGuideLog'
import { EMPTY_PROGRESSION } from '../src/renderer/src/features/leveling/progressionDelta'
import type { ProgressionSnap } from '../src/shared/progressionTypes'

const seq = (n: number, from: number): number[] => Array.from({ length: n }, (_, i) => from + i)

test('the merge infers a side: nothing cut is floor 0; a group short of its cap was never cut; one at its cap starts at its first stamp', () => {
  assert.equal(floorOf({ ...EMPTY_PROGRESSION, expTs: [5] }, 'exp'), 0)
  const cut: ProgressionSnap = { ...EMPTY_PROGRESSION, expTs: seq(100, 1000), coinTs: seq(20_000, 5000), windowStart: 5000, dropped: 1024 }
  assert.equal(floorOf(cut, 'exp'), 5000, 'an engine snapshot alone states no floors: every group is held to windowStart')
  const j = joinedFloors(EMPTY_PROGRESSION, cut)
  assert.equal(j?.exp, 0, 'experience was not cut')
  assert.equal(j?.coin, 5000)
  assert.equal(floorOfAll({ ...cut, floors: j }, ['exp', 'kill']), 0)
  assert.equal(floorOf({ ...cut, floors: { coin: 7 } }, 'coin'), 7, 'a stated floor wins')
  assert.equal(joinedFloors(EMPTY_PROGRESSION, EMPTY_PROGRESSION), undefined, 'nothing cut: no floors, the shape of one whole fold')
})

test("the archive merge states each group's floor; the coin cap marks only coin, not experience, ranges or the Guide", () => {
  const older: ProgressionSnap = { ...EMPTY_PROGRESSION, expTs: [100, 200], expPct: [1, 1], expFlag: [0, 0], zoneStart: [50], zoneEnd: [0], zoneName: ['A'] }
  const live: ProgressionSnap = { ...EMPTY_PROGRESSION, expTs: [3000], expPct: [1], expFlag: [0], coinTs: seq(20_000, 2000), coinCopper: seq(20_000, 0), windowStart: 2000, dropped: 1024 }
  const m = mergeProgression(older, live)
  assert.ok(m)
  assert.equal(m.windowStart, 2000)
  assert.equal(m.floors?.exp, 0)
  assert.equal(m.floors?.coin, 2000)
  const stats = rangeStats({ snap: m, range: { t0: 0, t1: 4000 } })
  assert.equal(stats.clipped, false)
  assert.equal(stats.coinClipped, true)
  assert.equal(guideFromLog({ snap: m, dings: [], spends: [], loot: [], rate: 'base' }).since, 100)
})
