// shared/logArchive/mergeQuestReads.ts — the `questReads` module across an archive and the live log.
//
// One row per read, oldest first, as loot and turn-in rows join: the older side's rows, then the
// newer side's, capped at QUEST_READS_CAP as the fold (`quest_reads.rs`) keeps it (the oldest fall off).
// So a read in a log archived before the item was handed in still ticks its step after a restart.

import { QUEST_READS_CAP, type QuestReadRow, type QuestReadsSnap } from '../questReads'

function isRow(x: unknown): x is QuestReadRow {
  if (x === null || typeof x !== 'object') return false
  const r = x as { ts?: unknown; item?: unknown }
  return typeof r.ts === 'number' && typeof r.item === 'string'
}

function isReadsSnap(x: unknown): x is QuestReadsSnap {
  return Array.isArray(x) && x.every(isRow)
}

/** `older` then `newer`, or null when either is not a reads list. */
export function mergeQuestReads(older: unknown, newer: unknown): QuestReadsSnap | null {
  if (!isReadsSnap(older) || !isReadsSnap(newer)) return null
  const rows = [...older, ...newer]
  return rows.slice(Math.max(0, rows.length - QUEST_READS_CAP)).map((r) => ({ ...r }))
}
