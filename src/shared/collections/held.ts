// shared/collections/held.ts — WHERE THE CHARACTER IN PLAY HOLDS EACH COLLECTION ITEM, from the
// ownership index of their newest `/outputfile inventory` dump (shared/planner/ownership.ts).
//
// JOINED BY THE GAME'S ITEM ID, not by name: the dump's ID column and `CollectionItems.txt` carry
// the same id, and a `+N` item keeps its base id (measured 2026-12-02: Apothic Robe +1 is 1240 in
// both). A row with no id (0) falls back to the name key.
//
// ONE CHARACTER, ON PURPOSE (owner, 2026-12-02): one character per server and no item moves between
// servers, so another character's copies can never go into this character's collection.
//
// A SOCKETED ROW IS NOT A HELD COPY: an exaltation in an item is the socket's content, so
// `containment: 'socket'` rows are skipped. A bag's contents (`bag`) count.

import type { OwnershipRow } from '../planner/ownership'
import { ownershipKey } from '../planner/ownership'
import type { CollectionCatalogue } from './catalogue'

export type HeldPlace = 'worn' | 'bag' | 'bank' | 'sharedBank' | 'depot' | 'hoard' | 'other'

/** The order a held item is named by: what you wear first, the farthest storage last. */
export const HELD_ORDER: readonly HeldPlace[] = ['worn', 'bag', 'bank', 'sharedBank', 'depot', 'hoard', 'other']

export const HELD_LABELS: Readonly<Record<HeldPlace, string>> = {
  worn: 'Wearing',
  bag: 'In bag',
  bank: 'In bank',
  sharedBank: 'In shared bank',
  depot: 'In depot',
  hoard: "In Dragon's Hoard",
  other: 'Held'
}

export interface HeldCopy {
  place: HeldPlace
  /** the ` +N` the dump stated; absent when none */
  tier?: number
  count: number
}

export function heldPlaceOf(row: OwnershipRow): HeldPlace {
  switch (row.place) {
    case 'equipped':
      return 'worn'
    case 'inventory':
      return 'bag'
    case 'bank':
      return 'bank'
    case 'sharedBank':
      return 'sharedBank'
    case 'personalDepot':
      return 'depot'
    default:
      return /^Hoard\b/i.test(row.basePlace?.raw ?? row.location) ? 'hoard' : 'other'
  }
}

/** itemId -> every copy the dump names, for the catalogue's items only. */
export function heldByItem(catalogue: CollectionCatalogue, rows: Iterable<OwnershipRow>): Map<number, HeldCopy[]> {
  const ids = new Set(catalogue.items.map((i) => i.itemId))
  const byName = new Map(catalogue.items.map((i) => [ownershipKey(i.name), i.itemId]))
  const out = new Map<number, HeldCopy[]>()
  for (const row of rows) {
    if (row.containment === 'socket') continue
    const id = row.itemId > 0 && ids.has(row.itemId) ? row.itemId : row.itemId > 0 ? undefined : byName.get(row.key)
    if (id === undefined) continue
    const copy: HeldCopy = { place: heldPlaceOf(row), count: row.count }
    if (row.tier !== undefined) copy.tier = row.tier
    const list = out.get(id)
    if (list) list.push(copy)
    else out.set(id, [copy])
  }
  for (const list of out.values()) list.sort((a, b) => HELD_ORDER.indexOf(a.place) - HELD_ORDER.indexOf(b.place))
  return out
}

/** `heldByItem` over the ownership payload's `[key, rows]` entries. */
export function heldByItemFromEntries(catalogue: CollectionCatalogue, entries: readonly (readonly [string, readonly OwnershipRow[]])[]): Map<number, HeldCopy[]> {
  return heldByItem(catalogue, entries.flatMap(([, rows]) => rows))
}

/** Where an item counts as held: its first copy in `HELD_ORDER`, or null when none. */
export function heldPlace(copies: readonly HeldCopy[] | undefined): HeldPlace | null {
  return copies && copies.length > 0 ? copies[0].place : null
}

/** "Wearing +10, In bank +4" */
export function heldLine(copies: readonly HeldCopy[] | undefined): string {
  if (!copies || copies.length === 0) return 'Missing'
  return copies.map((c) => HELD_LABELS[c.place] + (c.tier ? ` +${c.tier}` : '')).join(', ')
}

/** Two or more copies: one can go into the collection while the other stays where it is. */
export function hasSpare(copies: readonly HeldCopy[] | undefined): boolean {
  return (copies?.reduce((n, c) => n + Math.max(1, c.count), 0) ?? 0) > 1
}
