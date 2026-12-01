// IPC: the game's saved spell sets (fork #13; docs/community/plans/2026-11-29-spell-sets.md).
//
// Lists the character files in the game folder (the macro editor's own picker, so the two tabs see
// the same files), reads each one's `[SpellLoadouts]` section and names the spell ids from the
// player's spells_us.txt. A read holds nothing open: one read per file, per call. The parsing
// lives in src/shared/spellSetsFile.ts. The only writes are the editor's, below.
//
// THE APP'S COPIES ("often I save over important spell sets by accident"): each read also keeps a
// copy of a file whose sets changed since its newest copy, from the bytes already read, in
// `<userData>/spell-set-backups/` (main/spellSetBackups.ts). The pane lists a file's copies, shows
// one's sets, and makes one on request.
//
// THE SPELL SET EDITOR'S WRITES (P2, beta): send a working copy into the file's `[SpellLoadouts]`, or
// put one of the app's copies back (main/spellSetSend.ts holds every guard). Queued with the macro
// editor's writes (gameWriteQueue.ts) and logged, never with set names.
//
// EACH FILE'S CLASSES (owner, 2026-11-30: the class combo in place of "loadout #"): the newer of the
// file's and its `UI_` twin's write times, joined to the character's own `/who` rows in its log
// (shared/spellSetLoadoutClasses.ts, main/selfWhoLog.ts). Inferred; a file no row names has none.

import { app, ipcMain } from 'electron'
import { readFile, readdir, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { IPC } from '../../shared/ipc'
import { pickCharacterFiles } from '../../shared/macros/socials'
import type { CharacterFile } from '../../shared/macros/types'
import {
  isCharacterFileName,
  SPELL_SET_BACKUP_DIR,
  type SpellSetBackupList,
  type SpellSetBackupResult,
  type SpellSetBackupView
} from '../../shared/spellSetBackups'
import type { SpellSetWriteResult } from '../../shared/spellSetsEdit'
import { loadoutClasses } from '../../shared/spellSetLoadoutClasses'
import { parseSpellSets, type SpellSetFile, type SpellSetFiles } from '../../shared/spellSetsFile'
import { logInfo, logWarn } from '../errorLog'
import { resolveActiveCharacter } from '../log/config'
import { backUpSpellSets, listSpellSetBackups, readSpellSetBackup } from '../spellSetBackups'
import { gameWriteSerial } from '../gameWriteQueue'
import { stampOf } from '../macros/gameFileSend'
import { isGameRunningNow } from '../macros/gameRunning'
import { readSentSets, restoreSpellSetCopy, sendSpellSets, type SpellSetWriteDeps } from '../spellSetSend'
import { characterLogPath, loadoutMarksInLog } from '../selfWhoLog'
import { spellIdLookup } from '../spellIds'

/** The game folder, found the way the macro IPC finds it: two up from the character's log. */
function gameFolder(): string | null {
  const character = resolveActiveCharacter()
  return character === null ? null : dirname(dirname(character.logPath))
}

/** The app's copies folder: its own, never the game's. */
function backupDir(): string {
  return join(app.getPath('userData'), SPELL_SET_BACKUP_DIR)
}

/** Copies are made, listed and read one at a time: two reads of the pane must not race a copy. */
let backupQueue: Promise<unknown> = Promise.resolve()
function serialBackup<T>(job: () => Promise<T>): Promise<T> {
  const next = backupQueue.then(job, job)
  backupQueue = next.catch(() => undefined)
  return next
}

/** Keep a copy of the bytes read when the sets changed. Logged when one is made or fails. */
function keepCopy(file: string, bytes: Buffer, why: 'auto' | 'asked'): Promise<SpellSetBackupResult> {
  return serialBackup(async () => {
    const result = await backUpSpellSets({ dir: backupDir(), file, bytes }, { now: () => new Date() })
    if (result.done === 'made') {
      const removed = result.removed.length === 0 ? '' : `; removed ${result.removed.join(', ')}`
      logInfo(`[spell sets] copy of ${file} kept (${why}): ${result.name}${removed}`)
    } else if (result.done === 'failed') {
      logWarn(`[spell sets] copy of ${file} (${why}) failed: ${result.reason}`)
    }
    return result
  })
}

/** One file's sets and bytes, or null when it could not be read or holds none. */
async function readSets(folder: string, file: CharacterFile): Promise<{ file: SpellSetFile; bytes: Buffer } | null> {
  const path = join(folder, file.file)
  try {
    const [bytes, info] = await Promise.all([readFile(path), stat(path)])
    const sets = parseSpellSets(bytes.toString('latin1'))
    return sets.length === 0 ? null : { file: { ...file, mtimeMs: info.mtimeMs, stamp: stampOf(bytes), sets }, bytes }
  } catch {
    return null
  }
}

/** The newest write time of a character file and its `UI_` twin (the twin is written far more often). */
async function lastWritten(folder: string, listing: readonly string[], file: string): Promise<number> {
  const twin = listing.find((n) => n.toLowerCase() === `ui_${file}`.toLowerCase())
  const times = await Promise.all(
    [file, twin].map((name) => (name === undefined ? Promise.resolve(0) : stat(join(folder, name)).then((s) => s.mtimeMs, () => 0)))
  )
  return Math.max(...times)
}

/**
 * Each file with its loadout's classes where the character's log names them. Every loadout file of
 * the character counts as a write (one with no sets too): another loadout written proves a swap.
 */
async function withClasses(folder: string, listing: readonly string[], files: readonly SpellSetFile[]): Promise<SpellSetFile[]> {
  const logsDir = join(folder, 'Logs')
  const key = (f: CharacterFile): string => `${f.character}_${f.server}`.toLowerCase()
  const all = pickCharacterFiles(listing)
  const named = new Map<string, Pick<SpellSetFile, 'classes' | 'classesSeenAt'>>()
  for (const k of new Set(files.map(key))) {
    const group = all.filter((f) => key(f) === k)
    const { character, server } = group[0]
    const log = await characterLogPath(logsDir, character, server)
    if (log === null) continue
    const marks = await loadoutMarksInLog(log, character)
    if (marks.rows.length === 0) continue
    const writes = await Promise.all(group.map(async (f) => ({ loadout: f.loadout, writtenMs: await lastWritten(folder, listing, f.file) })))
    const found = loadoutClasses(writes, marks)
    for (const f of group) {
      const hit = found.get(f.loadout)
      if (hit !== undefined) named.set(f.file, { classes: hit.classes, classesSeenAt: hit.seenAt })
    }
  }
  return files.map((f) => ({ ...f, ...named.get(f.file) }))
}

/** Names for every id seen, asked in the lookup's own batch size. Never rejects. */
async function namesFor(files: readonly Pick<SpellSetFile, 'sets'>[]): Promise<{ names: Record<string, string>; available: boolean }> {
  const ids = [...new Set(files.flatMap((f) => f.sets.flatMap((s) => s.gems)))].filter((g): g is number => g !== null)
  const names: Record<string, string> = {}
  let available = true
  for (let i = 0; i < ids.length; i += 20) {
    const reply = await spellIdLookup({ text: '', ids: ids.slice(i, i + 20) })
    available &&= reply.available
    Object.assign(names, reply.names)
  }
  return { names, available }
}

async function spellSetFiles(): Promise<SpellSetFiles> {
  const folder = gameFolder()
  if (folder === null) return { reason: 'no-log', files: [], names: {}, namesAvailable: false }
  let listing: string[]
  try {
    listing = await readdir(folder)
  } catch {
    return { reason: 'unreadable', files: [], names: {}, namesAvailable: false }
  }
  const read = await Promise.all(pickCharacterFiles(listing).map((f) => readSets(folder, f)))
  const files: SpellSetFile[] = []
  for (const r of read) {
    if (r === null) continue
    files.push(r.file)
    // In the background, from the bytes already read: the reply does not wait on the copies.
    void keepCopy(r.file.file, r.bytes, 'auto')
  }
  const { names, available } = await namesFor(files)
  const named = await withClasses(folder, listing, files).catch(() => files)
  return { files: named, names, namesAvailable: available }
}

/** "Back up sets": the file read fresh from the game folder, a copy kept when its sets changed. */
async function backUpNow(file: unknown): Promise<SpellSetBackupResult> {
  if (!isCharacterFileName(file)) return { done: 'failed', reason: 'bad-request' }
  const folder = gameFolder()
  if (folder === null) return { done: 'failed', reason: 'no-folder' }
  let bytes: Buffer
  try {
    if (!pickCharacterFiles(await readdir(folder)).some((f) => f.file === file)) return { done: 'failed', reason: 'bad-request' }
    bytes = await readFile(join(folder, file))
  } catch {
    return { done: 'failed', reason: 'unreadable' }
  }
  return keepCopy(file, bytes, 'asked')
}

function backupList(file: unknown): Promise<SpellSetBackupList> {
  return serialBackup(() => listSpellSetBackups(backupDir(), typeof file === 'string' ? file : ''))
}

/** One copy's sets, named like the game file's. Null when it is not one of this file's copies. */
async function viewBackup(file: unknown, name: unknown): Promise<SpellSetBackupView | null> {
  if (typeof file !== 'string' || typeof name !== 'string') return null
  const bytes = await serialBackup(() => readSpellSetBackup(backupDir(), file, name))
  if (bytes === null) return null
  const sets = parseSpellSets(bytes.toString('latin1'))
  const { names, available } = await namesFor([{ sets }])
  return { name, sets, names, namesAvailable: available }
}

/** The clock, the copies folder and the "is the game running" scan for one game folder. */
function writeDeps(folder: string): SpellSetWriteDeps {
  const isGameRunning = (): Promise<boolean> =>
    isGameRunningNow(folder).catch((err: unknown) => {
      logWarn('[spell sets] could not tell whether the game is running', err)
      throw err
    })
  return { isGameRunning, now: () => new Date(), backupDir: backupDir() }
}

/** One write into the game folder: queued behind the others (macros too), and logged. */
async function gameWrite(what: string, file: unknown, job: (folder: string) => Promise<SpellSetWriteResult> | null): Promise<SpellSetWriteResult> {
  // Inside the copies queue too: the forced copy must not race an automatic one.
  const result = await gameWriteSerial(() =>
    serialBackup(async (): Promise<SpellSetWriteResult> => {
      const folder = gameFolder()
      if (folder === null) return { ok: false, reason: 'no-folder' }
      return (await job(folder)) ?? { ok: false, reason: 'bad-request' }
    })
  )
  const shown = typeof file === 'string' ? JSON.stringify(file.slice(0, 80)) : '(not a file name)'
  const copy = result.backup === undefined ? '' : `; copy ${result.backup}`
  if (result.ok) logInfo(`[spell sets] ${what} ${shown} done${copy}`)
  else logWarn(`[spell sets] ${what} ${shown} refused: ${result.reason}${copy}`)
  return result
}

function sendToGame(file: unknown, sets: unknown, expect: unknown): Promise<SpellSetWriteResult> {
  return gameWrite('send to', file, (folder) => {
    const read = readSentSets(sets)
    if (typeof file !== 'string' || typeof expect !== 'string' || read === null) return null
    return sendSpellSets({ folder, file, sets: read, expect }, writeDeps(folder))
  })
}

function restoreInGame(file: unknown, copy: unknown, expect: unknown): Promise<SpellSetWriteResult> {
  return gameWrite('restore a copy into', file, (folder) => {
    if (typeof file !== 'string' || typeof copy !== 'string' || typeof expect !== 'string') return null
    return restoreSpellSetCopy({ folder, file, copy, expect }, writeDeps(folder))
  })
}

export function registerSpellSetFilesIpc(): void {
  ipcMain.handle(IPC.spellSetFiles, (): Promise<SpellSetFiles> => spellSetFiles())
  ipcMain.handle(IPC.spellSetBackupNow, (_e, file: unknown): Promise<SpellSetBackupResult> => backUpNow(file))
  ipcMain.handle(IPC.spellSetBackups, (_e, file: unknown): Promise<SpellSetBackupList> => backupList(file))
  ipcMain.handle(IPC.spellSetBackupView, (_e, file: unknown, name: unknown): Promise<SpellSetBackupView | null> =>
    viewBackup(file, name)
  )
  ipcMain.handle(IPC.spellSetSend, (_e, file: unknown, sets: unknown, expect: unknown): Promise<SpellSetWriteResult> =>
    sendToGame(file, sets, expect)
  )
  ipcMain.handle(IPC.spellSetRestore, (_e, file: unknown, copy: unknown, expect: unknown): Promise<SpellSetWriteResult> =>
    restoreInGame(file, copy, expect)
  )
}
