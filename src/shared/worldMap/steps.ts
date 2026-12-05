// shared/worldMap/steps.ts — the plan's open steps as the World map sees them (plan 2026-12-03-quest-map.md,
// D4). Pure. READY IS THE REAL READY: the open steps and their lacks come from questReady.ts over the
// plan's graph (held items, standings, ticks, spawns) and Ready is `questStepReady` over them, the quest
// overlay's own test, so the map never disagrees with it.
//
// What the route needs on top: which open steps a step waits on (`blockers`: its unfinished kids that
// are themselves open steps, so doing them clears the lack) and whether it has a lack nothing on the
// route can clear (`hard`: a known standing not met, a kid that is no open step). An unknown (coin, no
// faction dump) never blocks, as Ready reads it.

import type { QuestGraph, QuestGraphNode, QuestNodeKind } from '../quests/questGraphTypes'
import { questKidLack, questOpenSteps, questStepReady } from '../quests/questReady'
import { npcZone } from '../quests/questZone'
import type { QuestNpcIndex } from '../quests/types'
import { zoneEntryFromCatalog, zoneShortName } from '../zones'
import type { RouteStep } from './route'

/** What a step asks, in the World map filter's words: a hand-in, a kill, an item to get (loot or buy), a
 *  talk, a combine; a sub-quest or a plain instruction is other. */
export type WorldStepKind = 'hand' | 'kill' | 'item' | 'talk' | 'combine' | 'other'

const STEP_KIND: Readonly<Partial<Record<QuestNodeKind, WorldStepKind>>> = { hand: 'hand', kill: 'kill', item: 'item', talk: 'talk', combine: 'combine' }

export interface WorldStep extends RouteStep {
  verb: string
  kind: WorldStepKind
  /** the zone as the quest data names it; absent when it names none */
  zoneName?: string
  /** quest pages it serves */
  quests: string[]
  ready: boolean
  /** "Tiny Gem 0 / 1", "Deepwater Knights Warmly (you: Kindly)" */
  lacks: string[]
  npc?: string
}

/** A zone name as a map stem: the zone table, else the mob catalog's spelling; null when neither knows it. */
export function worldZoneStem(name: string | undefined): string | null {
  if (name === undefined || name === '') return null
  return zoneShortName(name) ?? zoneEntryFromCatalog(name)?.short ?? null
}

const NO_STEPS = new Set(['gate', 'coin'])

function waits(n: QuestGraphNode, g: QuestGraph, open: ReadonlySet<string>, standings: Readonly<Record<string, string>>): { blockers: string[]; hard: boolean } {
  const blockers: string[] = []
  let hard = false
  for (const k of n.kids) {
    const kid = g.byKey.get(k)
    if (kid === undefined) continue
    const lack = questKidLack(kid, standings)
    if (lack === null || lack.unknown === true) continue
    if (open.has(k)) blockers.push(k)
    else hard = true
  }
  return { blockers, hard }
}

/** The plan's open steps (not faction gates, not coin: neither is a place) with what the route needs. */
export function worldSteps(g: QuestGraph, standings: Readonly<Record<string, string>>, npcs: QuestNpcIndex, ignored?: ReadonlySet<string>): WorldStep[] {
  const open = questOpenSteps(g, standings, ignored).filter((s) => !NO_STEPS.has(g.byKey.get(s.key)?.kind ?? 'gate'))
  const keys = new Set(open.map((s) => s.key))
  return open.flatMap((s) => {
    const n = g.byKey.get(s.key)
    if (n === undefined) return []
    const zoneName = n.zone ?? npcZone(n.npc, npcs)
    const ready = questStepReady(s.lacks)
    const { blockers, hard } = ready ? { blockers: [], hard: false } : waits(n, g, keys, standings)
    return [
      {
        key: s.key,
        verb: s.verb,
        kind: STEP_KIND[n.kind] ?? 'other',
        zone: worldZoneStem(zoneName),
        ...(zoneName === undefined ? {} : { zoneName }),
        quests: s.qs,
        ready,
        blockers,
        hard,
        lacks: s.lacks.map((l) => (l.unknown === true ? `? ${l.label}` : l.label)),
        ...(n.npc === undefined ? {} : { npc: n.npc })
      }
    ]
  })
}

/** Open steps and ready steps per zone stem (a bubble's size and its green ring). */
export function worldStepCounts(steps: readonly WorldStep[]): Map<string, { n: number; ready: number }> {
  const out = new Map<string, { n: number; ready: number }>()
  for (const s of steps) {
    if (s.zone === null) continue
    const c = out.get(s.zone) ?? { n: 0, ready: 0 }
    c.n++
    if (s.ready) c.ready++
    out.set(s.zone, c)
  }
  return out
}

/** A zone's steps, ready first, then by the plan's quest order, then by verb. */
export function worldZoneSteps(steps: readonly WorldStep[], zone: string, plan: readonly string[]): WorldStep[] {
  const rank = (s: WorldStep): number => Math.min(...s.quests.map((q) => plan.indexOf(q)).filter((i) => i >= 0), 99)
  return steps.filter((s) => s.zone === zone).sort((a, b) => Number(b.ready) - Number(a.ready) || rank(a) - rank(b) || a.verb.localeCompare(b.verb))
}

/** Steps the route leaves: waiting (a zone the route never makes doable), in closed zones, with no zone. */
export function worldLeftovers(steps: readonly WorldStep[], routed: ReadonlySet<string>, open: (zone: string) => boolean): { waiting: WorldStep[]; closed: WorldStep[]; noZone: WorldStep[] } {
  const rest = steps.filter((s) => !routed.has(s.key))
  return {
    waiting: rest.filter((s) => s.zone !== null && open(s.zone)),
    closed: rest.filter((s) => s.zone !== null && !open(s.zone)),
    noZone: rest.filter((s) => s.zone === null)
  }
}
