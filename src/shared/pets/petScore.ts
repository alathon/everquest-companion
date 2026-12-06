// pets/petScore.ts: how the Pets tab scores gear FOR A PET. Not the player's role weights (owner,
// 2026-12-04: the mockup scored with them and Damage picked a Rubicite Breastplate, "how does that
// help damage?"). Every weight is in PET_WEIGHTS below.
//
// Damage, from the Pet Guide ("Pet Damage Calculation", Oct 13 2026): a hit is the pet's fist
// damage x (1 + rank/10) plus the weapon's ratio x 28 (one hand) or x 42.5 (two hand). Every
// weapon hit carries the fist part, the off hand's too: the owner's Frenzied Spirit X with Fangol
// +10 tops out at 231 = bonus 11 + 2 x (40 fist + 70.4 weapon), so the fist rides on the weapon
// hit (MEASURED.md "Pet melee"). The off hand swings only with a one-hand weapon in it beside a
// one-hand main hand (the log: ~30,000 swings of pets holding Fangol, not one fist swing), and
// then `dw` times per main-hand swing, each a full hit (measured with two Wu fists: off-hand top
// 173 = 11 + 2 x (40 + 41), 16 off-hand swings per 28 main-hand ones). Delay is fixed per pet, so
// only haste speeds it up, and worn haste does not add up: the highest counts. Not counted: the
// pet's cleave, an extra main-hand hit about a third of the time (MEASURED.md "Pet melee").
// STR, ATK and DEX add a little through the damage roll. Armor adds damage only through those
// stats; AC, HP, STA, AGI, resists and CHA add none. INT, WIS, mana and mana regen add no melee
// damage, so no score counts them, a casting pet's included (owner, 2026-12-05, on Talisman of
// Kejaar Kerrath +10 scoring 6% more pet damage from 12 mana regen: "nah that's silly"). The
// Frenzied Spirit does cast (Ice Spear, Envenomed Breath in the owner's log), but how much more
// it casts with more mana is not measured, so a mana weight would be a guess. The score is damage
// per main-hand round over the bare pet's, so an item that adds no damage scores 0 and the plan
// never takes it in Damage mode.
//
// Tank: AC, HP, STA, AGI and resists, added up (the guide: "favor STA/AGI" for a pet that tanks;
// pets get HP from STA since the 2026-10-22 patch).

import type { EquipSlot } from '../planner/types'
import type { GearRow, GearStatKey, GearStats } from '../planner/gear'
import { gearHandedness, isRangedWeapon } from '../planner/roleWeights'
import { gearRatio } from '../planner/gearScale'

/**
 * THE PET WEIGHTS: the one place the Pets tab's scores come from.
 * - `oneHand` / `twoHand`: the guide's weapon type modifiers, damage per point of ratio.
 * - `damagePct`: percent more damage per point of the stat. Estimates (no pet measure exists),
 *   small on purpose so a weapon or haste always outweighs a stat item. Only stats that feed the
 *   melee hit: no INT, WIS, mana or mana regen (the header says why).
 * - `tank`: points per point of the stat. AC counts most; STA gives HP, AGI avoidance.
 */
export const PET_WEIGHTS = {
  oneHand: 28,
  twoHand: 42.5,
  damagePct: { STR: 0.1, ATTACK: 0.15, DEX: 0.05 } as Partial<Record<GearStatKey, number>>,
  tank: {
    AC: 4, HP: 1, STA: 1.5, AGI: 1, HP_REGEN: 5,
    SV_FIRE: 0.5, SV_COLD: 0.5, SV_MAGIC: 0.5, SV_DISEASE: 0.5, SV_POISON: 0.5, SV_ALL: 2.5
  } as Partial<Record<GearStatKey, number>>
} as const

export type PetMode = 'tank' | 'damage'

/** What the score needs to know about the pet (several pets: their averages, `petScoreContext`). */
export interface PetScoreContext {
  /** fist damage after motes */
  baseHit: number
  /** off-hand swings per main-hand swing, 0..1 */
  dw: number
}

/** One item placed in one pet slot. */
export interface Placed {
  slot: EquipSlot
  row: GearRow
}

const sumWeighted = (stats: GearStats, w: Partial<Record<GearStatKey, number>>): number => {
  let s = 0
  for (const k of Object.keys(w) as GearStatKey[]) s += (stats[k] ?? 0) * (w[k] ?? 0)
  return s
}

/** A melee weapon's ratio, or 0 for a ranged weapon or a non-weapon. */
export function meleeRatio(row: GearRow): number {
  if (isRangedWeapon(row.skill)) return 0
  return gearRatio(row.stats) ?? 0
}

export function isTwoHand(row: GearRow): boolean {
  return gearHandedness(row.skill) === '2h'
}

/**
 * What the weapons add to a main-hand round over the bare fist: the main hand's ratio part, plus,
 * when both hands hold one-hand weapons, `dw` off-hand hits, each a FULL hit (fist + ratio x 28).
 * The fist part counted on the off hand is the bare pet's own damage, which the score used to drop:
 * two Wu's Fist of Mastery +10 then scored below Fangol +10 alone (the owner, 2026-12-05: "wouldn't
 * giving my 2 wu fists be better??").
 */
function weaponHit(set: readonly Placed[], ctx: PetScoreContext): number {
  const main = set.find((p) => p.slot === 'PRIMARY')
  if (main === undefined) return 0
  const r = meleeRatio(main.row)
  if (isTwoHand(main.row)) return r * PET_WEIGHTS.twoHand
  const off = set.find((p) => p.slot === 'SECONDARY')
  const offR = off !== undefined && !isTwoHand(off.row) ? meleeRatio(off.row) : 0
  const offHit = offR > 0 && r > 0 ? ctx.dw * (ctx.baseHit + offR * PET_WEIGHTS.oneHand) : 0
  return r * PET_WEIGHTS.oneHand + offHit
}

/** Damage per main-hand round the set adds over the bare pet. */
export function damageValue(set: readonly Placed[], ctx: PetScoreContext): number {
  let pct = 0
  let haste = 0
  for (const p of set) {
    pct += sumWeighted(p.row.stats, PET_WEIGHTS.damagePct)
    haste = Math.max(haste, p.row.stats.HASTE ?? 0)
  }
  const hit = (ctx.baseHit + weaponHit(set, ctx)) * (1 + pct / 100) * (1 + haste / 100)
  return hit - ctx.baseHit
}

export function tankValue(set: readonly Placed[]): number {
  let s = 0
  for (const p of set) s += sumWeighted(p.row.stats, PET_WEIGHTS.tank)
  return s
}

export function setValue(set: readonly Placed[], mode: PetMode, ctx: PetScoreContext): number {
  return mode === 'tank' ? tankValue(set) : damageValue(set, ctx)
}

/** One item alone in its first slot: the storage table's Tank and Damage columns. */
export function itemValue(row: GearRow, mode: PetMode, ctx: PetScoreContext): number {
  const slot: EquipSlot = row.slots.includes('PRIMARY') ? 'PRIMARY' : row.slots[0]
  return setValue([{ slot, row }], mode, ctx)
}
