// spells/useSpellSetOverlayFeed.ts - the Spell set overlay's feed (owner, 2026-11-29, fork #13, beta):
// the Lines tab's three suggested sets (Buffs, Heals, Combat) for the tab's classes, level and Undead box,
// written to the storage the overlay window shares with this one (shared/spellSetOverlay.ts).
//
// THE SAME RANKING AS THE TAB: `suggestSpellSet`, `knownSpells` and `suggestStackNames` from
// src/shared/spellSetSuggest.ts, with the inputs SuggestedSpellSet.tsx gives them. Mounted only
// while the overlay is open (SpellSetOverlayPublisher.tsx); a payload the store already holds is
// not written again. READ ONLY: nothing is written to the game.

import { useEffect, useMemo, useState } from 'react'
import type { CharacterSnap } from '@shared/characterTypes'
import type { ClassAbbr } from '@shared/classCombo'
import type { LevelUnlockData } from '@shared/levelUnlocks'
import type { SpellSetFiles } from '@shared/spellSetsFile'
import { SPELL_SET_OVERLAY_KEY, spellSetOverlayPayload } from '@shared/spellSetOverlay'
import { SUGGEST_KINDS, knownSpells, suggestSpellSet, suggestStackNames } from '@shared/spellSetSuggest'
import { useModule } from '../../lib/useModule'
import { useObservedSpellRanks } from '../../lib/useObservedSpellRanks'
import { useSpellSets } from '../leveling/useSpellSets'
import { useLoadoutViews } from './useLoadoutViews'
import { useSeenConflicts } from './useSeenConflicts'

/** The game folder's saved sets, read once (read only): they mark which gems you are known to have. */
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

function write(raw: string): void {
  try {
    if (localStorage.getItem(SPELL_SET_OVERLAY_KEY) !== raw) localStorage.setItem(SPELL_SET_OVERLAY_KEY, raw)
  } catch {
    // Storage refused the write: the overlay keeps the sets it last read.
  }
}

export function useSpellSetOverlayFeed(
  data: LevelUnlockData,
  classes: readonly ClassAbbr[],
  level: number,
  opts: { cap: number; undead: boolean }
): void {
  const { cap, undead } = opts
  const reply = useSavedSetFiles()
  const me = useModule<CharacterSnap>('character')?.character?.name
  const logSets = useSpellSets()
  const ranks = useObservedSpellRanks()
  const known = useMemo(() => knownSpells({ log: logSets, ranks, files: reply, me }), [logSets, ranks, reply, me])
  const names = useMemo(() => suggestStackNames(data.spells, classes, level), [data.spells, classes, level])
  const views = useLoadoutViews(names)
  const seen = useSeenConflicts(data.spells)
  const raw = useMemo(() => {
    if (data.spells.length === 0) return null
    const sets =
      classes.length === 0 ? [] : SUGGEST_KINDS.map((k) => suggestSpellSet(data, classes, level, { kind: k.kind, views, cap, known, ranks, undead, seen }))
    return JSON.stringify(spellSetOverlayPayload(classes, level, sets, undead))
  }, [data, classes, level, views, cap, known, ranks, undead, seen])
  useEffect(() => {
    if (raw !== null) write(raw)
  }, [raw])
}
