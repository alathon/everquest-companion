// shared/quests/questZone.ts — where a graph node physically happens (pure).
//
// The step's own zone; else the NPC's main zone; else, for an item, a drop (or ground spawn) that sits in
// one zone only, or a vendor in a zone the graph already visits (or the only vendor zone).

import type { QuestGraphNode, QuestNodeHow } from './questGraphTypes'
import type { QuestItemInfo, QuestItemSourceKind, QuestItemSourceRow, QuestNpcIndex } from './types'

export interface ZonePick {
  zone: string
  how?: QuestNodeHow
  from?: string
}

const NPC_KINDS = new Set(['hand', 'kill', 'talk', 'combine', 'other'])

export function npcZone(npc: string | undefined, npcs: QuestNpcIndex): string | undefined {
  return npc ? npcs[npc]?.zones?.[0] : undefined
}

function rowsOf(info: QuestItemInfo, kind: QuestItemSourceKind): QuestItemSourceRow[] {
  return info.sources.filter((s) => s.kind === kind && !s.outOfEra)
}

/** Every row of the kind is listed (the capped rows are the whole story). */
const complete = (info: QuestItemInfo, kind: QuestItemSourceKind, rows: QuestItemSourceRow[]): boolean =>
  (info.counts?.[kind] ?? rows.length) <= rows.length

function singleZone(info: QuestItemInfo, kind: QuestItemSourceKind): ZonePick | undefined {
  const rows = rowsOf(info, kind)
  const zones = new Set(rows.map((r) => r.zone))
  const zone = rows[0]?.zone
  if (!zone || zones.size !== 1 || !complete(info, kind, rows)) return undefined
  return { zone, how: 'Loot', from: rows[0].from }
}

function vendorZone(info: QuestItemInfo, visited: ReadonlySet<string>): ZonePick | undefined {
  const rows = rowsOf(info, 'purchased')
  const zones = [...new Set(rows.flatMap((r) => (r.zone ? [r.zone] : [])))]
  const zone = zones.find((z) => visited.has(z)) ?? (zones.length === 1 && complete(info, 'purchased', rows) ? zones[0] : undefined)
  if (!zone) return undefined
  return { zone, how: 'Buy', from: rows.find((r) => r.zone === zone)?.from }
}

/** An item's zone by its sources (the mockup's rule). */
export function itemZone(info: QuestItemInfo | undefined, visited: ReadonlySet<string>): ZonePick | undefined {
  if (!info) return undefined
  return singleZone(info, 'dropped') ?? singleZone(info, 'groundSpawn') ?? vendorZone(info, visited)
}

/** Fills `zone` / `how` / `from` on every node that has none from its step. */
export function assignZones(
  nodes: readonly QuestGraphNode[],
  items: Record<string, QuestItemInfo>,
  npcs: QuestNpcIndex
): void {
  for (const n of nodes) {
    if (!n.zone && NPC_KINDS.has(n.kind)) n.zone = npcZone(n.npc, npcs)
  }
  const visited = new Set(nodes.flatMap((n) => (NPC_KINDS.has(n.kind) && n.zone ? [n.zone] : [])))
  for (const n of nodes) {
    if (n.zone || n.kind !== 'item' || !n.item) continue
    const pick = itemZone(items[n.item], visited)
    if (!pick) continue
    n.zone = pick.zone
    n.how ??= pick.how
    n.from ??= pick.from
  }
}
