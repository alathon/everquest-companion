// leveling/guide/useLogGuide.ts — the player's own guide rows, from the snapshots the Leveling tab
// already reads. The RAW progression snapshot on purpose, not `useCreditedProgression`: that one
// moves merchant sales onto their loot and blanks `coinSold`, and the guide counts a merchant sale
// as the kept loot it already valued (shared/levelingGuideLog.ts).

import { useMemo } from 'react'
import type { LevelingSnap, ProgressionSnap } from '@shared/types'
import { guideFromLog, type GuideLog } from '@shared/levelingGuideLog'
import type { LevelRate } from '@shared/levelingGuide'
import { useModule } from '../../../lib/useModule'
import { useLootHistory } from '../../loot/useLootHistory'
import { EMPTY_PROGRESSION } from '../progressionDelta'
import { EMPTY_LEVELING } from '../levelingModule'

export function useLogGuide(rate: LevelRate): GuideLog {
  const snap = useModule<ProgressionSnap>('progression') ?? EMPTY_PROGRESSION
  const leveling = useModule<LevelingSnap>('leveling') ?? EMPTY_LEVELING
  const loot = useLootHistory()
  return useMemo(
    () => guideFromLog({ snap, dings: leveling.levels, spends: leveling.aaSpends, loot, rate }),
    [snap, leveling.levels, leveling.aaSpends, loot, rate]
  )
}

