// factionsEvidence.ts — the log's faction receipts since the dump was written, folded, as the ENGINE
// read them. Main does not open the log (owner 2026-12-05: "we should only have 1 thing read the log
// file, and then the parts of the app all consume that").
//
// THE RULES all live in shared/factionLog.ts (the fold) and shared/factionLogEngine.ts (which dump
// is answered from where); this file asks the engine's `factionLog` module for its state, joins the
// archive ledgers, and keeps the answer until the module moves. It used to read the log itself: a
// 32 MB tail on every ask, up to 480 MB before it for an old dump, and all of it again whenever the
// log grew (fork #20: the reporter's main thread held 0.7 to 1.3 s about once a minute).
//
// THE DUMP'S OWN SECOND. The dump's mtime carries milliseconds and a log line whole seconds, so a
// line stamped in that second may be older or newer than the dump. It counts only when it comes
// after the game's `Outputfile Complete: …-Factions.txt` line of that same second; with no such
// line the second is left out, the side that never counts a receipt twice. A ledger keeps no line
// order against the dump, so an archived dump second is always left out.
//
// AN ARCHIVED LOG LEFT ITS LINES IN A LEDGER (log archive step 4.16, `shared/factionLedger.ts`).
// Once a log is archived the live log starts after it, so the lines between the dump and the archive
// are in the ledgers beside it: `<Logs>/companion-archive/<segment>.factions.json`. They are read
// here, read-only, under the ledger's own window rule: only lines older than the engine's first line,
// newest ledger first, so nothing is counted twice (the engine folds on across an archive's
// truncation, so its first line may be the archived log's: that ledger then gives nothing). They are
// read only when the window reaches before the engine's first line, and kept until a ledger file
// changes. The ledgers are read whether or not the archive switch is on: they correct today's
// standing, not a history.

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import {
  foldFactionEvidence,
  foldRecentFactions,
  joinEvidence,
  type FactionEvidence,
  type FactionEvidenceReport,
  type FactionLogEvent,
  type FactionRecent
} from '../shared/factionLog'
import {
  FACTION_LEDGER_DIR,
  isLedgerFileName,
  ledgerWindow,
  parseLedger,
  type FactionLedger,
  type LedgerEvent
} from '../shared/factionLedger'
import { liveEvidence, parseFactionLogState, type FactionLogState } from '../shared/factionLogEngine'

/** Where the live evidence comes from: the engine's `factionLog` module (ipc/factions.ts wires it). */
export interface FactionLogSource {
  /** The module's state for the attached log, or null when the engine cannot answer. */
  state: () => Promise<unknown>
  /** How many times the module's cursor has moved (main counts every cursor it is sent): the kept
   *  state stands while this holds. */
  mark: () => number
}

// ---- the ledgers, kept until a ledger file changes -------------------------------------------

let ledgerMemo: { key: string; ledgers: FactionLedger[] } | null = null

/** Every ledger an archive left for this log. Read-only; an unreadable or foreign file is skipped.
 *  Kept per (folder, log, each ledger's name, size and mtime): an ask re-reads only a changed set. */
export function readLedgers(logPath: string): FactionLedger[] {
  const dir = join(dirname(logPath), FACTION_LEDGER_DIR)
  let files: string[]
  try {
    files = readdirSync(dir).filter(isLedgerFileName)
  } catch {
    return []
  }
  const want = basename(logPath).toLowerCase()
  const stamps = files
    .map((f) => {
      try {
        const st = statSync(join(dir, f))
        return `${f}\t${st.size}\t${st.mtimeMs}`
      } catch {
        return `${f}\t-`
      }
    })
    .sort()
  const key = [dir, want, ...stamps].join('\n')
  if (ledgerMemo?.key === key) return ledgerMemo.ledgers
  const ledgers = files.flatMap((f) => {
    try {
      const l = parseLedger(JSON.parse(readFileSync(join(dir, f), 'utf8')))
      return l !== null && l.log.toLowerCase() === want ? [l] : []
    } catch {
      return []
    }
  })
  ledgerMemo = { key, ledgers }
  return ledgers
}

const asLogEvent = (e: LedgerEvent): FactionLogEvent =>
  e.kind === 'adjust' ? { name: e.name, kind: 'adjust', amount: e.amount } : { name: e.name, kind: 'cap', cap: e.cap }

/**
 * The live evidence joined to the ledgers'. `liveComplete` is the live side's own answer; with
 * ledgers, completeness is how far back the two reach together. A ledger holds only lines from
 * before the live log began, so it can carry the window back only when the live lines are the whole
 * live log's (`liveWhole`, always so for the engine's read except an inexact fallback).
 */
export function withLedgers(
  ledgers: readonly FactionLedger[],
  live: { rows: FactionEvidence[]; windowStartTs: number; liveComplete: boolean; liveWhole?: boolean },
  sinceMs: number
): FactionEvidenceReport {
  if (ledgers.length === 0) return { complete: live.liveComplete, sinceMs, rows: live.rows }
  const w = ledgerWindow(ledgers, live.windowStartTs === 0 ? Infinity : live.windowStartTs, sinceMs)
  return {
    complete: live.liveWhole === false ? live.liveComplete : w.reachedTs <= sinceMs,
    sinceMs,
    rows: joinEvidence(foldFactionEvidence(w.events.map(asLogEvent)), live.rows)
  }
}

/**
 * The recent tally over the live lines and the ledgers together. An archive can happen at launch
 * right after play, on the daily check, or from the card's button, so the window's lines may be in
 * a ledger. The ledgers give only what the live lines do not hold (the window rule), so a backup
 * counts nothing twice. A ledger keeps a run of one cap line as one entry: it is one hit here.
 */
export function recentWithLedgers(
  ledgers: readonly FactionLedger[],
  live: { recent: { ts: number; ev: FactionLogEvent }[]; windowStartTs: number },
  recentFromMs: number
): FactionRecent[] {
  if (ledgers.length === 0) return foldRecentFactions(live.recent, recentFromMs)
  // ledgerWindow keeps `ts > sinceMs`; the tally wants `ts >= recentFromMs`.
  const w = ledgerWindow(ledgers, live.windowStartTs === 0 ? Infinity : live.windowStartTs, recentFromMs - 1)
  return foldRecentFactions([...w.events.map((e) => ({ ts: e.ts, ev: asLogEvent(e) })), ...live.recent], recentFromMs)
}

// ---- the engine's state, kept until the module moves ------------------------------------------
//
// The engine answers an unmoved module from its own kept answer, so an ask costs a few tens of KB
// over the pipe; main keeps the parsed state too, for the log and the cursor count it was asked at,
// so an ask with nothing new (the minute tick, several windows on one ping) asks nothing.

let engineMemo: { logPath: string; mark: number; state: FactionLogState } | null = null

async function engineState(logPath: string, source: FactionLogSource): Promise<FactionLogState | null> {
  // The count is read BEFORE the ask: a line folded while it is out moves it, and the next ask asks.
  const mark = source.mark()
  const kept = engineMemo?.logPath === logPath ? engineMemo : null
  if (kept !== null && kept.mark === mark) return kept.state
  const state = parseFactionLogState(await source.state().catch(() => null))
  // An engine that cannot answer just now (restarting, refused) leaves the last state of this log.
  if (state === null) return kept?.state ?? null
  engineMemo = { logPath, mark, state }
  return state
}

/** Forget the kept state and ledgers (tests). */
export function resetFactionEvidenceMemo(): void {
  engineMemo = null
  ledgerMemo = null
}

/**
 * Fold the log's faction lines newer than `sinceMs` (the engine's), and an archive's ledgers before
 * them. Null when the engine cannot answer for this log, or when it read an empty log and no ledger
 * exists: the tab then shows the dump as-is, which is what it showed before this existed.
 */
export async function readFactionEvidence(
  logPath: string,
  sinceMs: number,
  recentFromMs: number | undefined,
  source: FactionLogSource
): Promise<FactionEvidenceReport | null> {
  const state = await engineState(logPath, source)
  if (state === null) return null
  const live = liveEvidence(state, sinceMs, recentFromMs ?? Infinity)
  // The ledgers only hold lines before the engine's first one: read them only when a window does.
  const reach = Math.min(sinceMs, recentFromMs === undefined ? Infinity : recentFromMs - 1)
  const ledgers = live.windowStartTs === 0 || live.windowStartTs > reach ? readLedgers(logPath) : []
  if (live.windowStartTs === 0 && ledgers.length === 0) return null
  const report = withLedgers(ledgers, live, sinceMs)
  if (recentFromMs === undefined) return report
  return { ...report, recent: recentWithLedgers(ledgers, live, recentFromMs), recentFromMs }
}
