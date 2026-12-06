// shared/logArchive/mergeNpcTalk.ts — the `npcTalk` module across an archive and the live log.
//
// One row per NPC, say and reply, oldest first, capped at NPC_TALK_CAP, as the fold (`npc_talk.rs`) keeps
// it: the same exchange again moves its row to the end with the newer time, so an exchange on both sides
// takes the newer side's row. Rows only the older side has keep their place before the newer side's:
// every one of them is older. The cap then drops the oldest. So a talk heard in a log archived before
// the quest went on still ticks its step after a restart.

import { NPC_TALK_CAP, type NpcTalkRow, type NpcTalkSnap } from '../npcTalk'

function isRow(x: unknown): x is NpcTalkRow {
  if (x === null || typeof x !== 'object') return false
  const r = x as { key?: unknown; npc?: unknown; said?: unknown; text?: unknown; ts?: unknown }
  return typeof r.key === 'string' && typeof r.npc === 'string' && typeof r.said === 'string' && typeof r.text === 'string' && typeof r.ts === 'number'
}

function isTalkSnap(x: unknown): x is NpcTalkSnap {
  return Array.isArray(x) && x.every(isRow)
}

const exchange = (r: NpcTalkRow): string => `${r.key}\u0000${r.said}\u0000${r.text}`

/** `older` then `newer`, or null when either is not a talk list. */
export function mergeNpcTalk(older: unknown, newer: unknown): NpcTalkSnap | null {
  if (!isTalkSnap(older) || !isTalkSnap(newer)) return null
  const newerKeys = new Set(newer.map(exchange))
  const rows = [...older.filter((r) => !newerKeys.has(exchange(r))), ...newer]
  return rows.slice(Math.max(0, rows.length - NPC_TALK_CAP)).map((r) => ({ ...r }))
}
