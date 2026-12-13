// +11 ON ITEMS FROM RULERS OF KUNARK (kunark-readiness plan item 9, 2026-11-29). The item tier cap is
// +11 (`statCaps.ITEM_TIER_CAP`; no date flag since 2026-12-08). Merge exp (copies, motes, void motes)
// still stops at +10; +10 to +11 takes the weekly Kunark raid item (sources.md, Producer's Letter).

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { itemMaxTierNow } from '../src/shared/eraScope'
import { delevel, statesAt } from '../src/shared/itemDelevel'
import {
  ITEM_MERGE_MAX_TIER,
  ITEM_STATS_KNOWN_MAX_TIER,
  PLUS11_HOW_TO,
  PLUS11_HOW_TO_FULL,
  PLUS11_STATS_NOTE,
  plus11StatsNote,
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
import { ITEM_TIER_CAP } from '../src/shared/planner/statCaps'
import { moteAdvice, moteUnranked } from '../src/shared/planner/voidMotes'

test('the item tier cap is +11', () => {
  assert.equal(ITEM_TIER_CAP, 11)
  assert.equal(itemMaxTierNow(), 11)
})

test('+11 is reachable; neither +10 nor +11 banks exp', () => {
  assert.deepEqual(normalizeUpgradeState({ full: 11, fraction: 5 }), { full: 11, fraction: 0 })
  assert.deepEqual(normalizeUpgradeState({ full: 10, fraction: 7 }), { full: 10, fraction: 0 }, 'motes do not bank toward +11')
  assert.deepEqual(normalizeUpgradeState({ full: 99, fraction: 0 }), { full: 11, fraction: 0 })
  assert.deepEqual(upgradeStateForTier(11), { full: 11, fraction: 0 })
  assert.equal(itemUpgradeStateCount(), 1025, 'one more state; stored {full, fraction} unchanged')
  assert.deepEqual(statesAt(11), [{ full: 11, fraction: 0 }])
})

test('+10 to +11 is the raid item, never priced as 2^10 motes', () => {
  assert.equal(ITEM_MERGE_MAX_TIER, 10)
  assert.equal(expToNextTier(9), 512)
  assert.equal(expToNextTier(10), null)
  assert.equal(nextTierNeedsRaidItem(10, 10), false, 'with a +10 cap, +10 is the top')
  assert.equal(nextTierNeedsRaidItem(10, 11), true)
  assert.equal(nextTierNeedsRaidItem(9, 11), false, '+9 to +10 is still merge exp')
  assert.equal(nextTierNeedsRaidItem(11, 11), false, '+11 is the cap')
  assert.equal(RAID_ITEM_TIER_TEXT, 'needs a Void Fragment of the Beyond (Kunark raids)', 'the owner holds one and crossed +11 with it (2026-12-08)')
  assert.equal(PLUS11_HOW_TO, '+10 → Void-Touched Potential → 512/1024 → Void Fragment of the Beyond → +11', 'the route as a flow (owner, 2026-12-12)')
  assert.match(PLUS11_HOW_TO_FULL, /512\/1024 at \+10 \(usually one Void-Touched Potential\).*Void Fragment of the Beyond.*at most 2 a week from Kunark raids/, 'the whole route on hover')
})

// Owner, 2026-11-29: "i have no idea what level 11 gear will be". Nothing is extrapolated from +1..+10: a +11
// moves only the stats the real +11 windows settle, at level 11 (itemUpgrade.ts "+11"; the windows themselves are
// pinned in itemUpgradeKunarkWindows.test.mts and itemUpgradePlus11Windstriker.test.mts); every other figure is
// held at +10's.
test('stats at +11: the settled ones move on, the rest are held at +10; the tier itself stays +11', () => {
  assert.equal(ITEM_STATS_KNOWN_MAX_TIER, 10)
  assert.equal(tierBonusPct(10), 100)
  assert.equal(tierBonusPct(11), 100, "+11 shows +10's percent (a +11 window has no tier bar)")
  assert.equal(statsHeldAtKnownMax(10), false)
  assert.equal(statsHeldAtKnownMax(11), true)
  assert.equal(PLUS11_STATS_NOTE, '+11 Backstab, regens, Haste, a stated SV Void and Weight over 5.0 not known yet, shown at +10; Amplification slot taken as empty')
  // Amplified (the slider's box, or a worn item's filled slot) the note says what the exaltation adds instead.
  assert.match(plus11StatsNote(true), /shown at \+10; Amplified: \+20% of the \+0 DMG, HP, AC, Mana, End, Backstab and attributes/)
  assert.doesNotMatch(PLUS11_STATS_NOTE, /until Kunark/, 'a +11 reads only after launch, so the note never says "until Kunark"')
  const s10 = { full: 10, fraction: 0 }
  const s11 = { full: 11, fraction: 0 }
  assert.deepEqual(normalizeUpgradeState(s11), s11, 'the state is still +11')
  assert.deepEqual(statsState(s11), s10, 'the unsettled maths reads +10')
  assert.equal(effectiveLevel(s11), 10)
  assert.equal(totalProgression(s11), totalProgression(s10))
  assert.equal(percentLabel(s11), '+100%')
  // Settled: a primary over ten and DMG at level 11, a primary of ten or less +11, Accuracy 27.5%, Range +110,
  // Weight 0.1 from 5.0 or less (the un-amplified Windstriker +11, 2026-12-10).
  assert.equal(scalePrimary(30, s11), 63)
  assert.equal(scalePrimary(5, s11), 16)
  assert.equal(scalePrimary(-35, s11), 0, 'a penalty is gone at +10 already')
  assert.equal(weaponAccuracy(s11), 27.5)
  assert.equal(scaleWeight(4.0, s11), 0.1)
  assert.equal(scaleWeight(5.0, s11), 0.1)
  assert.equal(scaleRange(150, s11), 260)
  // Held at +10: a stated flat stat, a Weight over 5.0.
  assert.equal(scaleFlat(3, s11), 13)
  assert.equal(scaleWeight(8.0, s11), scaleWeight(8.0, s10), 'a Weight over 5.0 is not settled at +11')
  assert.equal(scaleWeight(8.0, s11), 0.8)
  const block = parseStatsBlock('AC: 20 STR: +5 STA: +5<br>\nWT: 2.0')
  const w = scaleStatBlock(block, s11)
  assert.deepEqual([w.ac, w.weight, w.stats.map((x) => x.value), w.saves.map((x) => x.value)], [42, '0.1', ['+16', '+16'], ['+11']])
  const g = scaleGearStats({ AC: 30, STR: 5, HP_REGEN: 3 }, s11, true)
  assert.deepEqual(g, { AC: 63, STR: 16, HP_REGEN: 13, SV_VOID: 11 }, 'BiS and the gear table read the same +11')
  const back = delevel('AC: 63<br>', 11)
  assert.match(back.block ?? '', /AC: 30/, 'a +11 window is worked back with the +11 rules')
  assert.ok(back.notes.includes(PLUS11_STATS_NOTE))
})

test('the Kunark exaltation slot opens only at +11', () => {
  assert.equal(unlockedExaltationSlots(10).length, 5)
  const at11 = unlockedExaltationSlots(11)
  assert.equal(at11.length, 6)
  assert.equal(at11[5]?.unlocksAt, 11)
  assert.equal(at11[5]?.type, 'Amplification', 'the 12-08 notes: "creates an amplification exaltation that adds heroic stats"')
})

// ---- void motes: they lift nothing past +10 ------------------------------------------------

function row(name: string): GearRow {
  const key = name.toLowerCase()
  return { key, name, searchKey: key, slots: ['CHEST'], classes: [], races: ['ALL'], flags: [], quest: false, playerCrafted: false, stats: { AC: 30 }, effects: [] }
}

test('void motes: a +10 or +11 piece is never ranked or listed, a +9 still costs 512', () => {
  const rows = [row('Nine'), row('Ten'), row('Eleven')]
  const hosts: PlannerInventoryHost[] = rows.map((r, i) => ({ slot: (['CHEST', 'LEGS', 'ARMS'] as const)[i], name: r.name, key: r.key, tier: 9 + i }))
  const byKey = new Map(rows.map((r) => [r.key, r]))
  const list = moteAdvice(hosts, byKey, { target: 'AC', classes: [] })
  assert.deepEqual(
    list.map((a) => [a.name, a.tier, a.copies]),
    [['Nine', 9, 512]]
  )
  assert.deepEqual(moteUnranked(hosts, new Map([[rows[0].key, rows[0]]])), [], 'nothing below +10 is missing')
})
