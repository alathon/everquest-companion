// quests/questGraphHooks.ts — the graph for the page on screen (one quest, or the plan's quests merged),
// built once in QuestsView so the page and the node panel read the same nodes; and the width watcher
// the section lays the graph out to.

import { type RefObject, useLayoutEffect, useMemo, useState } from 'react'
import type { QuestEntry } from '@shared/types'
import { buildQuestGraph } from '@shared/quests/questGraph'
import type { QuestGraph } from '@shared/quests/questGraphTypes'
import { questPlanEntries, readQuestGraphState } from '@shared/quests/questGraphView'
import type { QuestEvidence, QuestProgressState } from '@shared/quests/types'
import { itemCountKey } from '../../lib/itemName'
import type { QuestTabData } from './questData'
import type { QuestRoute } from './questHistory'

export interface RouteGraph {
  graph: QuestGraph
  /** the quests drawn, in order (the plan's order on the plan page) */
  quests: QuestEntry[]
  /** plan pages on the plan page (the dots and colours); undefined on a quest page */
  plan?: string[]
}

const NO_PLAN: ReadonlySet<string> = new Set()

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
  return useMemo(() => {
    if (!isPlan && page === null) return null
    const one = page === null ? undefined : data.byPage.get(page)
    const quests = isPlan ? questPlanEntries(progress.plan, data.byPage) : one === undefined ? [] : [one]
    if (quests.length === 0) return null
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
      options: { countKey: itemCountKey }
    })
    return { graph, quests, ...(plan === undefined ? {} : { plan }) }
  }, [isPlan, page, data, progress, evidence, rawOpen])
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
