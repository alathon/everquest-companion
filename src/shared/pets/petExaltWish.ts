// pets/petExaltWish.ts: Proc Exaltations to go get (owner, 2026-12-04: "exaltations the player
// doesn't own that would be the best pet proc for their level"). Items whose proc the pet can fire
// at its level, that fit one of the pet's weapons by the socket rules, whose exaltation you do not
// own, and that need at least the level of the best one you own for those weapons (ties listed: as
// good by the level proxy, and the player picks by what the proc does); highest level first (the
// proxy the proc advice uses), with where they drop. Era-gated like the Gear tab.
// A donor you own as an item says so: its proc comes out as an exaltation from +4 (R1,
// planner/rules.ts extractionTier).

import type { GearEffect, GearRow } from '../planner/gear'
import { extractionTier, procSeatSwings } from '../planner/rules'
import { parseItemName } from '../outputs/inventory'
import { petUse, type PetCandidate } from './petPlan'
import type { PetWishSource } from './petWish'
import { gemEffect, type OwnedGem, type PetExaltItem } from './petExalt'
import { gemFits, procFires, type AdviceContext } from './petExaltAdvice'

export interface ProcWishRow {
  row: PetWishSource
  effect: GearEffect
  /** the pet slot numbers whose Proc socket it fits (empty when the pet has no weapon to fit) */
  fits: number[]
  /** you own the donor item itself: where, at what +N */
  ownedItem: { where: string; tier: number } | null
}

export interface ProcWishInput {
  index: readonly PetWishSource[]
  gems: readonly OwnedGem[]
  storage: readonly PetCandidate[]
  items: readonly PetExaltItem[]
  ac: AdviceContext
  /** the era gate: true hides the row (gearData `eraHidden`) */
  hidden: (row: GearRow) => boolean
}

/** The most rows listed: a short list of what to go get. */
export const PROC_WISH_LIMIT = 20

/** The +N a donor's proc comes out at. */
export const PROC_EXTRACT_TIER = extractionTier('proc')

const asGem = (row: GearRow): OwnedGem => ({ id: `wish:${row.key}`, name: row.name, row, where: '', host: null })

/** The pet weapons whose Proc socket a gem could go in. */
function petWeapons(items: readonly PetExaltItem[]): PetExaltItem[] {
  return items.filter((it) => procSeatSwings(it.slot) && it.sockets.some((s) => s.kind === 'Proc' && s.content.state !== 'closed'))
}

/** The highest level of a proc you own that fires and fits one of the pet's weapons; 0 when none. */
function bestOwnedLevel(weapons: readonly PetExaltItem[], gems: readonly OwnedGem[], ac: AdviceContext): number {
  let best = 0
  for (const g of gems) for (const w of weapons) {
    const e = gemFits(g, w, 'Proc', ac)
    if (e !== null) best = Math.max(best, e.reqLevel ?? 0)
  }
  return best
}

/** The pet slots a donor fits; with no pet weapon, whether the pets could use it in a weapon hand at all. */
function fitsOf(row: GearRow, weapons: readonly PetExaltItem[], ac: AdviceContext): number[] | null {
  if (weapons.length === 0) return row.slots.some(procSeatSwings) && petUse(row, ac.rule) !== null ? [] : null
  const fits = weapons.filter((w) => gemFits(asGem(row), w, 'Proc', ac) !== null).map((w) => w.order)
  return fits.length ? fits : null
}

function ownedItemOf(row: GearRow, storage: readonly PetCandidate[]): ProcWishRow['ownedItem'] {
  let best: ProcWishRow['ownedItem'] = null
  for (const c of storage) {
    if (c.row.key !== row.key) continue
    const tier = parseItemName(c.label).tier ?? 0
    if (best === null || tier > best.tier) best = { where: c.where, tier }
  }
  return best
}

export interface ProcWish {
  rows: ProcWishRow[]
  /** the level of the best proc you own for the pet's weapons; 0 when none */
  bestOwned: number
}

export function procWish(input: ProcWishInput): ProcWish {
  const { ac } = input
  const weapons = petWeapons(input.items)
  const floor = bestOwnedLevel(weapons, input.gems, ac)
  const ownedGems = new Set(input.gems.map((g) => g.name.toLowerCase()))
  const out: ProcWishRow[] = []
  for (const row of input.index) {
    const effect = gemEffect(row, 'Proc')
    if (effect === null || !procFires(effect, ac.petLevel) || (effect.reqLevel ?? 0) < floor) continue
    if (ownedGems.has(row.name.toLowerCase()) || input.hidden(row)) continue
    const fits = fitsOf(row, weapons, ac)
    if (fits === null) continue
    out.push({ row, effect, fits, ownedItem: ownedItemOf(row, input.storage) })
  }
  const rows = out.sort((a, b) => (b.effect.reqLevel ?? 0) - (a.effect.reqLevel ?? 0) || a.row.name.localeCompare(b.row.name)).slice(0, PROC_WISH_LIMIT)
  return { rows, bestOwned: floor }
}

/** What the "you own it" note says. */
export function ownedItemText(o: NonNullable<ProcWishRow['ownedItem']>): string {
  const at = `You own the item (${o.where}) at +${String(o.tier)}`
  return o.tier >= PROC_EXTRACT_TIER ? `${at}: its proc can come out as an exaltation` : `${at}: its proc comes out as an exaltation from +${String(PROC_EXTRACT_TIER)}`
}
