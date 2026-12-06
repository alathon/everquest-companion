// main/rareSpawnCons.ts — every character's "rare creature" cons, for the Zone & loot overlay
// (shared/zoneLootRare.ts). A rare spawn is a fact of the world, not of one character: any
// character's marked con counts. Read from the Gaps snapshots main already saves for each character
// (gapsCharacters.ts, every ten minutes and on a switch), so the engine is not asked for its 2 MB
// Gaps state on every zone line. Each is read again, through its journal (gapsSavedFile.ts), only
// when the file's or the journal's size or time stamp moves. The live cons since the last save come
// from the overlay's own consider list.
//
// No electron import: the folder is handed in (a test drives it).

import { readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { parseSavedGaps } from '../shared/gapsAllCharacters'
import type { ConRow } from '../shared/planner/namedVerdict'
import { readSavedGapsFile, savedGapsMark } from './gapsSavedFile'

const memo = new Map<string, { mark: string; rows: ConRow[] }>()

/** The marked rows of a saved character's Gaps snapshot; [] for anything else. */
export function rareConsOfSaved(raw: unknown): ConRow[] {
  const state: unknown = parseSavedGaps(raw)?.modules.gaps.state
  if (state === null || typeof state !== 'object') return []
  const cons = (state as { mobCons?: unknown }).mobCons
  if (!Array.isArray(cons)) return []
  return cons.filter(isRareRow).map((c) => ({ mob: c.mob, zone: c.zone, n: c.n, rare: true }))
}

function isRareRow(c: unknown): c is { mob: string; zone: string; n: number; rare: true } {
  if (c === null || typeof c !== 'object') return false
  const r = c as Record<string, unknown>
  return r.rare === true && typeof r.mob === 'string' && typeof r.zone === 'string' && typeof r.n === 'number'
}

/** Every saved character's marked cons in `dir`; a missing folder or an unreadable file gives none. */
export async function savedRareCons(dir: string): Promise<ConRow[]> {
  let names: string[]
  try {
    names = (await readdir(dir)).filter((n) => n.endsWith('.json'))
  } catch {
    return []
  }
  const out: ConRow[] = []
  for (const name of names) {
    const path = join(dir, name)
    try {
      const mark = await savedGapsMark(path)
      if (mark === null) continue
      let hit = memo.get(path)
      if (hit?.mark !== mark) {
        hit = { mark, rows: rareConsOfSaved(await readSavedGapsFile(path)) }
        memo.set(path, hit)
      }
      out.push(...hit.rows)
    } catch {
      // Mid-write or not JSON: the next zone line reads it again.
    }
  }
  return out
}
