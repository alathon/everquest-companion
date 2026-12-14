// planner/bisSkillMods.ts — AN ITEM'S SKILL MODS ON THE BEST IN SLOT BOARD, AS AN ESTIMATE (owner,
// 2026-12-13: *"maybe add it as a item to drag between the tiers? F->S"*; the chip is
// `tierChips.SKILL_MOD_DEFAULT_TIER`'s, the model is the Plan tab's, issue #27).
//
// NO SECOND MODEL: `skillModWorth.skillModWorth` says what a mod is worth in points of the stat it
// stands in for (Offense 5% = 3.75 ATK). The Plan tab prices those points at its focus's weight on that
// stat; this file prices them at the BOARD'S lane for that stat, the stat chip's own arithmetic (lane
// weight x value / unit). The Skill mods chip's lane then scales the whole: in C (x1) a mod counts
// exactly as that many points of its stand-in, in B four times that (step 4), in Unassigned nothing,
// which is the sheet as it was before the chip.
//
// THE PLAN'S GATES, READ OFF THE BOARD: a focus that weighs the stand-in at 0 scores the mod 0 there, so
// a stand-in the board has in Unassigned scores it 0 here. Channeling's casting stat is Mana by the
// picked classes' conversion (none for a pure melee party); Archery and Throwing count only while the
// Ranged ratio chip is in a tier (the Plan counts them for the Ranged focus only).
//
// PURE, relative imports (the shared/planner house rule).

import type { GearRole } from './roleWeights'
import type { SkillMod } from './skillMod'
import { skillModWorth, type SkillModStandIn } from './skillModWorth'
import { tierWeight, type TierChip, type TierSetup } from './tierChips'

/** The board chip a stand-in stat is: the casting stat is the Mana it gives. */
const CHIP_OF: Readonly<Record<SkillModStandIn, TierChip>> = { ATTACK: 'ATTACK', AC: 'AC', BACKSTAB: 'BACKSTAB', DEX: 'DEX', manaStat: 'MANA' }

/** Mana per point of the casting stat, and the board's units: what a stand-in's points come to on the board. */
export interface SkillModBoard {
  setup: TierSetup
  units: Readonly<Record<TierChip, number>>
  /** mana per point of INT and of WIS for the picked classes (`tierWeights.conversionsFor`) */
  conv: { manaPerInt: number; manaPerWis: number }
}

/** Does the board serve one of the focuses a skill is limited to? */
function servesFocus(focuses: readonly GearRole[] | undefined, setup: TierSetup): boolean {
  if (focuses === undefined) return true
  return focuses.some((f) => (f === 'range' ? setup.board.RATIO_RANGED !== 'Off' : setup.board.MANA !== 'Off'))
}

/** One mod's points with the Skill mods chip in C: its stand-in points at the board's lane for the stand-in. */
export function skillModAtC(mod: SkillMod, board: SkillModBoard): number {
  const worth = skillModWorth(mod)
  if (worth === undefined || !servesFocus(worth.focuses, board.setup)) return 0
  const chip = CHIP_OF[worth.standIn]
  const value = worth.standIn === 'manaStat' ? worth.points * Math.max(board.conv.manaPerInt, board.conv.manaPerWis) : worth.points
  return (tierWeight(board.setup.board[chip], board.setup.step) * value) / board.units[chip]
}

/** The Skill mods chip's share of a score: the points and the mods that earned them; undefined when none count. */
export interface SkillModShare {
  /** the mods' points with the chip in C (the stand-ins' lanes alone) */
  atC: number
  points: number
  mods: SkillMod[]
}

export function skillModShare(mods: readonly SkillMod[] | undefined, board: SkillModBoard): SkillModShare | undefined {
  const lane = tierWeight(board.setup.board.SKILL_MOD, board.setup.step)
  if (lane === 0 || mods === undefined || mods.length === 0) return undefined
  const counted = mods.map((m) => ({ m, at: skillModAtC(m, board) })).filter((x) => x.at !== 0)
  if (counted.length === 0) return undefined
  const atC = counted.reduce((sum, x) => sum + x.at, 0)
  return { atC, points: lane * atC, mods: counted.map((x) => x.m) }
}
