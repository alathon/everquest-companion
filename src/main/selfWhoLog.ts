// selfWhoLog.ts - a character's own `/who` rows and level dings, read from its log (fork #13: the
// Spell sets tab's loadout names, shared/spellSetLoadoutClasses.ts).
//
// READ ONLY, and held open only while a read runs. The whole log is read once per character (the
// owner's is 64 MB, about 0.6 s; it runs in 4 MB chunks so no one string holds it), then only the
// bytes added since: what was found and the byte offset read to are kept per log path. A log that
// got shorter (the app's archive cut it, or the game started it over) is read again from the start.

import { open, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { loadoutMarks, type LoadoutMarks } from '../shared/spellSetLoadoutClasses'

interface Scanned {
  character: string
  /** Bytes read, up to the end of the last whole line. */
  offset: number
  marks: LoadoutMarks
}

const CHUNK = 4 * 1024 * 1024
const scanned = new Map<string, Scanned>()

/** The log file of a character in the game's Logs folder, matched case folded, or null. */
export async function characterLogPath(logsDir: string, character: string, server: string): Promise<string | null> {
  const want = `eqlog_${character}_${server}.txt`.toLowerCase()
  try {
    const hit = (await readdir(logsDir)).find((n) => n.toLowerCase() === want)
    return hit === undefined ? null : join(logsDir, hit)
  } catch {
    return null
  }
}

/** Read `[from, size)`: the marks in its whole lines and the offset after the last one. */
async function scan(path: string, character: string, from: number, size: number): Promise<{ marks: LoadoutMarks; offset: number }> {
  const handle = await open(path, 'r')
  try {
    const marks: LoadoutMarks = { rows: [], dings: [] }
    // Latin-1 is one byte a character, so string lengths are byte counts.
    let pos = from
    let offset = from
    let carry = ''
    const buf = Buffer.alloc(Math.min(CHUNK, Math.max(1, size - from)))
    while (pos < size) {
      const { bytesRead } = await handle.read(buf, 0, Math.min(buf.length, size - pos), pos)
      if (bytesRead === 0) break
      pos += bytesRead
      const text = carry + buf.toString('latin1', 0, bytesRead)
      const end = text.lastIndexOf('\n') + 1
      const found = loadoutMarks(text.slice(0, end), character)
      marks.rows.push(...found.rows)
      marks.dings.push(...found.dings)
      offset += end
      carry = text.slice(end)
    }
    return { marks, offset }
  } finally {
    await handle.close()
  }
}

const NONE: LoadoutMarks = { rows: [], dings: [] }

/** The self `/who` rows of `character` and the level dings in its log. Empty when it cannot be read. */
export async function loadoutMarksInLog(path: string, character: string): Promise<LoadoutMarks> {
  try {
    const { size } = await stat(path)
    const seen = scanned.get(path)
    const from = seen?.character === character && seen.offset <= size ? seen : null
    const fresh = await scan(path, character, from?.offset ?? 0, size)
    const before = from?.marks ?? NONE
    const next: Scanned = {
      character,
      offset: fresh.offset,
      marks: { rows: [...before.rows, ...fresh.marks.rows], dings: [...before.dings, ...fresh.marks.dings] }
    }
    scanned.set(path, next)
    return next.marks
  } catch {
    return scanned.get(path)?.marks ?? NONE
  }
}
