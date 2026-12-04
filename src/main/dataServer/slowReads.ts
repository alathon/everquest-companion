// slowReads — a small file a tester can send when the app feels slow (owner, 2026-10-20: "can we
// log potential slowdown detections like that, so we can help him?").
//
// Every engine read main proxies (readShim.ts) reports its op, how long it took and how it ended.
// Reads that end well and fast cost one map lookup. A read that took SLOW_READ_MS or longer, or
// that main gave up on and answered with the empty shape (the "Reading log…" a player sees), is
// tallied per op, and once a minute — only if anything was tallied — one line per op is appended
// to `userData/slow-reads.log`:
//
//   2026-10-20T21:40:00.000Z combat.snapshot: 7 slow, 3 unserved (the engine did not answer in time ×3) (max 1840 ms)
//
// WHICH MODULE, HOW BIG, AND WHERE THE TIME WENT (efficiency review 2026-12-03: the owner's file
// had 454 slow reads and said nothing about why). A module read is tallied per module
// (`module.snapshot (gaps)`), and the slowest read's time is split into the engine's part (the
// request on the wire until its reply was parsed in main) and main's own part (the history merge
// and the rest of the projection), with the largest reply seen when main knew its size
// (replySizes.ts, every reply of 256 KB or more):
//
//   2026-12-03T21:40:00.000Z module.snapshot (gaps): 3 slow (max 1840 ms: engine 1700, merge 140; reply up to 1.9 MB)
//
// What it cannot split is the copy into the window: Electron clones the answer after the handler
// returns, out of this process's sight.
//
// NOT errors.log: that file's lines are counted as errors fleet-wide (consoleForward.ts), and a
// slow read is a measurement, not an error. The file is capped: past MAX_BYTES it is moved to
// `slow-reads.old.log` (replacing the previous one) and starts again, so it never grows unbounded.
// The tally is pure (`createSlowReads`); the file and the timer are `startSlowReadLog`'s.

import { appendFileSync, existsSync, renameSync, statSync } from 'node:fs'
import { join } from 'node:path'

/** A served read at least this slow is worth a line: a quarter of main's 2 s deadline is gone. */
export const SLOW_READ_MS = 500
const FLUSH_EVERY_MS = 60_000
const MAX_BYTES = 256 * 1024

/** One finished read, as the tally is told of it. */
export interface SlowRead {
  readonly op: string
  /** The module a `module.snapshot` asked for. */
  readonly module?: string
  /** The engine's part: the request on the wire until its reply was parsed in main. */
  readonly ms: number
  /** Main's own part after the reply: the projection, with the history merge. */
  readonly mergeMs?: number
  /** The reply's size in characters, when main knew it (replySizes.ts). */
  readonly chars?: number
  /** The fallback phrase when main answered with the empty shape. */
  readonly unserved?: string
}

interface OpTally {
  slow: number
  maxMs: number
  /** The slowest read's split, engine then main. */
  maxSplit: [number, number] | null
  maxChars: number
  unserved: Map<string, number>
}

export interface SlowReads {
  /** One finished read. */
  record: (read: SlowRead) => void
  /** The lines owed since the last drain, one per op; empty when nothing was slow or unserved. */
  drain: (at: Date) => string[]
}

function humanChars(chars: number): string {
  return chars >= 1024 * 1024 ? `${(chars / (1024 * 1024)).toFixed(1)} MB` : `${String(Math.round(chars / 1024))} KB`
}

/** `max 1840 ms`, with the slowest read's split and the largest reply when they are known. */
function maxPart(t: OpTally): string {
  const split = t.maxSplit === null || t.maxSplit[1] === 0 ? '' : `: engine ${String(t.maxSplit[0])}, merge ${String(t.maxSplit[1])}`
  const size = t.maxChars > 0 ? `; reply up to ${humanChars(t.maxChars)}` : ''
  return `max ${String(t.maxMs)} ms${split}${size}`
}

export function createSlowReads(): SlowReads {
  const ops = new Map<string, OpTally>()
  return {
    record(read) {
      const { unserved } = read
      const mergeMs = Math.round(read.mergeMs ?? 0)
      const ms = Math.round(read.ms) + mergeMs
      if (unserved === undefined && ms < SLOW_READ_MS) return
      const name = read.module === undefined ? read.op : `${read.op} (${read.module})`
      const t = ops.get(name) ?? { slow: 0, maxMs: 0, maxSplit: null, maxChars: 0, unserved: new Map<string, number>() }
      ops.set(name, t)
      if (ms >= t.maxMs) {
        t.maxMs = ms
        t.maxSplit = unserved === undefined ? [ms - mergeMs, mergeMs] : null
      }
      t.maxChars = Math.max(t.maxChars, read.chars ?? 0)
      if (unserved === undefined) t.slow++
      else t.unserved.set(unserved, (t.unserved.get(unserved) ?? 0) + 1)
    },
    drain(at) {
      const lines = Array.from(ops, ([op, t]) => {
        const bits: string[] = []
        if (t.slow > 0) bits.push(`${String(t.slow)} slow`)
        const un = Array.from(t.unserved, ([why, n]) => `${why} ×${String(n)}`)
        const unN = Array.from(t.unserved.values()).reduce((a, b) => a + b, 0)
        if (unN > 0) bits.push(`${String(unN)} unserved (${un.join(', ')})`)
        return `${at.toISOString()} ${op}: ${bits.join(', ')} (${maxPart(t)})`
      })
      ops.clear()
      return lines
    }
  }
}

/** Append `lines` to the log in `dir`, moving a full file aside first. Never throws. */
export function appendSlowReads(dir: string, lines: readonly string[]): void {
  if (lines.length === 0) return
  const file = join(dir, 'slow-reads.log')
  try {
    if (existsSync(file) && statSync(file).size > MAX_BYTES) renameSync(file, join(dir, 'slow-reads.old.log'))
    appendFileSync(file, `${lines.join('\n')}\n`)
  } catch {
    // A measurement that cannot be written is simply not written; the app carries on.
  }
}

/** What `perf.snapshot` says of the engine's busy stretches (`PerfTurns`), as far as this file reads. */
export interface EngineTurns {
  readonly timed: number
  readonly over100Ms: number
  readonly over250Ms: number
  readonly over1000Ms: number
  readonly maxMs: number
  readonly drain: number
  readonly tick: number
  readonly asks: number
  readonly serve: number
}

/**
 * THE ENGINE'S HALF, beside main's (efficiency review 2026-12-03): a read waits out whatever
 * stretch of work the engine's ingest thread is in, so a minute with slow reads also says how long
 * that thread was busy at a stretch, and doing what. Counts are for the engine's current read of
 * the log. Null when the engine said nothing about it.
 */
export function engineTurnsLine(at: Date, turns: EngineTurns | null | undefined): string | null {
  if (turns === null || turns === undefined) return null
  const n = String
  return (
    `${at.toISOString()} engine stretches: ${n(turns.timed)} timed, ${n(turns.over100Ms)} of 100 ms or more ` +
    `(250 ms+ ${n(turns.over250Ms)}, 1 s+ ${n(turns.over1000Ms)}; by phase: drain ${n(turns.drain)}, ` +
    `tick ${n(turns.tick)}, asks ${n(turns.asks)}, serve ${n(turns.serve)}), longest ${n(turns.maxMs)} ms`
  )
}

/**
 * The process-wide tally, flushed to `dir` once a minute. Returns the recorder readShim feeds.
 * `engine` (optional) is asked for the engine's stretches only in a minute that has lines to write.
 */
export function startSlowReadLog(dir: string, engine?: () => Promise<EngineTurns | null | undefined>): SlowReads['record'] {
  const tally = createSlowReads()
  setInterval(() => {
    const at = new Date()
    const lines = tally.drain(at)
    if (lines.length === 0 || engine === undefined) {
      appendSlowReads(dir, lines)
      return
    }
    void engine().then(
      (turns) => {
        const extra = engineTurnsLine(at, turns)
        appendSlowReads(dir, extra === null ? lines : [...lines, extra])
      },
      () => {
        appendSlowReads(dir, lines)
      }
    )
  }, FLUSH_EVERY_MS).unref()
  return tally.record
}
