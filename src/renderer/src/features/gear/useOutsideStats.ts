// gear/useOutsideStats.ts — THE ATTRIBUTE POINTS THE BEST IN SLOT SHEET'S GEAR ADDS TO (owner,
// 2026-12-12: *"take into account the recommended buffs for my trio into the stats"*): the race's and
// classes' starting stats, Innate Eminence, and the buffs the Spell sets tab suggests. The sums and
// their sources are `shared/planner/statOutside.ts`; this hook only gathers what they read.
//
// THE BUFFS ARE THE SPELL SETS TAB'S OWN SUGGESTION (`suggestSpellSet`, Buffs plus Permanent: what is
// kept up, never a short fight buff), for the BOARD's classes and Level box, at the ranks the log saw.
// Solo: a group-mate's buffs are not the trio's. Nothing is asked of the spell file while the box is off.

import { useMemo } from 'react'
import { aaRankOf } from '@shared/aaRanks'
import type { ClassAbbr } from '@shared/classCombo'
import { levelCapNow } from '@shared/eraScope'
import { EMINENCE_AA, outsideStats, type OutsideStats } from '@shared/planner/statOutside'
import { reincarnationsOldestFirst } from '@shared/reincarnationClimbs'
import { currentLoadout } from '@shared/reincarnationPenalty'
import type { BuffTotals } from '@shared/spellLoadout'
import { classDisplayName } from '@shared/spellLevels'
import { suggestSpellSet, suggestStackNames } from '@shared/spellSetSuggest'
import type { LevelingSnap } from '@shared/types'
import { useModule } from '../../lib/useModule'
import { useObservedSpellRanks } from '../../lib/useObservedSpellRanks'
import { useAaRanks } from '../aa/useAaRanks'
import { useLevelUnlocks } from '../leveling/useLevelUnlocks'
import { useLoadoutViews } from '../spells/useLoadoutViews'
import { useSeenConflicts } from '../spells/useSeenConflicts'

const NO_NAMES: string[] = []
const NO_TOTALS: BuffTotals[] = []

/** The suggested Buffs and Permanent sets' totals for these classes at this level; none while `on` is false. */
function useTrioBuffs(classes: readonly ClassAbbr[], level: number, on: boolean): readonly BuffTotals[] {
  const data = useLevelUnlocks()
  const ranks = useObservedSpellRanks()
  const seen = useSeenConflicts(data.spells)
  const names = useMemo(() => (on ? suggestStackNames(data.spells, classes, level) : NO_NAMES), [on, data, classes, level])
  const views = useLoadoutViews(names)
  return useMemo(() => {
    if (!on || classes.length === 0) return NO_TOTALS
    const query = { views, cap: levelCapNow(), ranks, seen }
    return (['buff', 'permanent'] as const).flatMap((kind) => suggestSpellSet(data, classes, level, { ...query, kind }).buffs?.totals ?? [])
  }, [on, data, classes, level, views, ranks, seen])
}

/** The race the log's latest reincarnation into these classes named; null when none did. */
function useRaceOf(classes: readonly ClassAbbr[]): string | null {
  const snap = useModule<LevelingSnap>('leveling')
  const levels = snap?.levels
  const spends = snap?.aaSpends
  return useMemo(() => {
    if (levels === undefined || spends === undefined || classes.length === 0) return null
    return currentLoadout(reincarnationsOldestFirst(levels, spends), classes.map(classDisplayName))?.race ?? null
  }, [levels, spends, classes])
}

/** Everything that is not gear, for the board's classes and level. `buffs` false leaves the buffs out. */
export function useOutsideStats(classes: readonly ClassAbbr[], level: number, buffs: boolean): OutsideStats {
  const { ranked } = useAaRanks()
  const eminence = aaRankOf(ranked, EMINENCE_AA)
  const race = useRaceOf(classes)
  const totals = useTrioBuffs(classes, level, buffs)
  return useMemo(() => outsideStats({ race, classes, eminence }, totals), [race, classes, eminence, totals])
}
