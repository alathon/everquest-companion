// shared/currencyLedger.ts — THE CURRENCY LEDGER: what the log saw come in, less what it saw go, for the
// items no `/outputfile inventory` export ever holds. Pure (tests/currencyLedger.test.mts).
//
// Owner, 2026-12-06: "currency items that don't show up need to be LEDGER counted (INCOMING vs OUTGOING)".
// The currency window's items (Wind Runes, Motes of Potential, Fragments of Potential) are never in the
// export (MEASURED.md "What /outputfile inventory holds"), so under the export-only count source they are
// counted here, and the Plane of Sky tab, the Quests tab and the Loot ledger read this one fold through the
// reconcile (features/inventory/reconcile.ts).
//
// THE LINE KINDS, measured on the owner's and Malkil's logs and archives (BRANCH_NOTES "Currency ledger"):
//   in   `You looted a Mote of Major Potential from a gnoll's corpse and stored it in your currency` (and
//        from a Reward Chest, `N` for a stack), and the older `--You have looted a Wind Rune Kala from ...--`:
//        the engine's loot rows.
//   out  `You offered 2 Wind Rune Ozah to Holwin.` then `You complete the trade with Holwin.`: the engine's
//        `turnins` rows (`given`, refusals settled). A destroy (`You successfully destroyed N X.`), none
//        seen for a currency item yet, is a loot row with `disposition: 'destroyed'`.
//   in   (silent) the mote condenser: Constructed Potential says "Give two motes, be ... Given one. Can
//        condense up to Grand ... Potential into Ascendant Potential", and its return prints no line. A
//        completed trade to it of N of one tier adds floor(N/2) of the next (`condensedInto`); the players'
//        own offer sequences (30 Infinitesimal, then 14 Minor, 6 Lesser, 2 Potential) follow that rule.
// Not seen in either log: a currency reward line, a merchant price in currency, a trade to a player, a
// printed currency total. Silent spends (an upgrade's mote cost, if the game takes one) are not in the log
// either, so the ledger is what the log shows, from the oldest archived line.

import type { LootEvent } from './types'
import type { TurnInEvent } from './turnInEvent'

/** The NPC that turns two motes (or fragments) of one tier into one of the next. */
export const MOTE_CONDENSER = 'Constructed Potential'

/** Mote and fragment tiers, low to high (the condenser's order: 8 Infinitesimal, 8 Minor, 12 Lesser, 8 Potential,
 *  4 Major in one sitting; 26 Major, 12 Greater, 6 Superior in another). '' is the tierless `Mote of Potential`. */
const TIERS = ['Infinitesimal', 'Minor', 'Lesser', '', 'Major', 'Greater', 'Superior', 'Grand', 'Ascendant', 'Infinite'] as const

const POTENTIAL = /^(mote|fragment) of (?:([a-z]+) )?potential$/i
const RUNE = /^wind rune [a-z]+$/i

/** A trailing ` +N` off (a currency item has none, a key may). */
const bare = (name: string): string => name.trim().replace(/ \+\d+$/, '')

/** An item of the currency window, by name: a Wind Rune, a Mote or a Fragment of Potential. */
export function isCurrencyWindowItem(name: string): boolean {
  const n = bare(name)
  return RUNE.test(n) || POTENTIAL.test(n)
}

/** The mote (or fragment) the condenser gives for two of this one, or undefined (top tier, or no mote). */
export function condensedInto(item: string): string | undefined {
  const m = POTENTIAL.exec(bare(item))
  if (m === null) return undefined
  const family = m[1].toLowerCase() === 'mote' ? 'Mote' : 'Fragment'
  const at = TIERS.findIndex((t) => t.toLowerCase() === (m[2] ?? '').toLowerCase())
  const up = at < 0 ? undefined : TIERS[at + 1]
  return up === undefined ? undefined : `${family} of ${up === '' ? '' : up + ' '}Potential`
}

export interface CurrencyLedgerEntry {
  /** the name as the log last spelled it */
  name: string
  /** everything that came in: loot, and the condenser's return */
  in: number
  /** everything that went: hand-ins (to any NPC, the condenser too) and destroys */
  out: number
  /** in less out, run in time order and floored at 0 (a hand-in can only take what the log saw you hold) */
  held: number
  /** what the hand-ins and destroys took beyond what the log had seen come in: stock from before the oldest
   *  line, or an incoming line the log never prints */
  short: number
}

type Key = (name: string) => string

interface Step {
  ts: number
  /** 0 = loot (folds first at the same instant, as `computeLogOnlyCounts` does), 1 = trade */
  order: 0 | 1
  apply: () => void
}

/**
 * The ledger, per item key (`keyOf`, the reconcile's `itemCountKey`). Counts only currency items: those
 * `isCurrencyWindowItem` names, plus any item the log stored "in your currency" (a future currency).
 */
export function currencyLedger(loot: readonly LootEvent[], trades: readonly TurnInEvent[], keyOf: Key): Record<string, CurrencyLedgerEntry> {
  const stored = new Set(loot.flatMap((e) => (e.disposition === 'currency' ? [keyOf(e.item)] : [])))
  const isCurrency = (name: string): boolean => isCurrencyWindowItem(name) || stored.has(keyOf(name))
  const out: Record<string, CurrencyLedgerEntry> = {}
  const row = (name: string): CurrencyLedgerEntry => (out[keyOf(name)] ??= { name, in: 0, out: 0, held: 0, short: 0 })
  const add = (name: string, n: number): void => {
    const r = row(name)
    r.name = name
    r.in += n
    r.held += n
  }
  const take = (name: string, n: number): void => {
    const r = row(name)
    r.out += n
    r.short += Math.max(0, n - r.held)
    r.held = Math.max(0, r.held - n)
  }
  const steps: Step[] = []
  for (const e of loot) {
    if (!isCurrency(e.item) || e.disposition === 'sold' || e.disposition === 'combined') continue
    const n = e.count ?? 1
    steps.push({ ts: e.ts, order: 0, apply: () => (e.disposition === 'destroyed' ? take(e.item, n) : add(e.item, n)) })
  }
  for (const t of trades) {
    const given = (t.given ?? t.items.map((item) => ({ item, count: 1 }))).filter((g) => isCurrency(g.item))
    if (given.length === 0) continue
    steps.push({ ts: t.ts, order: 1, apply: () => tradeStep(t.npc, given, take, add) })
  }
  steps.sort((a, b) => a.ts - b.ts || a.order - b.order)
  for (const s of steps) s.apply()
  return out
}

/** One completed trade: every currency item given goes out; at the condenser, half of each comes back a tier up. */
function tradeStep(npc: string, given: readonly { item: string; count: number }[], take: (name: string, n: number) => void, add: (name: string, n: number) => void): void {
  const condenser = npc.trim().toLowerCase() === MOTE_CONDENSER.toLowerCase()
  for (const g of given) {
    take(g.item, g.count)
    const up = condenser ? condensedInto(g.item) : undefined
    if (up !== undefined && g.count >= 2) add(up, Math.floor(g.count / 2))
  }
}

/** The held count per key, for a reader that needs only the number. */
export function currencyHeld(ledger: Readonly<Record<string, CurrencyLedgerEntry>>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [k, r] of Object.entries(ledger)) out[k] = r.held
  return out
}
