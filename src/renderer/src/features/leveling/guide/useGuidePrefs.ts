// leveling/guide/useGuidePrefs.ts — the guide's settings, remembered (localStorage, machine-local,
// live across windows through `useRawPref`). One key for the whole set; `sanitizeGuidePrefs` reads
// a stale or broken value as the defaults. Shared by the Leveling Guide tab and the Maps tab.

import { useCallback, useMemo } from 'react'
import { sanitizeGuidePrefs, type GuidePrefs } from '@shared/levelingGuide'
import { useRawPref } from '../../combat/useCombatPrefs'

const KEY = 'eq.leveling.guide'

function parse(raw: string | null): unknown {
  if (raw === null || raw === '') return null
  try {
    return JSON.parse(raw) as unknown
  } catch {
    return null
  }
}

export function useGuidePrefs(): [GuidePrefs, (patch: Partial<GuidePrefs>) => void] {
  const [raw, setRaw] = useRawPref(KEY)
  const prefs = useMemo(() => sanitizeGuidePrefs(parse(raw)), [raw])
  const set = useCallback(
    (patch: Partial<GuidePrefs>) => {
      try {
        setRaw(JSON.stringify({ ...prefs, ...patch }))
      } catch {
        // storage refused: the click does nothing this time rather than throwing in a handler
      }
    },
    [prefs, setRaw]
  )
  return [prefs, set]
}
