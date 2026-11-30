// feedback/slice.ts — a read-only, byte-bounded read of the end of the live EverQuest log.
//
// ============================ THE ONE RULE ============================
// THE GAME LOG IS OPENED READ-ONLY AND IS NEVER WRITTEN TO. `open(path, 'r')`, `read()`s,
// `close()`. Not `'a'`, not `'w'`, not `'r+'`, not ever. The user is PLAYING
// while this runs; the log is the game's file and the app is a guest in it.
// ======================================================================
//
// WHAT IS LEFT HERE (2026-11-20). This module built the scrubbed log slice a feedback report
// attached. Feedback reports are removed (players report through GitHub issues); the tail read
// and the line-timestamp reader stay because the factions evidence reader
// (main/factionsEvidence.ts) uses them. The file keeps its old path so that importer does not
// move.
//
// This module is deliberately Electron-free and takes the log path as a PARAMETER.

import { open, type FileHandle } from 'node:fs/promises'
import { StringDecoder } from 'node:string_decoder'
// REUSE, never a second timestamp parser. The log's `[Sat Aug 01 13:00:28 2026]` prefix is
// parsed by exactly one function in this repo, and this is it.
import { parseEqTimestamp } from '../../shared/spellKey'

/** The `[Day Mon DD HH:MM:SS YYYY]` prefix. Same shape the parser's LINE_RE matches. */
const PREFIX_RE = /^\[([^\]]+)\]/

/** Epoch millis for one raw line, or 0 when it carries no parseable prefix. */
export function lineTs(line: string): number {
  const m = PREFIX_RE.exec(line)
  return m === null ? 0 : parseEqTimestamp(m[1])
}

/**
 * Read at most the last `cap` bytes of `path`, READ-ONLY.
 *
 * Returns null when the file is missing or empty. `truncated` says whether we started
 * mid-file, in which case the first line is a fragment and the caller drops it. `start` is the
 * byte the read began at, so a caller can read what lies before it (`readLinesBefore`).
 */
export async function readTail(
  path: string,
  cap: number
): Promise<{ text: string; truncated: boolean; start: number } | null> {
  // 'r' — READ-ONLY. See the module header.
  const fh = await open(path, 'r')
  try {
    const { size } = await fh.stat()
    if (size <= 0) return null
    const start = size > cap ? size - cap : 0
    const length = size - start
    const buf = Buffer.allocUnsafe(length)
    const { bytesRead } = await fh.read(buf, 0, length, start)
    return { text: buf.subarray(0, bytesRead).toString('utf8'), truncated: start > 0, start }
  } finally {
    await fh.close()
  }
}

// ---- what lies before a tail (factions evidence, 2026-11-29) ---------------------------------
//
// A tail that starts after the instant a reader needs (the faction dump) leaves the log's lines
// between that instant and the tail unread. `readLinesBefore` reads them, READ-ONLY and streamed in
// chunks (never the span as one string): it finds the first line at or after the instant by
// bisection on the line stamps, then hands every whole line from there up to the line the tail
// dropped as a fragment. Bounded by `cap` bytes; past it the read starts `cap` before the tail and
// says it did not reach.

/** Bytes read per chunk of the streamed span, and per bisection probe. */
const CHUNK_BYTES = 4 * 1024 * 1024
const PROBE_BYTES = 64 * 1024
/** Read this much earlier than the bisection's answer, for a log whose clock steps back a little. */
const BACKOFF_BYTES = 1024 * 1024

/** The first stamped line's time after byte `at` (the line holding `at` skipped), or 0 when none in a probe. */
async function stampAfter(fh: FileHandle, at: number, end: number): Promise<number> {
  const length = Math.min(PROBE_BYTES, end - at)
  if (length <= 0) return 0
  const buf = Buffer.allocUnsafe(length)
  const { bytesRead } = await fh.read(buf, 0, length, at)
  const lines = buf.subarray(0, bytesRead).toString('utf8').split('\n')
  // The last piece may be cut; the first is the line holding `at`, unless `at` is 0.
  for (let i = at === 0 ? 0 : 1; i < lines.length - 1; i++) {
    const ts = lineTs(lines[i])
    if (ts !== 0) return ts
  }
  return 0
}

/** A byte at or before the first line stamped `ts` or later in `[0, end)`. */
async function offsetBefore(fh: FileHandle, ts: number, end: number): Promise<number> {
  let lo = 0
  let hi = end
  while (hi - lo > PROBE_BYTES) {
    const mid = Math.floor((lo + hi) / 2)
    const at = await stampAfter(fh, mid, end)
    // No stamp in a probe: keep the earlier half, the side that reads more, never less.
    if (at === 0 || at >= ts) hi = mid
    else lo = mid
  }
  return Math.max(0, lo - BACKOFF_BYTES)
}

/**
 * Every whole line of `path` from about the first one stamped `sinceTs` or later, up to and
 * including the line that holds byte `end` (the fragment a tail read starting at `end` drops), in
 * order, READ-ONLY. `fromStart` says the read began at byte 0; `reached` says it began no later than
 * the bisection's answer, i.e. `cap` did not cut it.
 */
export async function readLinesBefore(
  path: string,
  span: { sinceTs: number; end: number; cap: number },
  onLine: (line: string) => void
): Promise<{ fromStart: boolean; reached: boolean }> {
  const { sinceTs, end, cap } = span
  const fh = await open(path, 'r')
  try {
    const want = await offsetBefore(fh, sinceTs, end)
    const start = Math.max(want, end - cap, 0)
    const decoder = new StringDecoder('utf8')
    let carry = ''
    let skip = start > 0
    const emit = (text: string): void => {
      const lines = (carry + text).split('\n')
      carry = lines.pop() ?? ''
      for (const l of lines) {
        if (skip) skip = false
        else onLine(l.endsWith('\r') ? l.slice(0, -1) : l)
      }
    }
    const buf = Buffer.allocUnsafe(CHUNK_BYTES)
    for (let pos = start; pos < end; ) {
      const { bytesRead } = await fh.read(buf, 0, Math.min(CHUNK_BYTES, end - pos), pos)
      if (bytesRead === 0) break
      emit(decoder.write(buf.subarray(0, bytesRead)))
      pos += bytesRead
    }
    // Finish the line holding byte `end`: up to the first newline at or after it.
    for (let pos = end; ; ) {
      const { bytesRead } = await fh.read(buf, 0, PROBE_BYTES, pos)
      const nl = buf.subarray(0, bytesRead).indexOf(0x0a)
      if (nl >= 0 || bytesRead === 0) {
        emit(decoder.write(buf.subarray(0, nl >= 0 ? nl + 1 : bytesRead)) + (nl >= 0 ? '' : `${decoder.end()}\n`))
        break
      }
      emit(decoder.write(buf.subarray(0, bytesRead)))
      pos += bytesRead
    }
    return { fromStart: start === 0, reached: start === want }
  } finally {
    await fh.close()
  }
}
