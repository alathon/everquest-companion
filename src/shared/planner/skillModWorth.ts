// planner/skillModWorth.ts - WHAT A COMBAT SKILL MOD IS WORTH TO ONE FOCUS, AS AN ESTIMATE (issue #27,
// owner 2026-12-11: "do what we can with assumptions on the stats"). The assumptions, the constants and
// the in-game test plan are written up in docs/plans/gear-progression-planner.md §2.3, "Skill mods".
//
// THE ASSUMED MODEL (EQEmu's, NOT MEASURED IN LEGENDS): a skill mod multiplies the skill by
// (100 + mod) / 100, capped at the item's "(N Max)" figure when it states one. So N% of a skill is
// N/100 x SKILL_MOD_TYPICAL_SKILL skill points (min the cap), and each point is priced as a fraction of
// a STAND-IN stat the focus already weighs: Offense and the melee weapon skills as ATK, Defense and the
// avoidance skills as AC, Channeling as the focus's casting stat, Archery and Throwing as the ranged
// DEX, Backstab as the BACKSTAB stat. The focus's own weight on that stat does the rest, so a focus
// that weighs ATK at 0 (Ranged) scores Offense at 0, and the dps dial that slides AC slides Defense.
//
// MODEST ON PURPOSE: every point also takes SKILL_MOD_ESTIMATE_SHARE, so 1% of any skill is worth at
// most 0.75 of one point of its stand-in (2.5 x 1 x 0.3). A 5% mod never outbids 5 points of the
// real stat, and a real stat upgrade always outranks a guess.
//
// BEST IN SLOT READS THE SAME MODEL (owner, 2026-12-13: skill mods as a chip on the tier board):
// `skillModWorth` gives a mod's stand-in points, and `bisSkillMods.ts` prices them at the board's lane
// for the stand-in, so the two tabs never price one mod two ways.
//
// PURE, relative imports (the shared/planner house rule).

import type { GearRole } from './roleWeights'
import { skillModText, type SkillMod } from './skillMod'
import { weaponTypeOf } from './weaponType'

/** The skill a level-cap character is assumed to hold in a melee skill (Offense, Defense, a weapon). */
export const SKILL_MOD_TYPICAL_SKILL = 250

/** The share of the assumed worth a score counts while the model is untested in game. */
export const SKILL_MOD_ESTIMATE_SHARE = 0.3

/** The stat a skill's points are priced as: a `stats` key the focuses weigh, or the casting stat. */
export type SkillModStandIn = 'ATTACK' | 'AC' | 'BACKSTAB' | 'DEX' | 'manaStat'

interface SkillModRule {
  standIn: SkillModStandIn
  /** stand-in points per skill point, before the estimate share */
  perPoint: number
  /** the only focuses the skill counts for; absent is every focus that weighs the stand-in */
  focuses?: readonly GearRole[]
}

const AVOIDANCE: SkillModRule = { standIn: 'AC', perPoint: 0.5 }
const MELEE_WEAPON: SkillModRule = { standIn: 'ATTACK', perPoint: 0.5 }
const RANGED_WEAPON: SkillModRule = { standIn: 'DEX', perPoint: 0.5, focuses: ['range'] }

/**
 * BY SKILL, lower case. Offense and Defense are whole-fight skills (every swing, every hit taken), so a
 * point counts in full; Dodge, Parry, Block and Riposte are one avoidance roll each, half; a weapon skill
 * only pays while that weapon is in hand, half. Channeling keeps a caster's spell when hit, and only the
 * casting focuses read it. A skill not named here (tradeskills, Kick, Bash) scores 0.
 */
const RULES: Readonly<Record<string, SkillModRule>> = {
  offense: { standIn: 'ATTACK', perPoint: 1 },
  defense: { standIn: 'AC', perPoint: 1 },
  dodge: AVOIDANCE,
  parry: AVOIDANCE,
  block: AVOIDANCE,
  riposte: AVOIDANCE,
  channeling: { standIn: 'manaStat', perPoint: 1, focuses: ['dd', 'dot', 'healer'] },
  backstab: { standIn: 'BACKSTAB', perPoint: 1 }
}

function ruleOf(skill: string): SkillModRule | undefined {
  const named = RULES[skill.toLowerCase()]
  if (named !== undefined) return named
  const weapon = weaponTypeOf(skill)
  if (weapon === null) return undefined
  return weapon === 'ARCHERY' || weapon === 'THROWING' ? RANGED_WEAPON : MELEE_WEAPON
}

/** The skill points a mod adds at the typical skill, held to the item's "(N Max)". */
export function skillModPoints(mod: SkillMod): number {
  const raw = (mod.percent / 100) * SKILL_MOD_TYPICAL_SKILL
  return mod.cap !== undefined && raw > mod.cap ? mod.cap : raw
}

/** What a mod is worth in points of its stand-in stat, the estimate share taken: Offense 5% is 3.75 ATK. */
export interface SkillModWorth {
  standIn: SkillModStandIn
  /** stand-in points: skill points x the rule's rate x `SKILL_MOD_ESTIMATE_SHARE` */
  points: number
  /** the only focuses the skill counts for; absent is every focus that weighs the stand-in */
  focuses?: readonly GearRole[]
}

/**
 * ONE MODEL FOR BOTH TABS: the Plan tab prices these points at its focus's weight on the stand-in
 * (`skillModCredit`), Best in Slot at the board's lane for the stand-in (`bisSkillMods.ts`). A skill
 * the rules do not name is `undefined`.
 */
export function skillModWorth(mod: SkillMod): SkillModWorth | undefined {
  const rule = ruleOf(mod.skill)
  if (rule === undefined) return undefined
  const points = skillModPoints(mod) * rule.perPoint * SKILL_MOD_ESTIMATE_SHARE
  return rule.focuses === undefined ? { standIn: rule.standIn, points } : { standIn: rule.standIn, points, focuses: rule.focuses }
}

/** One mod's estimated worth to a focus; `weightOf` is the focus's weight on a stand-in, class gate applied. */
function modCredit(mod: SkillMod, role: GearRole, weightOf: (s: SkillModStandIn) => number): number {
  const worth = skillModWorth(mod)
  if (worth === undefined || (worth.focuses !== undefined && !worth.focuses.includes(role))) return 0
  return worth.points * weightOf(worth.standIn)
}

/** The skill mods' share of a score: the sum of each mod's estimate, 0 for none. */
export function skillModCredit(mods: readonly SkillMod[] | undefined, role: GearRole, weightOf: (s: SkillModStandIn) => number): number {
  let sum = 0
  for (const m of mods ?? []) sum += modCredit(m, role, weightOf)
  return sum
}

/** The hover's note when a score holds any skill-mod credit, `undefined` when it holds none. */
export function skillModEstimateNote(mods: readonly SkillMod[] | undefined, role: GearRole, weightOf: (s: SkillModStandIn) => number): string | undefined {
  const counted = (mods ?? []).filter((m) => modCredit(m, role, weightOf) !== 0)
  return counted.length === 0 ? undefined : skillModEstimateText(counted)
}

/** The words both tabs say beside a score that counts these mods (Plan hover, Best in Slot cards). */
export function skillModEstimateText(mods: readonly SkillMod[]): string {
  return `score includes ${mods.map(skillModText).join(', ')} as an estimate (skill mods are assumed until tested in game)`
}
