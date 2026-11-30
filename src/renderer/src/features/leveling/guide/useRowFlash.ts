// leveling/guide/useRowFlash.ts — which heatmap row is lit after a click, for 5 seconds (owner,
// 2026-11-29: "maybe a click on the value or zone name needs to highlight the row for 5 seconds? so
// i can easily see easier which zone maps to that level 50?"). A new click moves the light and
// restarts the 5 seconds, a click on the lit row too; unmounting clears the timer.

import { useCallback, useEffect, useState } from 'react'

export const ROW_FLASH_MS = 5000

export function useRowFlash(ms = ROW_FLASH_MS): { flashed: string | null; flash: (zone: string) => void } {
  // A fresh object per click, so a second click on the lit row re-runs the effect and restarts it.
  const [lit, setLit] = useState<{ zone: string } | null>(null)
  const flash = useCallback((zone: string) => {
    setLit({ zone })
  }, [])
  useEffect(() => {
    if (lit === null) return undefined
    const timer = setTimeout(() => {
      setLit(null)
    }, ms)
    return () => {
      clearTimeout(timer)
    }
  }, [lit, ms])
  return { flashed: lit?.zone ?? null, flash }
}
