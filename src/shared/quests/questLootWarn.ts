// shared/quests/questLootWarn.ts — a warning before an item the plan still needs is lost (plan D31:
// "some sort of loot warning (drops, pickup, vendor offered to buy) so the user doesn't accidently
// sell somethihng they need"; "(fro tracked quests only)"). Tracked means in the Quests tab's plan.
// Pure: what the plan still needs, which moment fires, and the words.
//
//   keep   an item was looted (the loot module's new row): "Keep: Bat Wing, 2 of 4 for X"
//   offer  a merchant named a price for it (the offer line, before the sale): marked red
//   lost   it was sold, sold on loot, or destroyed: "You sold a Bat Wing you need for X (now 1 of 4)"
//
// Each moment is a line in the Event log and the Quests overlay's Status section (owner, 2026-12-02:
// "a message in the Event log"; shared/quests/questItemLog.ts) and its alert, silent unless the player
// turns a sound on. "Don't warn on every loot": a loot the plan already had enough of raises nothing.
//
// THE PLAN'S SUMMED NEED AGAINST WHAT IS HELD (plan D25's counts): the need is every open step's
// count of the item across the plan (`questItemsNeeded`, steps already done left out); the held count
// is the evidence's (the Sky reconcile less hand-ins and, now, sales). A fifth when four are needed is
// not flagged on loot; selling one of five when four are needed is not flagged either.

import type { LootEvent } from '../types'
import type { ItemKey } from './questEvidence'
import type { QuestGraph } from './questGraphTypes'
import { questItemsNeeded } from './questPlan'
import type { QuestSale } from './questLootLines'
import type { QuestItemIndex } from './types'

export interface QuestItemNeed {
  item: string
  /** summed over the plan's open steps */
  need: number
  have: number
  /** plan quests it serves, in plan order */
  quests: string[]
}

/** Every item the plan's open steps still take, by counting key. */
export function questPlanItemNeeds(g: QuestGraph, plan: readonly string[], items: QuestItemIndex, itemKey: ItemKey): Map<string, QuestItemNeed> {
  const out = new Map<string, QuestItemNeed>()
  for (const r of questItemsNeeded(g, plan, items)) {
    const node = g.byKey.get(r.key.split('#')[0] ?? r.key)
    if (node === undefined || node.state === 'done' || r.item === '') continue
    const k = itemKey(r.item)
    const prev = out.get(k)
    if (prev === undefined) out.set(k, { item: r.item, need: r.need, have: r.have, quests: [...r.for] })
    else out.set(k, { ...prev, need: prev.need + r.need, have: Math.max(prev.have, r.have), quests: [...new Set([...prev.quests, ...r.for])] })
  }
  return out
}

export type QuestItemSignal = 'questItemKeep' | 'questItemOffer' | 'questItemLost'

/** What happened to the item, as the log said it. */
export type QuestItemEvent =
  | { kind: 'looted'; item: string; count: number }
  | { kind: 'offered'; item: string; merchant: string }
  | { kind: 'sold' | 'autosold' | 'destroyed'; item: string; count: number }

export interface QuestItemWarning {
  signal: QuestItemSignal
  /** the full line for the alert's history */
  text: string
  /** the short line for the Event log and the overlay's Status section ("Keep: Bat Wing, 2 of 4") */
  short: string
  /** the plan quests it serves, said once ("Zimel's Blades (SoulFire) and 1 more") */
  quest: string
  /** the banner's and the voice's `{captures}` */
  captures: Record<string, string>
}

/** "Zimel's Blades (SoulFire)", or "X and 2 more". */
export function questNames(quests: readonly string[]): string {
  const [first] = quests
  if (first === undefined) return 'your plan'
  return quests.length === 1 ? first : `${first} and ${String(quests.length - 1)} more`
}

const LOST_VERB: Record<'sold' | 'autosold' | 'destroyed', string> = { sold: 'sold', autosold: 'sold on loot', destroyed: 'destroyed' }
const LOST_WORD: Record<'sold' | 'autosold' | 'destroyed', string> = { sold: 'Sold', autosold: 'Sold on loot', destroyed: 'Destroyed' }

/**
 * The warning an event raises, or null. `need` is the plan's need for the item with `have` read
 * AFTER the event (a loot is counted, a sale or a destroy taken off); an offer changes nothing yet.
 */
export function questItemWarning(ev: QuestItemEvent, need: QuestItemNeed | undefined): QuestItemWarning | null {
  if (need === undefined || need.need <= 0) return null
  const quest = questNames(need.quests)
  const base = { item: need.item, quest, have: String(need.have), need: String(need.need) }
  if (ev.kind === 'looted') {
    // the loot was needed only when the count before it was short
    if (need.have - ev.count >= need.need) return null
    const short = `Keep: ${need.item}, ${String(need.have)} of ${String(need.need)}`
    return { signal: 'questItemKeep', text: `${short} for ${quest}`, short, quest, captures: base }
  }
  if (ev.kind === 'offered') {
    // selling one would leave the plan short
    if (need.have > need.need) return null
    return { signal: 'questItemOffer', text: `${need.item} is needed for ${quest} (you have ${String(need.have)} of ${String(need.need)})`, short: `Needed: ${need.item} offered to a merchant`, quest, captures: { ...base, merchant: ev.merchant } }
  }
  if (need.have >= need.need) return null
  const verb = LOST_VERB[ev.kind]
  const short = `${LOST_WORD[ev.kind]}: ${need.item}, now ${String(need.have)} of ${String(need.need)}`
  return { signal: 'questItemLost', text: `You ${verb} ${ev.count > 1 ? String(ev.count) : 'a'} ${need.item} you need for ${quest} (now ${String(need.have)} of ${String(need.need)})`, short, quest, captures: { ...base, verb, count: String(ev.count) } }
}

// ---- new rows since the last look -------------------------------------------------------------

/** How old a row may be and still be news: a replayed or re-read log never warns. */
export const QUEST_ITEM_LIVE_MS = 2 * 60_000

/** Where the last look got to: the newest time seen and how many rows carried it. */
export interface SeenMark {
  ts: number
  atTs: number
}

export const NO_MARK: SeenMark = { ts: Number.NEGATIVE_INFINITY, atTs: 0 }

/** The rows newer than the mark that are still live, and the new mark. Rows need not arrive sorted. */
export function freshRows<T extends { ts: number }>(rows: readonly T[], mark: SeenMark, now: number): { fresh: T[]; mark: SeenMark } {
  const sorted = [...rows].sort((a, b) => a.ts - b.ts)
  let skip = mark.atTs
  const fresh: T[] = []
  for (const r of sorted) {
    if (r.ts < mark.ts) continue
    if (r.ts === mark.ts && skip > 0) {
      skip--
      continue
    }
    if (now - r.ts <= QUEST_ITEM_LIVE_MS) fresh.push(r)
  }
  const top = sorted.at(-1)?.ts
  if (top === undefined || top < mark.ts) return { fresh, mark }
  return { fresh, mark: { ts: top, atTs: sorted.filter((r) => r.ts === top).length } }
}

/** A loot module row as the warning reads it: kept (looted), sold on loot, destroyed, or none. */
export function lootItemEvent(e: Pick<LootEvent, 'item' | 'disposition' | 'count'>): QuestItemEvent | null {
  const count = e.count ?? 1
  if (e.disposition === undefined) return { kind: 'looted', item: e.item, count }
  if (e.disposition === 'sold') return { kind: 'autosold', item: e.item, count }
  if (e.disposition === 'destroyed') return { kind: 'destroyed', item: e.item, count }
  return null
}

/** A booked sale as the warning reads it. */
export const saleItemEvent = (s: QuestSale): QuestItemEvent => ({ kind: 'sold', item: s.item, count: s.count })

// ---- the alerts' words -----------------------------------------------------------------------

export const QUEST_ITEM_KEEP_BANNER = 'Keep: {item}, {have} of {need} for {quest}'
export const QUEST_ITEM_OFFER_BANNER = '{item} is needed for {quest} (you have {have} of {need})'
export const QUEST_ITEM_LOST_BANNER = 'You {verb} {item} you need for {quest} (now {have} of {need})'
