// quests/QuestItemWatcher.tsx — the quest item warning (plan D31, owner 2026-12-02: "some sort of loot
// warning (drops, pickup, vendor offered to buy) so the user doesn't accidently sell somethihng they
// need"; "(fro tracked quests only)"). It renders nothing. It builds the plan's graph exactly as the
// Quests tab does, reads what the plan still needs (shared/quests/questLootWarn.ts) and, for each new
// thing the log says happened to such an item, fires one of three app-signal alerts through the
// Alerts tab's own machinery (its sound, banner, history and on/off):
//   a loot, an auto-sale on loot, a destroy   the loot module's new rows (the Sky reconcile's input,
//                                             so the held count already includes them)
//   a merchant's offer                        main's push (main/questLootWatch.ts), before any sale
//   a sale to a merchant                      the launch's sales ledger (useQuestSales.ts), already
//                                             taken off the held count by the evidence
// Only rows newer than the last look and at most two minutes old are news: a replay never warns.
//
// AppCelebrations mounts it lazily only while the plan holds a quest; with an empty plan nothing loads.

import { type JSX, useEffect, useMemo, useRef } from 'react'
import type { LootSnap } from '@shared/types'
import { freshRows, lootItemEvent, NO_MARK, questItemWarning, questPlanItemNeeds, saleItemEvent, QUEST_ITEM_LIVE_MS, type QuestItemEvent, type QuestItemNeed } from '@shared/quests/questLootWarn'
import { itemCountKey } from '../../lib/itemName'
import { useModule } from '../../lib/useModule'
import { fireAppSignal } from '../alerts/player'
import { useQuestData } from './questData'
import { useRouteGraph } from './questGraphHooks'
import type { QuestRoute } from './questHistory'
import { useQuestTabProgress } from './questProgressSeam'
import { useQuestSales } from './useQuestSales'

const PLAN_ROUTE: QuestRoute = { kind: 'plan' }
const NO_PAGE_STATE: Readonly<Record<string, unknown>> = {}

function warn(ev: QuestItemEvent, needs: ReadonlyMap<string, QuestItemNeed>): void {
  const w = questItemWarning(ev, needs.get(itemCountKey(ev.item)))
  if (w !== null) fireAppSignal(w.signal, w.text, w.captures)
}

/** What the plan still needs, once the data and the progress are in; null until then. */
function usePlanNeeds(): ReadonlyMap<string, QuestItemNeed> | null {
  const data = useQuestData()
  const prog = useQuestTabProgress(data)
  const rg = useRouteGraph(PLAN_ROUTE, data, prog, NO_PAGE_STATE)
  return useMemo(() => (rg === null || prog.loading ? null : questPlanItemNeeds(rg.graph, rg.plan ?? [], data.items, itemCountKey)), [rg, prog.loading, data.items])
}

/** New rows of a list, each warned once, against the needs of the same render. */
function useFreshRows<T extends { ts: number }>(rows: readonly T[] | null, needs: ReadonlyMap<string, QuestItemNeed> | null, toEvent: (r: T) => QuestItemEvent | null): void {
  const mark = useRef(NO_MARK)
  useEffect(() => {
    if (rows === null || needs === null) return
    const next = freshRows(rows, mark.current, Date.now())
    mark.current = next.mark
    for (const r of next.fresh) {
      const ev = toEvent(r)
      if (ev !== null) warn(ev, needs)
    }
  }, [rows, needs, toEvent])
}

function QuestItemWatcher(): null {
  const needs = usePlanNeeds()
  const loot = useModule<LootSnap>('loot')
  const sales = useQuestSales()
  useFreshRows(loot, needs, lootItemEvent)
  useFreshRows(sales, needs, saleItemEvent)
  const latest = useRef(needs)
  useEffect(() => {
    latest.current = needs
  }, [needs])
  useEffect(
    () =>
      window.eq.onQuestOffer((o) => {
        const now = latest.current
        if (now === null || Date.now() - o.ts > QUEST_ITEM_LIVE_MS) return
        warn({ kind: 'offered', item: o.item, merchant: o.merchant }, now)
      }),
    []
  )
  return null
}

export default function QuestItemWatcherRoot(): JSX.Element {
  return <QuestItemWatcher />
}
