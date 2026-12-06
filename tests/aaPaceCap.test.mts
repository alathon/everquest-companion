// aaPaceCap.test.mts — the AA pace at the AA point cap (owner, 2026-12-06: "too much text, change it
// to 'At AA cap'"): a window with no completion while the unspent pool is at 50 reads "At AA cap",
// not a measured 0.00 AA/hr, and no next AA is projected (src/shared/aaPace.ts `aaAtCapAt`,
// src/renderer/src/features/leveling/aaPaceRows.ts `aaPaceTiles`).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { aaAtCapAt, type AaPace } from '../src/shared/aaPace'
import { AA_AT_CAP, aaPaceTiles } from '../src/renderer/src/features/leveling/aaPaceRows'
import { NONE } from '../src/renderer/src/features/leveling/rangeStatsRows'

const gains = [
  { ts: 1_000, amount: 1, nowHave: 49 },
  { ts: 2_000, amount: 1, nowHave: 50 }
]

test('the pool is at the cap from the gain line that says 50 until a spend', () => {
  const leveling = { aaGains: gains, aaPotions: [], aaSpends: [{ ts: 4_000, ability: 'Innate Strength', cost: 3 }] }
  assert.equal(aaAtCapAt(leveling, 1_500), false)
  assert.equal(aaAtCapAt(leveling, 3_000), true)
  assert.equal(aaAtCapAt(leveling, 5_000), false, 'a spend brings the pool under the cap')
  assert.equal(aaAtCapAt({ aaGains: [], aaPotions: [] }, 5_000), false, 'no gain line: nothing known')
})

function pace(atCap: boolean, events: number): AaPace {
  const perHour = events === 0 ? 0 : 2
  return {
    activeMs: 3_600_000,
    wallMs: 3_600_000,
    events,
    points: events,
    perHourActive: perHour,
    pointsPerHourActive: perHour,
    perHourWall: perHour,
    pointsPerHourWall: perHour,
    eta: events < 2 ? { blocked: 'no-pace' } : { blocked: null, ms: 600_000, meanIntervalMs: 1_800_000, samples: events, sinceLastMs: 1_200_000, overdue: false },
    potion: { activations: 0, lastTs: null, burned: 0, charges: 0, burnedPoints: [] },
    atCap
  }
}

test('at the cap a window with no completion reads "At AA cap" and projects no next AA', () => {
  const tiles = aaPaceTiles(pace(true, 0))
  const rate = tiles.find((t) => t.id === 'rate')
  assert.equal(rate?.value, AA_AT_CAP)
  assert.equal(rate?.unit, '')
  assert.equal(tiles.find((t) => t.id === 'eta')?.value, NONE)
})

test('below the cap a quiet window is still a measured 0.00; a window with completions keeps its rate at the cap', () => {
  const quiet = aaPaceTiles(pace(false, 0)).find((t) => t.id === 'rate')
  assert.equal(quiet?.value, '0.00')
  assert.equal(quiet?.unit, 'AA/hr')
  const busy = aaPaceTiles(pace(true, 3))
  assert.equal(busy.find((t) => t.id === 'rate')?.value, '2.00')
  assert.equal(busy.find((t) => t.id === 'eta')?.value, NONE, 'no wait projected at the cap')
})
