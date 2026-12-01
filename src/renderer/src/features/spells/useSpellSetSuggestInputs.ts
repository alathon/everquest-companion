// spells/useSpellSetSuggestInputs.ts - WHAT THE SUGGESTED SPELL SET IS BUILT FROM, IN ONE PLACE (fork #13).
//
// Three places ask `suggestSpellSet` for a set: the Spell sets tab (SuggestedSpellSet.tsx), Fill from
// Suggested set in the editor (SpellSetFill.tsx) and the Spell set overlay's feed
// (useSpellSetOverlayFeed.ts). Each used to gather the inputs itself, and they drifted: Fill read no
// saved-set files, so its "not seen in your spellbook" marks differed; only the tab solved Buffs
// with the group; the overlay capped a typed level and the others did not. Both hooks here are the
// one way in, so the three always suggest the same set for the same classes and kind.
//
// READ ONLY: nothing is written to the game.

import { useEffect, useMemo, useState } from 'react'
import type { CharacterSnap } from '@shared/characterTypes'
import type { ClassAbbr } from '@shared/classCombo'
import { levelCapNow } from '@shared/eraScope'
import type { LevelUnlockData } from '@shared/levelUnlocks'
import type { SpellSetFiles } from '@shared/spellSetsFile'
import { knownSpells, suggestStackNames, type SuggestQuery } from '@shared/spellSetSuggest'
import { useModule } from '../../lib/useModule'
import { useObservedSpellRanks } from '../../lib/useObservedSpellRanks'
import { useLevelUnlocks } from '../leveling/useLevelUnlocks'
import { useSpellSets } from '../leveling/useSpellSets'
import { useLinesPicks } from './spellLinesPicks'
import { spellSetLevel } from './spellSetLevel'
import { useLoadoutParty } from './spellSetParty'
import { useLoadoutViews } from './useLoadoutViews'
import { useSeenConflicts } from './useSeenConflicts'

export interface SpellSetLevel {
  /** the level suggested for (spellSetLevel.ts) */
  level: number
  /** the log's level within the cap: what "use my level" goes back to */
  mine: number
  cap: number
}

/** The tab's level: the typed one (spellLinesPicks.ts), else the log's, else the cap; never above the cap. */
export function useSpellSetLevel(): SpellSetLevel {
  const { typed } = useLinesPicks()
  const logLevel = useModule<CharacterSnap>('character')?.level?.level
  const cap = levelCapNow()
  return useMemo(
    () => ({ level: spellSetLevel(typed, logLevel, cap), mine: spellSetLevel(null, logLevel, cap), cap }),
    [typed, logLevel, cap]
  )
}

/** The game folder's saved sets, read once per mount (read only): they mark which gems you are known to have. */
function useSavedSetFiles(): SpellSetFiles | null {
  const [reply, setReply] = useState<SpellSetFiles | null>(null)
  useEffect(() => {
    let live = true
    void window.eq.spellSetFiles().then((r) => {
      if (live) setReply(r)
    })
    return () => {
      live = false
    }
  }, [])
  return reply
}

export interface SpellSetSuggestInputs extends SpellSetLevel {
  data: LevelUnlockData
  /** `suggestSpellSet`'s query less the kind (and the tab's own Simulate upgrade, which moves no pick) */
  query: Omit<SuggestQuery, 'kind' | 'simulate' | 'gems'>
  /** the game folder's saved sets, for the tab's Compare a saved set */
  files: SpellSetFiles | null
  me: string | undefined
}

/**
 * Everything a suggested set is built from, for these classes: the data, the level and cap, the
 * ranks the log saw, the spells you are known to have (the log and your saved sets), the client's
 * stacking rows, the stacking pairs your logs saw, the Undead box and the group. `stacking` false
 * skips asking the spell file for stacking rows, for a caller that wants no Buffs or Pet set now;
 * the rows only change those two kinds.
 */
export function useSpellSetSuggestInputs(classes: readonly ClassAbbr[], stacking = true): SpellSetSuggestInputs {
  const data = useLevelUnlocks()
  const at = useSpellSetLevel()
  const { level, cap } = at
  const { undead } = useLinesPicks()
  const party = useLoadoutParty()
  const files = useSavedSetFiles()
  const me = useModule<CharacterSnap>('character')?.character?.name
  const logSets = useSpellSets()
  const ranks = useObservedSpellRanks()
  // What the log and your own saved sets show you have: a gem with no such evidence is flagged.
  const known = useMemo(() => knownSpells({ log: logSets, ranks, files, me }), [logSets, ranks, files, me])
  const names = useMemo(
    () => (stacking ? suggestStackNames(data.spells, classes, level, party) : []),
    [stacking, data.spells, classes, level, party]
  )
  const views = useLoadoutViews(names)
  const seen = useSeenConflicts(data.spells)
  const query = useMemo(() => ({ views, cap, known, ranks, undead, seen, party }), [views, cap, known, ranks, undead, seen, party])
  return useMemo(() => ({ ...at, data, query, files, me }), [at, data, query, files, me])
}
