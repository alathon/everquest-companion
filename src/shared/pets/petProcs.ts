// pets/petProcs.ts: which proc a copy carries, and which owned Proc Exaltations the pet can fire.
//
// A proc is per copy and can be swapped (owner, 2026-12-04): an item's own proc is its
// "<Item> (Exaltation)", and the live proc is whatever exaltation sits in the copy's Proc socket.
// The inventory dump lists a socketed gem under its host as `<host location>-Slot10` (socket index
// 10 is Proc, planner/inventorySlots.ts SOCKET_TYPE_OF_INDEX), so for the player's own copies the
// live proc is known. `/pet inventory check` prints names and +N only, so a copy on the pet keeps
// its base proc, worded as such. The owner's use case: "That's the reason i switch it out, because
// my pet is only 46".

import type { CarryRow } from '../carryAll'
import { itemBaseName } from '../itemStats'
import { parseItemName } from '../outputs/inventory'
import { SOCKET_TYPE_OF_INDEX } from '../planner/inventorySlots'
import type { GearRow } from '../planner/gear'

/** A copy's proc: the effect, its level, and whether it is the socketed (known) one. */
export interface PetProc {
  /** the exaltation's item name ("Earthen Blade"), or the item's own name for a base proc */
  gem: string
  effect: string
  reqLevel: number | undefined
  socketed: boolean
}

const PROC_SOCKET = Number(Object.entries(SOCKET_TYPE_OF_INDEX).find(([, t]) => t === 'Proc')?.[0] ?? 10)
const SOCKET_RE = /^(.*)-Slot(\d+)$/

function combatEffect(row: GearRow | undefined): { effect: string; reqLevel: number | undefined } | null {
  const e = row?.effects.find((x) => x.kind === 'combat')
  return e === undefined ? null : { effect: e.name, reqLevel: e.reqLevel }
}

const rowOfGem = (name: string, byKey: ReadonlyMap<string, GearRow>): GearRow | undefined => byKey.get(itemBaseName(parseItemName(name).base).toLowerCase())

/** Host location -> the proc gem socketed in it, from the dump's `-Slot10` rows. */
export function socketedProcGems(carry: readonly CarryRow[]): Map<string, string> {
  const out = new Map<string, string>()
  for (const c of carry) {
    const m = SOCKET_RE.exec(c.location)
    if (m && Number(m[2]) === PROC_SOCKET && parseItemName(c.name).exaltation) out.set(m[1], parseItemName(c.name).base)
  }
  return out
}

/** The live proc when a gem is socketed, else the item's own (base) proc, else null. */
export function procOfCopy(row: GearRow, gem: string | undefined, byKey: ReadonlyMap<string, GearRow>): PetProc | null {
  if (gem !== undefined) {
    const e = combatEffect(rowOfGem(gem, byKey))
    if (e !== null) return { gem, ...e, socketed: true }
  }
  const own = combatEffect(row)
  return own === null ? null : { gem: row.name, ...own, socketed: false }
}

/** One owned Proc Exaltation: what it fires, at what level, and where it is. */
export interface OwnedProcGem {
  name: string
  effect: string
  reqLevel: number | undefined
  location: string
  lane: string
  /** socketed in another item (moving it means taking it out there) */
  inUse: boolean
}

/** Every `(Exaltation)` copy in storage whose donor item has a combat proc. */
export function ownedProcGems(carry: readonly CarryRow[], byKey: ReadonlyMap<string, GearRow>): OwnedProcGem[] {
  const out: OwnedProcGem[] = []
  for (const c of carry) {
    const p = parseItemName(c.name)
    if (!p.exaltation) continue
    const e = combatEffect(rowOfGem(c.name, byKey))
    if (e === null) continue
    out.push({ name: p.base, ...e, location: c.location, lane: c.lane, inUse: SOCKET_RE.test(c.location) })
  }
  return out
}

/** The gems the pet can fire (required level at or under the pet's), best first: highest level, then spare before in use, then name. */
export function procSwapsFor(gems: readonly OwnedProcGem[], petLevel: number): OwnedProcGem[] {
  return gems
    .filter((g) => (g.reqLevel ?? 0) <= petLevel)
    .sort((a, b) => (b.reqLevel ?? 0) - (a.reqLevel ?? 0) || Number(a.inUse) - Number(b.inUse) || a.name.localeCompare(b.name))
}

/** A proc the pet is too low for. */
export function procTooHigh(proc: PetProc | null, petLevel: number | null): boolean {
  return proc?.reqLevel !== undefined && petLevel !== null && proc.reqLevel > petLevel
}
