// spellSetBuffSide.ts - THE BUFF AND PET SIDES OF A SUGGESTED SPELL SET (fork #13).
//
// The owner (2026-11-30), on Spells > Loadout next to Spells > Spell sets: "to me loadout and spell
// set should be combined into 1 no? loadout barely has anything different, so just incorporate
// things from loadout that are missing into the new Spell sets". The Loadout tab is gone; what it
// had that the suggested set did not is here, in the suggestion's own terms:
//
//   * THE PET SIDE (owner, 2026-11-15: "move all pet buffs to a pet chip/tab"). A `Pet` or `Summoned
//     Pet` target buff sits in the pet's slots, so it is solved apart and contests only pet buffs.
//   * THE GROUP (Garrett, 2026-09-26: buff stacking that "take[s] into account group members"). The
//     pool is your buffs plus what each group-mate can put on you (`partyCandidates`); your gems are
//     the kept buffs you cast, and what a group-mate keeps up on you is listed by caster after them.
//   * HOW SURE THE STACKING IS: the solver's tally of verdicts read from the player's own spell file,
//     and whether the search was exhaustive (`LoadoutSet.certainty`, `read`, `provenOptimal`).
//   * LEFT OUT, AND WHY: every buff that lost its slot, what beat it and what that cost.
//   * THE TOTALS ("From your buffs", owner 2026-09-10): what the shown gems and the group's buffs add
//     up to, read at each spell's rank, or at least the Simulate upgrade rank when that is set.
//
// Only a spell the Spell sets reference lists is one of YOUR gems (an outgrown rung never is), and a
// situational buff (invis, levitate, vision, breath) never takes a gem. A group-mate's buff is not
// on your reference, so it is held only to the situational rule.
//
// Pure: no React, no Electron. Tests: tests/spellSetBuffSide.test.mts.

import type { ClassAbbr } from './classCombo'
import type { UnlockSpell } from './levelUnlocks'
import {
  DEFAULT_STAT_WEIGHTS,
  buffTotals,
  buildLoadout,
  loadoutCandidates,
  type BuffTotals,
  type LoadoutCandidate,
  type LoadoutCertainty,
  type LoadoutRejection
} from './spellLoadout'
import { SELF_CASTER, keepByCaster, partyCandidates, type PartyMember } from './spellParty'
import { isUtilityBuff } from './spellLineRef'
import { spellStatText, type SpellStatGrant } from './spellStats'
import type { StackSpellView } from './spellStack'
import type { SeenConflicts } from './buffConflictsSeen'
import { buffBeats, hintsByNewer, seenRank, withRank, type PickContext, type UpgradeHint } from './spellSetRankHints'
import type { SuggestedGem } from './spellSetSuggest'

/** One group-mate's share of what is kept up on you, in their own gems. */
export interface GroupGems {
  caster: string
  gems: SuggestedGem[]
}

/** A buff that lost its slot; with a group, who could have cast it. */
export interface SuggestedLeftOut extends LoadoutRejection {
  casters?: string[]
}

/** What the buff and pet sets carry beside their gems. */
export interface SuggestedBuffSide {
  /** `exact`, `mixed` or `flagged`: how many verdicts came from the player's own spell file. */
  certainty: LoadoutCertainty
  read: { exact: number; total: number }
  /** False when a group of conflicting buffs was too large to search exhaustively. */
  provenOptimal: boolean
  /** What each group-mate keeps up on you, after your own gems. Empty with no group. */
  group: GroupGems[]
  left: SuggestedLeftOut[]
  /** The shown gems and the group's buffs, added up. */
  totals: BuffTotals
}

export interface BuffSideQuery extends PickContext {
  side: 'self' | 'pet'
  views?: ReadonlyMap<string, StackSpellView>
  /** The group-mates (`readParty`); absent or empty for a solo player. Only the self side reads it. */
  party?: readonly PartyMember[]
  /** Simulate upgrade: the totals read every buff at least at this rank. The picks do not move. */
  simulate?: number
  /** The player's own conflict map (buffConflictsSeen.ts): pairs the logs show blocking, for the set and the left-out list. */
  seen?: SeenConflicts
}

/** The buff side's gems (best first, untrimmed) and the rest, with totals once the gems are trimmed. */
export interface BuffSideResult {
  gems: SuggestedGem[]
  totalsFor: (shown: readonly string[]) => BuffTotals
  side: Omit<SuggestedBuffSide, 'totals'>
}

/** At most three of a buff's grants, in words, each once: "STR +20, AC +15, HP +100". */
function buffWhy(grants: readonly SpellStatGrant[]): string {
  return [...new Set(grants.map(spellStatText))].slice(0, 3).join(', ')
}

/** The pool for one side, read at `tierOf` (base when absent), and who in the group casts each. */
function pool(
  at: { spells: readonly UnlockSpell[]; classes: readonly ClassAbbr[]; level: number },
  q: BuffSideQuery,
  tierOf?: (name: string) => number
): { cands: LoadoutCandidate[]; casters: ReadonlyMap<string, readonly string[]> } {
  const { spells, classes, level } = at
  const party = q.side === 'self' ? (q.party ?? []) : []
  const query = { level, views: q.views, ...(tierOf === undefined ? {} : { tierOf }) }
  const p = partyCandidates(spells, classes, party, { weights: DEFAULT_STAT_WEIGHTS, query })
  const onPet = q.side === 'pet'
  return { cands: p.candidates.filter((c) => (c.pet === true) === onPet), casters: p.casters }
}

/** Whether a candidate may stand in the set: yours from the reference, a group-mate's if not situational. */
function admits(c: LoadoutCandidate, q: BuffSideQuery, casters: ReadonlyMap<string, readonly string[]>): boolean {
  const mine = (casters.get(c.name)?.[0] ?? SELF_CASTER) === SELF_CASTER
  if (!mine) return !isUtilityBuff(c)
  const row = q.rows.get(c.name)
  return row !== undefined && row.utility !== true
}

/** One kept buff as a gem: its line, its seen rank where that moved its value, its hint. */
function gemOf(
  c: LoadoutCandidate,
  q: BuffSideQuery,
  at: { rank: number; upgrade?: UpgradeHint; also: readonly string[] }
): SuggestedGem {
  const line = q.rows.get(c.name)?.line
  return {
    name: c.name,
    ...(c.iconId === undefined ? {} : { iconId: c.iconId }),
    level: Math.min(...c.at.map((p) => p.level)),
    ...(line === undefined ? {} : { line }),
    classes: c.at.map((p) => p.cls),
    ...(at.rank > 0 ? { rank: at.rank } : {}),
    ...(at.upgrade === undefined ? {} : { upgrade: at.upgrade }),
    ...(c.enemy === true ? { enemy: true as const } : {}),
    ...(at.also.length > 0 ? { alsoBy: [...at.also] } : {}),
    why: withRank(buffWhy(c.grants), at.rank)
  }
}

/**
 * The buff (or pet) side of a suggested set: the solver's kept set, your gems first, the group's after,
 * with the stacking tally, the left-out list and a totals reader.
 */
export function suggestBuffSide(
  spells: readonly UnlockSpell[],
  classes: readonly ClassAbbr[],
  level: number,
  q: BuffSideQuery
): BuffSideResult {
  const tierOf = (name: string): number => seenRank(q.ranks, name)
  const at = { spells, classes, level }
  const { cands: all, casters } = pool(at, q, tierOf)
  // A rank is named only where it moved the value: a percent stat (haste) has no measured rate.
  const base = q.ranks === null ? null : new Map(pool(at, q).cands.map((c) => [c.name, c.score] as const))
  const hints = hintsByNewer(buffBeats(all, q))
  const set = buildLoadout(all.filter((c) => admits(c, q, casters)), { worn: level, cast: level, seen: q.seen })
  const party = q.side === 'self' ? (q.party ?? []) : []
  const groups = keepByCaster(set.keep, casters, party)
  const toGem = (c: LoadoutCandidate, caster: string): SuggestedGem => {
    const rank = base !== null && base.get(c.name) !== c.score ? tierOf(c.name) : 0
    const also = (casters.get(c.name) ?? []).filter((n) => n !== caster && n !== SELF_CASTER)
    return gemOf(c, q, { rank, upgrade: hints.get(c.name), also })
  }
  const mine = groups.find((g) => g.caster === SELF_CASTER)?.rows ?? []
  const others = groups.filter((g) => g.caster !== SELF_CASTER)
  // Simulate upgrade moves the totals only: the picks stay what the ranks the log saw give.
  const sim = q.simulate ?? 0
  const lifted =
    sim > 0 ? new Map(pool(at, q, (n) => Math.max(tierOf(n), sim)).cands.map((c) => [c.name, c] as const)) : null
  const read = (c: LoadoutCandidate): LoadoutCandidate => lifted?.get(c.name) ?? c
  const groupRows = others.flatMap((g) => g.rows)
  return {
    gems: mine.map((c) => toGem(c, SELF_CASTER)),
    totalsFor: (shown) => {
      const keep = new Set(shown)
      return buffTotals([...mine.filter((c) => keep.has(c.name)), ...groupRows].map(read))
    },
    side: {
      certainty: set.certainty,
      read: set.read,
      provenOptimal: set.provenOptimal,
      group: others.map((g) => ({ caster: g.caster, gems: g.rows.map((c) => toGem(c, g.caster)) })),
      left: set.rejected.map((r) => (party.length === 0 ? r : { ...r, casters: [...(casters.get(r.name) ?? [])] }))
    }
  }
}

/** Whether these classes have a buff that lands on a pet at this level: the Pet chip shows when so. */
export function hasPetBuffs(spells: readonly UnlockSpell[], classes: readonly ClassAbbr[], level: number): boolean {
  if (classes.length === 0) return false
  return loadoutCandidates(spells, classes, DEFAULT_STAT_WEIGHTS, { level }).some((c) => c.pet === true)
}
