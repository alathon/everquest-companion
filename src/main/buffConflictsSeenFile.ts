// buffConflictsSeenFile.ts - `<userData>/buff-conflicts-seen.json` on disk (fork #13): the local
// conflict map's file half, with no Electron in it so a node test can drive it
// (tests/buffConflictsSeen.test.mts). The rules of the map are shared/buffConflictsSeen.ts; the
// paths, the timer and the channel are main/ipc/buffConflictsSeen.ts.
//
// A missing file is an empty map. A file that does not parse is moved aside (`.corrupt.json`, the
// first free slot) and never saved over: it holds pairs from logs since archived that no re-read
// can bring back. One of another version or shape reads as empty, and the next write replaces it.
// Writes are the resist ledger's writer (temp + fsync + rename, coalesced on identical bytes, a
// backoff after a failure): `resist/ledgerFile.ts createLedgerWriter`.

import { existsSync, readFileSync, renameSync } from 'node:fs'
import { emptySeenBlocks, readSeenBlocks, type SeenBlocksFile } from '../shared/buffConflictsSeen'
import { quarantineSlots } from './tornJson'

export const SEEN_BLOCKS_FILE = 'buff-conflicts-seen.json'

export interface SeenBlocksLoad {
  file: SeenBlocksFile
  /** One sentence for the log when the read was anything other than ordinary. */
  notice?: string
}

const errText = (err: unknown): string => (err instanceof Error ? err.message : String(err))

/** Read the map. Never throws. */
export function loadSeenBlocksFile(path: string): SeenBlocksLoad {
  let raw: string
  try {
    raw = readFileSync(path, 'utf8')
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return { file: emptySeenBlocks() }
    return { file: emptySeenBlocks(), notice: `${SEEN_BLOCKS_FILE} could not be read (${errText(err)}); starting empty` }
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    const slots = quarantineSlots(path)
    const to = slots.find((slot) => !existsSync(slot)) ?? slots[slots.length - 1]
    try {
      renameSync(path, to)
      return { file: emptySeenBlocks(), notice: `${SEEN_BLOCKS_FILE} is not valid JSON; kept as ${to}, starting empty` }
    } catch (err) {
      return { file: emptySeenBlocks(), notice: `${SEEN_BLOCKS_FILE} is not valid JSON and could not be moved aside (${errText(err)})` }
    }
  }
  return { file: readSeenBlocks(parsed) ?? emptySeenBlocks() }
}

/** The file's bytes. */
export function seenBlocksJson(file: SeenBlocksFile): string {
  return JSON.stringify(file)
}
