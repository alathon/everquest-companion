// ============================================================================
// shared/factionLogEngine.ts — the engine's `factionLog` module read as the Factions tab's live
// evidence. PURE (no fs, no Electron), both tsconfigs.
// ============================================================================
//
// ONE READER OF THE LOG (owner 2026-12-05: "we should only have 1 thing read the log file, and then
// the parts of the app all consume that"). Main used to read the log itself for the faction lines
// since the dump: a 32 MB tail, up to 480 MB before it for an old dump, again whenever the log grew.
// The engine reads every line once and tails the rest; its `factionLog` module
// (`engine/crates/fold/src/modules/faction_log.rs`) keeps the faction lines and the Factions dump
// receipts, and serves them sized by the factions and a day of play:
//
//   tail       the raw lines of the last 25 h before the newest one, with the receipts among them
//   sinceDump  per receipt second older than the tail (newest 8), the evidence for a dump written
//              in that second, folded by the engine with the rule below, and `pre`: that second's
//              lines before the receipt (almost always none)
//   all        the evidence over every line, for a dump older than the log's first line
//   firstTs    the first line's time: the live coverage starts there, the archive ledgers before it
//
// THE RULE IS THE ONE THE FILE READER HAD (`factionsEvidence.ts` before 2026-12-05): a line counts
// when it is stamped after the dump's instant, or in the dump's own second and after the game's
// receipt of that second. Log stamps are whole seconds, so for any instant inside a second the set is
// the same, which is what lets the engine fold it ahead for each receipt second.
//
// WHERE EACH DUMP IS ANSWERED FROM, exact in the first three:
//   1. a dump inside the tail (the usual: the dump on disk is today's) — this file walks the tail's
//      lines and receipts, line by line, as the file reader walked the file (also a dump in the
//      second before the tail's first with no receipt of its own: every later line is a tail line);
//   2. an older dump whose receipt second the engine folded — that fold (older by the receipt's
//      STAMP: a dump at the end of a session has no line between it and the tail a day later, and
//      is still an older one); or a dump whose file time
//      fell in the second BEFORE its receipt (the write crossed a second) — that fold with the
//      receipt second's earlier lines joined ahead, since the whole second is then after the dump;
//   3. a dump older than the log's first line — `all`;
//   4. anything else (a dump written with logging off, or older than the 8 folded receipts) — the
//      oldest fold that starts after it, or the tail: lines between the dump and that start are
//      missing, so the window is NOT called complete and the tab says "at least".
// The recent window (a day at most) is a filter of the tail: exact unless the log's clock runs more
// than an hour ahead of the PC's.

import { foldFactionEvidence, joinEvidence, type FactionEvidence, type FactionLogEvent } from './factionLog'

/** The engine module's id. */
export const FACTION_LOG_MODULE = 'factionLog'

/** What a line said on the wire: the amount, or the pin. */
type Said = number | 'high' | 'low'
/** One tail line: gap in ms from the line before (the first from `baseTs`), name index, what it said. */
type TailRow = [number, number, Said]

export interface FactionLogState {
  firstTs: number
  count: number
  names: string[]
  tail: { from: number; baseTs: number; rows: TailRow[]; receipts: [number, number][] }
  sinceDump: { at: number; rows: FactionEvidence[]; pre: [number, Said][] }[]
  all: FactionEvidence[]
}

const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)

function isRow(x: unknown): x is FactionEvidence {
  if (x === null || typeof x !== 'object') return false
  const r = x as Record<string, unknown>
  return typeof r.name === 'string' && (r.cap === null || r.cap === 'high' || r.cap === 'low') && isNum(r.sum) && isNum(r.hits)
}

const isSaid = (x: unknown): x is Said => isNum(x) || x === 'high' || x === 'low'
const isName = (x: unknown, names: number): boolean => isNum(x) && x >= 0 && x < names && Number.isInteger(x)

function isTailRow(x: unknown, names: number): x is TailRow {
  return Array.isArray(x) && x.length === 3 && isNum(x[0]) && isName(x[1], names) && isSaid(x[2])
}

const isPreRow = (x: unknown, names: number): x is [number, Said] => Array.isArray(x) && x.length === 2 && isName(x[0], names) && isSaid(x[1])

const isPair = (x: unknown): x is [number, number] => Array.isArray(x) && x.length === 2 && isNum(x[0]) && isNum(x[1])

const isObj = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === 'object'
const listOf = (x: unknown, each: (v: unknown) => boolean): boolean => Array.isArray(x) && x.every(each)

function isTail(t: unknown, names: number): boolean {
  return (
    isObj(t) &&
    isNum(t.from) &&
    isNum(t.baseTs) &&
    listOf(t.rows, (r) => isTailRow(r, names)) &&
    listOf(t.receipts, isPair)
  )
}

function isDumpFold(d: unknown, names: number): boolean {
  return isObj(d) && isNum(d.at) && listOf(d.rows, isRow) && listOf(d.pre, (p) => isPreRow(p, names))
}

/** The module's state as the engine served it, or null when it is not that shape. Never throws. */
export function parseFactionLogState(raw: unknown): FactionLogState | null {
  if (!isObj(raw) || !isNum(raw.firstTs) || !isNum(raw.count)) return null
  if (!listOf(raw.names, (n) => typeof n === 'string')) return null
  const names = (raw.names as string[]).length
  const ok = isTail(raw.tail, names) && listOf(raw.sinceDump, (d) => isDumpFold(d, names)) && listOf(raw.all, isRow)
  return ok ? (raw as unknown as FactionLogState) : null
}

/** One decoded tail line: its time, its place among all the lines, and what it said. */
interface TailLine {
  ts: number
  at: number
  ev: FactionLogEvent
}

const eventOf = (name: string, said: Said): FactionLogEvent =>
  typeof said === 'number' ? { name, kind: 'adjust', amount: said } : { name, kind: 'cap', cap: said }

function decodeTail(state: FactionLogState): TailLine[] {
  let ts = state.tail.baseTs
  return state.tail.rows.map(([dt, n, said], i) => {
    ts += dt
    return { ts, at: state.tail.from + i, ev: eventOf(state.names[n], said) }
  })
}

/** The tail's events a dump at `sinceMs` counts, by the file reader's rule (header). */
function countedInTail(lines: readonly TailLine[], receipts: readonly [number, number][], sinceMs: number): FactionLogEvent[] {
  const dumpSecond = Math.floor(sinceMs / 1000) * 1000
  const out: FactionLogEvent[] = []
  let afterReceipt = false
  let r = 0
  for (const l of lines) {
    // A receipt `[ts, at]` came after `at` lines, so before line `at`.
    while (r < receipts.length && receipts[r][1] <= l.at) {
      afterReceipt ||= receipts[r][0] === dumpSecond
      r++
    }
    if (l.ts > sinceMs || (afterReceipt && l.ts === dumpSecond)) out.push(l.ev)
  }
  return out
}

/** The live side of the report: what the file reader used to hand `withLedgers`. */
export interface LiveEvidence {
  /** the evidence folded from the live lines the dump counts */
  rows: FactionEvidence[]
  /** every live faction event at or after `recentFromMs`, with its time, in log order */
  recent: { ts: number; ev: FactionLogEvent }[]
  /** the first line the engine read: where the live coverage starts (0 when it read none) */
  windowStartTs: number
  /** the live lines reach back to the dump (case 4 of the header says not) */
  liveComplete: boolean
  /** the live lines are the whole live log's: the engine always reads from byte 0, so a ledger may
   *  carry the window back from `windowStartTs` — false only in case 4 */
  liveWhole: boolean
}

/** The engine's state read for a dump at `sinceMs` and a recent window from `recentFromMs`. */
export function liveEvidence(state: FactionLogState, sinceMs: number, recentFromMs: number): LiveEvidence {
  const lines = decodeTail(state)
  const recent = lines.filter((l) => l.ts >= recentFromMs).map(({ ts, ev }) => ({ ts, ev }))
  const dumpSecond = Math.floor(sinceMs / 1000) * 1000
  const live = (rows: FactionEvidence[], exact = true): LiveEvidence => ({
    rows,
    recent,
    windowStartTs: state.firstTs,
    liveComplete: exact,
    liveWhole: exact
  })
  if (state.tail.from === 0 || dumpSecond >= state.tail.baseTs) {
    return live(foldFactionEvidence(countedInTail(lines, state.tail.receipts, sinceMs)))
  }
  const folded = state.sinceDump.find((d) => d.at === dumpSecond)
  if (folded !== undefined) return live(folded.rows)
  // No receipt in the dump's second: every line stamped after it counts, the next second whole.
  // When that next second is the tail's first, all of them are tail lines.
  if (dumpSecond + 1000 >= state.tail.baseTs) return live(foldFactionEvidence(countedInTail(lines, state.tail.receipts, sinceMs)))
  const crossed = state.sinceDump.find((d) => d.at === dumpSecond + 1000)
  if (crossed !== undefined) {
    return live(joinEvidence(foldFactionEvidence(crossed.pre.map(([n, said]) => eventOf(state.names[n], said))), crossed.rows))
  }
  if (sinceMs < state.firstTs) return live(state.all)
  const next = state.sinceDump.filter((d) => d.at > sinceMs).sort((a, b) => a.at - b.at)[0]
  return live(next?.rows ?? foldFactionEvidence(lines.map((l) => l.ev)), false)
}

// ── `factionLog/lines`: every line, for an archive's ledger ─────────────────────────────────────
//
// Not in the snapshot (that is sized by a day of play): a part of the module asked as its own
// `module.snapshot` (`faction_log.rs snapshot_part`), once per archive, so the moved log's faction
// ledger is built from what the engine already read instead of main reading the log again
// (`main/logArchive/factionLedgerFile.ts`).

/** The part's `module.snapshot` name. */
export const FACTION_LINES_PART = `${FACTION_LOG_MODULE}/lines`

/** Every faction line the engine kept: `[ts, name index, what it said]`, in log order. */
export interface FactionLines {
  /** the first line the engine read, of any kind (0 when it read none) */
  firstTs: number
  names: string[]
  lines: [number, number, Said][]
}

/** The part as the engine served it, or null when it is not that shape. Never throws. */
export function parseFactionLines(raw: unknown): FactionLines | null {
  if (!isObj(raw) || !isNum(raw.firstTs)) return null
  if (!listOf(raw.names, (n) => typeof n === 'string')) return null
  const names = (raw.names as string[]).length
  return listOf(raw.lines, (l) => isTailRow(l, names)) ? (raw as unknown as FactionLines) : null
}

/** Each line with its time and what it said. */
export function decodeFactionLines(part: FactionLines): { ts: number; ev: FactionLogEvent }[] {
  return part.lines.map(([ts, n, said]) => ({ ts, ev: eventOf(part.names[n], said) }))
}
