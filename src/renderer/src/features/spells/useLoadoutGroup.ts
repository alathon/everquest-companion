// spells/useLoadoutGroup.ts — WHO YOU ARE GROUPED WITH, for the suggested buff set.
//
// The ask (Garrett, 2026-09-26): buff stacking that takes group members into account. The buff set's
// pool is your buffs plus what a group-mate can put on you (`suggestSpellSet`'s `party`,
// `shared/spellSetBuffSide.ts`); this hook holds the group the pool is drawn from. It began as the
// Loadout tab's pool hook; that tab folded into Spells > Spell sets on 2026-11-30 and the pool itself
// moved into the suggestion, so what is left here is the stored group and the /who offers.
//
// The group is a per-machine preference, one for every character (the class pins are per character;
// the group is not): two localStorage keys (the list, and your own colour), read once, validated by
// the shared readers on the way back in. The keys keep their first names so a stored group survives.
//
// EVERYTHING THAT GROUPS, ORDERS OR OFFERS IS THE SHARED MODULE'S (ruling 4). This file holds state.

import { useCallback, useMemo, useState } from 'react'
import {
  partyColors,
  partySuggestions,
  readParty,
  readSelfColor,
  type PartyMember,
  type PartySuggestion,
  type RosterClasses
} from '@shared/spellParty'
import { useModule } from '../../lib/useModule'

const PARTY_KEY = 'eq.spells.party'
const SELF_COLOR_KEY = 'eq.spells.party.self'

/** The group, as the strip draws and edits it. */
export interface LoadoutGroup {
  party: PartyMember[]
  setParty: (next: PartyMember[]) => void
  setSelfColor: (slot: number) => void
  /** The colour slot a caster wears, you included. */
  colorOf: (caster: string) => number
  /** Roster members whose classes a `/who` row stated and who are not in the group yet. */
  suggestions: PartySuggestion[]
}

/** localStorage can throw (a private window, blocked site data): then the group is not kept. */
function readKey(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function writeKey(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Not kept past this window; the group still applies while it is open.
  }
}

export function useLoadoutGroup(): LoadoutGroup {
  const [party, setStored] = useState(() => readParty(readKey(PARTY_KEY)))
  const [selfColor, setSelf] = useState(() => readSelfColor(readKey(SELF_COLOR_KEY)))
  const setParty = useCallback((next: PartyMember[]) => {
    writeKey(PARTY_KEY, JSON.stringify(next))
    setStored(next)
  }, [])
  const setSelfColor = useCallback((slot: number) => {
    writeKey(SELF_COLOR_KEY, String(slot))
    setSelf(readSelfColor(String(slot)))
  }, [])
  const colors = useMemo(() => partyColors(party, selfColor), [party, selfColor])
  const colorOf = useCallback((caster: string) => colors.get(caster) ?? 0, [colors])
  // THE ROSTER IS THE ENGINE'S, and a member carries `classes` only where a `/who` row stated
  // them. Absent on an engine that does not read other players' rows: then nothing is offered.
  const roster = useModule<{ members?: RosterClasses[] }>('roster')
  const suggestions = useMemo(() => partySuggestions(roster?.members ?? [], party), [roster, party])
  return { party, setParty, setSelfColor, colorOf, suggestions }
}
