// useNavHidden.ts - the hidden-tab list (shared/navHidden.ts) as a hook, read from the localStorage
// subscription the folds and the rail use: the menu, its foot control and the Preferences card all
// move together on any one press, and across windows.

import { useCallback, useMemo } from 'react'
import { NAV_HIDDEN_KEY, readHiddenTabs, setTabHidden, writeHiddenTabs } from '@shared/navHidden'
import { useRawPref } from '../features/combat/useCombatPrefs'

export interface NavHidden {
  hidden: readonly string[]
  /** Hide (true) or show (false) one row. */
  setHidden: (view: string, hide: boolean) => void
  /** Show every hidden row again. */
  showAll: () => void
}

export function useNavHidden(): NavHidden {
  const [raw, setRaw] = useRawPref(NAV_HIDDEN_KEY)
  const hidden = useMemo(() => readHiddenTabs(raw), [raw])
  const setHidden = useCallback(
    (view: string, hide: boolean) => {
      setRaw(writeHiddenTabs(setTabHidden(hidden, view, hide)))
    },
    [hidden, setRaw]
  )
  const showAll = useCallback(() => {
    setRaw(null)
  }, [setRaw])
  return { hidden, setHidden, showAll }
}
