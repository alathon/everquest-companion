// lootFilters.ts - the game's saved /advl loot filters, `<EQ folder>/userdata/LF_<Character>_<server>.ini`
// (PR #21; the Quests Plan warns when an item it still needs is set to Sell). Read only: the app
// never writes this file. Pure; main/lootFilters.ts finds and reads the file.
//
// THE FORMAT, as the owner's own file holds it (LF_Drywrought_oggok.ini, 2026-12-04): despite the
// .ini name, no sections. A header line `#ITEM_ID^FILTER_ID^ICON_ID^ITEM_NAME`, then one row per
// item, `^`-separated, CRLF.

export interface LootFilterEntry {
  itemId: number
  filterId: number
  name: string
}

export type LootFilterUnavailable = 'no-character' | 'missing' | 'unreadable' | 'invalid'

/**
 * What main sends the Plan page: only the names set to Sell (the page needs nothing else), the
 * rows it could not read, and the file's stamp, so a reply for an unchanged file changes nothing.
 */
export type LootFilterResult =
  | { status: 'ready'; character: string; file: string; stamp: string; sell: string[]; skippedRows: number }
  | { status: 'unavailable'; reason: LootFilterUnavailable; character?: string; file?: string }

/**
 * The FILTER_ID that means Sell. INFERRED, not yet confirmed in game: in the owner's file the 123
 * rows at 4 are all vendor trash (Froglok Meat, Fine Steel Morning Star +4, Basilisk Tongue). The
 * other values seen there (1, on 140 rows such as the Motes of Potential; 2, on 9 gems such as
 * Jade and Flawless Aquamarine; 3, on one row) are not interpreted: nothing here reads them.
 */
export const LOOT_FILTER_SELL = 4

/** FILTER_ID values seen in the owner's file. Any other makes the row unread (and the check incomplete). */
const KNOWN_FILTER = /^[1-4]$/
const MAX_ROWS = 50_000
const MAX_NAME = 512
const HEADER = '#ITEM_ID^FILTER_ID^ICON_ID^ITEM_NAME'

function parseRow(line: string): LootFilterEntry | null {
  const fields = line.split('^')
  if (fields.length !== 4) return null
  const [id, filter, icon, rawName] = fields
  if (!/^\d+$/.test(id) || !KNOWN_FILTER.test(filter) || !/^\d+$/.test(icon)) return null
  const itemId = Number(id)
  const name = rawName.trim()
  if (!Number.isSafeInteger(itemId) || itemId <= 0 || !Number.isSafeInteger(Number(icon))) return null
  // eslint-disable-next-line no-control-regex -- reject control characters in on-disk names
  if (!name || name.length > MAX_NAME || /[\u0000-\u001f\u007f\ufffd]/.test(name)) return null
  return { itemId, filterId: Number(filter), name }
}

/**
 * The file's rows by item, or null when the header is not the one above or the file is past the
 * row cap. A row that cannot be read counts in `skippedRows`; of two rows for one item that
 * disagree, a Sell is kept (never hide a Sell behind a later row), and the pair counts as skipped.
 */
export function parseLootFilters(text: string): { entries: LootFilterEntry[]; skippedRows: number } | null {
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

/** The item names set to Sell. */
export function sellNames(entries: readonly LootFilterEntry[]): string[] {
  return entries.filter((e) => e.filterId === LOOT_FILTER_SELL).map((e) => e.name)
}

/** Equal keys mean the same answer: the renderer keeps what it has and draws nothing new. */
export function lootFilterResultKey(r: LootFilterResult): string {
  return r.status === 'ready' ? `ready|${r.character}|${r.file}|${r.stamp}` : `unavailable|${r.reason}|${r.character ?? ''}`
}
