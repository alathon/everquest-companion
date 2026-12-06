// factionLogFixture.mts — the engine's `factionLog` module modelled in TS, and the old full read of
// the log file it replaced, so a test can hold main's answer from the engine against the file read.
//
// `FactionLogModel` is `engine/crates/fold/src/modules/faction_log.rs` line for line (what it keeps,
// what its snapshot serves). The Rust module's own tests pin its shapes; the real-log check of
// 2026-12-05 compared this model's state with the engine's on the owner's 99 MB log (equal, 11,196
// lines). `fullRead` is `main/factionsEvidence.ts` as it was before 2026-12-05 with no cap: every
// line of the file walked once, the ledgers joined by the window rule.

import { foldFactionEvidence, foldRecentFactions, parseFactionLogLine, type FactionEvidence, type FactionEvidenceReport, type FactionLogEvent } from '../src/shared/factionLog'
import { ledgerWindow, type FactionLedger, type LedgerEvent } from '../src/shared/factionLedger'
import type { FactionLines, FactionLogState } from '../src/shared/factionLogEngine'
import { parseEqTimestamp } from '../src/shared/spellKey'

const TAIL_SPAN_MS = 25 * 60 * 60 * 1000
const DUMP_FOLDS = 8
const STAMP_RE = /^\[([^\]]+)\] (.*)$/
const RECEIPT_RE = /^Outputfile Complete: .*-Factions\.txt$/i

const lineTs = (line: string): number => {
  const m = STAMP_RE.exec(line)
  return m === null ? 0 : parseEqTimestamp(m[1])
}

interface Kept {
  ts: number
  name: number
  ev: FactionLogEvent
}

/** The engine module, fed one raw line at a time (a growing log is more lines; a truncation is
 *  nothing at all: the engine folds the new file on top). */
export class FactionLogModel {
  private firstTs = 0
  private readonly names: string[] = []
  private readonly lines: Kept[] = []
  private readonly receipts: [number, number][] = []

  add(line: string): void {
    const m = STAMP_RE.exec(line)
    if (m === null) return
    const ts = parseEqTimestamp(m[1])
    if (ts === 0) return
    if (this.firstTs === 0) this.firstTs = ts
    const text = m[2]
    if (text.startsWith('Your faction standing with ')) {
      const ev = parseFactionLogLine(text)
      if (ev === null) return
      let name = this.names.indexOf(ev.name)
      if (name < 0) name = this.names.push(ev.name) - 1
      this.lines.push({ ts, name, ev })
    } else if (RECEIPT_RE.test(text)) {
      this.receipts.push([ts, this.lines.length])
    }
  }

  addAll(lines: readonly string[]): this {
    for (const l of lines) this.add(l)
    return this
  }

  /** The module's `lines` part (`faction_log.rs snapshot_part`): every line kept, in log order. */
  linesPart(): FactionLines {
    return {
      firstTs: this.firstTs,
      names: [...this.names],
      lines: this.lines.map((l): [number, number, number | 'high' | 'low'] => [l.ts, l.name, l.ev.kind === 'adjust' ? l.ev.amount : l.ev.cap])
    }
  }

  private fold(keep: (i: number, l: Kept) => boolean): FactionEvidence[] {
    return foldFactionEvidence(this.lines.filter((l, i) => keep(i, l)).map((l) => l.ev))
  }

  state(): FactionLogState {
    const last = this.lines.at(-1)
    const floor = last === undefined ? 0 : last.ts - TAIL_SPAN_MS
    let from = this.lines.length
    while (from > 0 && this.lines[from - 1].ts >= floor) from--
    let prev = floor
    const rows = this.lines.slice(from).map((l): [number, number, number | 'high' | 'low'] => {
      const dt = l.ts - prev
      prev = l.ts
      return [dt, l.name, l.ev.kind === 'adjust' ? l.ev.amount : l.ev.cap]
    })
    const seconds: [number, number][] = []
    // Older than the tail by its stamp (a receipt with no line between it and the tail sits at `from`).
    for (const [ts, at] of this.receipts) if (from > 0 && ts < floor && !seconds.some(([s]) => s === ts)) seconds.push([ts, at])
    const sinceDump = seconds
      .reverse()
      .slice(0, DUMP_FOLDS)
      .map(([second, at]) => {
        const pre: [number, number | 'high' | 'low'][] = []
        for (let i = at - 1; i >= 0 && this.lines[i].ts >= second; i--) {
          const l = this.lines[i]
          if (l.ts === second) pre.unshift([l.name, l.ev.kind === 'adjust' ? l.ev.amount : l.ev.cap])
        }
        return { at: second, rows: this.fold((i, l) => l.ts >= second + 1000 || (l.ts === second && i >= at)), pre }
      })
    return {
      firstTs: this.firstTs,
      count: this.lines.length,
      names: [...this.names],
      tail: { from, baseTs: floor, rows, receipts: this.receipts.filter(([, at]) => at >= from) },
      sinceDump,
      all: this.fold(() => true)
    }
  }
}

/** The `lines` part (`linesPart`) with every time made relative to `firstTs`:
 *  `tests/fixtures/faction-log.lines.json`, the golden `faction_log_fixture.rs` holds the engine to. */
export function relativeFactionLines(p: FactionLines): FactionLines {
  return { ...p, firstTs: 0, lines: p.lines.map(([ts, n, said]) => [ts - p.firstTs, n, said]) }
}

/** The state with every absolute time made relative to `firstTs`, so a golden holds on any host zone
 *  (the tail's rows are already gaps). `tests/fixtures/faction-log.state.json` is this form. */
export function relativeFactionLogState(s: FactionLogState): FactionLogState {
  const t0 = s.firstTs
  return {
    ...s,
    firstTs: 0,
    tail: { ...s.tail, baseTs: s.tail.baseTs - t0, receipts: s.tail.receipts.map(([ts, at]) => [ts - t0, at]) },
    sinceDump: s.sinceDump.map((d) => ({ ...d, at: d.at - t0 }))
  }
}

const asLogEvent = (e: LedgerEvent): FactionLogEvent =>
  e.kind === 'adjust' ? { name: e.name, kind: 'adjust', amount: e.amount } : { name: e.name, kind: 'cap', cap: e.cap }

/** The old reader's walk over every line: the events the dump counts, the recent ones, the first stamp. */
function collect(lines: readonly string[], sinceMs: number, recentFrom: number) {
  const dumpSecond = Math.floor(sinceMs / 1000) * 1000
  const events: FactionLogEvent[] = []
  const recent: { ts: number; ev: FactionLogEvent }[] = []
  let windowStartTs = 0
  let afterReceipt = false
  const newer = (ts: number): boolean => ts > sinceMs || (afterReceipt && ts === dumpSecond)
  for (const line of lines) {
    if (windowStartTs === 0) windowStartTs = lineTs(line)
    if (!line.includes('faction standing with')) {
      afterReceipt ||= /^\[[^\]]+\] Outputfile Complete: .*-Factions\.txt$/i.test(line) && lineTs(line) === dumpSecond
      continue
    }
    const ts = lineTs(line)
    if (!newer(ts) && ts < recentFrom) continue
    const ev = parseFactionLogLine(line)
    if (ev === null) continue
    if (newer(ts)) events.push(ev)
    if (ts >= recentFrom) recent.push({ ts, ev })
  }
  return { events, recent, covered: windowStartTs === 0 ? Infinity : windowStartTs }
}

/** The old reader, uncapped: the whole file's lines, the dump-second receipt rule, the ledgers. */
export function fullRead(
  lines: readonly string[],
  ledgers: readonly FactionLedger[],
  sinceMs: number,
  recentFromMs?: number
): FactionEvidenceReport | null {
  if (lines.length === 0 && ledgers.length === 0) return null
  const { events, recent, covered } = collect(lines, sinceMs, recentFromMs ?? Infinity)
  const w = ledgerWindow(ledgers, covered, sinceMs)
  const report: FactionEvidenceReport =
    ledgers.length === 0
      ? { complete: true, sinceMs, rows: foldFactionEvidence(events) }
      : { complete: w.reachedTs <= sinceMs, sinceMs, rows: foldFactionEvidence([...w.events.map(asLogEvent), ...events]) }
  if (recentFromMs === undefined) return report
  const before = ledgers.length === 0 ? [] : ledgerWindow(ledgers, covered, recentFromMs - 1).events.map((e) => ({ ts: e.ts, ev: asLogEvent(e) }))
  return { ...report, recent: foldRecentFactions([...before, ...recent], recentFromMs), recentFromMs }
}
