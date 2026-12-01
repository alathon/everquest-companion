// spells/useSpellSetOverlayFeed.ts - the Spell set overlay's feed (owner, 2026-11-29, fork #13, beta):
// the Spell sets tab's three suggested sets (Buffs, Heals, Combat) for the tab's classes, level,
// Undead box and group, written to the storage the overlay window shares with this one
// (shared/spellSetOverlay.ts).
//
// THE SAME SET AS THE TAB: `suggestSpellSet` with the inputs `useSpellSetSuggestInputs` gathers for
// the tab and Fill too. Mounted only while the overlay is open (SpellSetOverlayPublisher.tsx); a
// payload the store already holds is not written again. READ ONLY: nothing is written to the game.

import { useEffect, useMemo } from 'react'
import type { ClassAbbr } from '@shared/classCombo'
import { SPELL_SET_OVERLAY_KEY, spellSetOverlayPayload } from '@shared/spellSetOverlay'
import { SUGGEST_KINDS, suggestSpellSet } from '@shared/spellSetSuggest'
import { useSpellSetSuggestInputs } from './useSpellSetSuggestInputs'

function write(raw: string): void {
  try {
    if (localStorage.getItem(SPELL_SET_OVERLAY_KEY) !== raw) localStorage.setItem(SPELL_SET_OVERLAY_KEY, raw)
  } catch {
    // Storage refused the write: the overlay keeps the sets it last read.
  }
}

export function useSpellSetOverlayFeed(classes: readonly ClassAbbr[]): void {
  const { data, level, query } = useSpellSetSuggestInputs(classes)
  const raw = useMemo(() => {
    if (data.spells.length === 0) return null
    const sets = classes.length === 0 ? [] : SUGGEST_KINDS.map((k) => suggestSpellSet(data, classes, level, { ...query, kind: k.kind }))
    return JSON.stringify(spellSetOverlayPayload(classes, level, sets, query.undead === true))
  }, [data, classes, level, query])
  useEffect(() => {
    if (raw !== null) write(raw)
  }, [raw])
}
