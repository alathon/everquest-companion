// shared/quests/questZone.ts — where a graph node physically happens (pure).
//
// The step's own zone; else the NPC's main zone; else, for an item, a drop (or ground spawn) that sits in
// one zone only, or a vendor in a zone the graph already visits (or the only vendor zone).
//
// ONE NAME PER ZONE: every zone goes through the app's zone table (`zoneEntryFor`, shared/zones.ts) to
// its display name, so "Plane of Air" and "Plane of Sky", or "East Karana" and "The Eastern Plains of
// Karana", are one bubble. A step zone the table does not know gives way to the NPC's zone when that
// one resolves.

import { zoneEntryFor } from '../zones'
import type { QuestGraphNode, QuestNodeHow } from './questGraphTypes'
import type { QuestItemInfo, QuestItemSourceKind, QuestItemSourceRow, QuestNpcIndex } from './types'

export interface ZonePick {
  zone: string
  how?: QuestNodeHow
  from?: string
}

const NPC_KINDS = new Set(['hand', 'kill', 'talk', 'combine', 'other'])

/** A zone's one display name (the app's zone table), or the name as written when the table lacks it. */
export function zoneDisplay(zone: string): string
export function zoneDisplay(zone: string | undefined): string | undefined
export function zoneDisplay(zone: string | undefined): string | undefined {
  return zone === undefined ? undefined : (zoneEntryFor(zone)?.name ?? zone)
}

export function npcZone(npc: string | undefined, npcs: QuestNpcIndex): string | undefined {
  return zoneDisplay(npc ? npcs[npc]?.zones?.[0] : undefined)
}

/** A node's own zone, unified; the NPC's zone instead when the node's does not resolve and the NPC's does. */
function ownZone(n: QuestGraphNode, npcs: QuestNpcIndex): string | undefined {
  const fromNpc = NPC_KINDS.has(n.kind) ? npcZone(n.npc, npcs) : undefined
  if (!n.zone) return fromNpc
  if (zoneEntryFor(n.zone) === null && fromNpc !== undefined && zoneEntryFor(fromNpc) !== null) return fromNpc
  return zoneDisplay(n.zone)
}

function rowsOf(info: QuestItemInfo, kind: QuestItemSourceKind): QuestItemSourceRow[] {
  return info.sources.filter((s) => s.kind === kind && !s.outOfEra)
}

/** Every row of the kind is listed (the capped rows are the whole story). */
const complete = (info: QuestItemInfo, kind: QuestItemSourceKind, rows: QuestItemSourceRow[]): boolean =>
  (info.counts?.[kind] ?? rows.length) <= rows.length

function singleZone(info: QuestItemInfo, kind: QuestItemSourceKind): ZonePick | undefined {
  const rows = rowsOf(info, kind)
  const zones = new Set(rows.map((r) => zoneDisplay(r.zone)))
  const zone = zoneDisplay(rows[0]?.zone)
  if (!zone || zones.size !== 1 || !complete(info, kind, rows)) return undefined
  return { zone, how: 'Loot', from: rows[0].from }
}

function vendorZone(info: QuestItemInfo, visited: ReadonlySet<string>): ZonePick | undefined {
  const rows = rowsOf(info, 'purchased')
  const zones = [...new Set(rows.flatMap((r) => (r.zone ? [zoneDisplay(r.zone)] : [])))]
  const zone = zones.find((z) => visited.has(z)) ?? (zones.length === 1 && complete(info, 'purchased', rows) ? zones[0] : undefined)
  if (!zone) return undefined
  return { zone, how: 'Buy', from: rows.find((r) => zoneDisplay(r.zone) === zone)?.from }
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
  for (const n of nodes) n.zone = ownZone(n, npcs)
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
