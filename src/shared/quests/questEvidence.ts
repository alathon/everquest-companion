// shared/quests/questEvidence.ts — the log's and the dumps' evidence for the Quests tab, folded into
// `QuestEvidence` (types.ts). Pure: the renderer hook (features/quests/useQuestEvidence.ts) feeds it
// what the app already folds and the graph logic reads the result.
//
// Nothing here decides a count. Held numbers arrive from the Sky tab's own reconcile
// (features/inventory/reconcile.ts rows), so the two tabs cannot disagree about what you hold.

import type { LootEvent, TurnInEvent } from '../types'
import type { ConsiderFaction } from '../considerFaction'
import { factionNameKey } from '../outputs/factions'
import type { QuestEvidence, QuestHandInEvidence, QuestLootEvidence } from './types'

interface Counted {
  item: string
  count: number
}

/** The repo's counting key (renderer/lib/itemName.ts `itemCountKey`), passed in: shared cannot import the renderer. */
export type ItemKey = (name: string) => string

/** `given` minus `back`, per item key; falls back to `items` (one each) on a row folded before `given` existed. */
function netGiven(t: TurnInEvent, itemCountKey: ItemKey): Map<string, { item: string; count: number }> {
  const out = new Map<string, Counted>()
  const add = (item: string, count: number): void => {
    const k = itemCountKey(item)
    const prev = out.get(k)
    out.set(k, { item: prev?.item ?? item, count: (prev?.count ?? 0) + count })
  }
  if (t.given) {
    for (const g of t.given) add(g.item, g.count)
    for (const b of t.back ?? []) add(b.item, -b.count)
  } else {
    for (const i of t.items) add(i, 1)
  }
  return out
}

/** One entry per item really handed over in each trade (items the NPC handed back are netted out). */
export function handInsFrom(turnIns: readonly TurnInEvent[], itemCountKey: ItemKey): QuestHandInEvidence[] {
  const out: QuestHandInEvidence[] = []
  for (const t of turnIns) {
    const npc = t.npc.trim().toLowerCase()
    for (const { item, count } of netGiven(t, itemCountKey).values()) {
      if (count > 0) out.push({ ts: t.ts, npc, item, count })
    }
  }
  return out
}

/** The newest loot of each item, by counting key. Sold and destroyed lines still prove it was looted. */
export function lootedFrom(loot: readonly LootEvent[], itemCountKey: ItemKey): Record<string, QuestLootEvidence> {
  const out: Record<string, QuestLootEvidence> = {}
  for (const e of loot) {
    const k = itemCountKey(e.item)
    const prev = out[k]
    if (prev !== undefined && prev.ts >= e.ts) continue
    out[k] = { ts: e.ts, ...(e.source ? { source: e.source } : {}), ...(e.zone ? { zone: e.zone } : {}) }
  }
  return out
}

/** The reconcile row fields this module reads (a structural slice of `InventoryRow`). */
export interface HeldRow {
  key: string
  log: number
  inv: number
  net: number
}

/**
 * Held counts from the Sky tab's reconcile rows: `net` is exactly the number the Sky tab counts.
 * `from` says which witness stands behind it: the inventory dump when the count source reads the
 * dump and the dump holds at least what the log does, otherwise the loot history.
 */
export function heldFromRows(
  rows: readonly HeldRow[],
  readsDump: boolean
): { held: Record<string, number>; heldFrom: Record<string, 'loot' | 'inventory'> } {
  const held: Record<string, number> = {}
  const heldFrom: Record<string, 'loot' | 'inventory'> = {}
  for (const r of rows) {
    if (r.net <= 0) continue
    held[r.key] = r.net
    heldFrom[r.key] = readsDump && r.inv > 0 && r.inv >= r.log ? 'inventory' : 'loot'
  }
  return { held, heldFrom }
}

const STANDING_WORD: Record<ConsiderFaction, string> = {
  ally: 'Ally',
  warmly: 'Warmly',
  kindly: 'Kindly',
  amiably: 'Amiable',
  indifferent: 'Indifferent',
  apprehensive: 'Apprehensive',
  dubious: 'Dubious',
  threatening: 'Threatening',
  scowls: 'Scowls'
}

/** The gate word for a /con rung, the words `QuestFactionGate.standing` uses. */
export function standingWord(tier: ConsiderFaction): string {
  return STANDING_WORD[tier]
}

/** Faction rows (name + the rung the Factions tab resolved) to `QuestEvidence.standings`, keyed by `factionNameKey`. */
export function standingsFrom(rows: readonly { name: string; tier: ConsiderFaction }[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const r of rows) out[factionNameKey(r.name)] = standingWord(r.tier)
  return out
}

export interface QuestEvidenceInput {
  held: Record<string, number>
  heldFrom?: Record<string, 'loot' | 'inventory'>
  turnIns: readonly TurnInEvent[]
  loot: readonly LootEvent[]
  standings: Record<string, string>
  itemKey: ItemKey
}

export function buildQuestEvidence(x: QuestEvidenceInput): QuestEvidence {
  return {
    held: x.held,
    ...(x.heldFrom ? { heldFrom: x.heldFrom } : {}),
    handIns: handInsFrom(x.turnIns, x.itemKey),
    looted: lootedFrom(x.loot, x.itemKey),
    standings: x.standings
  }
}
