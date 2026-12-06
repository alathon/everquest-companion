// aaPointsWarn.ts — unspent AA points near the cap (owner, 2026-11-25): the Alt. Adv. nav row's
// "!" from 45, and the 'aaPointsUnspent' alert a player turns on for their own N.
//
// The game at the cap (owner's log, 2026-11-20): "You have gained an ability point!  You now have
// 50 ability points.", then "You must spend some of your ability points. You will no longer gain
// ability points." and "You have reached the AA point cap, and cannot gain any further experience
// until some of your stored AA point pool is used."
//
// NOTHING TO BUY, OR IGNORED (a player, relayed by the owner, 2026-12-05: "ignore on that exclamation
// for AA's max 50 unspent; he can't spend more and he doesn't care"): `aaPointsWarnFor` reads the
// character's situation. When the app can tell nothing is left to spend on (classes known, no AA open
// at their level, none the log cannot settle: shared/aaBoard.ts `aaOpenKeys`), there is no "!": the
// points bank and the Points card says so. Otherwise the player may ignore it for that character; it
// stays hidden while every AA open to buy was already open when they ignored it, and comes back when a
// new one opens (a level, another loadout, a new AA in the table). Undone on the same card.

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
  if (unspent >= AA_POINT_CAP) return { cap: true, tip: 'AA cap reached: spend points, you earn no experience until you do.' }
  return { cap: false, tip: `${String(unspent)} unspent AA points: spend some before ${String(AA_POINT_CAP)} stops your experience.` }
}

/** localStorage key of the ignored warnings: by character name, the AAs open to buy when it was ignored. */
export const AA_POINTS_IGNORED_KEY = 'eq.aa.unspentWarnIgnored'

/** By character name, the keys `aaOpenKeys` gave when the player ignored the warning. */
export type AaWarnIgnored = Readonly<Record<string, readonly string[]>>

/** The stored ignores, kept only where they are a name to a list of AA keys; anything else is none. */
export function aaWarnIgnoredOf(raw: string | null): AaWarnIgnored {
  let parsed: unknown = null
  try {
    parsed = raw === null || raw === '' ? null : JSON.parse(raw)
  } catch {
    return {}
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
  const kept = Object.entries(parsed as Record<string, unknown>).filter(
    (e): e is [string, string[]] => Array.isArray(e[1]) && e[1].every((k) => typeof k === 'string')
  )
  return Object.fromEntries(kept)
}

/** The ignores with one character's set to the AAs open now, or cleared with `null`. */
export function withAaWarnIgnored(all: AaWarnIgnored, who: string, open: readonly string[] | null): AaWarnIgnored {
  const rest = Object.entries(all).filter(([w]) => w !== who)
  return Object.fromEntries(open === null ? rest : [...rest, [who, [...open]]])
}

/** What points could buy now (shared/aaBoard.ts `aaOpenKeys`), and whether the app can tell: not with no classes known. */
export interface AaOpen {
  keys: readonly string[]
  known: boolean
}

/** 'warn': the "!" shows; 'maxed': nothing left to buy, so no "!"; 'ignored': the player hid it. */
export type AaWarnState = 'warn' | 'maxed' | 'ignored'

export interface AaPointsWarnFor extends AaPointsWarn {
  state: AaWarnState
}

const MAXED_TIP = `Nothing left to buy: every AA your classes can buy at your level is maxed, so your points bank. At ${String(AA_POINT_CAP)} the game stops your experience until some are spent.`
const IGNORED_TIP = 'You ignored this warning for this character. It comes back when an AA you could not buy then opens up: a new level, another loadout, or a new AA.'

/** The warning for this character: none below 45; no "!" when nothing is left to buy or the player ignored it. */
export function aaPointsWarnFor(unspent: number | null, open: AaOpen, ignored: readonly string[] | undefined): AaPointsWarnFor | null {
  const warn = aaPointsWarnOf(unspent)
  if (warn === null) return null
  if (open.known && open.keys.length === 0) return { ...warn, state: 'maxed', tip: MAXED_TIP }
  if (ignored !== undefined && open.keys.every((k) => ignored.includes(k))) return { ...warn, state: 'ignored', tip: IGNORED_TIP }
  return { ...warn, state: 'warn' }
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
