// main/gapsSavedFile.ts — ONE CHARACTER'S SAVED GAPS ON DISK: the file, and the journal beside it
// (gapsCharacters.ts has what is saved and when; owner, 2026-12-05: "if we can reduce things do it,
// but again, we don't want to lose efficiency or performance").
//
// The file `gaps-characters/<id>.json` keeps its format (`SavedGaps`), so every reader and an older
// build read it as before. It used to be written whole (2.1 MB on the owner's character) on every
// ten-minute save in play, 13-16 MB an hour, though a save changes a few dozen of its ~11,000 items.
// Now the first save of each attach writes it whole, as before, and each later save appends one
// record of what changed to `<id>.json.journal` (shared/statePatch.ts says what a record holds): a
// few KB. The journal is folded in (the file written whole, the journal removed) once it would pass
// half the file, and at the next attach of that character. Nothing is folded in at launch.
//
// THE JOURNAL FORMAT IS THE ENGINE'S (dataServer/stateJournal.ts, engined `state_journal.rs`): one
// record per line, `<fingerprint> <json>\n`, the first naming the exact file text it amends. A
// journal for any other text is stale and ignored; a line cut short or damaged, or a record that
// does not fit, ends the replay there, every record before it standing. A record holds whole
// values, so a prefix of the journal is exactly the state at an earlier save.
//
// CRASH SAFETY. A whole write is temp + fsync + rename (durableWrite.ts), then the journal goes; a
// crash between the two leaves a stale journal, which readers ignore and the next whole write
// removes. A fresh journal is written the same way (header and first record at once); later records
// are appended and flushed. A torn append loses that record only, for readers, and this writer
// never appends after a failure or after anything else touched either file (their size and mtime
// are checked before every append): the next save is whole.
//
// READERS read the journal BEFORE the file (stateJournal.ts readOnce has why): `readSavedGapsFile`.

import { open, readFile, rm, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { GAP_SOURCE_MODULES, parseSavedGaps, type GapSourceModule, type SavedGaps, type SavedLog } from '../shared/gapsAllCharacters'
import { applyPatch, diffState, indexState, indexText, type ModulePatch, type StateIndex } from '../shared/statePatch'
import { frameLine, journalHeader, journalPath, replayLines, type Replay } from './dataServer/stateJournal'
import { fingerprint } from './resist/ledgerFile'
import { writeFileDurableAsync } from './telemetry/durableWrite'

/** The journal is folded in once it would pass this share of the file (the engine's rule). */
export const JOURNAL_SHARE = 0.5

/** What the writer does to the disk, handed in so a test can fail any step. */
export interface SavedFileIo {
  /** The whole file through a temp file: written, flushed, renamed over the old one. */
  writeWhole: (dir: string, path: string, text: string) => Promise<void>
  /** Append to a file and flush it. */
  append: (path: string, text: string) => Promise<void>
  remove: (path: string) => Promise<void>
  /** `size:mtime`, or null when the file is not there. */
  mark: (path: string) => Promise<string | null>
}

/** `size:mtime` of a file, null when it is not there. */
export async function fileMark(path: string): Promise<string | null> {
  try {
    const s = await stat(path)
    return `${String(s.size)}:${String(s.mtimeMs)}`
  } catch {
    return null
  }
}

export const nodeSavedFileIo: SavedFileIo = {
  writeWhole: (dir, path, text) => writeFileDurableAsync(dir, path, text),
  append: async (path, text) => {
    const fh = await open(path, 'a')
    try {
      await fh.writeFile(text, 'utf8')
      await fh.sync()
    } finally {
      await fh.close()
    }
  },
  remove: (path) => rm(path, { force: true }),
  mark: fileMark
}

type Indexes = Record<GapSourceModule, StateIndex>

/** One module's change in a journal record: its new seq, and its patch when its state moved. */
interface ModuleChange {
  seq: number
  p?: ModulePatch
}

/** One journal line after the header. */
interface SaveRecord {
  savedAt: string
  log: SavedLog
  rows?: number
  modules: Partial<Record<GapSourceModule, ModuleChange>>
}

/** The file's text: `JSON.stringify(saved)` byte for byte, built from the indexes the next patch is
 *  made against (each item is serialized once per save, not twice). */
export function savedText(saved: SavedGaps, index: Indexes): string {
  const { modules, rows, ...head } = saved
  const mods = GAP_SOURCE_MODULES.map((m) => `${JSON.stringify(m)}:{"seq":${JSON.stringify(modules[m].seq)},"state":${indexText(index[m])}}`).join(',')
  return `${JSON.stringify(head).slice(0, -1)},"modules":{${mods}}${rows === undefined ? '' : `,"rows":${JSON.stringify(rows)}`}}`
}

/** What the writer last left on disk for the character it holds. */
interface Held {
  character: string
  head: string
  /** The file's fingerprint, for a fresh journal's header, and its length in characters. */
  base: string
  baseLength: number
  /** Both files' `size:mtime` as this writer left them: anything else is a whole write. */
  fileMark: string | null
  journalMark: string | null
  journalLength: number
  index: Indexes
}

/** The parts of a save that a journal record never changes: a change to any is a whole write. */
const headOf = (s: SavedGaps): string => JSON.stringify([s.v, s.character, s.name, s.server])

export type SaveHow = 'whole' | 'journal'

/** Saves one character after another into `dir`. One write at a time: a call waits for the last. */
export function savedGapsWriter(dir: string, io: SavedFileIo = nodeSavedFileIo, share = JOURNAL_SHARE): { write: (saved: SavedGaps) => Promise<SaveHow> } {
  let held: Held | null = null
  let tail: Promise<unknown> = Promise.resolve()

  async function whole(saved: SavedGaps, index: Indexes, file: string, journal: string): Promise<SaveHow> {
    const text = savedText(saved, index)
    await io.writeWhole(dir, file, text)
    await io.remove(journal)
    // A journal still there would be appended to while every reader takes it for stale.
    if ((await io.mark(journal)) !== null) throw new Error('the old journal could not be removed')
    held = {
      character: saved.character,
      head: headOf(saved),
      base: fingerprint(text),
      baseLength: text.length,
      fileMark: await io.mark(file),
      journalMark: null,
      journalLength: 0,
      index
    }
    return 'whole'
  }

  async function write(saved: SavedGaps): Promise<SaveHow> {
    const file = join(dir, `${saved.character}.json`)
    const journal = journalPath(file)
    const h = held
    // Until this write lands: a write that fails leaves the next one whole.
    held = null
    if (h?.character !== saved.character || h.head !== headOf(saved)) {
      const index = Object.fromEntries(GAP_SOURCE_MODULES.map((m) => [m, indexState(saved.modules[m].state)])) as Indexes
      return whole(saved, index, file, journal)
    }
    const index = {} as Indexes
    const modules: SaveRecord['modules'] = {}
    for (const m of GAP_SOURCE_MODULES) {
      const { patch, index: next } = diffState(h.index[m], saved.modules[m].state)
      index[m] = next
      modules[m] = patch === null ? { seq: saved.modules[m].seq } : { seq: saved.modules[m].seq, p: patch }
    }
    const [onDisk, journalOnDisk] = await Promise.all([io.mark(file), io.mark(journal)])
    if (onDisk !== h.fileMark || journalOnDisk !== h.journalMark) return whole(saved, index, file, journal)
    const record: SaveRecord = { savedAt: saved.savedAt, log: saved.log, ...(saved.rows === undefined ? {} : { rows: saved.rows }), modules }
    const line = frameLine(JSON.stringify(record))
    if (h.journalLength + line.length > h.baseLength * share) return whole(saved, index, file, journal)
    let journalLength: number
    if (h.journalMark === null) {
      const text = journalHeader(h.base) + line
      await io.writeWhole(dir, journal, text)
      journalLength = text.length
    } else {
      await io.append(journal, line)
      journalLength = h.journalLength + line.length
    }
    held = { ...h, index, journalLength, journalMark: await io.mark(journal) }
    return 'journal'
  }

  return {
    write: (saved) => {
      const run = tail.then(() => write(saved))
      tail = run.catch(() => undefined)
      return run
    }
  }
}

// ---------------------------------------------------------------------------------------- reading

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)

function isSavedLog(v: unknown): v is SavedLog {
  return isObject(v) && typeof v.headSha256 === 'string' && typeof v.headBytes === 'number' && (v.firstStamp === null || typeof v.firstStamp === 'string')
}

/** The modules after one record's changes, as new values; null when a change does not fit. */
function changedModules(saved: SavedGaps, changes: Record<string, unknown>): SavedGaps['modules'] | null {
  const modules = { ...saved.modules }
  try {
    for (const [m, change] of Object.entries(changes)) {
      if (!(GAP_SOURCE_MODULES as readonly string[]).includes(m) || !isObject(change) || typeof change.seq !== 'number') return null
      const id = m as GapSourceModule
      modules[id] = { seq: change.seq, state: change.p === undefined ? saved.modules[id].state : applyPatch(saved.modules[id].state, change.p) }
    }
  } catch {
    return null
  }
  return modules
}

/** `saved` with one record applied, as a new value; null when the record does not fit. */
function applyRecord(saved: SavedGaps, rec: unknown): SavedGaps | null {
  if (!isObject(rec) || typeof rec.savedAt !== 'string' || !isSavedLog(rec.log) || !isObject(rec.modules)) return null
  if (rec.rows !== undefined && typeof rec.rows !== 'number') return null
  const modules = changedModules(saved, rec.modules)
  if (modules === null) return null
  return { ...saved, savedAt: rec.savedAt, log: rec.log, modules, ...(rec.rows === undefined ? {} : { rows: rec.rows }) }
}

/** `saved` (the parse of `baseText`) amended by `journal`. Never throws. */
export function replaySavedJournal(saved: SavedGaps, baseText: string, journal: string): { saved: SavedGaps; replay: Replay } {
  let cur = saved
  const replay = replayLines(baseText, journal, (rec) => {
    const next = applyRecord(cur, rec)
    if (next === null) return false
    cur = next
    return true
  })
  return { saved: cur, replay }
}

/** A file's text, null when it is not there or cannot be read. A test passes its own. */
export type ReadText = (path: string) => Promise<string | null>

const readText: ReadText = async (path) => {
  try {
    return await readFile(path, 'utf8')
  } catch {
    return null
  }
}

/**
 * One character's saved Gaps as its writer holds them: the file, amended by its journal when the
 * journal belongs to it. Null when the file is missing or is not a save this build understands.
 */
export async function readSavedGapsFile(file: string, read: ReadText = readText): Promise<SavedGaps | null> {
  const journal = await read(journalPath(file))
  const text = await read(file)
  if (text === null) return null
  let saved: SavedGaps | null
  try {
    saved = parseSavedGaps(JSON.parse(text))
  } catch {
    return null
  }
  if (saved === null || journal === null) return saved
  return replaySavedJournal(saved, text, journal).saved
}

/** What a reader keys its memo on: both files' `size:mtime`; null when the file is not there. */
export async function savedGapsMark(file: string): Promise<string | null> {
  const [f, j] = await Promise.all([fileMark(file), fileMark(journalPath(file))])
  return f === null ? null : `${f}|${j ?? '-'}`
}
