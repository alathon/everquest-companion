// shared/quests/questWay.ts — where a quest step happens, as a spot a `/waypoint` can be copied to
// (owner, 2026-12-03: "i need a little map icon to click and copy the /way x,y,z for npc/turnin/steps
// etc in the overlay"). Pure.
//
// NOTHING HERE IS INVENTED. A step's spot is one the quest data already states, in this order:
//   1. step   the page's own position for that step (`QuestStep.loc`; 13 steps state one, 2026-12-03);
//   2. giver  the quest's giver, at the position the quest page states for it (`giverLoc`), the one
//             the tab's "Start here" card shows first (questPageView.ts `questStart`);
//   3. npc    the NPC (or the mob to kill) at its mob page's first spawn spot (questNpcs.json `loc`:
//             mobs.json's `loc[0]`, the spot the Zone & loot overlay copies too);
//   4. source an item's own source row (questItems.json): the mob or vendor the graph took the item
//             from, else the one source in the node's zone that states a spot (a ground spawn).
// A faction gate, a coin, a sub-quest and a step whose target states no spot get none, and the overlay
// then draws no icon. An NPC's spot is offered only in its MAIN zone (its first): a mob page listing
// several zones gives one spot list, and a spot from another zone would draw the path to nowhere.
//
// THE ORDER IS /loc's: `y` is /loc's first number (north/south), `x` its second (types.ts `QuestLoc`),
// the order features/maps/waypoint.ts writes. The overlay turns it into the line through that file.

import type { QuestEntry } from '../types'
import type { QuestGraph, QuestGraphNode } from './questGraphTypes'
import type { QuestOverlayRow } from './questOverlay'
import { questGivers } from './questPageView'
import { zoneDisplay } from './questZone'
import type { QuestDetailIndex, QuestItemIndex, QuestLoc, QuestNpcIndex } from './types'

/** Which of the four sources gave the spot (see the header). */
export type QuestWayFrom = 'step' | 'giver' | 'npc' | 'source'

/** A step's spot: whom it is at, its /loc numbers (z only when stated), and where it came from. */
export interface QuestWay {
  /** the NPC, mob or vendor the spot is at (the item for a ground spawn) */
  who: string
  /** /loc's first number (north/south) */
  y: number
  /** /loc's second number (west/east) */
  x: number
  z?: number
  from: QuestWayFrom
}

export interface QuestWayData {
  details: QuestDetailIndex
  items: QuestItemIndex
  npcs: QuestNpcIndex
  byPage: ReadonlyMap<string, QuestEntry>
}

/** Node kinds whose target is an NPC (questZone.ts's NPC kinds). */
const NPC_KINDS = new Set(['hand', 'kill', 'talk', 'combine', 'other'])

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function wayOf(who: string | undefined, loc: QuestLoc | undefined, from: QuestWayFrom): QuestWay | undefined {
  if (who === undefined || who === '' || loc === undefined || !isNum(loc.y) || !isNum(loc.x)) return undefined
  return { who, y: loc.y, x: loc.x, ...(isNum(loc.z) ? { z: loc.z } : {}), from }
}

/** The step's own stated position. */
function stepLoc(n: QuestGraphNode, d: QuestWayData): QuestLoc | undefined {
  if (n.step === undefined) return undefined
  return d.details[n.step.page]?.steps?.find((s) => s.id === n.step?.id)?.loc
}

/** The giver's stated position, when the node's NPC is the first giver of a quest the node is its own step of. */
function giverLoc(npc: string, n: QuestGraphNode, d: QuestWayData): QuestLoc | undefined {
  for (const page of n.own) {
    const loc = d.details[page]?.giverLoc
    const q = d.byPage.get(page)
    if (loc !== undefined && q !== undefined && questGivers(q)[0] === npc) return loc
  }
  return undefined
}

/** The NPC's mob-page spot, only when `zone` is unknown or is the NPC's main zone. */
function npcLoc(npc: string, zone: string | undefined, d: QuestWayData): QuestLoc | undefined {
  const info = d.npcs[npc]
  if (info?.loc === undefined) return undefined
  const main = info.zones?.[0]
  if (zone !== undefined && main !== undefined && zoneDisplay(main) !== zoneDisplay(zone)) return undefined
  return info.loc
}

/** An item node's spot: its mob or vendor, else that source's own row, else the one stated source in its zone. */
function itemWay(n: QuestGraphNode, zone: string | undefined, d: QuestWayData): QuestWay | undefined {
  const from = n.from
  if (from !== undefined) {
    const byNpc = wayOf(from, npcLoc(from, zone, d), 'npc')
    if (byNpc !== undefined) return byNpc
  }
  const rows = (n.item === undefined ? undefined : d.items[n.item])?.sources ?? []
  const stated = rows.filter((r) => r.outOfEra !== true && r.loc !== undefined && (zone === undefined || r.zone === undefined || zoneDisplay(r.zone) === zoneDisplay(zone)))
  const row = from !== undefined ? stated.find((r) => r.from === from) : stated.length === 1 ? stated[0] : undefined
  return row === undefined ? undefined : wayOf(row.from ?? n.item, row.loc, 'source')
}

/**
 * Where a graph node happens, or undefined when the data states no spot for it (see the header).
 * `zone` is the node's zone as the overlay shows it (the step's, else its NPC's main zone).
 */
export function questNodeWay(n: QuestGraphNode, d: QuestWayData, zone: string | undefined = n.zone): QuestWay | undefined {
  if (n.kind === 'gate' || n.kind === 'coin' || n.kind === 'quest') return undefined
  const own = wayOf(n.npc ?? n.from ?? n.item, stepLoc(n, d), 'step')
  if (own !== undefined) return own
  if (n.kind === 'item') return itemWay(n, zone, d)
  if (!NPC_KINDS.has(n.kind) || n.npc === undefined) return undefined
  return wayOf(n.npc, giverLoc(n.npc, n, d), 'giver') ?? wayOf(n.npc, npcLoc(n.npc, zone, d), 'npc')
}

/** The overlay rows with `way` set where the data states a spot for the row's step (the publisher's last pass). */
export function withQuestOverlayWays(rows: readonly QuestOverlayRow[], graph: QuestGraph, d: QuestWayData): QuestOverlayRow[] {
  return rows.map(({ way: _drop, ...r }) => {
    const n = graph.byKey.get(r.key)
    const way = n === undefined ? undefined : questNodeWay(n, d, r.zone)
    return way === undefined ? r : { ...r, way }
  })
}
