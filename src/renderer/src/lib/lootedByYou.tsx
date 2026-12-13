// lib/lootedByYou.tsx — WHERE YOU GOT IT: "You looted it: Karnor's Castle · Chest (6 times, last Dec 11)", for every item
// hover (owner, 2026-12-12: *"any item we loot that shows up on any screen needs to tell us where we got it"*).
//
// ONE LOOKUP, ONE LINE. The rows are the `loot` module's, which the app already keeps for this character across its
// archived logs, so nothing re-reads a log and the wiki need not know the item. `lootOf` indexes that history by item
// once per snapshot, on the first hover that asks; the words are `shared/droppedBy.ts`'s. Mount `LootedByYou` inside an
// OPEN hover, never per row. The shared item card (`KnownItemTooltip`) has it; the gear hovers, which draw their own
// cards, mount the same component.

import type { JSX } from 'react'
import { lootedPlaceText, lootedPlaces } from '@shared/droppedBy'
import { perObject } from '@shared/gapMemo'
import type { LootEvent } from '@shared/types'
import { useLootHistory } from '../features/loot/useLootHistory'
import { formatDate } from './formatDate'
import { CARD_LABEL, CARD_TEXT } from './hoverCards'
import { itemCountKey } from './itemName'

const NONE: readonly LootEvent[] = []

const byItem = perObject((history: readonly LootEvent[]): ReadonlyMap<string, LootEvent[]> => {
  const out = new Map<string, LootEvent[]>()
  for (const e of history) {
    const key = itemCountKey(e.item)
    const rows = out.get(key)
    if (rows === undefined) out.set(key, [e])
    else rows.push(e)
  }
  return out
})

/** This character's loot rows for an item, every `+N` of it, oldest first. */
export function lootOf(history: readonly LootEvent[], item: string): readonly LootEvent[] {
  return byItem(history).get(itemCountKey(item)) ?? NONE
}

const dayText = (ts: number): string => formatDate(ts, { month: 'short', day: 'numeric' })

/** How many places the line names before "and N more". */
const SHOWN = 3

/** Where this character looted the item, in words, most often first; empty when the log never shows it looted. */
export function useLootedPlaces(item: string): string[] {
  const places = lootedPlaces(lootOf(useLootHistory(), item))
  const rest = places.length - SHOWN
  return [...places.slice(0, SHOWN).map((p) => lootedPlaceText(p, dayText)), ...(rest > 0 ? [`and ${String(rest)} more`] : [])]
}

/** The line itself; nothing when you never looted the item. `fontSize` is the card's own. */
export function LootedByYou({ item, fontSize = 11 }: { item: string; fontSize?: number }): JSX.Element | null {
  const places = useLootedPlaces(item)
  if (places.length === 0) return null
  return (
    <div data-testid="looted-by-you" style={{ fontSize, lineHeight: 1.4, marginTop: 4, color: CARD_TEXT }}>
      <span style={{ color: CARD_LABEL }}>You looted it: </span>
      {places.length === 1 ? places[0] : places.map((p) => <div key={p}>{p}</div>)}
    </div>
  )
}
