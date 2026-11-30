// IPC: the game's saved spell sets (fork #13, P0, READ ONLY;
// docs/community/plans/2026-11-29-spell-sets.md).
//
// Lists the character files in the game folder (the macro editor's own picker, so the two tabs see
// the same files), reads each one's `[SpellLoadouts]` section and names the spell ids from the
// player's spells_us.txt. Nothing is written, moved or held open: one read per file, per call.
// The parsing lives in src/shared/spellSetsFile.ts.

import { ipcMain } from 'electron'
import { readFile, readdir, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { IPC } from '../../shared/ipc'
import { pickCharacterFiles } from '../../shared/macros/socials'
import type { CharacterFile } from '../../shared/macros/types'
import { parseSpellSets, type SpellSetFile, type SpellSetFiles } from '../../shared/spellSetsFile'
import { resolveActiveCharacter } from '../log/config'
import { spellIdLookup } from '../spellIds'

/** The game folder, found the way the macro IPC finds it: two up from the character's log. */
function gameFolder(): string | null {
  const character = resolveActiveCharacter()
  return character === null ? null : dirname(dirname(character.logPath))
}

/** One file's sets, or null when it could not be read or holds none. */
async function readSets(folder: string, file: CharacterFile): Promise<SpellSetFile | null> {
  const path = join(folder, file.file)
  try {
    const [bytes, info] = await Promise.all([readFile(path), stat(path)])
    const sets = parseSpellSets(bytes.toString('latin1'))
    return sets.length === 0 ? null : { ...file, mtimeMs: info.mtimeMs, sets }
  } catch {
    return null
  }
}

/** Names for every id seen, asked in the lookup's own batch size. Never rejects. */
async function namesFor(files: readonly SpellSetFile[]): Promise<{ names: Record<string, string>; available: boolean }> {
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
  const files = read.filter((f): f is SpellSetFile => f !== null)
  const { names, available } = await namesFor(files)
  return { files, names, namesAvailable: available }
}

export function registerSpellSetFilesIpc(): void {
  ipcMain.handle(IPC.spellSetFiles, (): Promise<SpellSetFiles> => spellSetFiles())
}
