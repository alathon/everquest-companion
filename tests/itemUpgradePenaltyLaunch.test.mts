// PENALTIES BY LAUNCH CLASS (src/shared/itemUpgrade.ts PENALTIES, src/main/itemLaunchClass.ts): an older item's
// penalties shrink toward 0 with the tier, an item NEW SINCE THE KUNARK LAUNCH grows them the way its bonuses grow.
// Owner, 2026-12-10: "the old stuff did shrink to 0, the new kunark stuff appears to do the opposite, but there is
// no way from the item to tell this". New = stating a penalty under no name the last pre-launch items.json
// (522e695ed) had one under. Every number below is a game window's; the page blocks are the wiki's +0 pages.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { parseStatsBlock, type ItemStatBlock } from '../src/shared/itemStats'
import { scalePrimary, scaleStatBlock, withPenaltyRule, type ItemUpgradeState } from '../src/shared/itemUpgrade'
import { scaleGearRow, scaleGearStats } from '../src/shared/planner/gearScale'
import { delevel } from '../src/shared/itemDelevel'
import type { GearRow } from '../src/shared/planner/gear'
import { penaltiesGrowFor } from '../src/main/itemLaunchClass'
import baseline from '../src/main/data/penalty-items-before-kunark.json'

const at = (full: number, fraction = 0): ItemUpgradeState => ({ full, fraction })
const statOf = (b: ItemStatBlock, key: string): string | undefined =>
  [...b.stats, ...b.saves].find((s) => s.key.toUpperCase() === key)?.value

// Bracer of the Witless, its wiki page (page 73774, created for the launch; the 2026-12-10 delta).
const WITLESS = 'Bracer of the Witless'
const WITLESS_PAGE = parseStatsBlock(
  'Slot: WRIST\n\nAC: 11\n\nHP: +85 Mana: -45\n\nSTR: +12 STA: +12 DEX: +12\n\nINT: -15 WIS: -15 CHA: -15\n\n' +
    'SV Fire: -10 SV Cold: +10\n\nSize: MEDIUM WT: 3.5\n\nClass: ALL\n\nRace: ALL'
)
const WITLESS_KEYS = ['HP', 'MANA', 'STR', 'STA', 'DEX', 'INT', 'WIS', 'CHA', 'SV FIRE', 'SV COLD', 'SV VOID']

// Stonemelder's Band (Classic, The Hole), the committed page's statsBlock.
const BAND = "Stonemelder's Band"
const BAND_PAGE = parseStatsBlock('MAGIC ITEM LORE ITEM\n\nSlot: EAR\n\nAC: 18\n\nDEX: -35 AGI: -35\n\nWT: 0.1 Size: TINY\n\nClass: ALL\n\nRace: ALL')

/** A block at `state` with the penalty rule the item's launch class gives it. */
const scaledAs = (name: string, page: ItemStatBlock, state: ItemUpgradeState): ItemStatBlock =>
  scaleStatBlock(withPenaltyRule(page, penaltiesGrowFor(name, name, page)), state)

test('THE BASELINE: THE PRE-LAUNCH ITEMS STATING A PENALTY, PINNED TO 522e695ed', () => {
  assert.equal(baseline.baseline.slice(0, 9), '522e695ed')
  assert.equal(baseline.count, baseline.keys.length)
  for (const old of [BAND, 'Fungus Covered Scale Tunic', 'Rod of Annihilation', 'Axe of Lost Souls', 'Fist of Zek']) {
    assert.ok(baseline.keys.includes(old.toLowerCase()), old)
  }
  assert.ok(!baseline.keys.includes(WITLESS.toLowerCase()))
})

test("BRACER OF THE WITLESS +1 AT 1/2 (THE OWNER'S MERGE PREVIEW, 2026-12-10): NEW SINCE THE LAUNCH, ITS PENALTIES GROW", () => {
  // The window: AC 12, HP 98, Mana -52, STR/STA/DEX 13, INT/WIS/CHA -17, SV Fire -11, SV Cold 11, SV Void 1, Weight 3.1.
  assert.equal(penaltiesGrowFor(`${WITLESS} +1`, WITLESS, WITLESS_PAGE), true)
  const s = scaledAs(WITLESS, WITLESS_PAGE, at(1, 1))
  assert.equal(s.ac, 12)
  assert.deepEqual(WITLESS_KEYS.map((k) => statOf(s, k)), ['+98', '-52', '+13', '+13', '+13', '-17', '-17', '-17', '-11', '+11', '+1'])
  assert.equal(s.weight, '3.1')
  // The shrink rule an older item takes would read Mana -38, INT/WIS/CHA -13 and SV Fire -9 here.
  const shrunk = scaleStatBlock(WITLESS_PAGE, at(1, 1))
  assert.deepEqual(['MANA', 'INT', 'SV FIRE'].map((k) => statOf(shrunk, k)), ['-38', '-13', '-9'])
})

test('A GROWING PENALTY IS THE BONUS RULE ON ITS SIZE, SIGN PUT BACK: IT ROUNDS TOWARD ZERO', () => {
  // 45 + 45 x log2(3) / 10 = 52.13 and 15 + 2.38 = 17.38: toward zero -52 and -17, away from zero -53 and -18.
  assert.equal(scalePrimary(-45, at(1, 1), true), -52)
  assert.equal(scalePrimary(-15, at(1, 1), true), -17)
  assert.equal(scalePrimary(-10, at(1, 1), true), -11, 'ten or less: the tier, as a bonus of ten takes it')
  for (const base of [-60, -45, -15, -11, -10, -5, -1]) {
    for (const st of [at(0), at(1, 1), at(2, 3), at(5, 13), at(10), at(11)]) assert.equal(scalePrimary(base, st, true), -scalePrimary(-base, st))
  }
  assert.equal(scalePrimary(12, at(1, 1), true), scalePrimary(12, at(1, 1)), 'a bonus does not read the flag')
  assert.equal(scalePrimary(0, at(5), true), 0)
})

test("STONEMELDER'S BAND +6 AT 8/64 (THE OWNER'S WINDOW, 2026-12-10): AN OLD ITEM'S PENALTIES SHRINK, ON THE STRAIGHT LINE", () => {
  // The window: AC 29, AGI -14, DEX -14. -35 + round(35 x 6.125 / 10) = -35 + 21; on the merge curve (6.17) it would read -13.
  assert.equal(penaltiesGrowFor(`${BAND} +6`, BAND, BAND_PAGE), false)
  assert.equal(withPenaltyRule(BAND_PAGE, false), BAND_PAGE, 'an old item keeps its block as it is')
  const s = scaledAs(BAND, BAND_PAGE, at(6, 8))
  assert.equal(s.ac, 29)
  assert.deepEqual(['DEX', 'AGI'].map((k) => statOf(s, k)), ['-14', '-14'])
  // And the owner's first reading of it (2026-09-28): both read 0 at +10.
  assert.deepEqual(['DEX', 'AGI'].map((k) => statOf(scaledAs(BAND, BAND_PAGE, at(10)), k)), ['0', '0'])
})

test('FUNGUS COVERED SCALE TUNIC AND ROD OF ANNIHILATION: KUNARK BANNERS, PRE-LAUNCH PAGES, SO THEY SHRINK', () => {
  // The tunic's window (+2 at 3/4, 2026-12-08, after the Kunark patch) read DEX/AGI -10 -> -8 (itemUpgradeKunarkWindows.test.mts).
  const tunic = parseStatsBlock('LORE ITEM\n\nSlot: CHEST\n\nAC: 21\n\nSTR: +2 DEX: -10 INT: +2 AGI: -10\n\nWT: 2.0 Size: SMALL')
  assert.equal(penaltiesGrowFor('Fungus Covered Scale Tunic +2', 'Fungus Covered Scale Tunic', tunic), false)
  assert.deepEqual(['AGI', 'DEX'].map((k) => statOf(scaledAs('Fungus Covered Scale Tunic', tunic, at(2, 3)), k)), ['-8', '-8'])
  // Rod of Annihilation (Old Sebilis, INT -50): no window yet; on the shrink rule, -50 + round(50 x 1.5 / 10) = -42 at +1 1/2.
  const rod = parseStatsBlock('MAGIC ITEM LORE ITEM\n\nSlot: PRIMARY\n\nINT: -50')
  assert.equal(penaltiesGrowFor('Rod of Annihilation', 'Rod of Annihilation', rod), false)
  assert.equal(statOf(scaledAs('Rod of Annihilation', rod, at(1, 1)), 'INT'), '-42')
})

test('POISON WIND CENSER +3 AT 0/8 (THE OWNER\'S WINDOW, 2026-12-12): A KUNARK ITEM NEW TO EQL AT THE LAUNCH STILL SHRINKS', () => {
  // Kunark banner, Old Sebilis; first looted in the owner's log 2026-12-10 off a sebilite protector. Its page predates
  // the launch, so it is a baseline name. SV Poison -30 read -21 (MEASURED.md); a growing rule would say -39. So the
  // era banner alone cannot say "grows" (a tester's "negative stats on Kunark items grow"; 2026-12-12 re-check).
  const censer = parseStatsBlock('MAGIC ITEM LORE ITEM\n\nSlot: PRIMARY\n\nDMG: 20\n\nSTR: +5\n\nSV POISON: -30\n\nWT: 5.0 Size: MEDIUM')
  assert.equal(penaltiesGrowFor('Poison Wind Censer +3', 'Poison Wind Censer', censer), false)
  assert.equal(statOf(scaledAs('Poison Wind Censer', censer, at(3)), 'SV POISON'), '-21')
  assert.equal(statOf(scaleStatBlock(withPenaltyRule(censer, true), at(3)), 'SV POISON'), '-39', 'what growing would have shown')
})

test('AN UNKNOWN ITEM (NO PAGE) SHRINKS; A NEW ITEM STATING NO PENALTY IS NOT FLAGGED; A FLAG NOBODY GAVE IS TAKEN OFF', () => {
  assert.equal(penaltiesGrowFor(WITLESS, undefined, WITLESS_PAGE), false, 'no page: unknown')
  assert.equal(penaltiesGrowFor(WITLESS, WITLESS, undefined), false, 'no block: nothing to scale')
  // Pawbusting Gloves came with a post-launch delta and states no penalty: the class only speaks to penalties.
  assert.equal(penaltiesGrowFor('Pawbusting Gloves', 'Pawbusting Gloves', parseStatsBlock('Slot: HANDS\n\nAC: 9\n\nSTR: +8')), false)
  const flagged: ItemStatBlock = { ...BAND_PAGE, penaltiesGrow: true }
  assert.equal(withPenaltyRule(flagged, false).penaltiesGrow, undefined)
  assert.equal(withPenaltyRule(flagged, true), flagged)
})

test('A GEAR ROW CARRIES THE RULE: THE GEAR TABLE, BIS AND VOID MOTES READ A NEW ROW AS THE ITEM WINDOW DOES', () => {
  const stats = { AC: 11, HP: 85, MP: -45, STR: 12, INT: -15, SV_FIRE: -10, SV_COLD: 10 }
  const row = { penaltiesGrow: true, voidSynth: true, stats } as unknown as GearRow
  assert.deepEqual(scaleGearRow(row, at(1, 1)).stats, { AC: 12, HP: 98, MP: -52, STR: 13, INT: -17, SV_FIRE: -11, SV_COLD: 11, SV_VOID: 1 })
  assert.deepEqual(scaleGearStats(stats, at(1, 1), true, false), { AC: 12, HP: 98, MP: -38, STR: 13, INT: -13, SV_FIRE: -9, SV_COLD: 11, SV_VOID: 1 })
})

test('A NEW ITEM\'S +N WINDOW DE-LEVELS BY THE GROWING RULE: THE BRACER WINDOW GIVES ITS PAGE BACK', () => {
  const window = 'Slot: WRIST<br>\nAC: 12<br>\nHP: +98 Mana: -52<br>\nSTR: +13 STA: +13 DEX: +13<br>\nINT: -17 WIS: -17 CHA: -17<br>\nSV Fire: -11 SV Cold: +11<br>\nSV VOID: +1<br>\nSize: MEDIUM WT: 3.1<br>'
  const back = delevel(window, 1, 1, true)
  assert.equal(back.block, 'Slot: WRIST<br>\nAC: 11<br>\nHP: +85 Mana: -45<br>\nSTR: +12 STA: +12 DEX: +12<br>\nINT: -15 WIS: -15 CHA: -15<br>\nSV Fire: -10 SV Cold: +10<br>\nSize: MEDIUM WT: ?<br>')
  assert.deepEqual(back.inexact, ['WT: 3.1'], "only Weight's ceiling is left (3.5 and 3.6 both read 3.1)")
  // Taken back by the shrink rule, the same window reads penalties the page does not state.
  assert.match(delevel(window, 1, 1).block ?? '', /Mana: -61<br>/)
})
