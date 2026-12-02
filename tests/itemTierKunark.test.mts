// +11 ON ITEMS FROM RULERS OF KUNARK (kunark-readiness plan item 9, 2026-11-29). The item tier cap
// follows the date: +10, then +11 from 2026-12-08 local midnight (`KUNARK_LAUNCH`). Merge exp (copies,
// motes, void motes) still stops at +10; +10 to +11 takes the weekly Kunark raid item (sources.md,
// Producer's Letter). Unit tests stand on TEST_DAY (2026-11-28, +10) unless they set a day.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { itemMaxTierNow, setEraClock, TEST_DAY } from '../src/shared/eraScope'
import { delevel, statesAt } from '../src/shared/itemDelevel'
import {
  ITEM_MERGE_MAX_TIER,
  ITEM_STATS_KNOWN_MAX_TIER,
  PLUS11_STATS_NOTE,
  RAID_ITEM_TIER_TEXT,
  expToNextTier,
  nextTierNeedsRaidItem,
  parseStatsBlock,
  statsHeldAtKnownMax,
  tierBonusPct,
  unlockedExaltationSlots
} from '../src/shared/itemStats'
import {
  effectiveLevel,
  itemUpgradeStateCount,
  normalizeUpgradeState,
  percentLabel,
  scaleFlat,
  scalePrimary,
  scaleRange,
  scaleStatBlock,
  scaleWeight,
  statsState,
  totalProgression,
  upgradeStateForTier,
  weaponAccuracy
} from '../src/shared/itemUpgrade'
import { scaleGearStats } from '../src/shared/planner/gearScale'
import type { GearRow } from '../src/shared/planner/gear'
import type { PlannerInventoryHost } from '../src/shared/planner/inventorySlots'
import { KUNARK_LAUNCH, maxItemTier } from '../src/shared/planner/statCaps'
import { moteAdvice, moteUnranked } from '../src/shared/planner/voidMotes'

const DEC_7_LATE = new Date(2026, 11, 7, 23, 59, 59)
const DEC_9 = new Date(2026, 11, 9, 12, 0, 0)

/** Run `fn` with the app's clock on `day`, then put the default clock back. */
function on(day: Date, fn: () => void): void {
  setEraClock(() => new Date(day.getTime()))
  try {
    fn()
  } finally {
    setEraClock(null)
  }
}

test('the item tier cap follows the date: +10, then +11 from Kunark local midnight', () => {
  assert.equal(maxItemTier(TEST_DAY), 10)
  assert.equal(maxItemTier(DEC_7_LATE), 10)
  assert.equal(maxItemTier(KUNARK_LAUNCH), 11)
  assert.equal(itemMaxTierNow(), 10, 'tests stand on TEST_DAY')
  on(DEC_9, () => assert.equal(itemMaxTierNow(), 11))
  assert.equal(itemMaxTierNow(), 10, 'the clock is put back')
})

test('+11 is reachable after launch and clamps to +10 before it; neither +10 nor +11 banks exp', () => {
  assert.deepEqual(normalizeUpgradeState({ full: 11, fraction: 0 }), { full: 10, fraction: 0 })
  assert.deepEqual(upgradeStateForTier(11), { full: 10, fraction: 0 })
  assert.equal(itemUpgradeStateCount(), 1024)
  on(DEC_9, () => {
    assert.deepEqual(normalizeUpgradeState({ full: 11, fraction: 5 }), { full: 11, fraction: 0 })
    assert.deepEqual(normalizeUpgradeState({ full: 10, fraction: 7 }), { full: 10, fraction: 0 }, 'motes do not bank toward +11')
    assert.deepEqual(normalizeUpgradeState({ full: 99, fraction: 0 }), { full: 11, fraction: 0 })
    assert.deepEqual(upgradeStateForTier(11), { full: 11, fraction: 0 })
    assert.equal(itemUpgradeStateCount(), 1025, 'one more state; stored {full, fraction} unchanged')
    assert.deepEqual(statesAt(11), [{ full: 11, fraction: 0 }])
  })
  assert.deepEqual(statesAt(11), [{ full: 10, fraction: 0 }])
})

test('+10 to +11 is the raid item, never priced as 2^10 motes', () => {
  assert.equal(ITEM_MERGE_MAX_TIER, 10)
  assert.equal(expToNextTier(9), 512)
  assert.equal(expToNextTier(10), null)
  assert.equal(nextTierNeedsRaidItem(10, 10), false, 'before launch +10 is the cap')
  assert.equal(nextTierNeedsRaidItem(10, 11), true)
  assert.equal(nextTierNeedsRaidItem(9, 11), false, '+9 to +10 is still merge exp')
  assert.equal(nextTierNeedsRaidItem(11, 11), false, '+11 is the cap')
  assert.equal(RAID_ITEM_TIER_TEXT, 'needs the Kunark raid item', 'sources.md does not name the item')
})

// Owner, 2026-11-29: "i have no idea what level 11 gear will be". An item may read +11 after launch, but
// every stat figure is held at +10's until a real +11 item window is read: nothing is extrapolated.
test('stats at +11 are held at +10 (not extrapolated); the tier itself stays +11', () => {
  assert.equal(ITEM_STATS_KNOWN_MAX_TIER, 10)
  assert.equal(tierBonusPct(10), 100)
  assert.equal(tierBonusPct(11), 100, "+11 shows +10's percent")
  assert.equal(statsHeldAtKnownMax(10), false)
  assert.equal(statsHeldAtKnownMax(11), true)
  assert.equal(PLUS11_STATS_NOTE, '+11 stats not known yet; shown at +10')
  assert.doesNotMatch(PLUS11_STATS_NOTE, /until Kunark/, 'a +11 reads only after launch, so the note never says "until Kunark"')
  on(DEC_7_LATE, () => {
    // before launch a +11 is held at +10, so nothing says +11 at all
    assert.deepEqual(normalizeUpgradeState({ full: 11, fraction: 0 }), { full: 10, fraction: 0 })
    assert.ok(!delevel('AC: 60<br>', 11).notes.includes(PLUS11_STATS_NOTE), 'no +11 note before Rulers of Kunark')
  })
  on(DEC_9, () => {
    const s10 = { full: 10, fraction: 0 }
    const s11 = { full: 11, fraction: 0 }
    assert.deepEqual(normalizeUpgradeState(s11), s11, 'the state is still +11')
    assert.deepEqual(statsState(s11), s10, 'the maths reads +10')
    assert.equal(effectiveLevel(s11), 10)
    assert.equal(totalProgression(s11), totalProgression(s10))
    assert.equal(percentLabel(s11), '+100%')
    assert.equal(scalePrimary(30, s11), scalePrimary(30, s10))
    assert.equal(scalePrimary(30, s11), 60)
    assert.equal(scalePrimary(5, s11), 15)
    assert.equal(scaleFlat(3, s11), 13)
    assert.equal(scaleRange(150, s11), 250)
    assert.equal(weaponAccuracy(s11), weaponAccuracy(s10))
    assert.equal(scaleWeight(4.0, s11), scaleWeight(4.0, s10), 'the Weight formula is not run past +10')
    assert.equal(scaleWeight(4.0, s11), 0.4)
    const block = parseStatsBlock('AC: 20 STR: +5 STA: +5<br>\nWT: 2.0')
    assert.deepEqual(scaleStatBlock(block, s11), scaleStatBlock(block, s10), 'the item window at +11 reads +10')
    assert.deepEqual(scaleGearStats({ AC: 30, STR: 5 }, s11, true), scaleGearStats({ AC: 30, STR: 5 }, s10, true), 'BiS and the gear table read +10')
    assert.equal(scaleGearStats({ AC: 30, STR: 5 }, s11, true).SV_VOID, 10, 'the synthetic SV VOID is +10')
    const back = delevel('AC: 60<br>', 11)
    assert.match(back.block ?? '', /AC: 30/, "a +11 window is worked back with +10's rules")
    assert.ok(back.notes.includes(PLUS11_STATS_NOTE))
  })
})

test('the Kunark exaltation slot opens only at +11', () => {
  assert.equal(unlockedExaltationSlots(10).length, 5)
  const at11 = unlockedExaltationSlots(11)
  assert.equal(at11.length, 6)
  assert.equal(at11[5]?.unlocksAt, 11)
})

// ---- void motes: they lift nothing past +10, before launch or after --------------------------

function row(name: string): GearRow {
  const key = name.toLowerCase()
  return { key, name, searchKey: key, slots: ['CHEST'], classes: [], races: ['ALL'], flags: [], quest: false, playerCrafted: false, stats: { AC: 30 }, effects: [] }
}

test('void motes after launch: a +10 or +11 piece is never ranked or listed, a +9 still costs 512', () => {
  const rows = [row('Nine'), row('Ten'), row('Eleven')]
  const hosts: PlannerInventoryHost[] = rows.map((r, i) => ({ slot: (['CHEST', 'LEGS', 'ARMS'] as const)[i], name: r.name, key: r.key, tier: 9 + i }))
  const byKey = new Map(rows.map((r) => [r.key, r]))
  on(DEC_9, () => {
    const list = moteAdvice(hosts, byKey, { target: 'AC', classes: [] })
    assert.deepEqual(
      list.map((a) => [a.name, a.tier, a.copies]),
      [['Nine', 9, 512]]
    )
    assert.deepEqual(moteUnranked(hosts, new Map([[rows[0].key, rows[0]]])), [], 'nothing below +10 is missing')
  })
})
