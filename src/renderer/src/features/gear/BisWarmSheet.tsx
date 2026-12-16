// gear/BisWarmSheet.tsx — THE BEST IN SLOT SHEET WORKED OUT WITH NOTHING ON SCREEN (owner, 2026-12-15: "best in slot page
// loads REALLY slow"; audits/2026-12-15-bis-speed.md). The tab's own inputs and sheet hooks, with the stored choices and
// the same excluded and locked items, so the kept slots (useBisSheet.ts, lib/kept.ts) hold the answer the tab asks for
// and its first open reads it. Mounted for a few seconds at a time by `BisWarm` (bisWarm.tsx); draws nothing.

import { useBisInputs, useBisSheet } from './useBisSheet'
import { useBisPrefs } from './useBisData'
import { useExcludedItems } from './excludedItems'
import { useLockedItems } from './lockedItems'

export function BisWarmSheet(): null {
  const [prefs] = useBisPrefs()
  const inputs = useBisInputs(prefs)
  const excluded = useExcludedItems().keys
  const locked = useLockedItems().locks
  const { classes, deity, model, plus, statCaps, outside } = inputs
  useBisSheet(inputs.rows, prefs, { classes: classes.classes, deity, model, state: plus, statCaps, outside, excluded, locked })
  return null
}
