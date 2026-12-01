// overlay/useSpellSetOverlaySets.ts - the sets the Spell set overlay shows (fork #13, beta): what the
// main window last wrote into the storage the two windows share (shared/spellSetOverlay.ts), kept
// current by the `storage` event the main window's writes fire here.
//
// READ AGAIN ONCE THE LISTENER IS ON (fixed 2026-11-30, found by tests/e2e/spell-sets.e2e.mts). The
// main window starts writing the moment the overlay opens (AppCelebrations mounts the feed on the
// same open), so its first write can land after this window's first read and before the effect
// adds the listener: no event, and the overlay sat at "Waiting for the spell list" until the sets
// next changed. Reading once more after `addEventListener` closes that gap.
// Relative imports, so tests/spellSetOverlayStorage.test.mts can load it.

import { useEffect, useState } from 'react'
import { EMPTY_SPELL_SET_OVERLAY, SPELL_SET_OVERLAY_KEY, parseSpellSetOverlay, type SpellSetOverlayPayload } from '../../../shared/spellSetOverlay'

function readStored(): SpellSetOverlayPayload {
  try {
    return parseSpellSetOverlay(localStorage.getItem(SPELL_SET_OVERLAY_KEY))
  } catch {
    return EMPTY_SPELL_SET_OVERLAY
  }
}

/** The sets the main window last wrote, kept current by the `storage` event it fires here. */
export function useSpellSetOverlaySets(): SpellSetOverlayPayload {
  const [payload, setPayload] = useState(readStored)
  useEffect(() => {
    const onStorage = (e: StorageEvent): void => {
      if (e.key === SPELL_SET_OVERLAY_KEY || e.key === null) setPayload(readStored())
    }
    window.addEventListener('storage', onStorage)
    // A write between the first read and the line above fired no event here.
    setPayload(readStored())
    return () => {
      window.removeEventListener('storage', onStorage)
    }
  }, [])
  return payload
}
