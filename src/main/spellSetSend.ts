// spellSetSend.ts - THE SPELL SET EDITOR'S WRITE INTO THE GAME FOLDER (fork #13, P2, beta).
//
// Two writes, both of the `[SpellLoadouts]` section of one character file and nothing else:
//   * send: the player's working copy of the sets;
//   * restore: the sets of one of the app's own copies of the file (main/spellSetBackups.ts).
// The owner's go: "get issue 13 done" (2026-11-30). The macro editor's rules carry over
// (docs/community/plans/2026-11-20-macro-editor.md, P2), in this order, stopping at the first that
// fails: the name is a character file of the folder's own listing; the sets can be written (60 at
// most, names the file can carry); the game is not running (the macro editor's scan); the file is
// what the editor loaded (sha256); a forced copy of the whole file is kept in the app's folder and
// read back; the file is read again and must still be what was copied; the write (the macro
// editor's temp file, flush, rename); the read back (sets as sent, every byte outside the section
// unchanged), and the file put back when it is wrong.
//
// The game reads the file only at a full start and writes it when a set is saved in game
// (measured 2026-11-29), so a write is safe and useful only with the game closed.
//
// No Electron: the folders, the clock and the "is the game running" question are passed in, so
// tests/spellSetSend.test.mts drives it in a temp folder.

import { join } from 'node:path'
import { pickCharacterFiles } from '../shared/macros/socials'
import {
  setsToWrite,
  spellSetProblems,
  type SpellSetDraft,
  type SpellSetWriteRefusal,
  type SpellSetWriteResult
} from '../shared/spellSetsEdit'
import { parseSpellSets } from '../shared/spellSetsFile'
import { setsKey } from '../shared/spellSetBackups'
import {
  copySpellLoadouts,
  replaceSpellLoadouts,
  sameOutsideSpellLoadouts,
  setsReadBack,
  spellSetsAfterWrite,
  type SpellSetToWrite
} from '../shared/spellSetsWrite'
import { type GameFileIo, nodeGameFileIo, stampOf } from './macros/gameFileSend'
import { type BackupIo, backUpSpellSets, readSpellSetBackup } from './spellSetBackups'

export interface SpellSetWriteDeps {
  /** Rejects when it cannot tell; that refuses the write too. */
  isGameRunning: () => Promise<boolean>
  now: () => Date
  /** The app's copies folder (`<userData>/spell-set-backups`). */
  backupDir: string
  io?: GameFileIo
  backupIo?: BackupIo
}

export interface SpellSetSendRequest {
  folder: string
  /** A file NAME; it must be one of the folder's character files. */
  file: string
  sets: SpellSetToWrite[]
  /** `stampOf` the file as the editor loaded it. */
  expect: string
}

export interface SpellSetRestoreRequest {
  folder: string
  file: string
  /** One of the app's copies of `file` (its name in the copies folder). */
  copy: string
  expect: string
}

function refuse(reason: SpellSetWriteRefusal, extra: Partial<Extract<SpellSetWriteResult, { ok: false }>> = {}): SpellSetWriteResult {
  return { ok: false, reason, ...extra }
}

async function readOrNull(io: GameFileIo, path: string): Promise<Buffer | null> {
  try {
    return await io.read(path)
  } catch {
    return null
  }
}

/** True when `file` is a plain name, one of the folder's character files, and a plain file. */
async function isCharacterFileOf(io: GameFileIo, folder: string, file: string): Promise<boolean> {
  if (/[\\/:]/.test(file)) return false
  try {
    const known = pickCharacterFiles(await io.list(folder)).some((f) => f.file === file)
    return known && (await io.isFile(join(folder, file)))
  } catch {
    return false
  }
}

async function gameRefusal(deps: SpellSetWriteDeps): Promise<SpellSetWriteRefusal | null> {
  try {
    return (await deps.isGameRunning()) ? 'game-running' : null
  } catch {
    return 'game-unknown'
  }
}

/** The guards every write shares: the file, the game, the stamp. The file's bytes, or why not. */
async function guarded(folder: string, file: string, expect: string, deps: SpellSetWriteDeps): Promise<Buffer | SpellSetWriteResult> {
  const io = deps.io ?? nodeGameFileIo
  if (!(await isCharacterFileOf(io, folder, file))) return refuse('not-a-character-file')
  const game = await gameRefusal(deps)
  if (game !== null) return refuse(game)
  const before = await readOrNull(io, join(folder, file))
  if (before === null) return refuse('read-failed')
  return stampOf(before) === expect ? before : refuse('changed-since-read')
}

/**
 * The forced copy of the whole file in the app's folder: its name, or null when none is safe.
 * `spare` (a restore's source) is never pruned by it, even when it is the oldest past the cap.
 */
async function keepCopy(file: string, before: Buffer, deps: SpellSetWriteDeps, spare?: string): Promise<string | null> {
  const result = await backUpSpellSets(
    { dir: deps.backupDir, file, bytes: before, force: true, ...(spare === undefined ? {} : { spare }) },
    { now: deps.now, ...(deps.backupIo === undefined ? {} : { io: deps.backupIo }) }
  )
  if (result.done === 'made') return result.name
  if (result.done !== 'too-soon') return null
  // A copy with this second's name exists: it is the copy only when it holds these very bytes.
  const held = await readSpellSetBackup(deps.backupDir, file, result.newest, deps.backupIo)
  return held?.equals(before) === true ? result.newest : null
}

interface WriteJob {
  folder: string
  file: string
  before: Buffer
  next: Buffer
  /** What the text read back must satisfy, beyond being the bytes written. */
  check: (text: string) => boolean
  /** A restore's source copy: the forced copy's prune leaves it. */
  spare?: string
}

/** Copy, read again, write, read back; put the file back when the read back is wrong. */
async function writeChecked(job: WriteJob, deps: SpellSetWriteDeps): Promise<SpellSetWriteResult> {
  const io = deps.io ?? nodeGameFileIo
  // Checked on the bytes in hand first, so a text that would not read back right is never written.
  if (!job.check(job.next.toString('latin1'))) return refuse('check-failed')
  const backup = await keepCopy(job.file, job.before, deps, job.spare)
  if (backup === null) return refuse('backup-failed')
  const path = join(job.folder, job.file)
  const still = await readOrNull(io, path)
  if (!still?.equals(job.before)) return refuse('changed-since-read', { backup })
  try {
    await io.replace(path, job.next)
  } catch {
    // The rename is the only step that touches the file: it is as it was.
    return refuse('write-failed', { backup })
  }
  const after = await readOrNull(io, path)
  if (after?.equals(job.next) === true && job.check(after.toString('latin1'))) return { ok: true, backup }
  try {
    await io.replace(path, job.before)
    return refuse('verify-failed', { backup, putBack: (await io.read(path)).equals(job.before) })
  } catch {
    return refuse('verify-failed', { backup, putBack: false })
  }
}

async function send(req: SpellSetSendRequest, deps: SpellSetWriteDeps): Promise<SpellSetWriteResult> {
  if (spellSetProblems(req.sets).some((p) => p.kind !== 'too-long')) {
    return refuse('unsavable', { problems: spellSetProblems(req.sets) })
  }
  const before = await guarded(req.folder, req.file, req.expect, deps)
  if (!Buffer.isBuffer(before)) return before
  // latin1 both ways: every byte the section does not hold comes back as it was.
  const text = before.toString('latin1')
  // A name the game itself wrote is never too long (`spellSetProblems`): checked against the file now.
  const problems = spellSetProblems(req.sets, parseSpellSets(text).map((s) => s.name))
  if (problems.length > 0) return refuse('unsavable', { problems })
  const next = Buffer.from(replaceSpellLoadouts(text, req.sets), 'latin1')
  const wanted = spellSetsAfterWrite(req.sets)
  const check = (after: string): boolean => setsReadBack(after, wanted) && sameOutsideSpellLoadouts(text, after)
  return writeChecked({ folder: req.folder, file: req.file, before, next, check }, deps)
}

async function restore(req: SpellSetRestoreRequest, deps: SpellSetWriteDeps): Promise<SpellSetWriteResult> {
  const copy = await readSpellSetBackup(deps.backupDir, req.file, req.copy, deps.backupIo)
  if (copy === null) return refuse('no-backup')
  const before = await guarded(req.folder, req.file, req.expect, deps)
  if (!Buffer.isBuffer(before)) return before
  const text = before.toString('latin1')
  const copyText = copy.toString('latin1')
  const wanted = setsKey(parseSpellSets(copyText))
  if (setsKey(parseSpellSets(text)) === wanted) return refuse('already-same')
  const next = Buffer.from(copySpellLoadouts(text, copyText), 'latin1')
  const check = (after: string): boolean => setsKey(parseSpellSets(after)) === wanted && sameOutsideSpellLoadouts(text, after)
  // The copy being put back is spared by the forced copy's prune: were it the oldest past the cap,
  // it would go before the write, and a write put back after a bad read back would leave its sets nowhere.
  return writeChecked({ folder: req.folder, file: req.file, before, next, check, spare: req.copy }, deps)
}

/** Send a working copy into the file's `[SpellLoadouts]` section (steps at the top). Never throws. */
export async function sendSpellSets(req: SpellSetSendRequest, deps: SpellSetWriteDeps): Promise<SpellSetWriteResult> {
  try {
    return await send(req, deps)
  } catch {
    return refuse('unexpected')
  }
}

/**
 * Put one of the app's copies back: its `[SpellLoadouts]` section only, every other section as the
 * file holds it now (macros and hotbars changed since stay). Same guards as a send. Never throws.
 */
export async function restoreSpellSetCopy(req: SpellSetRestoreRequest, deps: SpellSetWriteDeps): Promise<SpellSetWriteResult> {
  try {
    return await restore(req, deps)
  } catch {
    return refuse('unexpected')
  }
}

/** One set as the renderer sent it, checked for shape only; null when it is not one. */
function readSentSet(item: unknown): SpellSetToWrite | null {
  if (typeof item !== 'object' || item === null) return null
  const { name, gems, slot } = item as Partial<SpellSetDraft>
  if (typeof name !== 'string' || name.length > 500 || !Array.isArray(gems) || gems.length > 50) return null
  if (!gems.every((g) => g === null || typeof g === 'number')) return null
  if (slot !== undefined && typeof slot !== 'number') return null
  return slot === undefined ? { name, gems } : { name, gems, slot }
}

/** What the renderer sent as a working copy, checked; null when it is not one. */
export function readSentSets(raw: unknown): SpellSetToWrite[] | null {
  if (!Array.isArray(raw) || raw.length > 200) return null
  const out: SpellSetToWrite[] = []
  for (const item of raw as unknown[]) {
    const set = readSentSet(item)
    if (set === null) return null
    out.push(set)
  }
  return setsToWrite(out.map((s, i) => ({ ...s, key: String(i), gems: [...s.gems] })))
}
