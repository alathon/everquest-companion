// gear/excludedItems.ts — THE ITEMS A CHARACTER HAS TAKEN OFF ITS BEST IN SLOT SHEET (Malkil, relayed by
// the owner, 2026-12-12: "a new button next to the Add to Wishlist buttons to Exclude Item ... a way to
// see excluded items so that they can be un-excluded"). Per character + server, as item keys
// (`GearRow.key`), in the shared per-character store (lib/characterMarks.ts). An excluded item is
// dropped before the sheet scores (`bisSheet.bisAdmits`), worn and owned copies included; the Gear
// table, the wish list and item lookup do not read this.

import { useSyncExternalStore } from 'react'
import { createMarksStore, marksBlockedText } from '../../lib/characterMarks'

export const EXCLUDED_KEY = 'eq.gear.bisExcluded.byCharacter'

const store = createMarksStore({ key: EXCLUDED_KEY, storage: () => localStorage, bridge: () => window.eq })

export interface ExcludedItems {
  /** the excluded item keys; stable identity until a toggle or a character switch, so a sound memo dependency */
  keys: ReadonlySet<string>
  /** exclude an item, or put it back */
  toggle: (key: string) => void
  /** why the buttons are greyed (no character yet, or still reading it); null when they work */
  blocked: string | null
}

export function useExcludedItems(): ExcludedItems {
  const snap = useSyncExternalStore(store.subscribe, store.snapshot)
  return { keys: snap.keys, toggle: store.toggle, blocked: marksBlockedText(snap.status, 'Excluded items') }
}
