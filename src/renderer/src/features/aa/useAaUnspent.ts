// aa/useAaUnspent.ts — the current character's unspent AA points (shared/aaPointsWarn.ts), for the
// nav row's "!", the Alt. Adv. tab's header and the alert watcher; the player's N for the alert; and
// the player's per-character switch for the warning (2026-12-05).

import { useCallback, useMemo } from 'react'
import { AA_POINTS_ALERT_AT_KEY, aaAlertAtOf, aaPointsWarnFor, aaPointsWarnKey, aaUnspentOf, type AaPointsWarnFor } from '@shared/aaPointsWarn'
import type { CharacterSnap } from '@shared/characterTypes'
import type { LevelingSnap } from '@shared/types'
import { useModule } from '../../lib/useModule'
import { useBoolPref, useRawPref } from '../combat/useCombatPrefs'

/** Unspent points, or null before the log states any; recomputed only when the AA arrays move. */
export function useAaUnspent(): number | null {
  const snap = useModule<LevelingSnap>('leveling')
  const gains = snap?.aaGains
  const spends = snap?.aaSpends
  return useMemo(() => aaUnspentOf(gains, spends), [gains, spends])
}

/** The alert's N (default 45), kept in this window's storage. */
export function useAaAlertAt(): [number, (n: number) => void] {
  const [raw, setRaw] = useRawPref(AA_POINTS_ALERT_AT_KEY)
  const set = useCallback((n: number) => setRaw(String(aaAlertAtOf(String(n)))), [setRaw])
  return [aaAlertAtOf(raw), set]
}

/** The character the log names, for callers with no AA board of their own (the nav row). */
export function useAaCharacter(): string | null {
  return useModule<CharacterSnap>('character')?.character?.name ?? null
}

export interface AaPointsWarnState {
  warn: AaPointsWarnFor | null
  /** The player's switch for this character (on until they turn it off). */
  on: boolean
  /** Turn it on or off for this character; nothing with no character named yet. */
  setOn: (on: boolean) => void
  /** A character is named, so the switch can be kept. */
  canSet: boolean
}

/** The warning for `character`, as the player's per-character switch says (shared/aaPointsWarn.ts). */
export function useAaPointsWarn(unspent: number | null, character: string | null): AaPointsWarnState {
  const [stored, store] = useBoolPref(aaPointsWarnKey(character ?? ''), true)
  const on = character === null || stored
  const setOn = useCallback(
    (v: boolean) => {
      if (character !== null) store(v)
    },
    [character, store]
  )
  return { warn: aaPointsWarnFor(unspent, on), on, setOn, canSet: character !== null }
}
