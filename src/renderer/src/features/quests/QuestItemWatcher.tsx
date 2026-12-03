// quests/QuestItemWatcher.tsx — the quest item warning (plan D31, owner 2026-12-02: "some sort of loot
// warning (drops, pickup, vendor offered to buy) so the user doesn't accidently sell somethihng they
// need"; "(fro tracked quests only)"). It renders nothing. It builds the plan's graph exactly as the
// Quests tab does, reads what the plan still needs (shared/quests/questLootWarn.ts) and, for each new
// thing the log says happened to such an item, writes one line for the Event log and the Quests
// overlay's Status section (owner, 2026-12-02: "a message in the Event log"; questItemLogStore.ts) and
// fires one of three app-signal alerts through the Alerts tab's own machinery (its on/off, its banner,
// its history, and a sound only if the player turned one on: they ship silent):
//   a loot, an auto-sale on loot, a destroy   the loot module's new rows (the Sky reconcile's input,
//                                             so the held count already includes them)
//   a merchant's offer                        main's push (main/questLootWatch.ts), before any sale
//   a sale to a merchant                      the launch's sales ledger (useQuestSales.ts), already
//                                             taken off the held count by the evidence
// Only rows newer than the last look and at most two minutes old are news: a replay never warns. An
// item the plan already has enough of is no news at all: no line, no alert (questItemWarning).
//
// AppCelebrations mounts it lazily only while the plan holds a quest; with an empty plan nothing loads.

import { type JSX, useEffect, useMemo, useRef } from 'react'
import type { CharacterSnap, LootSnap } from '@shared/types'
import { questItemAlertFor, questItemLogEntry } from '@shared/quests/questItemLog'
import { freshRows, lootItemEvent, NO_MARK, questItemWarning, questPlanItemNeeds, saleItemEvent, QUEST_ITEM_LIVE_MS, type QuestItemEvent, type QuestItemNeed } from '@shared/quests/questLootWarn'
import { itemCountKey } from '../../lib/itemName'
import { useModule } from '../../lib/useModule'
import { currentDefs, fireAppSignal } from '../alerts/player'
import { resetQuestItemLogFor, writeQuestItemLine } from './questItemLogStore'
import { useQuestData } from './questData'
import { useRouteGraph } from './questGraphHooks'
import type { QuestRoute } from './questHistory'
import { useQuestTabProgress } from './questProgressSeam'
import { useQuestSales } from './useQuestSales'

const PLAN_ROUTE: QuestRoute = { kind: 'plan' }
const NO_PAGE_STATE: Readonly<Record<string, unknown>> = {}

/** The character the lines belong to (`name|server`), read when a line is written. */
let who: string | undefined
let seq = 0

function warn(ev: QuestItemEvent, needs: ReadonlyMap<string, QuestItemNeed>): void {
  const w = questItemWarning(ev, needs.get(itemCountKey(ev.item)))
  if (w === null) return
  // The Alerts tab's switch is the warning's off switch: with no enabled alert, no line either.
  const alert = questItemAlertFor(currentDefs(), w.signal)
  if (alert === null) return
  const now = Date.now()
  writeQuestItemLine(questItemLogEntry(w, alert, now, seq++), who)
  fireAppSignal(w.signal, w.text, w.captures)
}

/** Keep `who` on the log's character, and empty the list when it changes. */
function useLogCharacter(): void {
  const c = useModule<CharacterSnap>('character')?.character
  const key = c === null || c === undefined ? undefined : `${c.name}|${c.server}`
  useEffect(() => {
    who = key
    if (key !== undefined) resetQuestItemLogFor(key)
  }, [key])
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
  useLogCharacter()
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
