// shared/quests/questPlan.ts — what the plan page totals over its merged graph (the mockup's `planPage`),
// and the zone-grouped list (the travel plan) for any graph. Pure.
//
// Conflicts: a plan quest A that lowers faction F (QuestEntry.factions) against a gate on F carried by
// another plan quest B's own steps. When A's root serves B (B needs A first) the loss is to be budgeted;
// otherwise B goes first. A stated loss under 5 is called minor.

import type { QuestEntry } from '../types'
import type { QuestGraph, QuestGraphNode } from './questGraphTypes'
import { standingRank } from './questState'
import { itemSourceLine } from './questText'
import type { QuestItemIndex } from './types'

export interface QuestPlanStats {
  /** nodes neither todo nor ready */
  stepsDone: number
  stepsTotal: number
  /** summed need over the item nodes still todo */
  itemsToGet: number
  itemKinds: number
  /** nodes (gates aside) serving 2+ plan quests */
  shared: number
  /** zones of the nodes still todo or ready */
  zonesToVisit: string[]
}

export interface QuestStillToGetRow {
  key: string
  item: string
  need: number
  have: number
  zone?: string
  /** the zone, else the source line ("Dropped · a giant spider") */
  where: string
  /** plan quests it serves, in plan order */
  for: string[]
}

export interface QuestZoneGroup {
  /** undefined = "No fixed zone" (always last) */
  zone?: string
  /** nodes still todo or ready */
  open: number
  total: number
  /** node keys, leftmost column first */
  keys: string[]
}

export interface QuestConflict {
  /** the quest that lowers the faction (page) */
  a: string
  /** the quest whose gate needs it (page) */
  b: string
  faction: string
  amount?: number
  /** the highest standing B's own gates need */
  standing: string
  minor: boolean
  /** B needs A first (A's root serves B): budget the loss instead of reordering */
  bNeedsA: boolean
  text: string
}

const OPEN = new Set(['todo', 'ready'])
const isOpen = (n: QuestGraphNode): boolean => OPEN.has(n.state)

export function questPlanStats(g: QuestGraph, plan: readonly string[]): QuestPlanStats {
  const need = g.nodes.filter((n) => n.kind === 'item' && n.state === 'todo')
  const inPlan = (n: QuestGraphNode): number => n.qs.filter((q) => plan.includes(q)).length
  return {
    stepsDone: g.nodes.filter((n) => !isOpen(n)).length,
    stepsTotal: g.nodes.length,
    itemsToGet: need.reduce((s, n) => s + n.need, 0),
    itemKinds: need.length,
    shared: g.nodes.filter((n) => n.kind !== 'gate' && inPlan(n) > 1).length,
    zonesToVisit: [...new Set(g.nodes.flatMap((n) => (n.zone && isOpen(n) ? [n.zone] : [])))]
  }
}

/** The "Still to get" table: item nodes still todo, by zone (no zone last). */
export function questStillToGet(g: QuestGraph, plan: readonly string[], items: QuestItemIndex): QuestStillToGetRow[] {
  return g.nodes
    .filter((n) => n.kind === 'item' && n.state === 'todo')
    .sort((a, b) => Number(!a.zone) - Number(!b.zone) || (a.zone ?? '').localeCompare(b.zone ?? ''))
    .map((n) => ({
      key: n.key,
      item: n.item ?? '',
      need: n.need,
      have: n.have,
      zone: n.zone,
      where: n.zone ?? itemSourceLine(n, items),
      for: plan.filter((q) => n.qs.includes(q))
    }))
}

/** The travel plan: nodes under zone headers ("N to do of M"), zones in the order the graph reaches them. */
export function questZoneGroups(g: QuestGraph): QuestZoneGroup[] {
  const groups = new Map<string, QuestGraphNode[]>()
  for (const n of g.nodes) groups.set(n.zone ?? '', [...(groups.get(n.zone ?? '') ?? []), n])
  const minCol = (ns: QuestGraphNode[]): number => Math.min(...ns.map((n) => n.col))
  return [...groups.entries()]
    .sort((a, b) => Number(a[0] === '') - Number(b[0] === '') || minCol(a[1]) - minCol(b[1]))
    .map(([zone, ns]) => ({
      zone: zone || undefined,
      open: ns.filter(isOpen).length,
      total: ns.length,
      keys: [...ns].sort((a, b) => a.col - b.col).map((n) => n.key)
    }))
}

interface Hit {
  a: string
  b: string
  faction: string
  amount?: number
  standing: string
  lv: number
}

function conflictHits(g: QuestGraph, plan: readonly QuestEntry[]): Map<string, Hit> {
  const pages = plan.map((q) => q.page)
  const hits = new Map<string, Hit>()
  const gates = g.nodes.filter((n) => n.kind === 'gate' && n.faction)
  const all = plan.flatMap((q) =>
    (q.factions ?? [])
      .filter((f) => !f.up)
      .flatMap((f) =>
        gates
          .filter((n) => n.faction?.toLowerCase() === f.name.toLowerCase())
          .flatMap((n) => n.own.filter((b) => b !== q.page && pages.includes(b)).map((b) => ({ q, f, n, b })))
      )
  )
  for (const { q, f, n, b } of all) {
    const k = q.page + '|' + f.name + '|' + b
    const lv = standingRank(n.standing)
    const old = hits.get(k)
    if (!old || lv > old.lv) hits.set(k, { a: q.page, b, faction: f.name, amount: f.amount, standing: n.standing ?? '', lv })
  }
  return hits
}

/** "A lowers F (-25); B needs F Warmly: do B first." for every plan quest pair the data puts at odds. */
export function questPlanConflicts(g: QuestGraph, plan: readonly QuestEntry[]): QuestConflict[] {
  const name = (page: string): string => plan.find((q) => q.page === page)?.name ?? page
  return [...conflictHits(g, plan).values()].map((h) => {
    const root = g.byKey.get(g.questRoots[h.a] ?? '')
    const bNeedsA = !!root?.qs.includes(h.b)
    const minor = h.amount !== undefined && Math.abs(h.amount) < 5
    const advice = bNeedsA ? `${name(h.b)} needs ${name(h.a)} first, so budget the loss` : `do ${name(h.b)} first`
    const amt = h.amount !== undefined ? ` (${h.amount})` : ''
    const text = `${name(h.a)} lowers ${h.faction}${amt}; ${name(h.b)} needs ${h.faction} ${h.standing}: ${minor ? 'minor, ' : ''}${advice}.`
    return { a: h.a, b: h.b, faction: h.faction, amount: h.amount, standing: h.standing, minor, bNeedsA, text }
  })
}

export interface QuestPlanSummary {
  stats: QuestPlanStats
  stillToGet: QuestStillToGetRow[]
  zones: QuestZoneGroup[]
  conflicts: QuestConflict[]
}

/** Everything the plan page shows beside the graph, for the plan's quests in plan order. */
export function questPlanSummary(g: QuestGraph, plan: readonly QuestEntry[], items: QuestItemIndex): QuestPlanSummary {
  const pages = plan.map((q) => q.page)
  return {
    stats: questPlanStats(g, pages),
    stillToGet: questStillToGet(g, pages, items),
    zones: questZoneGroups(g),
    conflicts: questPlanConflicts(g, plan)
  }
}
