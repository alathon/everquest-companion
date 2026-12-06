// aaPointsWarn.ts — unspent AA points near the cap (owner, 2026-11-25): the Alt. Adv. nav row's
// "!" from 45, and the 'aaPointsUnspent' alert a player turns on for their own N.
//
// The game at the cap (owner's log, 2026-11-20): "You have gained an ability point!  You now have
// 50 ability points.", then "You must spend some of your ability points. You will no longer gain
// ability points." and "You have reached the AA point cap, and cannot gain any further experience
// until some of your stored AA point pool is used."
//
// ONLY AA POINTS STOP, NOT LEVEL EXPERIENCE (both players' logs, 2026-12-05): the cap line is printed
// before an ordinary "You gain experience! (N%)" line for the same kill, 7,275 of Malkil's 7,278 cap
// lines below 50 and all 43 of the owner's, and the levels keep coming. So the words say AA points
// stop; they never say experience stops (the game's own line does, and players read the app's).
//
// ON OR OFF, PER CHARACTER (a player, relayed by the owner, 2026-12-05: "ignore on that exclamation
// for AA's max 50 unspent; he can't spend more and he doesn't care"; the owner: "No, it should be a
// toggle he can turn off. We don't know if he has other classes he could go spend them on; only he
// knows that."): the Points card's switch, one per character (`aaPointsWarnKey`, default on). Off, no
// "!" and no amber or red line until the player turns it back on; nothing turns it on again by
// itself, and the app never hides the warning on its own (it cannot see the character's other
// loadouts). The opt-in alert has its own on/off on the Alerts tab.

import { unspentAaPoints, type AAGainLike, type AASpendLike } from './aa'

export const AA_POINT_CAP = 50
export const AA_POINTS_WARN_AT = 45

/** localStorage key of the player's N for the alert (a whole number, 1 to the cap). */
export const AA_POINTS_ALERT_AT_KEY = 'eq.aa.unspentAlertAt'

/** The seeded alert's banner and speech; the tokens are APP_SIGNAL_CAPTURES.aaPointsUnspent. */
export const AA_POINTS_ALERT_BANNER = '{points} unspent AA points: spend some before {cap}'
export const AA_POINTS_ALERT_SPEECH = '{points} unspent AA points'

/** The leveling snapshot's unspent pool, or null when none is served or no gain line was seen. */
export function aaUnspentOf(gains: readonly AAGainLike[] | undefined, spends: readonly AASpendLike[] | undefined): number | null {
  return gains === undefined ? null : unspentAaPoints(gains, spends ?? [])
}

export interface AaPointsWarn {
  cap: boolean
  tip: string
}

/** The nav row's warning: none below 45, a nudge from 45, the cap at 50. */
export function aaPointsWarnOf(unspent: number | null): AaPointsWarn | null {
  if (unspent === null || unspent < AA_POINTS_WARN_AT) return null
  if (unspent >= AA_POINT_CAP) return { cap: true, tip: 'AA cap reached: you earn no more AA points until you spend some.' }
  return { cap: false, tip: `${String(unspent)} unspent AA points: at ${String(AA_POINT_CAP)} you stop earning AA points.` }
}

/** localStorage key of one character's switch for the warning: '1' on, '0' off, absent on (`useBoolPref`). */
export function aaPointsWarnKey(character: string): string {
  return `eq.aa.unspentWarn.${character}`
}

/** 'warn': the "!" shows; 'off': the player switched the warning off for this character. */
export type AaWarnState = 'warn' | 'off'

export interface AaPointsWarnFor extends AaPointsWarn {
  state: AaWarnState
}

const OFF_TIP = 'You switched this warning off for this character. It stays off until you switch it back on, here on the Points card.'

/** The warning for this character: none below 45, else on or off as the player's switch says. */
export function aaPointsWarnFor(unspent: number | null, on: boolean): AaPointsWarnFor | null {
  const warn = aaPointsWarnOf(unspent)
  if (warn === null) return null
  return on ? { ...warn, state: 'warn' } : { ...warn, state: 'off', tip: OFF_TIP }
}

/** The stored N, held to 1..cap; the default is 45. */
export function aaAlertAtOf(raw: string | null): number {
  const n = raw === null || raw.trim() === '' ? Number.NaN : Math.round(Number(raw))
  return Number.isFinite(n) ? Math.min(AA_POINT_CAP, Math.max(1, n)) : AA_POINTS_WARN_AT
}

/** True when the pool rose to or past N from below it: once per upward crossing, never on the baseline. */
export function aaAlertCrossed(before: number | null, after: number | null, at: number): boolean {
  return before !== null && after !== null && before < at && after >= at
}

/** The 'aaPointsUnspent' tokens. */
export function aaPointsCaptures(points: number): Record<string, string> {
  return { points: String(points), cap: String(AA_POINT_CAP) }
}
