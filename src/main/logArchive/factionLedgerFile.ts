// main/logArchive/factionLedgerFile.ts — WRITE AN ARCHIVED LOG'S FACTION LEDGER (step 4.16).
//
// The ledger's format and rules are `shared/factionLedger.ts`, which the Factions tab reads. This
// file is the fs half: the lines through the builder, and the result written beside the segment.
// Two callers, and nothing else re-reads an archive:
//
//   * the archive step (`rotate.ts finishFromMoved`), from the moved log while it still exists,
//     whole, including any lines the game wrote between the capture and the move;
//   * Refresh, from the compressed archive, which holds exactly the same bytes.
//
// FROM THE ENGINE'S LINES, NOT THE LOG (2026-12-05, "The log: one reader, the engine"). The archive
// step used to stream the whole moved log through the builder: on the owner's 99 MB log a second
// read of every byte and 1.0 to 1.7 s of line parsing in main. The engine had already read those
// bytes and kept every faction line (`factionLog/lines`, taken inside the capture's pair, so it
// stands for exactly the captured bytes [0, N)). So the archive builds the ledger from those lines
// and reads only what the engine's lines cannot say: the first stamped line (the head), the last
// stamped line before N (the 64 KiB before it), and the lines after N, which the game wrote between
// the capture and the move. About 128 KiB instead of the whole log. When anything says the lines do
// not stand for this file's first N bytes (the engine's first line is not the file's, N does not end
// a line, a stretch has no stamped line), the log is streamed as before. Refresh and the launch
// recovery have no engine lines for their file and stream it.
//
// A ledger that cannot be written costs only the faction correction for that stretch: the archive
// itself is untouched, so the callers note the failure and go on.

import { createReadStream, statSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { createInterface } from 'node:readline'
import type { Readable } from 'node:stream'
import { createGunzip } from 'node:zlib'
import { LedgerBuilder, ledgerFileName, type FactionLedger } from '../../shared/factionLedger'
import { decodeFactionLines, type FactionLines } from '../../shared/factionLogEngine'
import { parseEqTimestamp } from '../../shared/spellKey'
import { writeFileDurable } from '../telemetry/durableWrite'

/** What the engine had read of a log: its first `bytes` and every faction line in them. */
export interface EngineLines {
  bytes: number
  part: FactionLines
}

export interface LedgerSource {
  /** The plain moved log, or the `.gz` archive. */
  path: string
  gz: boolean
  /** The live log's file name the lines were written to. */
  logName: string
  /** The engine's lines for the plain file's first bytes, when the caller holds them (the archive). */
  engine?: EngineLines
}

/** How many bytes are searched for the first and for the last stamped line. Lines are far shorter. */
const STAMP_WINDOW = 64 * 1024

/** `LedgerBuilder.add`'s stamp rule: a line's time, or 0 when it has none. */
function stampOf(line: string): number {
  const m = /^\[([^\]]+)\]/.exec(line)
  return m === null ? 0 : parseEqTimestamp(m[1])
}

/** The lines of `input`, split as every reader here splits them. */
const linesOf = (input: Readable): AsyncIterable<string> => createInterface({ input, crlfDelay: Infinity })

/** Every line of `source` through the builder. */
async function streamed(source: LedgerSource, segmentId: string): Promise<FactionLedger> {
  const raw = createReadStream(source.path)
  const input = source.gz ? raw.pipe(createGunzip()) : raw
  const builder = new LedgerBuilder()
  for await (const line of linesOf(input)) builder.add(line)
  return builder.build(source.logName, segmentId)
}

/** The time of the first stamped line in the file's first `STAMP_WINDOW` bytes, or 0. */
async function firstStamp(path: string): Promise<number> {
  const input = createReadStream(path, { start: 0, end: STAMP_WINDOW - 1 })
  try {
    for await (const line of linesOf(input)) {
      const ts = stampOf(line)
      if (ts !== 0) return ts
    }
    return 0
  } finally {
    input.destroy()
  }
}

/** The time of the last stamped line in the `STAMP_WINDOW` bytes before `end`, or 0. The window's
 *  first line is skipped unless it starts the file: it may be the end of a longer one. */
async function lastStampBefore(path: string, end: number): Promise<number> {
  const start = Math.max(0, end - STAMP_WINDOW)
  let last = 0
  let first = start > 0
  for await (const line of linesOf(createReadStream(path, { start, end: end - 1 }))) {
    if (first) {
      first = false
      continue
    }
    last = stampOf(line) || last
  }
  return last
}

/** Byte `at - 1` is a line's end: the engine's mark sits after a whole line. */
async function endsALine(path: string, at: number): Promise<boolean> {
  const f = await open(path, 'r')
  try {
    const b = Buffer.alloc(1)
    const { bytesRead } = await f.read(b, 0, 1, at - 1)
    return bytesRead === 1 && b[0] === 0x0a
  } finally {
    await f.close()
  }
}

/**
 * The ledger from the engine's lines for the file's first `engine.bytes`, and the file's own lines
 * after them; null when the lines cannot be shown to stand for those bytes (the header), and the
 * caller streams the file instead.
 */
export async function ledgerFromEngine(source: LedgerSource, segmentId: string): Promise<FactionLedger | null> {
  const engine = source.engine
  if (engine === undefined || source.gz || engine.bytes <= 0) return null
  const size = statSync(source.path).size
  if (size < engine.bytes || !(await endsALine(source.path, engine.bytes))) return null
  const first = await firstStamp(source.path)
  if (first === 0 || first !== engine.part.firstTs) return null
  const last = await lastStampBefore(source.path, engine.bytes)
  if (last === 0) return null
  const builder = new LedgerBuilder()
  builder.addRead(first, last, decodeFactionLines(engine.part))
  if (size > engine.bytes) {
    for await (const line of linesOf(createReadStream(source.path, { start: engine.bytes }))) builder.add(line)
  }
  return builder.build(source.logName, segmentId)
}

/** The source's ledger: from the engine's lines when they stand for the file, else every line read. */
export async function buildFactionLedger(source: LedgerSource, segmentId: string): Promise<FactionLedger> {
  return (await ledgerFromEngine(source, segmentId)) ?? streamed(source, segmentId)
}

/** Build and write `<segment id>.factions.json` in `dir`. Answers how many entries it holds, and
 *  whether it was built from the engine's lines. */
export async function writeFactionLedger(dir: string, segmentId: string, source: LedgerSource): Promise<{ events: number; fromEngine: boolean }> {
  const fromEngine = await ledgerFromEngine(source, segmentId)
  const ledger = fromEngine ?? (await streamed(source, segmentId))
  writeFileDurable(dir, join(dir, ledgerFileName(segmentId)), JSON.stringify(ledger))
  return { events: ledger.events.length, fromEngine: fromEngine !== null }
}

/** The live log's name for a moved or archived path: the journal knows it as `logPath`. */
export function logNameOf(logPath: string): string {
  return basename(logPath.replace(/\\/g, '/'))
}
