// useZoneInteract — the pinned Zone & loot overlay's INTERACT MODE (owner, 2026-11-28). Pinned is
// click-through; the interact hotkey (Preferences > Hotkeys, a registered key, never a keyboard
// hook) hands the whole window the mouse and the overlay draws a border and a banner. The hotkey
// again, or the mouse leaving for 2 s after it came in, pins it again.
//
// It holds the chrome's 'window' capture reason (the whole-window one; this kind's own sensor is the
// header strip, so nothing else here holds it). Main's leave watch drops every reason once the
// pointer is outside, so while the 2 s run the reason is taken again: that is how a pointer that
// comes back in time still finds the window listening. Bounded: it stops when the 2 s are up.

import { useEffect, useRef, useState } from 'react'
import { onOverlayPointerExit } from './pointerExit'
import type { OverlayChrome } from './useOverlayChrome'

/** How long the pointer may be away before interact mode ends (owner: "for 2 s"). */
export const INTERACT_LEAVE_MS = 2000

export function useZoneInteract(chrome: Pick<OverlayChrome, 'locked' | 'capture'>): { interact: boolean; onEnter: () => void } {
  const [interact, setInteract] = useState(false)
  const on = useRef(false)
  const entered = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const chromeRef = useRef(chrome)
  chromeRef.current = chrome

  const stopTimer = (): void => {
    if (timer.current !== null) clearTimeout(timer.current)
    timer.current = null
  }
  const set = (next: boolean): void => {
    on.current = next
    entered.current = false
    stopTimer()
    setInteract(next)
    chromeRef.current.capture('window', next)
  }
  const setRef = useRef(set)
  setRef.current = set

  // Unpinning, or pinning from elsewhere, ends it: the lock is the mode's ground.
  useEffect(() => {
    on.current = false
    entered.current = false
    stopTimer()
    setInteract(false)
  }, [chrome.locked])

  useEffect(
    () =>
      window.eqOverlay.onZoneLootInteract(() => {
        if (chromeRef.current.locked) setRef.current(!on.current)
      }),
    []
  )

  useEffect(
    () =>
      onOverlayPointerExit(() => {
        if (!on.current || !entered.current) return
        setTimeout(() => {
          if (on.current) chromeRef.current.capture('window', true)
        }, 0)
        timer.current ??= setTimeout(() => setRef.current(false), INTERACT_LEAVE_MS)
      }),
    []
  )

  useEffect(() => stopTimer, [])

  return {
    interact,
    onEnter: () => {
      if (!on.current) return
      entered.current = true
      stopTimer()
    }
  }
}
