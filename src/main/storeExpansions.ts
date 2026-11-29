// storeExpansions.ts — the persisted half of Preferences > Expansions (shared/expansions.ts): the
// releases the player unticked from the current era. Through the `settingsStore` door like
// `storeResists.ts`; read and written through the shared normalizer. Absent = none unticked, which
// is the default, so no schema bump.
//
// Every read that changes the answer is also handed to `shared/eraScope.ts`, so main's own era
// verdicts (zone routing, the zone loot pack, the spell and gear joins) follow the stored choice.

import { settingsStore } from './store'
import { normalizeExpansionPrefs, type ExpansionPrefs } from '../shared/expansions'
import { setExpansionPrefs as applyToScope } from '../shared/eraScope'

/** The stored blob, defaulted. Never throws, never returns a partial. */
export function getExpansionPrefs(): ExpansionPrefs {
  return normalizeExpansionPrefs(settingsStore.get('expansions'))
}

/** Replace the blob (validated: the renderer supplies it); applied to main's era scope at once. */
export function setExpansionPrefs(next: unknown): ExpansionPrefs {
  const n = normalizeExpansionPrefs(next)
  settingsStore.set('expansions', n)
  applyToScope(n)
  return n
}

/** At boot, before any era verdict is cached: main's scope follows what was stored. */
export function applyStoredExpansionPrefs(): void {
  applyToScope(getExpansionPrefs())
}
