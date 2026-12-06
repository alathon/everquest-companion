// aa/useAaUnspent.ts — the current character's unspent AA points (shared/aaPointsWarn.ts), for the
// nav row's "!", the Alt. Adv. tab's header and the alert watcher; the player's N for the alert; and
// the warning as the character's situation reads it (nothing left to buy, or ignored, 2026-12-05).

import { useCallback, useMemo } from 'react'
import { aaBoard, aaOpenKeys, type AaBoardRow } from '@shared/aaBoard'
import {
  AA_POINTS_ALERT_AT_KEY,
  AA_POINTS_IGNORED_KEY,
  aaAlertAtOf,
  aaPointsWarnFor,
  aaUnspentOf,
  aaWarnIgnoredOf,
  withAaWarnIgnored,
  type AaOpen,
  type AaPointsWarnFor
} from '@shared/aaPointsWarn'
import type { LevelingSnap } from '@shared/types'
import { useModule } from '../../lib/useModule'
import { useRawPref } from '../combat/useCombatPrefs'
import { useAaRanks } from './useAaRanks'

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

/** What the character's own combo could spend points on at `level`; the app cannot tell with no classes known. */
export function aaOpenOf(ownBoard: readonly AaBoardRow[], level: number | null, known: boolean): AaOpen {
  return { keys: aaOpenKeys(ownBoard, level), known }
}

/** The detected combo's open AAs, for a caller with no board of its own (the nav row). */
export function useAaOwnOpen(): { character: string | null; open: AaOpen } {
  const { character, level, detected, ranked } = useAaRanks()
  const open = useMemo(() => aaOpenOf(aaBoard(ranked, { classes: detected, own: true }), level, detected.length > 0), [ranked, level, detected])
  return { character, open }
}

export interface AaPointsWarnState {
  warn: AaPointsWarnFor | null
  /** Hide the warning for this character until a new AA opens. */
  ignore: () => void
  /** Show it again. */
  unignore: () => void
}

/** The warning for `character` over `open`, with the per-character ignore (shared/aaPointsWarn.ts). */
export function useAaPointsWarn(unspent: number | null, character: string | null, open: AaOpen): AaPointsWarnState {
  const [raw, setRaw] = useRawPref(AA_POINTS_IGNORED_KEY)
  const all = useMemo(() => aaWarnIgnoredOf(raw), [raw])
  const ignored = character === null ? undefined : all[character]
  const save = useCallback(
    (keys: readonly string[] | null) => {
      if (character !== null) setRaw(JSON.stringify(withAaWarnIgnored(all, character, keys)))
    },
    [all, character, setRaw]
  )
  const ignore = useCallback(() => save(open.keys), [save, open.keys])
  const unignore = useCallback(() => save(null), [save])
  return { warn: aaPointsWarnFor(unspent, open, ignored), ignore, unignore }
}
