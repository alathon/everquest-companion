// spells/useSeenConflicts.ts - THE PLAYER'S OWN CONFLICT MAP, FOR THE BUFF SOLVER (fork #13).
//
// The (spell, blocker) pairs every log read showed blocking ("Your Strength spell did not take
// hold. (Blocked by Harnessing of Spirit.)"), kept by main in `<userData>/buff-conflicts-seen.json`
// (shared/buffConflictsSeen.ts says how). Asked once, and again whenever the engine counts a new
// blocked line (the live `buffConflicts` pairs move), so a pair seen tonight splits the suggested
// Buff and Pet sets, Fill and the overlay without a restart. Indexed against the catalog's lines here so
// every surface asks the same question. Undefined while the map is empty or the ask failed: the
// solver then reads no map.

import { useEffect, useMemo, useState } from 'react'
import type { BuffConflictsSnap } from '@shared/buffConflicts'
import { enginePairsStamp, seenConflicts, type SeenBlockPair, type SeenConflicts } from '@shared/buffConflictsSeen'
import { useModule } from '../../lib/useModule'

export function useSeenConflicts(spells: readonly { name: string; line?: string }[]): SeenConflicts | undefined {
  const live = useModule<BuffConflictsSnap>('buffConflicts')?.pairs
  const stamp = useMemo(() => enginePairsStamp(live), [live])
  const [pairs, setPairs] = useState<readonly SeenBlockPair[]>([])
  useEffect(() => {
    let on = true
    void window.eq
      .getSeenBuffBlocks()
      .then((p) => {
        if (on) setPairs(p)
      })
      .catch(() => undefined)
    return () => {
      on = false
    }
  }, [stamp])
  return useMemo(() => (pairs.length === 0 ? undefined : seenConflicts(pairs, spells)), [pairs, spells])
}
