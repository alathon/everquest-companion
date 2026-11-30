// shared/levelingGuideCoin.ts — the Leveling guide's coin by the second it landed, and what an item
// sells for on loot from the player's own instant sales (moved out of levelingGuideLog.ts, which is
// at the factoring ceiling). Pure.

import type { ProgressionSnap } from './progressionTypes'
import type { LootEvent } from './types'

/** Corpse and auto-sold coin (not a merchant sale), in copper, by the second it landed. */
export function coinBySecond(snap: ProgressionSnap): Map<number, number[]> {
  const out = new Map<number, number[]>()
  const ts = snap.coinTs ?? []
  const sold = snap.coinSold ?? []
  const copper = snap.coinCopper ?? []
  for (let i = 0; i < ts.length; i++) {
    if (sold[i]) continue
    out.set(ts[i], [...(out.get(ts[i]) ?? []), copper[i] ?? 0])
  }
  return out
}

function soldBySecond(loot: readonly LootEvent[]): Map<number, LootEvent[]> {
  const out = new Map<number, LootEvent[]>()
  for (const ev of loot) if (ev.disposition === 'sold') out.set(ev.ts, [...(out.get(ev.ts) ?? []), ev])
  return out
}

const median = (xs: readonly number[]): number => [...xs].sort((a, b) => a - b)[xs.length >> 1] ?? 0

/** What an item sold for on loot (copper, one item), from an auto-sold loot and its coin in one
 *  second. Only an unambiguous second counts: one auto-sold item and one coin line. */
export function instantSales(snap: ProgressionSnap, loot: readonly LootEvent[]): Map<string, number> {
  const coins = coinBySecond(snap)
  const seen = new Map<string, number[]>()
  for (const [ts, evs] of soldBySecond(loot)) {
    const c = coins.get(ts)
    const ev = evs[0]
    if (evs.length !== 1 || c?.length !== 1 || ev === undefined) continue
    const k = ev.item.toLowerCase()
    seen.set(k, [...(seen.get(k) ?? []), (c[0] ?? 0) / (ev.count ?? 1)])
  }
  return new Map([...seen].map(([k, xs]) => [k, median(xs)]))
}
