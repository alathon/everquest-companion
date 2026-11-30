// spellSetBackups.ts - THE APP'S OWN COPIES OF A CHARACTER FILE, KEPT FOR ITS SPELL SETS (fork #13).
//
// "often I save over important spell sets by accident" (fork #13). The app keeps dated copies of a
// character file (`<Character>_<server>_LO<n>.ini`) in its OWN folder, `<userData>/spell-set-backups/`,
// never in the game folder: the game folder is only read for this.
//
//   * The WHOLE file, byte for byte (not only `[SpellLoadouts]`), so a later write-back (P2) can
//     restore it or take any section from it; the change test looks at the sets alone.
//   * Names are the macro editor's (shared/macros/backups.ts), in the app's folder instead:
//       <file>.companion-original-<YYYY-MM-DD>.bak         the first copy ever made: kept forever
//       <file>.companion-last-<YYYY-MM-DD_HHMMSS>.bak      later copies: the newest KEPT are kept
//   * A copy is made only when the file's sets differ from the newest copy's (or forced, for a
//     write-back's "back up before write").
//
// Pure: names, text and sets in, plans out. The disk half is src/main/spellSetBackups.ts.
// Tests: tests/spellSetBackups.test.mts.

import { type BackupKind, backupsOf, lastCopyName, originalCopyName, parseBackupName } from './macros/backups'
import { pickCharacterFiles } from './macros/socials'
import { parseSpellSets, type SavedSpellSet } from './spellSetsFile'

/** The folder under userData the copies live in. */
export const SPELL_SET_BACKUP_DIR = 'spell-set-backups'
/** Dated copies kept per character file, beside the first copy (which is never removed). */
export const SPELL_SET_BACKUPS_KEPT = 20

/** One copy as a list shows it. */
export interface SpellSetBackup {
  name: string
  /** `original` is the first copy ever made of this file; `last` a later dated one. */
  kind: BackupKind
  /** `YYYY-MM-DD`, local time. */
  date: string
  /** `HH:MM:SS` for a later copy, null for the first one (its name carries the day only). */
  time: string | null
}

/** A copy with what its bytes hold: the set count, or null when it could not be read. */
export interface SpellSetBackupEntry extends SpellSetBackup {
  setCount: number | null
  bytes: number | null
}

/** The reply for one character file's copies, newest first. */
export interface SpellSetBackupList {
  entries: SpellSetBackupEntry[]
  /** How many dated copies are kept beside the first one. */
  kept: number
}

/** What one backup request did. */
export type SpellSetBackupResult =
  | { done: 'made'; name: string; kind: BackupKind; removed: string[] }
  /** The newest copy holds the same sets: nothing written. */
  | { done: 'unchanged'; newest: string }
  /** The file holds no sets: nothing to keep. */
  | { done: 'no-sets' }
  /** A copy with this second's name exists already: nothing written. */
  | { done: 'too-soon'; newest: string }
  | { done: 'failed'; reason: 'bad-request' | 'no-folder' | 'unreadable' | 'write-failed' | 'read-back-failed' }

/** One copy's sets, named, for the pane to draw like the game file's. */
export interface SpellSetBackupView {
  name: string
  sets: SavedSpellSet[]
  names: Record<string, string>
  namesAvailable: boolean
}

/**
 * A character file name main may act on: one plain name (no folder part), of the game's
 * `<Character>_<server>_LO<n>.ini` form. It came from the renderer, so it is checked.
 */
export function isCharacterFileName(file: unknown): file is string {
  return typeof file === 'string' && file.length <= 200 && !/[\\/:]/.test(file) && pickCharacterFiles([file]).length === 1
}

/** True when `name` is one of the app's copies of `file` (case folded, as Windows names are). */
export function isBackupOf(file: string, name: string): boolean {
  if (/[\\/:]/.test(name)) return false
  const parsed = parseBackupName(name)
  return parsed !== null && parsed.file.toLowerCase() === file.toLowerCase()
}

/** A file's copies among a folder's names, newest first; the first copy last. */
export function backupsNewestFirst(file: string, names: readonly string[]): SpellSetBackup[] {
  const { originals, lasts } = backupsOf(file, names)
  const out: SpellSetBackup[] = []
  for (const name of [...lasts].reverse().concat(originals.slice(0, 1))) {
    const parsed = parseBackupName(name)
    if (parsed !== null) out.push({ name, kind: parsed.kind, date: parsed.date, time: parsed.time })
  }
  return out
}

/** The copy a change is measured against: the newest dated one, else the first. Null when none. */
export function newestBackup(file: string, names: readonly string[]): string | null {
  return backupsNewestFirst(file, names).at(0)?.name ?? null
}

/** The sets as one comparable string: names and gems in file order (slot numbers left out). */
export function setsKey(sets: readonly SavedSpellSet[]): string {
  return JSON.stringify(sets.map((s) => [s.name, s.gems]))
}

/** True when the file's sets differ from the copy's. No copy (null) is a change. */
export function setsChanged(currentIni: string, previousIni: string | null): boolean {
  if (previousIni === null) return true
  return setsKey(parseSpellSets(currentIni)) !== setsKey(parseSpellSets(previousIni))
}

export interface SpellSetBackupPlan {
  /** The copy to make now. */
  create: string
  kind: BackupKind
  /** Older dated copies to remove once the new one is written and read back. Never the first copy. */
  removeAfter: string[]
}

/**
 * The copy to make now. No first copy yet: the first copy (kept forever). Otherwise a dated copy,
 * and the oldest dated ones past `kept` go after a good write. Null when this second's name is
 * taken already (two backups in one second: the one on disk stands).
 */
export function planSpellSetBackup(
  file: string,
  names: readonly string[],
  now: Date,
  kept = SPELL_SET_BACKUPS_KEPT
): SpellSetBackupPlan | null {
  const { originals, lasts } = backupsOf(file, names)
  if (originals.length === 0) {
    const create = originalCopyName(file, now)
    return { create, kind: 'original', removeAfter: [] }
  }
  const create = lastCopyName(file, now)
  if (lasts.some((n) => n.toLowerCase() === create.toLowerCase())) return null
  const over = lasts.length + 1 - Math.max(1, kept)
  return { create, kind: 'last', removeAfter: over > 0 ? lasts.slice(0, over) : [] }
}

/** How a copy's sets differ from the file's sets now, by set name (case folded). */
export interface SetsDiff {
  /** Sets in both whose spells or gem order differ: the "saved over" case. */
  changed: string[]
  /** Sets the copy holds and the file no longer does. */
  onlyInCopy: string[]
  /** Sets the file holds that the copy does not. */
  onlyNow: string[]
}

export function diffSets(now: readonly SavedSpellSet[], copy: readonly SavedSpellSet[]): SetsDiff {
  const fold = (s: SavedSpellSet): string => s.name.toLowerCase()
  const nowBy = new Map(now.map((s) => [fold(s), s]))
  const copyBy = new Map(copy.map((s) => [fold(s), s]))
  const changed: string[] = []
  const onlyInCopy: string[] = []
  for (const s of copy) {
    const there = nowBy.get(fold(s))
    if (there === undefined) onlyInCopy.push(s.name)
    else if (JSON.stringify(there.gems) !== JSON.stringify(s.gems)) changed.push(s.name)
  }
  const onlyNow = now.filter((s) => !copyBy.has(fold(s))).map((s) => s.name)
  return { changed, onlyInCopy, onlyNow }
}

/** A copy's date as a list shows it: `2026-11-30 14:30:15`, or the day and "first copy". */
export function backupLabel(b: Pick<SpellSetBackup, 'kind' | 'date' | 'time'>): string {
  return b.kind === 'original' ? `${b.date} (first copy, always kept)` : `${b.date} ${b.time ?? ''}`.trim()
}

/** A copy's file name as its list label; a name that is not one of the app's copies as it is. */
export function copyNameLabel(name: string): string {
  const parsed = parseBackupName(name)
  return parsed === null ? name : backupLabel(parsed)
}
