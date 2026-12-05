/** Read-only snapshot of the active character's saved /advl rules. */
export interface LootFilterEntry {
  itemId: number
  filterId: number
  name: string
}

export type LootFilterResult =
  | { status: 'ready'; character: string; file: string; entries: LootFilterEntry[]; skippedRows: number }
  | { status: 'unavailable'; reason: 'no-character' | 'missing' | 'unreadable' | 'invalid'; character?: string; file?: string }

export const LOOT_FILTER_MAX_BYTES = 4 * 1024 * 1024
const MAX_ROWS = 50_000
const HEADER = '#ITEM_ID^FILTER_ID^ICON_ID^ITEM_NAME'

// EQL uses a scalar action, not the live EQ bitmask: 1 Store, 2 Loot, 3 Merge, 4 Sell.
// Independent client-file tooling documents these values:
// https://github.com/terry-wilkerson/EQL-Loot-Filter-Manager/blob/59a3e906084b841a247bb8ada62b1f483579d5c3/src/types.ts#L3-L12
export const LOOT_FILTER_SELL = 4

function parseRow(line: string): LootFilterEntry | null {
  const fields = line.split('^')
  if (fields.length !== 4) return null
  const [id, filter, icon, rawName] = fields
  if (!/^\d+$/.test(id) || !/^[1-4]$/.test(filter) || !/^\d+$/.test(icon)) return null
  const itemId = Number(id)
  const name = rawName.trim()
  if (!Number.isSafeInteger(itemId) || itemId <= 0 || !Number.isSafeInteger(Number(icon))) return null
  // eslint-disable-next-line no-control-regex -- reject control characters in on-disk names
  if (!name || name.length > 512 || /[\u0000-\u001f\u007f\ufffd]/.test(name)) return null
  return { itemId, filterId: Number(filter), name }
}

/** A bad header/oversize file is unusable; unsupported rows make the result incomplete. */
export function parseLootFilters(text: string): { entries: LootFilterEntry[]; skippedRows: number } | null {
  if (text.length > LOOT_FILTER_MAX_BYTES) return null
  const lines = text.replace(/^\ufeff/, '').split(/\r?\n/)
  if (lines[0].trim() !== HEADER || lines.length > MAX_ROWS + 2) return null
  const entries = new Map<number, LootFilterEntry>()
  let skippedRows = 0
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue
    const entry = parseRow(line)
    if (!entry) {
      skippedRows++
      continue
    }
    const prior = entries.get(entry.itemId)
    if (prior && (prior.filterId !== entry.filterId || prior.name !== entry.name)) {
      skippedRows++
      if (prior.filterId === LOOT_FILTER_SELL) continue
    }
    entries.set(entry.itemId, entry)
  }
  return { entries: [...entries.values()], skippedRows }
}
