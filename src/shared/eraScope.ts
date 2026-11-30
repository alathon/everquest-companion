// eraScope.ts — WHAT IS IN PLAY RIGHT NOW: today's clock and the player's expansion choices
// (`shared/expansions.ts`), held as module state so the pure era predicates can ask without every
// caller threading them through. Replaces the hand-flipped `CURRENT_ERA` constant (2026-11-28): the
// era now follows the release dates, so Kunark comes into era by itself on 2026-12-08.
//
// WHO SETS IT: main at boot and on every change (`main/storeExpansions.ts`), and each renderer from
// main's push (`renderer/src/lib/useMetInLog.ts`). Unset, it is "every released expansion, today",
// which is what a test or a script that never calls `setExpansionPrefs` gets. The data build does
// not read this at all (`DATA_BUILD_ERA`).
//
// `scopeGeneration()` moves whenever the answer can have changed (prefs set, or the clock crossed a
// release date). `metInLog.ts` folds it into `metVersion`/`eraVersion`, so every era cache and memo
// keyed on those recomputes with no second key to remember. Pure, relative imports.

import {
  DEFAULT_EXPANSION_PREFS,
  currentEraAt,
  currentEraLabelAt,
  expansionInPlayAt,
  nextReleaseAfter,
  normalizeExpansionPrefs,
  sameExpansionPrefs,
  type ExpansionId,
  type ExpansionPrefs
} from './expansions'
import type { Era } from './planner/era'
import { maxCharacterLevel, maxItemTier } from './planner/statCaps'

/**
 * THE DAY THE UNIT TESTS STAND ON unless they set one. Under node's test runner (it sets
 * `NODE_TEST_CONTEXT` in every test process) the default clock is fixed at 2026-11-28, the day the
 * hand-flipped constant was replaced, so the hundreds of tests written against a classic server do
 * not all turn red by themselves on 2026-12-08. A test about the flip sets its own day
 * (`setEraClock`). The app (main and renderer) never has the variable, so it always reads the real
 * clock. `globalThis` rather than `process`: the renderer has no `process`. The same variable keeps
 * the wiki ledger out of tests (`scripts/sources/wikiLedger.ts`).
 */
export const TEST_DAY = new Date(2026, 10, 28)

function defaultClock(): () => Date {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined>; versions?: Record<string, string | undefined> } }).process
  // Electron is excluded: e2e launches the app from a node:test process, so its main process inherits
  // the variable while its renderer (no `process`) reads the real clock. Both read the real one.
  const pinned = proc?.env?.NODE_TEST_CONTEXT !== undefined && proc.versions?.electron === undefined
  return pinned ? () => new Date(TEST_DAY.getTime()) : () => new Date()
}

let prefs: ExpansionPrefs = DEFAULT_EXPANSION_PREFS
let clock: () => Date = defaultClock()
let generation = 0

/** The answer for the window [from, until): it cannot change until the clock reaches `until`. */
let cached: { era: Era; from: number; until: number } | null = null

function invalidate(): void {
  cached = null
  generation++
}

/** The player's stored choice (normalized here, so a malformed push cannot break a verdict). */
export function setExpansionPrefs(next: unknown): void {
  const n = normalizeExpansionPrefs(next)
  if (sameExpansionPrefs(n, prefs)) return
  prefs = n
  invalidate()
}

export function expansionPrefs(): ExpansionPrefs {
  return prefs
}

/** Tests only: stand the app on a given day. `null` restores the default clock (header). */
export function setEraClock(now: (() => Date) | null): void {
  clock = now ?? defaultClock()
  invalidate()
}

export function eraNow(): Date {
  return clock()
}

function answer(): { era: Era; from: number; until: number } {
  const now = clock()
  const t = now.getTime()
  if (cached !== null && t >= cached.from && t < cached.until) return cached
  if (cached !== null) generation++
  cached = { era: currentEraAt(now, prefs), from: t, until: nextReleaseAfter(now) }
  return cached
}

/** The latest ladder era in play (classic, or Kunark from 2026-12-08 unless unticked). The ONE value
 *  every "what does the server ship" question reads. */
export function currentEra(): Era {
  return answer().era
}

/** What the current era is called on screen today ("Classic + Nektropos Castle"): one label for the
 *  Expansions card and every Current era control. */
export function currentEraLabel(): string {
  return currentEraLabelAt(clock(), prefs)
}

/**
 * THE LEVEL CAP TODAY: 50, then 55 from Rulers of Kunark (`statCaps.ts KUNARK_LAUNCH`, local midnight).
 * Read at use time, never held in a module constant, so a running app flips at midnight; on the
 * app's clock, so the unit tests stand on `TEST_DAY` (50) unless they set a day. It follows the date,
 * not the Expansions boxes: the server's cap does not move because a player unticked Kunark.
 */
export function levelCapNow(): number {
  return maxCharacterLevel(clock())
}

/**
 * THE ITEM TIER CAP TODAY: +10, then +11 from Rulers of Kunark (`statCaps.ts maxItemTier`). Read at
 * use, on the app's clock, like `levelCapNow` (tests stand on `TEST_DAY`: +10). Merge exp still stops
 * at +10 (`itemStats.ITEM_MERGE_MAX_TIER`); the last step takes the Kunark raid item.
 */
export function itemMaxTierNow(): number {
  return maxItemTier(clock())
}

/** Is this release (ladder step or side content) in play today for this player? */
export function expansionInPlay(id: ExpansionId): boolean {
  return expansionInPlayAt(id, clock(), prefs)
}

/** Moves whenever an era answer may have changed (header). */
export function scopeGeneration(): number {
  answer()
  return generation
}
