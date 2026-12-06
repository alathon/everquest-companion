// features/inventory/countSource.ts — WHICH WITNESS THE APP COUNTS YOU BY, and how that choice is
// spelled on screen (JOS-294).
//
// THE DEFAULT MOVED FROM `log` TO `both`, and this file is where it moved. Four reports across
// three releases shared one root cause: a player runs `/outputfile inventory`, the app loads the
// dump by itself (JOS-253), and not one number changes — because the count source nobody had ever
// opened was `log`, and `log` reads the dump for nothing at all (reconcile.ts's `baseCounts` /
// `netCount`). A dump holding every required item read 0/2. Worse for the reporter whose log had
// been deleted: `LootModule` is an in-memory replay of the log, so a fresh log means zero held
// items, and under `log` the dump could not answer for a single one of them.
//
// AND THE FLIP IS PROVABLY A NO-OP FOR ANYONE WITHOUT A DUMP, which is why it can be a default
// change rather than a migration. With no dump loaded, `ProgressState.inventory` is `{}`, so
// `foldInventoryByKey` returns `{}` and `invByKey[k] ?? 0` is 0 for EVERY key. Then, in
// reconcile.ts:
//
//   the key set     `new Set([...keys(log), ...keys(invByKey)])` — invByKey is empty, so this is
//                   keys(log), and it is computed the same way under every source anyway.
//   baseCounts      `log`  → l                     `both` → max(l, 0) = l, since l >= 0.
//   netCount        `log`  → fromLog               `both` → max(0, fromLog) = fromLog, since
//                   fromLog is `Math.max(0, log - consumed)` and therefore >= 0 by construction.
//   the row filter  `l === 0 && i === 0 && spent === 0` — i is 0 either way and `spent` is
//                   `base - net`, identical by the two lines above.
//
// So every row, every `net` entry and the row ORDER reduce byte-identically to the log arithmetic.
// `l >= 0` is not an assumption: held counts are a sum of `e.count ?? 1` over loot lines
// (posky/heldCounts.ts), and no path subtracts. tests/countSourceDefault.test.mts pins the whole
// reduction as a deep-equality over a generated space rather than as prose.
//
// AN EXPLICIT CHOICE IS UNTOUCHED. `resolveCountSource` answers the default ONLY for a stored value
// that is absent or unreadable; every stored `log`, `inventory` or `both` comes back exactly as it
// was written. A user who picked the log on purpose keeps it, and the flip reaches only the players
// who never opened the dropdown — which is every reporter in this ticket.
//
// AND THE LABELS ARE TRUTHFUL AGAIN (JOS-294 scope D). Two of the three described JOS-128's reset
// semantics — "Export, plus loot since" and "Export if any, else log" — and JOS-141 REVERTED that
// rule nine releases ago. `inventory` is the dump EXACTLY (reconcile.ts:115,222; it never consults
// the log, and "plus loot since" was the single most misleading thing on screen for the user
// debugging why their export was not counted), and `both` is a per-item MAXIMUM, not a fallback:
// with a dump of 3 and a log of 5 it answers 5, which "Export if any, else log" says it will not.
// The labels live HERE, in one exported table, because the same three options are drawn by the Sky
// tab (QuestFilterBar) and the Loot ledger (LootChrome) off the same stored key, and they had
// drifted into two hand-maintained copies of the same wrong sentence.

// THE FOURTH SOURCE (JOS-186, owner ruling 2026-08-14). `rebaseline` is the reporter's own ask,
// almost verbatim: *manually load/correct the record with loading the exported inventory, and then
// have it only pay attention to the log changes going FORWARD*. Mechanically it is JOS-128's
// reverted reset — the dump as a baseline, the log accumulating from the generation instant — and
// the ONE thing that changes is consent: it is a fourth entry in this table rather than the
// behaviour everybody gets. The arithmetic and the cost live in reconcile.ts beside the other
// three; what lives here is the label, and the label has to state the cost, because a source that
// can LOWER a count is the only one of the four that can hide an item you really own.
//
// IT NEEDS AN INSTANT TO ANCHOR TO, and that is `rebaselineInstant` at the bottom of this file.
// With no dump — or with a dump this app could not date — there is no baseline, and the mode falls
// back to `both` rather than to a baseline of zero (which would be the cost with none of the ask).

import type { InventorySource } from '@shared/outputs/baseline'
import type { CountSource } from '@shared/types'

/** Where the pick is stored. One key, read by the Sky tab and the Loot ledger alike. */
export const COUNT_SOURCE_KEY = 'eq.countSource'

/**
 * What a player who has never opened the dropdown counts by: the export alone (owner, 2026-12-06).
 *
 * Was `both` (JOS-294). The owner's ruling on a tester's report: the log cannot see every way an
 * item leaves (traded, dropped, sold by hand), so a looted item kept reading held after it was gone.
 * "I think we need to only show what's in the outputfile inventory", and "we just need to make sure
 * it's obvious they need to run that command (with the bank open, and with the dragon hoard and
 * tradeskill depot open)": the screens that count say so (components/HeldExportNotice.tsx).
 * Currency-window items (Wind Runes, Motes and Fragments of Potential) are never in an export, so under
 * this source they read the currency ledger, log in less out (shared/currencyLedger.ts, owner 2026-12-06);
 * every other item reads the export, less what the log shows handed in, destroyed or sold after it.
 */
export const DEFAULT_COUNT_SOURCE: CountSource = 'inventory'

const KNOWN: readonly string[] = ['log', 'inventory', 'both', 'rebaseline', 'handins']

/**
 * A stored pick, or the default. `null` (never chosen) and an unreadable value both mean "this user
 * has stated nothing", which is exactly the population the default is for.
 */
export function resolveCountSource(stored: string | null): CountSource {
  return KNOWN.includes(stored ?? '') ? (stored as CountSource) : DEFAULT_COUNT_SOURCE
}

/** Set once the stored pick has been moved to the export-only default (2026-12-06). */
export const COUNT_SOURCE_MIGRATED_KEY = 'eq.countSource.exportDefault'

/**
 * The stored pick after the one-time move to the export-only default: a stored `both`, the old
 * default (almost always never chosen at all), is dropped so the new default answers; a deliberate
 * `log`, `handins`, `rebaseline` or `inventory` stays. Runs once (`migrated`), so a later pick of
 * `both` is kept.
 */
export function migrateStoredCountSource(stored: string | null, migrated: boolean): string | null {
  return !migrated && stored === 'both' ? null : stored
}

export interface CountSourceOption {
  value: CountSource
  /** the dropdown's own words */
  label: string
  /** the same fact as a sentence fragment, for a line that reads "counting from …" */
  phrase: string
  /** a one-sentence hover on the menu item (7-15 words), where the label alone is not enough */
  hint?: string
}

/**
 * The three options, in the order a player widens: one witness, the other witness, both.
 *
 * Each label states what the source COUNTS and what it ignores, because the reverted labels failed
 * on exactly that: they described a combination rule the app no longer has. `only` carries the
 * ignoring half in one word, and "higher of the two" is the max rule said in the way a player
 * checking a number can verify it.
 */
export const COUNT_SOURCE_OPTIONS: readonly CountSourceOption[] = [
  {
    value: 'log',
    label: 'Log only (ever looted)',
    phrase: 'the looted log only - the inventory export is ignored'
  },
  {
    value: 'inventory',
    label: 'Export only (as dumped)',
    // no longer than the old phrase: the Sky counts line must not wrap (sky-inventory-autoload)
    phrase: 'the inventory export only (currency from the log)'
  },
  {
    value: 'both',
    label: 'Both (higher of the two)',
    phrase: 'the log and the inventory export, whichever holds more of each item'
  },
  {
    // LAST, because it is the widening that goes the other way: the first three each ADD a witness,
    // and this one throws evidence away on purpose. The label says both halves of what it does —
    // where it starts, and what it discards — because it is the only option that can make a number
    // go DOWN, and a player who lands on it by accident has to be able to read why their count fell.
    value: 'rebaseline',
    label: 'Rebaseline (export, then log forward)',
    phrase:
      'the inventory export as the starting point, plus everything looted since it was written - older log lines are discarded'
  },
  {
    // Fork issue #2's suggestion, offered and never the default (owner, 2026-10-29). Unlike `log`,
    // a hand-over to ANY NPC takes the item off, quest or not; reconcile.ts argues the fold.
    value: 'handins',
    label: 'Log only (loot minus hand-ins)',
    phrase: 'the log alone - loot adds, hand-ins and destroys remove, the export is ignored',
    hint: 'Counts loot from your log, minus anything handed to an NPC or destroyed.'
  }
]

/** The counting-from sentence fragment for a source. Falls back to the value, which cannot happen
 *  through `resolveCountSource` and is still not worth throwing over on a caption. */
export function countSourcePhrase(s: CountSource): string {
  return COUNT_SOURCE_OPTIONS.find((o) => o.value === s)?.phrase ?? s
}

/**
 * IS THE DUMP IN PLAY AT ALL — the gate JOS-268 put on the freshness caption, moved here in JOS-294
 * because a second surface (the Ready tab) now asks the same question.
 *
 * Two of the three sources read the export; `log` reads it for nothing, so under `log` the file
 * could be a year old or missing and not one number on screen would differ. Read as SELECTED, not
 * as offered — every option is always offered, which would make the gate a no-op.
 */
export const countsFromInventory = (s: CountSource): boolean => s !== 'log' && s !== 'handins'

/**
 * DOES A TURN-IN RECORDED WITH '+' TAKE ITS ITEMS OFF A COUNT under this source?
 *
 * Only through the log witness, which `log` reads alone and `both` reads beside the dump (so under
 * `both` the number moves only where the log holds more than the dump). `inventory` and `rebaseline`
 * discount the dump by the turn-ins the LOG shows after it, never by a click time (JOS-409), and
 * `handins` follows the log's hand-overs and never reads the turn-in ledger (fork issue #2). A
 * count set by hand is the one exception everywhere: a turn-in recorded after it is taken off.
 * tests/skyRecordedTurnInCounts.test.mts pins this against the reconcile.
 */
export const recordedTurnInMovesCounts = (s: CountSource): boolean => s === 'log' || s === 'both'

/** The '+' hover: what recording a turn-in does to the counts under this source. */
export function recordTurnInTitle(s: CountSource): string {
  // `both` takes the higher witness, and a click never discounts the dump: an item the export
  // holds does not move, so "subtracted" alone was untrue with a dump loaded.
  if (s === 'both') return 'Record another turn-in; its items are subtracted from your log count, not your export.'
  return recordedTurnInMovesCounts(s)
    ? 'Record another turn-in. The items it required are subtracted, so the quest goes back to what you hold toward running it again.'
    : 'Record another turn-in; item counts stay the same unless you set them by hand.'
}

/**
 * The turned-in badge's hover. Under `handins` the counts follow the log's hand-overs, not the badge.
 *
 * Under `both` with an export loaded the progress is the higher of the log and export counts, and
 * a turn-in recorded by hand never lowers the export's (JOS-409), so "the items it required were
 * spent" was untrue while nothing moved (screen pass 2026-11-19, K1). `exportLoaded` defaults to
 * false: with no export `both` is the log alone, and the old words hold.
 */
export function turnedInHover(s: CountSource, count: number, exportLoaded = false): string {
  if (s === 'handins') {
    const times = count > 1 ? `${String(count)} times` : 'once'
    return `Turned in ${times}; item counts follow the hand-overs your log shows, not this badge.`
  }
  if (s === 'both' && exportLoaded) {
    const lead = count > 1 ? `Turned in ${String(count)} times. Their items` : 'Turned in once. Its items'
    return `${lead} come off your log count. The progress beside this is the higher of that and your export count, which a turn-in recorded by hand does not lower.`
  }
  return count > 1
    ? `Turned in ${String(count)} times. Each turn-in spends the items it required, so the progress beside this is what you hold toward doing it again.`
    : 'Turned in once. The items it required were spent, so the progress beside this is what you hold toward doing it again.'
}

/**
 * THE INSTANT A REBASELINE ANCHORS TO, or null when nothing can anchor one (JOS-186).
 *
 * `generatedAt` first — it is when the PLAYER dumped, which is the moment the file describes, and
 * shared/outputs/baseline.ts spends its whole header establishing it from the log's own receipt or
 * the file's mtime. `readAt` is the fallback and it is a LATER instant (when this app read the
 * file), so falling back to it can only discard MORE log evidence, never less: the same direction
 * of error the mode itself is chosen for, rather than a silent over-count.
 *
 * Null for a store that has never loaded a dump, and for one written before either field existed.
 * Every caller treats null as "no baseline" — reconcile.ts then answers as `both`.
 */
export function rebaselineInstant(source: InventorySource | undefined): number | null {
  return source?.generatedAt ?? source?.readAt ?? null
}

/**
 * The source the '+' hover speaks for. `rebaseline` with no export it can date counts as `both`
 * (reconcile.ts), so a recorded turn-in does take its items off the log's count there.
 */
export function turnInHoverSource(s: CountSource, source: InventorySource | undefined): CountSource {
  return s === 'rebaseline' && rebaselineInstant(source) === null ? 'both' : s
}
