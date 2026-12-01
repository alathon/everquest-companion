// spells/spellSetParty.ts - THE GROUP THE BUFFS SET IS SOLVED WITH, ONE VALUE FOR THE WINDOW (fork #13).
//
// The group strip on Spells > Spell sets edits it (useLoadoutGroup.ts); the tab, Fill from Suggested
// set and the Spell set overlay's feed all solve the Buffs set with it (useSpellSetSuggestInputs.ts).
// Until 2026-11-30 only the tab did, so Fill and the overlay could hand a grouped player a Buffs set
// the tab no longer showed. Read from localStorage on first use and kept in this module, so an edit
// on the tab reaches the other two at once. The key keeps its first name so a stored group survives.
//
// Relative imports and no MUI: node-tested in tests/spellSetLevel.test.mts.

import { useSyncExternalStore } from 'react'
import { readParty, type PartyMember } from '../../../../shared/spellParty'

const PARTY_KEY = 'eq.spells.party'

/** localStorage can throw (a private window, blocked site data): then the group is not kept. */
export function readKey(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeKey(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Not kept past this window; the group still applies while it is open.
  }
}

/** The stored group, read on first use; null until then. */
let stored: PartyMember[] | null = null
const listeners = new Set<() => void>()

function partyNow(): PartyMember[] {
  stored ??= readParty(readKey(PARTY_KEY))
  return stored
}

function subscribe(l: () => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** Store the group and tell every reader in this window. */
export function setLoadoutParty(next: PartyMember[]): void {
  writeKey(PARTY_KEY, JSON.stringify(next))
  stored = next
  for (const l of listeners) l()
}

/** The group the Buffs set is solved with: the same value wherever it is read in this window. */
export function useLoadoutParty(): PartyMember[] {
  return useSyncExternalStore(subscribe, partyNow)
}
