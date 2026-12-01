// spellSetBackups.ts - the disk half of the app's copies of a character file (fork #13; the rules
// and names are src/shared/spellSetBackups.ts).
//
// WHAT IT MAY TOUCH: the app's own copies folder (`<userData>/spell-set-backups/`, passed in as
// `dir`), and in it only files named as one of the app's copies of a character file. It NEVER
// touches the game folder: the caller hands in the character file's bytes it already read.
//
// The macro editor's rule carries over: a copy is written as a NEW file (never over another),
// flushed, and read back; only then are older dated copies removed. The first copy is never removed.
//
// No Electron: the folder, the clock and the disk calls are passed in, so
// tests/spellSetBackups.test.mts drives it in a temp folder. A write-back (P2) reuses
// `backUpSpellSets` with `force` before it writes, and `readSpellSetBackup` to restore.

import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import {
  backupsNewestFirst,
  isBackupOf,
  isCharacterFileName,
  newestBackup,
  planSpellSetBackup,
  setsChanged,
  SPELL_SET_BACKUPS_KEPT,
  type SpellSetBackupEntry,
  type SpellSetBackupList,
  type SpellSetBackupResult
} from '../shared/spellSetBackups'
import { parseSpellSets } from '../shared/spellSetsFile'
import { type GameFileIo, nodeGameFileIo } from './macros/gameFileSend'

/** Every disk call this module makes: the macro editor's (new files are created, never replaced). */
export interface BackupIo extends Pick<GameFileIo, 'list' | 'read' | 'createNew' | 'remove'> {
  mkdir(dir: string): Promise<void>
}

export const nodeBackupIo: BackupIo = {
  mkdir: async (dir) => {
    await mkdir(dir, { recursive: true })
  },
  list: (dir) => nodeGameFileIo.list(dir),
  read: (path) => nodeGameFileIo.read(path),
  createNew: (path, bytes) => nodeGameFileIo.createNew(path, bytes),
  remove: (path) => nodeGameFileIo.remove(path)
}

/** The folder's names; a folder not made yet is empty. Other failures throw. */
async function namesIn(dir: string, io: BackupIo): Promise<string[]> {
  try {
    return await io.list(dir)
  } catch (err) {
    if ((err as NodeJS.ErrnoException | null)?.code === 'ENOENT') return []
    throw err
  }
}

async function readOrNull(io: BackupIo, path: string): Promise<Buffer | null> {
  try {
    return await io.read(path)
  } catch {
    return null
  }
}

export interface BackupRequest {
  /** The app's copies folder. */
  dir: string
  /** The character file's NAME (no folder). */
  file: string
  /** The character file's bytes, as just read from the game folder. */
  bytes: Buffer
  /** Make a copy even when the sets are unchanged or the file holds none (a write-back's backup). */
  force?: boolean
  /** A copy this backup must not prune: the one a restore is putting back. */
  spare?: string
}

export interface BackupDeps {
  now: () => Date
  io?: BackupIo
  kept?: number
}

/** Null when a copy is due; else why none is (the sets match the newest copy, or there are none). */
async function noCopyNeeded(req: BackupRequest, names: readonly string[], io: BackupIo): Promise<SpellSetBackupResult | null> {
  if (req.force === true) return null
  const text = req.bytes.toString('latin1')
  if (parseSpellSets(text).length === 0) return { done: 'no-sets' }
  const newest = newestBackup(req.file, names)
  if (newest === null) return null
  const previous = await readOrNull(io, join(req.dir, newest))
  return previous !== null && !setsChanged(text, previous.toString('latin1')) ? { done: 'unchanged', newest } : null
}

/** Write the copy as a new file and read it back; a copy that differs is removed. */
async function writeCopy(path: string, req: BackupRequest, io: BackupIo): Promise<'write-failed' | 'read-back-failed' | null> {
  try {
    await io.mkdir(req.dir)
    await io.createNew(path, req.bytes)
  } catch {
    return 'write-failed'
  }
  const back = await readOrNull(io, path)
  if (back?.equals(req.bytes) === true) return null
  await io.remove(path).catch(() => undefined)
  return 'read-back-failed'
}

/** Remove older dated copies; one that will not go is left for the next prune. */
async function prune(dir: string, old: readonly string[], io: BackupIo): Promise<string[]> {
  const removed: string[] = []
  for (const name of old) {
    try {
      await io.remove(join(dir, name))
      removed.push(name)
    } catch {
      // Left for the next copy's prune; the new copy is safe either way.
    }
  }
  return removed
}

/**
 * Keep a copy of a character file when its sets changed since the newest copy (or `force`).
 * Never throws: a failure is the result's reason.
 */
export async function backUpSpellSets(req: BackupRequest, deps: BackupDeps): Promise<SpellSetBackupResult> {
  const io = deps.io ?? nodeBackupIo
  if (!isCharacterFileName(req.file)) return { done: 'failed', reason: 'bad-request' }
  let names: string[]
  try {
    names = await namesIn(req.dir, io)
  } catch {
    return { done: 'failed', reason: 'unreadable' }
  }
  const skip = await noCopyNeeded(req, names, io)
  if (skip !== null) return skip
  const plan = planSpellSetBackup(req.file, names, deps.now(), deps.kept ?? SPELL_SET_BACKUPS_KEPT)
  if (plan === null) return { done: 'too-soon', newest: newestBackup(req.file, names) ?? '' }
  const failed = await writeCopy(join(req.dir, plan.create), req, io)
  if (failed !== null) return { done: 'failed', reason: failed }
  // The spared copy stays even past the cap (one over for now); no newer copy goes in its place, so
  // the newest `kept` always stay, and the next copy's prune takes it with the rest past the cap.
  const spare = req.spare?.toLowerCase()
  const old = plan.removeAfter.filter((name) => name.toLowerCase() !== spare)
  return { done: 'made', name: plan.create, kind: plan.kind, removed: await prune(req.dir, old, io) }
}

/** A file's copies, newest first, each with its set count (one read per copy). Never throws. */
export async function listSpellSetBackups(dir: string, file: string, io: BackupIo = nodeBackupIo): Promise<SpellSetBackupList> {
  const kept = SPELL_SET_BACKUPS_KEPT
  if (!isCharacterFileName(file)) return { entries: [], kept }
  let names: string[]
  try {
    names = await namesIn(dir, io)
  } catch {
    return { entries: [], kept }
  }
  const entries: SpellSetBackupEntry[] = []
  for (const b of backupsNewestFirst(file, names)) {
    const bytes = await readOrNull(io, join(dir, b.name))
    entries.push({
      ...b,
      setCount: bytes === null ? null : parseSpellSets(bytes.toString('latin1')).length,
      bytes: bytes === null ? null : bytes.length
    })
  }
  return { entries, kept }
}

/**
 * One copy's bytes, exactly as kept; null when `name` is not one of the app's copies of `file`, is
 * not in the folder, or cannot be read. A restore (P2) writes these bytes back.
 */
export async function readSpellSetBackup(dir: string, file: string, name: string, io: BackupIo = nodeBackupIo): Promise<Buffer | null> {
  if (!isCharacterFileName(file) || !isBackupOf(file, name)) return null
  let names: string[]
  try {
    names = await namesIn(dir, io)
  } catch {
    return null
  }
  if (!names.includes(name)) return null
  return readOrNull(io, join(dir, name))
}
