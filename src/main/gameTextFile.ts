// gameTextFile.ts - find and read one of the game's own text files (its .ini and .txt), the one
// way. Every new reader of a game file goes through here rather than its own open/read loop.
//
// - FIND: the exact path first (Windows folds case, so this is the only call there); only when that
//   is missing is each folder listed for a case-folded match (a case-sensitive disk). Two spellings
//   of one name are refused, never guessed between (shared/characterFileName.ts matchFileName).
// - STAMP: mtime and size, from the one stat the find makes, so a caller can keep its last parse
//   and skip the read while the stamp holds (main/lootFilters.ts).
// - READ: bounded (a file over the cap is refused before a byte is read, and a file that grows
//   past it mid-read is refused too), Latin-1 as the game writes it (the macro and spell set
//   readers read the same way), UTF-8 only when the file starts with a UTF-8 BOM.
//
// No Electron import: the tests drive it on a temp folder.

import { open, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { matchFileName } from '../shared/characterFileName'

/** The read cap for a game text file. The largest the app reads this way is far below it. */
export const GAME_TEXT_MAX_BYTES = 4 * 1024 * 1024

/** What a file looked like at one stat: enough to tell that it changed since. */
export interface GameFileStamp {
  mtimeMs: number
  size: number
}

export function sameStamp(a: GameFileStamp, b: GameFileStamp): boolean {
  return a.mtimeMs === b.mtimeMs && a.size === b.size
}

export type GameFileProblem = 'missing' | 'unreadable' | 'ambiguous' | 'too-large'

export type GameFileFound = { ok: true; path: string; name: string; stamp: GameFileStamp } | { ok: false; problem: GameFileProblem }

function isMissing(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code
  return code === 'ENOENT' || code === 'ENOTDIR'
}

/** Each segment matched case folded in its folder's listing. Throws what readdir throws. */
async function walkFolded(root: string, segments: readonly string[]): Promise<{ path: string; name: string } | null | 'ambiguous'> {
  let path = root
  let name = ''
  for (const segment of segments) {
    const hit = matchFileName(await readdir(path), segment)
    if (hit === null || hit === 'ambiguous') return hit
    path = join(path, hit.name)
    name = hit.name
  }
  return { path, name }
}

/** The found file with its stamp, or 'unreadable' when the path is a folder. Throws what stat throws. */
async function asFile(path: string, name: string): Promise<GameFileFound> {
  const info = await stat(path)
  if (!info.isFile()) return { ok: false, problem: 'unreadable' }
  return { ok: true, path, name, stamp: { mtimeMs: info.mtimeMs, size: info.size } }
}

/** `root/segments...` as a file, with its stamp. Never throws. */
export async function findGameFile(root: string, ...segments: string[]): Promise<GameFileFound> {
  try {
    try {
      return await asFile(join(root, ...segments), segments[segments.length - 1] ?? '')
    } catch (err) {
      if (!isMissing(err)) return { ok: false, problem: 'unreadable' }
    }
    const folded = await walkFolded(root, segments)
    if (folded === null) return { ok: false, problem: 'missing' }
    if (folded === 'ambiguous') return { ok: false, problem: 'ambiguous' }
    return await asFile(folded.path, folded.name)
  } catch (err) {
    return { ok: false, problem: isMissing(err) ? 'missing' : 'unreadable' }
  }
}

export type GameTextRead = { ok: true; text: string; stamp: GameFileStamp } | { ok: false; problem: GameFileProblem }

/** Up to `max` bytes; null when the file holds more. */
async function readCapped(path: string, max: number): Promise<{ bytes: Buffer; stamp: GameFileStamp } | null> {
  const handle = await open(path, 'r')
  try {
    const info = await handle.stat()
    if (info.size > max) return null
    const bytes = Buffer.alloc(max + 1)
    let used = 0
    while (used < bytes.length) {
      const { bytesRead } = await handle.read(bytes, used, bytes.length - used, null)
      if (bytesRead === 0) break
      used += bytesRead
    }
    if (used > max) return null
    return { bytes: bytes.subarray(0, used), stamp: { mtimeMs: info.mtimeMs, size: info.size } }
  } finally {
    await handle.close()
  }
}

/** Latin-1, or UTF-8 when the bytes start with its BOM (the BOM dropped). */
export function decodeGameText(bytes: Buffer): string {
  const bom = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf
  return bom ? bytes.subarray(3).toString('utf8') : bytes.toString('latin1')
}

/** One game text file, bounded. Never throws. */
export async function readGameText(path: string, max = GAME_TEXT_MAX_BYTES): Promise<GameTextRead> {
  try {
    const read = await readCapped(path, max)
    if (read === null) return { ok: false, problem: 'too-large' }
    return { ok: true, text: decodeGameText(read.bytes), stamp: read.stamp }
  } catch (err) {
    return { ok: false, problem: isMissing(err) ? 'missing' : 'unreadable' }
  }
}
