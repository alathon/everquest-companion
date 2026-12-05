// leveling/guide/useLogGuide.ts — the player's own guide rows, climbs and crawls, from the snapshots
// the Leveling tab already reads. The RAW progression snapshot on purpose, not
// `useCreditedProgression`: that one moves merchant sales onto their loot and blanks `coinSold`, and
// the guide counts a merchant sale as the kept loot it already valued (shared/levelingGuideLog.ts).

import { useMemo } from 'react'
import type { LevelingSnap, ProgressionSnap } from '@shared/types'
import { guideFromLog, type GuideLog } from '@shared/levelingGuideLog'
import type { GuidePrefs } from '@shared/levelingGuide'
import { sinceFrom } from '@shared/levelingGuideRate'
import {
  climbEdits,
  playerCrawls,
  guideClimbs,
  nextClimbMultiplier,
  reincarnatedSoFar,
  type GuideClimb,
  type PlayerCrawls,
  type Reincarnated
} from '@shared/levelingGuideClimbs'
import { useModule } from '../../../lib/useModule'
import { useLootHistory } from '../../loot/useLootHistory'
import { EMPTY_PROGRESSION } from '../progressionDelta'
import { EMPTY_LEVELING } from '../levelingModule'

export interface LogGuide {
  log: GuideLog
  climbs: GuideClimb[]
  reincarnated: Reincarnated
  /** the next climb's multiplier (1 = base rate) */
  nextMultiplier: number
  crawls: PlayerCrawls
}

/** undefined = all journeys; null = journey filter on but no run found (an empty result). */
export function useLogGuide(prefs: Pick<GuidePrefs, 'rate' | 'climbRanks' | 'next' | 'since'>, journeyFrom?: number | null): LogGuide {
  const snap = useModule<ProgressionSnap>('progression') ?? EMPTY_PROGRESSION
  const leveling = useModule<LevelingSnap>('leveling') ?? EMPTY_LEVELING
  const loot = useLootHistory()
  const { levels, aaSpends: spends } = leveling
  const input = useMemo(() => ({ levels, spends, snap }), [levels, spends, snap])
  const climbs = useMemo(() => guideClimbs(input, prefs.climbRanks), [input, prefs.climbRanks])
  const reincarnated = useMemo(() => reincarnatedSoFar(input), [input])
  const nextMultiplier = nextClimbMultiplier(prefs.next, reincarnated)
  const { rate, since } = prefs
  // "Since" (owner, 2026-11-29: "perhaps also include some sort of last 30 days calculation to
  // exclude OLD data as an option?"): local midnight N days back, moving on with the day
  const today = new Date().toDateString()
  const sinceStart = useMemo(() => sinceFrom(since, new Date(today).getTime()), [since, today])
  const from = journeyFrom === undefined ? sinceStart : journeyFrom === null ? Infinity : Math.max(journeyFrom, sinceStart ?? -Infinity)
  const log = useMemo(
    () =>
      guideFromLog({
        snap,
        dings: levels,
        spends,
        loot,
        rate,
        nextClimb: nextMultiplier,
        climbRanks: climbEdits(climbs),
        ...(from === null ? {} : { window: { from, to: Infinity } })
      }),
    [snap, levels, spends, loot, rate, nextMultiplier, climbs, from]
  )
  const crawls = useMemo(() => playerCrawls(snap, loot), [snap, loot])
  return { log, climbs, reincarnated, nextMultiplier, crawls }
}
