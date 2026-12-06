// quests/questGraphHooks.ts — the graph for the page on screen (one quest, or the plan's quests merged),
// built once in QuestsView so the page and the node panel read the same nodes; and the width watcher
// the section lays the graph out to.

import { type RefObject, useLayoutEffect, useMemo, useState } from 'react'
import type { QuestEntry } from '@shared/types'
import { buildQuestGraph } from '@shared/quests/questGraph'
import type { QuestGraph } from '@shared/quests/questGraphTypes'
import { graphEvidenceRead, sameGraphEvidence, type GraphEvidenceRead } from '@shared/quests/questGraphReuse'
import { questPlanEntries, readQuestGraphState } from '@shared/quests/questGraphView'
import type { QuestEvidence, QuestProgressState } from '@shared/quests/types'
import { questPlanItemKeys } from '@shared/quests/questLootWarn'
import { questCountKey } from '@shared/quests/questEvidence'
import { kept, type Kept } from '../../lib/kept'
import type { QuestTabData } from './questData'
import type { QuestRoute } from './questHistory'
import { questViewPrefsNow, useQuestViewPrefs } from './questViewPrefs'

export interface RouteGraph {
  graph: QuestGraph
  /** the quests drawn, in order (the plan's order on the plan page) */
  quests: QuestEntry[]
  /** plan pages on the plan page (the dots and colours); undefined on a quest page */
  plan?: string[]
}

const NO_PLAN: ReadonlySet<string> = new Set()

/** One built graph and what it was built from; `read` is what it took of the evidence. */
interface GraphSlot {
  last: {
    data: GraphData
    progress: QuestProgressState
    isPlan: boolean
    pages: string
    open: unknown
    combine: boolean
    read: GraphEvidenceRead
    value: RouteGraph
  } | null
}

/**
 * THE PLAN'S GRAPH, ONE PER WINDOW (efficiency review 2026-12-03, #5). The Quests tab's plan page,
 * the quest overlay's feed and the quest item warning each built the same plan graph on every loot
 * push. They share this slot now (the tab only while no node is opened by hand, which changes the
 * walk), and the slot keeps its graph while the new evidence agrees with what the graph read of the
 * old (shared/quests/questGraphReuse.ts): a loot of an item the plan does not take rebuilds nothing.
 */
const PLAN_GRAPH: GraphSlot = { last: null }

type GraphData = Pick<QuestTabData, 'byPage' | 'details' | 'items' | 'npcs'>

/** The same session load: every reader holds its own state object, around the same four indexes. */
const sameData = (a: GraphData, b: GraphData): boolean => a.byPage === b.byPage && a.details === b.details && a.items === b.items && a.npcs === b.npcs

interface GraphAsk {
  isPlan: boolean
  page: string | null
  data: QuestTabData
  progress: QuestProgressState
  evidence: QuestEvidence
  rawOpen: unknown
  /** "One step per source" (questViewPrefs.ts): a step's several items as one node */
  combine: boolean
}

/** The quests the ask draws: the plan's, in plan order, or the one quest page's. */
function questsOf(x: GraphAsk): QuestEntry[] {
  if (x.isPlan) return questPlanEntries(x.progress.plan, x.data.byPage)
  const one = x.page === null ? undefined : x.data.byPage.get(x.page)
  return one === undefined ? [] : [one]
}

/** The slot's graph still answers the ask: the same data, progress, quests and open nodes, and
 *  evidence that agrees with what it read. */
function fits(last: NonNullable<GraphSlot['last']>, x: GraphAsk, pages: string): boolean {
  return sameData(last.data, x.data) && last.progress === x.progress && last.isPlan === x.isPlan && last.pages === pages && Object.is(last.open, x.rawOpen) && last.combine === x.combine && sameGraphEvidence(last.read, x.evidence)
}

/** The graph for the ask: the slot's own when nothing it read has moved, else a fresh build. */
function routeGraphIn(slot: GraphSlot, x: GraphAsk): RouteGraph | null {
  const { isPlan, page, data, progress, evidence, rawOpen, combine } = x
  if (!isPlan && page === null) return null
  const quests = questsOf(x)
  if (quests.length === 0) return null
  // (a wiki title never holds a `|`)
  const pages = quests.map((q) => q.page).join('|')
  const last = slot.last
  if (last !== null && fits(last, x, pages)) return last.value
  const plan = isPlan ? quests.map((q) => q.page) : undefined
  const graph = buildQuestGraph({
    quests,
    catalog: (p) => data.byPage.get(p),
    details: data.details,
    items: data.items,
    npcs: data.npcs,
    open: readQuestGraphState({ open: rawOpen }).open,
    inPlan: plan === undefined ? NO_PLAN : new Set(plan),
    progress,
    evidence,
    options: { countKey: questCountKey, combineYields: combine }
  })
  const value = { graph, quests, ...(plan === undefined ? {} : { plan }) }
  const { byPage, details, items, npcs } = data
  slot.last = { data: { byPage, details, items, npcs }, progress, isPlan, pages, open: rawOpen, combine, read: graphEvidenceRead(graph, evidence, questCountKey), value }
  return value
}

const PLAN_KEYS: Kept<ReadonlySet<string>> = { last: null }
const NO_KEYS: ReadonlySet<string> = new Set()

/**
 * Every item the plan's steps could need, whatever their state (shared/quests/questLootWarn.ts
 * `questPlanItemKeys`): read off a graph built without evidence, since the node set never reads it.
 * One answer per plan and data load, so the item warning can tell at a glance that a loot cannot
 * concern the plan, and build nothing.
 */
export function planItemKeys(data: QuestTabData, progress: QuestProgressState): ReadonlySet<string> {
  const quests = questPlanEntries(progress.plan, data.byPage)
  const pages = quests.map((q) => q.page)
  const combine = questViewPrefsNow().combineYields
  return kept(PLAN_KEYS, [data.byPage, data.details, data.items, data.npcs, pages.join('|'), combine], () => {
    if (quests.length === 0) return NO_KEYS
    const graph = buildQuestGraph({
      quests,
      catalog: (p) => data.byPage.get(p),
      details: data.details,
      items: data.items,
      npcs: data.npcs,
      open: readQuestGraphState({}).open,
      inPlan: new Set(pages),
      options: { countKey: questCountKey, combineYields: combine }
    })
    return questPlanItemKeys(graph, pages, data.items, questCountKey)
  })
}

/** The plan's graph from outside a render (the item warning), through the window's one plan slot. */
export function planRouteGraph(data: QuestTabData, progress: QuestProgressState, evidence: QuestEvidence): RouteGraph | null {
  return routeGraphIn(PLAN_GRAPH, { isPlan: true, page: null, data, progress, evidence, rawOpen: undefined, combine: questViewPrefsNow().combineYields })
}

/** The graph for a quest page or the plan; null on the list, an unknown quest or an empty plan. */
export function useRouteGraph(
  route: QuestRoute,
  data: QuestTabData,
  prog: { progress: QuestProgressState; evidence: QuestEvidence },
  pageState: Readonly<Record<string, unknown>>
): RouteGraph | null {
  const page = route.kind === 'quest' ? route.page : null
  const isPlan = route.kind === 'plan'
  const rawOpen = pageState.open
  const { progress, evidence } = prog
  const combine = useQuestViewPrefs().combineYields
  // a quest page, or a plan with nodes opened by hand, keeps its own slot
  const [own] = useState<GraphSlot>(() => ({ last: null }))
  const slot = isPlan && rawOpen === undefined ? PLAN_GRAPH : own
  return useMemo(() => routeGraphIn(slot, { isPlan, page, data, progress, evidence, rawOpen, combine }), [slot, isPlan, page, data, progress, evidence, rawOpen, combine])
}

/** An element's inner width, kept current as the window or the drawer changes it (0 until measured). */
export function useElementWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    if (el === null) return
    setWidth(el.clientWidth)
    if (typeof ResizeObserver === 'undefined') return
    let frame = 0
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => setWidth(el.clientWidth))
    })
    ro.observe(el)
    return () => {
      ro.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [ref])
  return width
}
