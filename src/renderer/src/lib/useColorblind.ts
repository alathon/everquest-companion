// useColorblind - whether the player turned on Colorblind-friendly colours (Preferences >
// Appearance; shared/goodBad.ts). A localStorage bit, live across every reader in this window and
// in every other window of the app (the storage event), like the other one-bit view prefs.

import { useBoolPref } from '../features/combat/useCombatPrefs'
import { COLORBLIND_KEY } from '@shared/goodBad'

/** The colorblind look's switch, and its setter. Off on a fresh install. */
export function useColorblindPref(): [boolean, (on: boolean) => void] {
  return useBoolPref(COLORBLIND_KEY, false)
}

/** Whether the colorblind look is on. */
export function useColorblind(): boolean {
  return useColorblindPref()[0]
}
