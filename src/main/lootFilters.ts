import { open, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { LOOT_FILTER_MAX_BYTES, parseLootFilters, type LootFilterResult } from '../shared/lootFilters'
import type { CharacterRef } from '../shared/types'

function reasonFor(error: unknown): 'missing' | 'unreadable' {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT' ? 'missing' : 'unreadable'
}

async function matchingName(dir: string, wanted: string): Promise<string> {
  const matches = (await readdir(dir)).filter((name) => name.toLowerCase() === wanted.toLowerCase())
  // Refuse ambiguous case variants rather than reading a different character's rules.
  if (matches.length > 1) throw new Error('Ambiguous filename')
  return matches[0] ?? wanted
}

async function readBounded(path: string): Promise<string | null> {
  const handle = await open(path, 'r')
  try {
    const stat = await handle.stat()
    if (!stat.isFile() || stat.size > LOOT_FILTER_MAX_BYTES) return null
    const bytes = Buffer.alloc(LOOT_FILTER_MAX_BYTES + 1)
    let used = 0
    while (used < bytes.length) {
      const { bytesRead } = await handle.read(bytes, used, bytes.length - used, null)
      if (bytesRead === 0) break
      used += bytesRead
    }
    if (used > LOOT_FILTER_MAX_BYTES) return null
    // Game text files use Latin-1 (as the saved spell-set reader does); honor a UTF-8 BOM.
    const encoding = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 'utf8' : 'latin1'
    return bytes.subarray(0, used).toString(encoding)
  } finally {
    await handle.close()
  }
}

/** Paths come only from the host's install and active session, never from renderer input. */
export async function readLootFilters(root: string, active: CharacterRef | null): Promise<LootFilterResult> {
  if (!active) return { status: 'unavailable', reason: 'no-character' }
  const character = `${active.name}@${active.server}`
  if (![active.name, active.server].every((part) => /^[a-z0-9][a-z0-9_-]{0,63}$/i.test(part))) {
    return { status: 'unavailable', reason: 'invalid', character }
  }
  let file = `LF_${active.name}_${active.server}.ini`
  try {
    const dir = join(root, await matchingName(root, 'userdata'))
    file = await matchingName(dir, file)
    const text = await readBounded(join(dir, file))
    const parsed = text === null ? null : parseLootFilters(text)
    return parsed === null
      ? { status: 'unavailable', reason: 'invalid', character, file }
      : { status: 'ready', character, file, ...parsed }
  } catch (error) {
    return { status: 'unavailable', reason: reasonFor(error), character, file }
  }
}

/** Discard an in-flight reply if a different session now owns the app. */
export async function readActiveLootFilters(root: string, getActive: () => CharacterRef | null): Promise<LootFilterResult> {
  const active = getActive()
  const result = await readLootFilters(root, active)
  return getActive() === active ? result : { status: 'unavailable', reason: 'no-character' }
}
