// factionsEvidence.ts — read the LOG's faction receipts since the dump was written, folded.
//
// The RULES all live in shared/factionLog.ts (pure, tested); this file is the fs dozen lines:
// one read-only capped tail read (feedback/slice.ts's own readTail — reuse, never a second one),
// a timestamp window from the dump's mtime, and the fold. It runs on demand (an IPC ask when the
// Factions tab wants it), never on a timer — the engine owns the live tail, and this is a
// bounded second read of a file main already owns the path to, the feedback slice's exact
// arrangement.
//
// THE WINDOW STARTS AT THE DUMP (2026-11-29; it was the tail's last 32 MB). The tail is read as
// one piece; when it starts after the dump (or the recent window), the live log's lines before it
// are read first from the dump's own place in the log, found by bisection on the line stamps and
// streamed (`readLinesBefore`), so a busy night past 32 MB no longer leaves faction hits unread.
// A dump older than the live log reads the whole live log and the ledgers before it. Only past
// HEAD_CAP_BYTES before the tail is the read cut, and the report then SAYS so (`complete: false`)
// rather than presenting a partial sum as a total; cap-pinned factions stay exact regardless (the
// shared module's header carries that argument). Measured on the owner's 60 MB log: a forced 4 MB
// tail reads the same rows and hits as the whole, 60 MB in about 160 ms.
//
// THE DUMP'S OWN SECOND. The dump's mtime carries milliseconds and a log line whole seconds, so a
// line stamped in that second may be older or newer than the dump. It counts only when it comes
// after the game's `Outputfile Complete: …-Factions.txt` line of that same second; with no such
// line the second is left out, the side that never counts a receipt twice. A ledger keeps no line
// order against the dump, so an archived dump second is always left out.
//
// AN ARCHIVED LOG LEFT ITS LINES IN A LEDGER (log archive step 4.16, `shared/factionLedger.ts`,
// kept byte-identical with the `log-archive` branch that writes them). Once a log is archived the
// live log starts after it, so the lines between the dump and the archive are in the ledgers beside
// it: `<Logs>/companion-archive/<segment>.factions.json`. They are read here, read-only, under the
// ledger's own window rule: only lines older than the live read holds, newest ledger first, so
// nothing is counted twice. With ledgers present the window is complete only when the live read and
// the ledgers together reach back to the dump, and a ledger counts toward that only when the live
// read began at the live log's first line (a cut read leaves an unread stretch between them). With
// none, nothing changes. The ledgers are read whether or not the archive switch is on: they correct
// today's standing, not a history.

import { readdirSync, readFileSync } from 'node:fs'
import { stat } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { lineTs, readLinesBefore, readTail } from './feedback/slice'
import {
  foldFactionEvidence,
  foldRecentFactions,
  parseFactionLogLine,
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

const TAIL_CAP_BYTES = 32 * 1024 * 1024
/** How far before the tail the read reaches for the dump (streamed, `readLinesBefore`). */
const HEAD_CAP_BYTES = 480 * 1024 * 1024

/** The cheap pre-filter: every faction receipt line carries this phrase. */
const MARKER = 'faction standing with'

/** The game's own line when a faction dump finishes writing (`<Char>_<server>-<CLASS>-Factions.txt`). */
const DUMP_RECEIPT_RE = /^\[[^\]]+\] Outputfile Complete: .*-Factions\.txt$/i

interface Collected {
  events: FactionLogEvent[]
  windowStartTs: number
  /** every faction event at or after the recent window's start, with its time */
  recent: { ts: number; ev: FactionLogEvent }[]
}

/**
 * Walk the read's lines, in log order: collect the faction events newer than `sinceMs`, the ones
 * in the recent window (whatever the dump's age), and note the first parseable timestamp (the
 * window's start — what decides completeness). A collector rather than a loop, so the lines before
 * a tail (`readLinesBefore`) and the tail's own feed one walk, the dump-second receipt included.
 */
function collector(sinceMs: number, recentFromMs: number): { add: (line: string) => void; out: Collected } {
  const out: Collected = { events: [], windowStartTs: 0, recent: [] }
  const dumpSecond = Math.floor(sinceMs / 1000) * 1000
  let afterReceipt = false
  const newer = (ts: number): boolean => ts > sinceMs || (afterReceipt && ts === dumpSecond)
  const add = (line: string): void => {
    if (out.windowStartTs === 0) out.windowStartTs = lineTs(line)
    if (!line.includes(MARKER)) {
      afterReceipt ||= DUMP_RECEIPT_RE.test(line) && lineTs(line) === dumpSecond
      return
    }
    const ts = lineTs(line)
    if (!newer(ts) && ts < recentFromMs) return
    const ev = parseFactionLogLine(line)
    if (ev === null) return
    if (newer(ts)) out.events.push(ev)
    if (ts >= recentFromMs) out.recent.push({ ts, ev })
  }
  return { add, out }
}

/** Every ledger an archive left for this log. Read-only; an unreadable or foreign file is skipped. */
export function readLedgers(logPath: string): FactionLedger[] {
  const dir = join(dirname(logPath), FACTION_LEDGER_DIR)
  let files: string[]
  try {
    files = readdirSync(dir)
  } catch {
    return []
  }
  const want = basename(logPath).toLowerCase()
  return files.filter(isLedgerFileName).flatMap((f) => {
    try {
      const l = parseLedger(JSON.parse(readFileSync(join(dir, f), 'utf8')))
      return l !== null && l.log.toLowerCase() === want ? [l] : []
    } catch {
      return []
    }
  })
}

const asLogEvent = (e: LedgerEvent): FactionLogEvent =>
  e.kind === 'adjust' ? { name: e.name, kind: 'adjust', amount: e.amount } : { name: e.name, kind: 'cap', cap: e.cap }

/**
 * The live read's events joined to the ledgers'. `liveComplete` is the read's own answer (the
 * header's rule); with ledgers, completeness is how far back the two reach together. A ledger
 * holds only lines from before the live log began, so it can carry the window back only when the
 * live read began at the live log's first line (`liveWhole`); a read that began later has an unread
 * stretch of the live log between it and every ledger, and is complete only on its own.
 */
export function withLedgers(
  ledgers: readonly FactionLedger[],
  live: { events: FactionLogEvent[]; windowStartTs: number; liveComplete: boolean; liveWhole?: boolean },
  sinceMs: number
): FactionEvidenceReport {
  if (ledgers.length === 0) return { complete: live.liveComplete, sinceMs, rows: foldFactionEvidence(live.events) }
  const w = ledgerWindow(ledgers, live.windowStartTs === 0 ? Infinity : live.windowStartTs, sinceMs)
  return {
    complete: live.liveWhole === false ? live.liveComplete : w.reachedTs <= sinceMs,
    sinceMs,
    rows: foldFactionEvidence([...w.events.map(asLogEvent), ...live.events])
  }
}

/**
 * The recent tally over the live read and the ledgers together. An archive can happen at launch
 * right after play, on the daily check, or from the card's button, so the window's lines may be in
 * a ledger. The ledgers give only what the live read does not hold (the window rule), so a backup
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

type LiveRead = Collected & { liveComplete: boolean; liveWhole: boolean }

/** The first stamped line's time from `from` on, or 0 when none. */
function firstStamp(raw: readonly string[], from: number): number {
  for (let i = from; i < raw.length; i++) {
    const ts = lineTs(raw[i])
    if (ts !== 0) return ts
  }
  return 0
}

/**
 * The live log's side: the tail, and when the tail starts after the dump (or the recent window) the
 * live log's lines before it first, from the dump's own place in the log, so nothing after the dump
 * goes unread. One collector walks both in log order.
 */
async function readLive(
  logPath: string,
  tail: { text: string; truncated: boolean; start: number },
  window: { sinceMs: number; recentFromMs: number },
  headCap: number
): Promise<LiveRead> {
  const raw = tail.text.split(/\r?\n/)
  // A truncated read starts mid-line; the fragment cannot be trusted to parse.
  const from = tail.truncated && raw.length > 0 ? 1 : 0
  const firstTs = firstStamp(raw, from)
  const needFrom = Math.min(window.sinceMs, window.recentFromMs)
  const c = collector(window.sinceMs, window.recentFromMs)
  let liveWhole = !tail.truncated
  let headFailed = false
  if (tail.truncated && (firstTs === 0 || firstTs > needFrom)) {
    try {
      liveWhole = (await readLinesBefore(logPath, { sinceTs: needFrom, end: tail.start, cap: headCap }, c.add)).fromStart
    } catch {
      // Unreadable part way: whatever it gave stands, and the window is not called complete.
      headFailed = true
    }
  }
  for (let i = from; i < raw.length; i++) c.add(raw[i])
  const { windowStartTs } = c.out
  // Complete when the window reaches back to the dump: a read of the whole live log always does;
  // one that began later does only if its first readable line is no newer than the dump.
  const liveComplete = !headFailed && (liveWhole || (windowStartTs !== 0 && windowStartTs <= window.sinceMs))
  return { ...c.out, liveComplete, liveWhole: liveWhole && !headFailed }
}

// ---- one read per log state (fork #20) --------------------------------------------------------
//
// Each read turns up to 32 MB of the tail into one string and walks every line on main's thread:
// 50 to 80 ms of held loop on the owner's 98 MB log, about 100 MB of garbage each time, and asks
// arriving together (several windows on one activity ping, the minute tick) ran back to back, 200
// ms for four on a fast PC. With the game closed nothing changes between two asks, yet the minute
// tick read the whole tail again. So the live read is kept for the log's size and mtime: a quiet
// log is answered from it (only the recent window moves forward, which is a filter), and an ask
// that arrives while the same read is in flight waits for it. A log that grew is read again.

interface LiveMemo {
  key: string
  /** The recent window's start this read collected from; a later start is a filter of it. */
  recentFromMs: number
  live: Promise<LiveRead | null>
}

let liveMemo: LiveMemo | null = null

/** What a read depends on: the file's state, the dump's instant and the caps. */
function memoKey(logPath: string, st: { size: number; mtimeMs: number }, sinceMs: number, caps: { tail: number; head: number }): string {
  return [logPath, st.size, st.mtimeMs, sinceMs, caps.tail, caps.head].join('\n')
}

/** A kept read narrowed to a later recent window: the events stand, older recent hits drop out. */
function narrowed(live: LiveRead, recentFromMs: number): LiveRead {
  return { ...live, recent: live.recent.filter((r) => r.ts >= recentFromMs) }
}

/** The live log's side, read once per log state; null when the log cannot be read or is empty. */
async function liveSide(
  logPath: string,
  window: { sinceMs: number; recentFromMs: number },
  caps: { tail: number; head: number }
): Promise<LiveRead | null> {
  let key: string | null = null
  try {
    const st = await stat(logPath)
    key = memoKey(logPath, st, window.sinceMs, caps)
  } catch {
    // Unstattable: read as before (the read below fails the same way and answers null), unkept.
  }
  const kept = liveMemo
  if (key !== null && kept !== null && kept.key === key && kept.recentFromMs <= window.recentFromMs) {
    const live = await kept.live
    return live === null ? null : narrowed(live, window.recentFromMs)
  }
  const read = (async (): Promise<LiveRead | null> => {
    let tail: { text: string; truncated: boolean; start: number } | null
    try {
      tail = await readTail(logPath, caps.tail)
    } catch {
      tail = null
    }
    return tail === null ? null : readLive(logPath, tail, window, caps.head)
  })()
  if (key !== null) liveMemo = { key, recentFromMs: window.recentFromMs, live: read }
  try {
    return await read
  } catch (err) {
    // A failed read is not kept: the next ask tries again.
    if (liveMemo?.live === read) liveMemo = null
    throw err
  }
}

/** Forget the kept read (tests). */
export function resetFactionEvidenceMemo(): void {
  liveMemo = null
}

/**
 * Fold the log's faction lines newer than `sinceMs`, and an archive's ledgers before them. Null
 * when neither the log nor a ledger can be read — the tab then simply shows the dump as-is, which
 * is what it showed before this existed. `caps` are the tail's bytes and how far before it the read
 * may reach (tests shrink them).
 */
export async function readFactionEvidence(
  logPath: string,
  sinceMs: number,
  recentFromMs?: number,
  caps: { tail: number; head: number } = { tail: TAIL_CAP_BYTES, head: HEAD_CAP_BYTES }
): Promise<FactionEvidenceReport | null> {
  const live = await liveSide(logPath, { sinceMs, recentFromMs: recentFromMs ?? Infinity }, caps)
  if (live === null) {
    // A log just archived is empty or not yet recreated, yet every line since the dump is in the
    // ledgers beside it — read them over an empty live window rather than fall back to the dump.
    const ledgers = readLedgers(logPath)
    if (ledgers.length === 0) return null
    const report = withLedgers(ledgers, { events: [], windowStartTs: 0, liveComplete: true }, sinceMs)
    if (recentFromMs === undefined) return report
    return { ...report, recent: recentWithLedgers(ledgers, { recent: [], windowStartTs: 0 }, recentFromMs), recentFromMs }
  }

  const ledgers = readLedgers(logPath)
  const report = withLedgers(ledgers, live, sinceMs)
  if (recentFromMs === undefined) return report
  return { ...report, recent: recentWithLedgers(ledgers, live, recentFromMs), recentFromMs }
}
