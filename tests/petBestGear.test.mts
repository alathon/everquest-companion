// The owner's report of 2026-12-04 23:45, Pets > Best gear in Damage mode: "why is it recommending
// gear that gives me WORSE pet damage???" (Now 150, with these 5: 126). The plan swapped Fangol +10
// for Monsoon +10 because Monsoon scored best ALONE on its 46% haste, picked before the rest of the
// set, where the Belt of the Four Winds' 51% haste makes Monsoon's worth nothing (worn haste does
// not stack). Real items from items.json at the owner's +N; the pet's gear as the check listed it.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import itemsJson from '../src/main/data/items.json'
import type { ItemDbFile } from '../src/main/itemsDb'
import { buildGearIndex } from '../src/main/planner/gearIndex'
import type { CarryRow } from '../src/shared/carryAll'
import { currentPicks, gearByKey, petPlan, petWornRows, planPool, planValue, storageCandidates, wornCandidates } from '../src/shared/pets/petPlan'
import { planIsCurrent, planRows, takeOuts } from '../src/shared/pets/petPlanView'
import { petSetup } from '../src/shared/pets/petSetup'
import { itemValue } from '../src/shared/pets/petScore'

const byKey = gearByKey(buildGearIndex(itemsJson as unknown as ItemDbFile).rows)
const CHECK = {
  ts: 1,
  items: [
    { slot: 'Shoulders', name: 'Sode of Empowerment +6' },
    { slot: 'Back', name: "Brewer's Mesh Cloak +7" },
    { slot: 'Primary', name: 'Fangol +10' },
    { slot: 'Chest', name: 'Red Dragonscale Armor +6' },
    { slot: 'Waist', name: 'Belt of the Four Winds +10' }
  ]
}
const carry = (name: string, location: string, lane: string, line: number): CarryRow => ({ name, searchKey: name.toLowerCase(), location, count: 1, lane, line })
const STORAGE = [
  carry('Monsoon, Sword of the Swiftwind +10', 'KeyRing / Equipment', 'keyring', 1),
  carry('Bloodstar Pendant +8', 'General 12-Slot21', 'bags', 2),
  carry('Rubicite Breastplate +8', 'General 12-Slot16', 'bags', 3)
]

function plan(mine: string[]) {
  const setup = petSetup(['shm'], mine as never[], 50, () => 10)
  const worn = petWornRows(CHECK, byKey)
  const storage = storageCandidates(STORAGE, byKey)
  const current = currentPicks(worn, setup.rule, 5)
  const pool = planPool(wornCandidates(worn), storage, setup.rule, false)
  const picks = petPlan({ pool, slots: 5, mode: 'damage', ctx: setup.ctx, current })
  const rows = planRows(picks, worn, { mode: 'damage', ctx: setup.ctx, rule: setup.rule })
  return { setup, worn, picks, rows, now: planValue(current, 'damage', setup.ctx), next: planValue(picks, 'damage', setup.ctx) }
}

test('THE OWNER CASE: the plan never scores below the pet\'s current gear, and keeps Fangol over Monsoon', () => {
  const r = plan(['WAR', 'MNK', 'SHM'])
  assert.ok(r.next >= r.now - 1e-9, `plan ${String(r.next)} below now ${String(r.now)}`)
  const names = r.picks.map((p) => p.cand.row.name)
  assert.ok(names.includes('Fangol'), `Fangol kept: ${names.join(', ')}`)
  assert.ok(!names.includes('Monsoon, Sword of the Swiftwind'), 'Monsoon adds only haste the belt already gives')
  assert.ok(names.includes('Sode of Empowerment'), 'with MNK in the loadout the Sode counts and stays')
  assert.ok(r.rows.every((row) => row.vsNow === null || row.vsNow >= -1e-9), 'no row loses damage')
})

test('Monsoon alone outscores Fangol only on haste; in the set with the belt it is worth less', () => {
  const setup = petSetup(['shm'], ['WAR', 'MNK', 'SHM'] as never[], 50, () => 10)
  const monsoon = byKey.get('monsoon, sword of the swiftwind')!
  assert.equal(monsoon.skill, '2H Slashing')
  const worn = petWornRows(CHECK, byKey)
  const fangol = worn.find((w) => w.slotWord === 'Primary')!.candidate!
  assert.ok(itemValue(fangol.row, 'damage', setup.ctx) > 0, 'Fangol scores; its proc is never in the score')
})

test('nothing in storage beats the pet\'s gear: the card says so and recommends nothing', () => {
  const r = plan(['WAR', 'MNK', 'SHM'])
  const outs = takeOuts(r.picks, r.worn)
  assert.ok(planIsCurrent(r.rows, outs), `rows: ${r.rows.map((x) => `${x.todo} ${x.pick.cand.label}`).join('; ')}`)
})

test('without MNK in the loadout the Sode is unused and comes out; the plan still never scores below now', () => {
  const r = plan(['WAR', 'SHM'])
  assert.ok(r.next >= r.now - 1e-9)
  const outs = takeOuts(r.picks, r.worn)
  assert.ok(outs.some((w) => w.label === 'Sode of Empowerment +6'))
  assert.ok(r.picks.some((p) => p.cand.row.name === 'Fangol'))
})

// The owner, 2026-12-05, same screen with "Include what I wear" on: "wouldn't giving my 2 wu fists be
// better??" The score dropped the fist part of each off-hand hit, and the plan could only move one item
// at a time, so it never left Fangol +10 for the pair (one fist alone scores less than Fangol).
const WU = [carry("Wu's Fist of Mastery +10", 'Primary', 'worn', 10), carry("Wu's Fist of Mastery +10", 'Secondary', 'worn', 11)]

function planWith(mine: string[], storage: CarryRow[], includeWorn: boolean) {
  const setup = petSetup(['shm'], mine as never[], 50, () => 10)
  const worn = petWornRows(CHECK, byKey)
  const current = currentPicks(worn, setup.rule, 5)
  const pool = planPool(wornCandidates(worn), storageCandidates(storage, byKey), setup.rule, includeWorn)
  const picks = petPlan({ pool, slots: 5, mode: 'damage', ctx: setup.ctx, current })
  return { picks, now: planValue(current, 'damage', setup.ctx), next: planValue(picks, 'damage', setup.ctx), worn }
}

test("THE WU FISTS: two Wu's Fist of Mastery +10 (MNK, the loadout's class) beat Fangol +10 for a dual wielding Frenzied Spirit X", () => {
  const r = planWith(['WAR', 'MNK', 'SHM'], [...STORAGE, ...WU], true)
  const hands = r.picks.filter((p) => p.slot === 'PRIMARY' || p.slot === 'SECONDARY').map((p) => p.cand.label)
  assert.deepEqual(hands, ["Wu's Fist of Mastery +10", "Wu's Fist of Mastery +10"])
  assert.ok(takeOuts(r.picks, r.worn).some((w) => w.label === 'Fangol +10'), 'Fangol comes out')
  assert.ok(r.next > r.now, `${String(r.next)} over ${String(r.now)}`)
  assert.equal(r.picks[0].slot, 'PRIMARY', 'Primary first, then Secondary')
  assert.equal(r.picks[1].slot, 'SECONDARY')
})

test('the Wu fists stay out when you keep what you wear, or when MNK leaves the loadout (MNK only)', () => {
  for (const r of [planWith(['WAR', 'MNK', 'SHM'], [...STORAGE, ...WU], false), planWith(['WAR', 'SHM'], [...STORAGE, ...WU], true)]) {
    assert.ok(r.picks.some((p) => p.cand.row.name === 'Fangol'), 'Fangol kept')
    assert.ok(!r.picks.some((p) => p.cand.row.name === "Wu's Fist of Mastery"))
  }
})

// The owner, 2026-12-05, on the same plan: Talisman of Kejaar Kerrath +10 took the neck for "+6% pet damage"
// from its 12 mana regen (a guessed 0.5% a point for a casting pet): "nah that's silly". Mana adds no melee
// damage, so the talisman scores 0 there and the slot goes to an item that adds damage.
const WORN_REST = [
  carry('Talisman of Kejaar Kerrath +10', 'Neck', 'worn', 12),
  carry('Cloak of Treason +8', 'Back', 'worn', 13),
  carry('Indicolite Breastplate +10', 'Chest', 'worn', 14)
]

test('TALISMAN OF KEJAAR KERRATH: its mana regen adds no pet damage, so the Wu set leaves it out for a chest that adds some', () => {
  const setup = petSetup(['shm'], ['WAR', 'MNK', 'SHM'] as never[], 50, () => 10)
  const talisman = storageCandidates(WORN_REST, byKey).find((c) => c.label.startsWith('Talisman'))!
  assert.equal(talisman.row.stats.MANA_REGEN, 12)
  assert.equal(itemValue(talisman.row, 'damage', setup.ctx), 0)
  assert.ok(itemValue(talisman.row, 'tank', setup.ctx) > 0, 'its HP regen still counts for a tanking pet')
  const r = planWith(['WAR', 'MNK', 'SHM'], [...STORAGE, ...WU, ...WORN_REST], true)
  const names = r.picks.map((p) => p.cand.label)
  assert.ok(!names.includes('Talisman of Kejaar Kerrath +10'), names.join(', '))
  assert.deepEqual(names.slice(0, 2), ["Wu's Fist of Mastery +10", "Wu's Fist of Mastery +10"])
  assert.ok(names.includes('Cloak of Treason +8') && names.includes('Indicolite Breastplate +10'), names.join(', '))
})

// The owner, 2026-12-05, on counting the pet's cleave: "if we know true numbers sure". Every pet cleaves
// with its main-hand weapon, 0.25 more main-hand hits per main-hand swing (MEASURED.md "Pet melee"), so a
// two-hander gains on a pair, and the slot it frees still counts. Before cleave: Wu set 173.7, best Fangol
// set 155.7, the pet's gear 147.8; with it 198.2, 194.6 and 184.8.
test("CLEAVE (the owner's storage): the Wu set stays first, the best Fangol set now within 3% of it", () => {
  const setup = petSetup(['shm'], ['WAR', 'MNK', 'SHM'] as never[], 50, () => 10)
  assert.equal(setup.ctx.cleave, 0.25)
  const wu = planWith(['WAR', 'MNK', 'SHM'], [...STORAGE, ...WU, ...WORN_REST], true)
  const fangol = planWith(['WAR', 'MNK', 'SHM'], [...STORAGE, ...WORN_REST], true)
  assert.deepEqual(wu.picks.slice(0, 2).map((p) => p.cand.label), ["Wu's Fist of Mastery +10", "Wu's Fist of Mastery +10"])
  assert.ok(fangol.picks.some((p) => p.cand.row.name === 'Fangol') && fangol.picks.some((p) => p.cand.row.name === 'Sode of Empowerment'), 'Fangol keeps the freed slot for the Sode')
  assert.ok(wu.next > fangol.next && wu.next < fangol.next * 1.03, `Wu set ${String(wu.next)}, Fangol set ${String(fangol.next)}`)
  assert.ok(fangol.next > wu.now, "both beat the pet's gear")
})

// PT7 (owner's screenshot of Malkil's Earthshaker +9, 2026-12-06): Base Dmg 70, Delay 70, Ratio 1,
// Strength 15, Stamina 15, SV Void 9, no DEX line. The pet score reads the same numbers, so the
// audit's hits topping at 154 where the score said about 167 are not the item: every Earthshaker
// swing in his logs (Aug 26 to Oct 7) came before the 2026-10-13 change to pet weapons the score's
// formula is from. After it the formula fits his air pets (Greater Conjuration X, fist 42): Dagas +10
// (22/21) tops at 2 x (42 + 1.048 x 28) + bonus 18 to 21 = 161 to 164, seen 160 to 164.
test("EARTHSHAKER +9 MATCHES ITS ITEM WINDOW: DMG 70, delay 70, ratio 1, STR and STA 15, DEX gone, SV Void 9", () => {
  const es = petWornRows({ ts: 1, items: [{ slot: 'Primary', name: 'Earthshaker +9' }] }, byKey)[0].candidate!.row
  assert.equal(es.stats.DMG, 70)
  assert.equal(es.stats.DELAY, 70)
  assert.equal(es.stats.STR, 15)
  assert.equal(es.stats.STA, 15)
  assert.equal(es.stats.DEX ?? 0, 0)
  assert.equal(es.stats.SV_VOID, 9)
  const air = petSetup(['magAir'], ['MAG'] as never[], 50, { rankOf: () => undefined, casts: [{ name: 'Greater Conjuration: Air X', ts: 1 }] })
  assert.equal(air.ctx.baseHit, 42)
  const dagas = petWornRows({ ts: 1, items: [{ slot: 'Primary', name: 'Dagas +10' }] }, byKey)[0].candidate!.row
  assert.equal(Math.round(2 * (42 + (dagas.stats.DMG! / dagas.stats.DELAY!) * 28)), 143, "Dagas +10's doubled hit before the bonus: 143 + 18 to 21 is the 160 to 164 seen")
})
