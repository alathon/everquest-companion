// dataServer/stateJournal.ts — THE ENGINE'S STATE FILES, READ AS THE ENGINE HOLDS THEM.
//
// The engine keeps `resist-ledger.json` and `message-overlay.json` in this app's format, and since
// 2026-12-05 it no longer rewrites them whole every minute (19 MB and 4 MB on the owner's profile,
// 354 MB an hour of play). It appends what changed to a journal beside each file,
// `<file>.journal`, and folds the journal back in only when it passes half the file (or ends in a
// damaged line at an attach): a journal spans launches, so the file alone can be sessions behind.
// The format and its safety argument live with the writer:
// `engine/crates/engined/src/state_journal.rs`. This is the reader, and EVERY app read of either
// file goes through it: the archive's bucket capture (engine running), its launch placement, the
// overlay seed (engine not yet attached) and the resist card's ledger (`resist/store.ts`, on a
// worker through `jsonChunkWorker.ts`, and its synchronous fallback).
//
//   <file>.journal, one record per line, each `<fingerprint of json> <json>\n`:
//     {"journal":1,"base":"<fingerprint of the file's whole text>"}
//     {"seq":1,"updatedAt":"…","sources":[{"key":"k","all":[item, …]}]}
//     {"seq":2,"sources":[{"key":"k","ops":[["r",12,item],["i",40,item]]}]}
//
// A journal applies only to the exact file its header names (`fingerprint`, the same function on
// both sides); a line cut short or damaged ends the replay there, every record before it standing;
// an op that does not fit its bucket ends it the same way, and a record is never half applied.

import { existsSync, readFileSync, rmSync } from 'node:fs'
import { fingerprint } from '../resist/ledgerFile'

export const JOURNAL_VERSION = 1

/** The journal beside a state file. */
export function journalPath(file: string): string {
  return `${file}.journal`
}

export interface StateSource {
  key: string
  [field: string]: unknown
}

/** A state file: the ledger (`rows`) or the overlay register (`messages`, `updatedAt`). */
export interface StateDoc {
  version: number
  updatedAt?: string
  sources: StateSource[]
}

export type ItemsField = 'rows' | 'messages'

/** Where a file keeps its items, and whether it keeps its buckets in key order (the ledger) or in
 *  arrival order (the overlay). */
export interface StateShape {
  field: ItemsField
  sorted: boolean
}

export const LEDGER_SHAPE: StateShape = { field: 'rows', sorted: true }
export const OVERLAY_SHAPE: StateShape = { field: 'messages', sorted: false }

export interface Replay {
  applied: number
  ending: 'clean' | 'stale' | 'damaged'
}

type Op = [string, number, unknown]
interface Change {
  key: string
  all?: unknown[]
  ops?: Op[]
}
interface JournalRecord {
  updatedAt?: string
  sources: Change[]
}

/** One journal line: `<fingerprint of json> <json>\n`. The Gaps save writes its own journal in
 *  this framing (gapsSavedFile.ts); the engine writes these with `state_journal.rs`. */
export function frameLine(json: string): string {
  return `${fingerprint(json)} ${json}\n`
}

/** A journal's first line, naming the exact text of the file it amends by its `fingerprint`. */
export function journalHeader(baseFingerprint: string): string {
  return frameLine(JSON.stringify({ journal: JOURNAL_VERSION, base: baseFingerprint }))
}

/** The JSON of a whole line whose fingerprint matches, or null. */
function unframe(line: string): string | null {
  const space = line.indexOf(' ')
  if (space < 0) return null
  const json = line.slice(space + 1)
  return fingerprint(json) === line.slice(0, space) ? json : null
}

function parse(json: string | null): unknown {
  if (json === null) return null
  try {
    return JSON.parse(json) as unknown
  } catch {
    return null
  }
}

function isOp(op: unknown): op is Op {
  return Array.isArray(op) && op.length === 3 && typeof op[0] === 'string' && Number.isInteger(op[1])
}

function isChange(c: unknown): c is Change {
  if (typeof c !== 'object' || c === null) return false
  const ch = c as Partial<Change>
  if (typeof ch.key !== 'string') return false
  if (ch.all !== undefined && !Array.isArray(ch.all)) return false
  return ch.ops === undefined || (Array.isArray(ch.ops) && ch.ops.every(isOp))
}

function asRecord(v: unknown): JournalRecord | null {
  if (typeof v !== 'object' || v === null) return null
  const r = v as Partial<JournalRecord>
  if (!Array.isArray(r.sources) || !(r.sources as unknown[]).every(isChange)) return null
  if (r.updatedAt !== undefined && typeof r.updatedAt !== 'string') return null
  return r as JournalRecord
}

function itemsOf(source: StateSource | undefined, field: ItemsField): unknown[] {
  const items = source?.[field]
  return Array.isArray(items) ? items : []
}

/** Would every op of this record land? Positions only, and one change per bucket. */
function fits(doc: StateDoc, record: JournalRecord, field: ItemsField): boolean {
  const seen = new Set<string>()
  for (const change of record.sources) {
    if (seen.has(change.key)) return false
    seen.add(change.key)
    let len = change.all !== undefined ? change.all.length : itemsOf(doc.sources.find((s) => s.key === change.key), field).length
    for (const [op, at] of change.ops ?? []) {
      if (op === 'r' && at >= 0 && at < len) continue
      if (op === 'i' && at >= 0 && at <= len) {
        len++
        continue
      }
      return false
    }
  }
  return true
}

/** Move a checked record's items in. A bucket the file does not hold goes in key order (the ledger)
 *  or last (the overlay), the order each file keeps. */
function commit(doc: StateDoc, record: JournalRecord, field: ItemsField, sorted: boolean): void {
  for (const change of record.sources) {
    let source = doc.sources.find((s) => s.key === change.key)
    if (source === undefined) {
      source = { key: change.key, [field]: [] }
      const at = sorted ? doc.sources.findIndex((s) => s.key > change.key) : -1
      if (at < 0) doc.sources.push(source)
      else doc.sources.splice(at, 0, source)
    }
    if (change.all !== undefined) source[field] = [...change.all]
    const items = Array.isArray(source[field]) ? (source[field] as unknown[]) : []
    source[field] = items
    for (const [op, at, item] of change.ops ?? []) {
      if (op === 'r') items[at] = item
      else items.splice(at, 0, item)
    }
  }
  if (record.updatedAt !== undefined) doc.updatedAt = record.updatedAt
}

/**
 * THE REPLAY EVERY JOURNAL SHARES: the header must name `baseText` exactly, or nothing applies
 * (stale); then each whole, fingerprint-checked line is parsed and handed to `apply` in order, which
 * lands the record whole or refuses it (false) without changing anything. The first line that is
 * cut short, damaged or refused ends the replay there, every record before it standing. Never throws.
 */
export function replayLines(baseText: string, journal: string, apply: (record: unknown) => boolean): Replay {
  const lines = journal.split('\n')
  // The text after the last newline: empty for a whole journal, a cut-short line otherwise.
  const tail = lines.pop() ?? ''
  const header = parse(unframe(lines[0] ?? '')) as { journal?: unknown; base?: unknown } | null
  if (header?.journal !== JOURNAL_VERSION || header.base !== fingerprint(baseText)) return { applied: 0, ending: 'stale' }
  let applied = 0
  for (const line of lines.slice(1)) {
    const json = unframe(line)
    if (json === null || !apply(parse(json))) return { applied, ending: 'damaged' }
    applied++
  }
  return { applied, ending: tail === '' ? 'clean' : 'damaged' }
}

/** Replay `journal` onto `doc` in place, `doc` being the parse of `baseText`. Never throws. */
export function replayJournal(doc: StateDoc, baseText: string, journal: string, shape: StateShape): Replay {
  const { field, sorted } = shape
  return replayLines(baseText, journal, (parsed) => {
    const record = asRecord(parsed)
    if (record === null || !fits(doc, record, field)) return false
    commit(doc, record, field, sorted)
    return true
  })
}

export interface StateRead {
  doc: StateDoc
  /** Whether a journal stood beside the file (applied or not): a writer of the file takes it away. */
  journal: boolean
  replay: Replay | null
}

/** A file's whole text, null when it is not there or cannot be read. The tests pass their own, to
 *  put an engine write between two reads. */
export type ReadText = (path: string) => string | null

function readText(path: string): string | null {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return null
  }
}

/**
 * THE JOURNAL IS READ FIRST, THEN THE FILE, because the engine may be writing between the two. When
 * it writes the file whole (a fold-in, a whole write from memory) it replaces the file and only then
 * takes the journal away (`state_writer.rs replace`). Read in that same order, file then journal, a
 * read that straddles such a write gets the OLD file and NO journal: the file alone, missing every
 * record the journal held, with nothing to say so (seen with a release engine writing a 15 MB file:
 * 32 of 54 whole writes, the parse of the file being the gap). Read journal first, the pairs a
 * straddling read can get are old journal + old file (the state before the write), old journal + new
 * file (stale: the new file alone says everything) and no journal + new file. No journal + old file
 * then only happens when there was no journal to begin with, and the old file was whole.
 */
function readOnce(path: string, shape: StateShape, read: ReadText): StateRead | null {
  const journal = read(journalPath(path))
  const text = read(path)
  if (text === null) return null
  let doc: StateDoc
  try {
    doc = JSON.parse(text) as StateDoc
  } catch {
    return null
  }
  if (typeof doc !== 'object' || doc === null || !Array.isArray(doc.sources)) return null
  if (journal === null) return { doc, journal: false, replay: null }
  return { doc, journal: true, replay: replayJournal(doc, text, journal, shape) }
}

/**
 * A state file as the engine holds it: the file, amended by its journal when the journal belongs
 * to it. Null when the file is missing or does not parse.
 *
 * A stale journal while the engine runs is usually the engine folding it in between the two reads
 * (old journal, new file); read once more, and then the file alone is the freshest there is.
 */
export function readEngineState(path: string, shape: StateShape, read: ReadText = readText): StateRead | null {
  const first = readOnce(path, shape, read)
  if (first?.replay?.ending !== 'stale') return first
  return readOnce(path, shape, read)
}

/** After writing a state file whole from a `readEngineState` doc: its journal is in it now. */
export function dropJournal(path: string): void {
  const journal = journalPath(path)
  if (existsSync(journal)) rmSync(journal, { force: true })
}
