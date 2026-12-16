// gear/bisWarm.tsx — WARM THE BEST IN SLOT SHEET AT IDLE (owner, 2026-12-15: "best in slot page loads REALLY slow";
// audits/2026-12-15-bis-speed.md). The first open of the tab searched the whole sheet (about 1.4 s blocked in a release
// build). Once the engine is up and the window is idle, `BisWarmSheet` is mounted for WARM_MS, long enough for the
// spellbook, the ownership read and the other late inputs to land, so the kept slots hold the sheet the tab will ask for;
// then it is taken down. It comes back every REWARM_MS while the tab is not open: with nothing moved every slot answers at
// once, and an input that moved (loot, a new export) is worked out then, at idle, instead of when the tab opens.
// Never while Best in slot is on screen: the tab keeps its own sheet then. Eager and small: the sheet's code is the
// lazy `BisWarmSheet`, fetched with the rest of the tabs (lazyTab.tsx).

import { Suspense, useEffect, useRef, useState, type JSX } from 'react'
import type { View } from '../../appViews'
import { lazyView, whenEngineUp } from '../../lazyTab'

const WarmSheet = lazyView(async () => ({ default: (await import('./BisWarmSheet')).BisWarmSheet }))

/** After the engine is up, how long before the first warm-up. */
const FIRST_MS = 5_000
/** How long one warm-up keeps the sheet's hooks mounted: the late inputs land well inside it. */
const WARM_MS = 10_000
/** Between warm-ups while the tab is not open. */
const REWARM_MS = 180_000

const idle = (fn: () => void): (() => void) => {
  if (typeof requestIdleCallback !== 'function') {
    const t = setTimeout(fn, 50)
    return () => clearTimeout(t)
  }
  const id = requestIdleCallback(fn, { timeout: 5_000 })
  return () => cancelIdleCallback(id)
}

/** Mounts the hidden sheet at idle, a few seconds at a time; nothing while `view` is Best in slot. */
export function BisWarm({ view }: { view: View }): JSX.Element | null {
  const [on, setOn] = useState(false)
  const shown = useRef(view)
  shown.current = view
  useEffect(() => {
    let stop: (() => void) | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    const cycle = (): void => {
      stop = idle(() => {
        if (shown.current !== 'bis') setOn(true)
        timer = setTimeout(() => {
          setOn(false)
          timer = setTimeout(cycle, REWARM_MS)
        }, WARM_MS)
      })
    }
    let started = false
    const off = whenEngineUp(() => {
      if (started) return
      started = true
      timer = setTimeout(cycle, FIRST_MS)
    })
    return () => {
      off()
      stop?.()
      clearTimeout(timer)
    }
  }, [])
  if (!on || view === 'bis') return null
  return (
    <Suspense fallback={null}>
      <WarmSheet />
    </Suspense>
  )
}
