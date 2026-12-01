// spells/useSpellSetShowRanks.ts - the "show ranks" setting of the suggested spell set (owner,
// 2026-11-30: "Yes but give them a setting or toggle to hide it"): "Frost Shock (rank IV)" on the
// Spell set overlay and in the Lines tab's Copy as text. One value in the storage the overlay window
// shares with the main window (SPELL_SET_OVERLAY_RANKS_KEY, beside the overlay's kind pick), so the
// overlay's footer toggle and the tab's checkbox are the same setting. Shown by default.
//
// MUI-free: the overlay bundle imports it too. Relative imports, so
// tests/spellSetOverlayStorage.test.mts can load it.

import { useEffect, useState } from 'react'
import { SPELL_SET_OVERLAY_RANKS_KEY, parseSpellSetOverlayRanks } from '../../../../shared/spellSetOverlay'

function readRanks(): boolean {
  try {
    return parseSpellSetOverlayRanks(localStorage.getItem(SPELL_SET_OVERLAY_RANKS_KEY))
  } catch {
    return true
  }
}

/** The setting and its setter; follows a change made in the other window (the `storage` event). */
export function useSpellSetShowRanks(): [boolean, (show: boolean) => void] {
  const [show, setShow] = useState(readRanks)
  useEffect(() => {
    const onStorage = (e: StorageEvent): void => {
      if (e.key === SPELL_SET_OVERLAY_RANKS_KEY || e.key === null) setShow(readRanks())
    }
    window.addEventListener('storage', onStorage)
    // A change made in the other window between the first read and the line above fired no event
    // here (the overlay's sets had the same gap: overlay/useSpellSetOverlaySets.ts).
    setShow(readRanks())
    return () => {
      window.removeEventListener('storage', onStorage)
    }
  }, [])
  const set = (next: boolean): void => {
    setShow(next)
    try {
      localStorage.setItem(SPELL_SET_OVERLAY_RANKS_KEY, next ? 'on' : 'off')
    } catch {
      // Storage refused: the choice lasts until the window closes.
    }
  }
  return [show, set]
}
