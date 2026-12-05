// pets/petExalt.ts: the Pets tab's Exaltations section: each pet item's sockets, what sits in them
// where the app can know it, and the exaltations (gems) the character owns, with where each is.
// The advice over them is petExaltAdvice.ts; the gems to go get, petExaltWish.ts.
//
// GAME FACTS (the owner's tests and item windows, 2026-12-04):
// - An item's proc lives in its Proc Exaltation socket and is itself an item: "Fangol (Exaltation)",
//   Combat Effect Fangol's Breath, Req Level 50. The owner swapped "Earthen Blade (Exaltation)"
//   (Haste, Req Level 25) into Fangol +10 because the pet is level 46. Fangol +10 also holds the Worn
//   Exaltation "Razing Sword of Skarlon"; Sode of Empowerment +6 shows "Click Exaltation: Refugee
//   Shroud" and "3 empty slots".
// - Sockets open with the item's +N (itemStats EXALTATION_SLOT_TYPES, wiki "Exaltations"): Focus +1,
//   Click +2, Worn +3, Proc +4. From then on an item's own effect sits in its socket as a gem: the
//   owner's dump has Razing Sword of Skarlon +3 holding its own gem in Worn and Eye of Innoruuk +7
//   its own in Click. Below that +N the effect is built in and cannot be swapped.
// - What sits in each socket of the PLAYER's copies is in `/outputfile inventory`: a gem row under
//   its host, `<host location>-Slot7..10` (7 Focus, 8 Click, 9 Worn, 10 Proc), an Empty row when the
//   socket is empty (carryAll drops Empty rows, so no gem row means empty). `/pet inventory check`
//   prints only names and +N, so the pet's sockets are unknown until a bag readout or a note by hand
//   records them (petSockets.ts; the pet's copies carry that record as `cand.sockets`).
// - Procs need the pet's level. Pet stats count except CHA (petScore.ts). NOT VERIFIED: whether worn,
//   focus or click exaltations on pet gear help the pet. Shown (owner's ruling): worn stat effects as
//   helping, focus as "likely helps you, not the pet (unverified)", click as no use on a pet unless
//   proven. `EXALT_TESTS` below says how to settle each in game.

import type { CarryRow } from '../carryAll'
import { EXALTATION_SLOT_TYPES, itemBaseName } from '../itemStats'
import { parseItemName } from '../outputs/inventory'
import { SOCKET_TYPE_OF_INDEX } from '../planner/inventorySlots'
import { socketTypeOf } from '../planner/normalize'
import type { GearEffect, GearRow } from '../planner/gear'
import type { EquipSlot } from '../planner/types'
import { currentPicks, petPlan, planPool, placeText, wornCandidates, type PetCandidate, type PetPick, type PetWearRule, type PetWornRow } from './petPlan'
import type { PetMode, PetScoreContext } from './petScore'
import type { NotedSocket } from './petSockets'

export type PetSocketKind = 'Focus' | 'Click' | 'Worn' | 'Proc'

/** The item window's order. */
export const PET_SOCKET_KINDS: readonly PetSocketKind[] = ['Focus', 'Click', 'Worn', 'Proc']

const KIND_OF_INDEX = new Map<number, PetSocketKind>(Object.entries(SOCKET_TYPE_OF_INDEX).map(([i, k]) => [Number(i), k]))

/** The +N a socket opens at (Focus +1, Click +2, Worn +3, Proc +4). */
export function socketOpensAt(kind: PetSocketKind): number {
  return EXALTATION_SLOT_TYPES.find((s) => s.type === kind)?.unlocksAt ?? 4
}

/** The donor's effect for one socket kind: a gem gives the line of the socket it sits in. */
export function gemEffect(row: GearRow | undefined, kind: PetSocketKind): GearEffect | null {
  const want = kind.toLowerCase()
  return row?.effects.find((e) => socketTypeOf(e.kind) === want) ?? null
}

const rowOf = (name: string, byKey: ReadonlyMap<string, GearRow>): GearRow | undefined => byKey.get(itemBaseName(parseItemName(name).base).toLowerCase())

// ---- the gems you own ------------------------------------------------------------------------

/** The item a socketed gem sits in. */
export interface GemHost {
  location: string
  /** the host's dump line: two cells can share a location token (`Ear`, `Any Slot`) */
  line: number
  item: string
  kind: PetSocketKind
  /** the host is gear you wear now: moving the gem takes it off you */
  worn: boolean
}

/** One physical exaltation in the character's own storage. */
export interface OwnedGem {
  /** unique per copy (`gem:<dump line>`) */
  id: string
  /** the donor item's name ("Earthen Blade") */
  name: string
  row: GearRow | undefined
  /** where it is, in words */
  where: string
  /** null when loose: a bag, the bank, Exaltations storage */
  host: GemHost | null
}

const SOCKET_ROW = /^(.*)-Slot(\d+)$/
const BAG_ROW = /^(General |Bank|SharedBank)(\d+)-Slot(\d+)$/
const BAG_WORD: Readonly<Record<string, string>> = { 'General ': 'Bag', Bank: 'Bank', SharedBank: 'Shared bank' }
/** The lanes that are the character's own storage (petPlan's storage lanes). */
const OWN_LANES = new Set(['worn', 'bags', 'bank', 'keyring'])

/**
 * The rows that can carry sockets, by location: an item the gear index places in a slot. A bag is
 * not one, so a loose gem in bag slot 7 to 10 (`Bank1-Slot8`) is not read as that bag's socket,
 * which a bare `-SlotN` test would do. A location can name two cells (the dump writes `Ear`,
 * `Wrist`, `Fingers` and `Any Slot` twice), so each keeps its rows in dump order.
 */
function hostRows(carry: readonly CarryRow[], byKey: ReadonlyMap<string, GearRow>): Map<string, CarryRow[]> {
  const out = new Map<string, CarryRow[]>()
  for (const c of carry) {
    if (parseItemName(c.name).exaltation || (rowOf(c.name, byKey)?.slots.length ?? 0) === 0) continue
    out.set(c.location, [...(out.get(c.location) ?? []), c])
  }
  return out
}

/** A socket row follows its host in the dump: the nearest host row above it with that location. */
function hostAbove(rows: readonly CarryRow[] | undefined, line: number): CarryRow | undefined {
  let best: CarryRow | undefined
  for (const r of rows ?? []) if (r.line < line && (best === undefined || r.line > best.line)) best = r
  return best
}

function gemHost(c: CarryRow, hosts: ReadonlyMap<string, readonly CarryRow[]>): GemHost | null {
  const m = SOCKET_ROW.exec(c.location)
  const kind = m ? KIND_OF_INDEX.get(Number(m[2])) : undefined
  const host = m ? hostAbove(hosts.get(m[1]), c.line) : undefined
  if (m === null || kind === undefined || host === undefined) return null
  return { location: m[1], line: host.line, item: host.name, kind, worn: host.lane === 'worn' }
}

function gemWhere(c: CarryRow, host: GemHost | null): string {
  if (host) return `${placeText({ location: host.location, lane: c.lane })}, ${host.kind.toLowerCase()} socket of ${host.item}`
  const bag = BAG_ROW.exec(c.location)
  return bag ? `${BAG_WORD[bag[1]]} ${bag[2]}, slot ${bag[3]}` : placeText(c)
}

/** Every `(Exaltation)` copy in the character's own storage, socketed or loose. */
export function ownedGems(carry: readonly CarryRow[], byKey: ReadonlyMap<string, GearRow>): OwnedGem[] {
  const hosts = hostRows(carry, byKey)
  const out: OwnedGem[] = []
  for (const c of carry) {
    const p = parseItemName(c.name)
    if (!p.exaltation || !OWN_LANES.has(c.lane)) continue
    const host = gemHost(c, hosts)
    out.push({ id: `gem:${String(c.line)}`, name: p.base, row: rowOf(c.name, byKey), where: gemWhere(c, host), host })
  }
  return out
}

// ---- each pet item's sockets -------------------------------------------------------------------

export type SocketContent =
  | { state: 'gem'; gem: OwnedGem }
  | { state: 'empty' }
  /** the pet's copy (its check names no gems), or a key ring copy (the dump lists no sockets there) */
  | { state: 'unknown' }
  /** the pet's copy, as a bag readout or a note by hand recorded it (`gem` null: empty) */
  | ({ state: 'noted' } & NotedSocket)
  /** the item's +N is below the socket's: its own effect, if any, is built in */
  | { state: 'closed'; opensAt: number }

export interface PetSocket {
  kind: PetSocketKind
  content: SocketContent
  /** the item's own effect of this kind: what an unknown socket holds unless swapped, or a closed one's built-in effect */
  own: GearEffect | null
}

/** One pet item with its four sockets. */
export interface PetExaltItem {
  /** the pet slot number, as Best gear numbers them */
  order: number
  slot: EquipSlot
  cand: PetCandidate
  tier: number
  sockets: PetSocket[]
  /** the sockets come from your inventory dump (false: the pet's copy or a key ring copy) */
  known: boolean
}

function socketOf(kind: PetSocketKind, tier: number, here: readonly OwnedGem[] | null, cand: PetCandidate): PetSocket {
  const own = gemEffect(cand.row, kind)
  const opensAt = socketOpensAt(kind)
  if (tier < opensAt) return { kind, content: { state: 'closed', opensAt }, own }
  const noted = cand.onPet ? cand.sockets?.noted[kind] : undefined
  if (here === null) return { kind, content: noted ? { state: 'noted', ...noted } : { state: 'unknown' }, own }
  const g = here.find((x) => x.host?.kind === kind)
  return { kind, content: g ? { state: 'gem', gem: g } : { state: 'empty' }, own }
}

/** The pet items with their sockets, read from the dump where it can say. */
export function petExaltItems(picks: readonly PetPick[], carry: readonly CarryRow[], gems: readonly OwnedGem[]): PetExaltItem[] {
  const byId = new Map(carry.map((c) => [`inv:${String(c.line)}`, c]))
  const inHost = new Map<number, OwnedGem[]>()
  for (const g of gems) if (g.host) inHost.set(g.host.line, [...(inHost.get(g.host.line) ?? []), g])
  return picks.map((p, i) => {
    const c = byId.get(p.cand.id)
    const known = c !== undefined && c.lane !== 'keyring'
    const tier = parseItemName(p.cand.label).tier ?? 0
    const here = known ? (inHost.get(c.line) ?? []) : null
    return { order: i + 1, slot: p.slot, cand: p.cand, tier, sockets: PET_SOCKET_KINDS.map((k) => socketOf(k, tier, here, p.cand)), known }
  })
}

/** What a socket gives now: the gem's line, or the item's own; `sure` is false where the app cannot see the socket. */
export function socketEffect(s: PetSocket): { effect: GearEffect | null; sure: boolean } {
  switch (s.content.state) {
    case 'gem':
      return { effect: gemEffect(s.content.gem.row, s.kind), sure: true }
    case 'empty':
      return { effect: null, sure: true }
    case 'unknown':
      return { effect: s.own, sure: false }
    case 'noted':
      // A name our item data lacks: something is there, what it does is not known.
      return { effect: gemEffect(s.content.row, s.kind), sure: s.content.gem === null || s.content.row !== undefined }
    case 'closed':
      return { effect: s.own, sure: true }
  }
}

// ---- which pet items: Best gear's or what the pet wears ----------------------------------------

export type ExaltView = 'best' | 'now'

export interface PetPicksInput {
  worn: readonly PetWornRow[]
  storage: readonly PetCandidate[]
  rule: PetWearRule
  includeWorn: boolean
  slots: number
  mode: PetMode
  ctx: PetScoreContext
}

/** Best gear's picks (the same call PetsPlan makes), or the pet's current used items. */
export function exaltPicks(input: PetPicksInput, view: ExaltView): PetPick[] {
  const current = currentPicks(input.worn, input.rule, input.slots)
  if (view === 'now') return current
  const pool = planPool(wornCandidates(input.worn), input.storage, input.rule, input.includeWorn)
  return petPlan({ pool, slots: input.slots, mode: input.mode, ctx: input.ctx, current })
}

// ---- what each socket kind does on a pet, and the tests that would settle it -------------------

export type SocketTone = 'good' | 'bad' | 'muted'

export interface SocketVerdict {
  tone: SocketTone
  text: string
  tip: string
}

/** The words beside a socket's effect: whether it helps the pet (owner's ruling for the unverified kinds). */
export function socketVerdict(kind: PetSocketKind, effect: GearEffect | null, petLevel: number | null): SocketVerdict | null {
  if (effect === null) return null
  if (kind === 'Proc') {
    const need = effect.reqLevel
    if (need === undefined || petLevel === null) return { tone: 'good', text: 'fires', tip: 'A proc fires when the pet is at or above its required level' }
    return need <= petLevel
      ? { tone: 'good', text: `fires (needs ${String(need)}, pet ${String(petLevel)})`, tip: 'A proc fires when the pet is at or above its required level' }
      : { tone: 'bad', text: `needs ${String(need)}, pet ${String(petLevel)}: does not fire`, tip: 'Swap in a proc the pet can fire (below)' }
  }
  if (kind === 'Worn') return { tone: 'good', text: 'helps if it gives stats', tip: 'Stats count on pets (CHA does not). Whether a worn exaltation counts on pet gear is not verified: see Tests to run' }
  if (kind === 'Focus') return { tone: 'muted', text: 'likely helps you, not the pet (unverified)', tip: 'Not verified: see Tests to run' }
  return { tone: 'muted', text: 'no use on a pet (unless proven)', tip: 'A pet does not click items. Not verified: see Tests to run' }
}

/** A rule the section leans on that no one has tested, and how to test it in game. */
export interface ExaltTest {
  rule: string
  how: string
}

export const EXALT_TESTS: readonly ExaltTest[] = [
  {
    rule: 'A worn exaltation on pet gear counts for the pet',
    how: 'Open the pet window and note its stats. Put an item whose Worn Exaltation gives a stat (STR, AC, HP) on the pet, check the pet window again, then take the gem out (or use the same item without it) and compare.'
  },
  {
    rule: 'A focus exaltation on pet gear helps you, not the pet',
    how: 'Cast a spell the focus covers and note the number (heal, damage, mana). Give the pet an item with that Focus Exaltation, cast again with the focus off your own gear, and compare.'
  },
  {
    rule: 'A click exaltation on pet gear does nothing',
    how: 'Give the pet an item with a Click Exaltation and watch the pet and the log for its effect for a few minutes of fighting.'
  },
  {
    rule: "A proc above the pet's level does not fire",
    how: "Give the pet a weapon whose proc needs a higher level than the pet, fight for ten minutes and look for the proc's message in the log; then swap in one the pet can fire and count again."
  }
]

/** A socket in words, for its table cell and its sort. */
export function socketText(s: PetSocket): string {
  switch (s.content.state) {
    case 'gem': {
      const e = gemEffect(s.content.gem.row, s.kind)
      return e ? `${s.content.gem.name}: ${e.name}` : s.content.gem.name
    }
    case 'empty':
      return 'empty'
    case 'unknown':
      return s.own ? `unknown (its own ${s.own.name}, unless swapped)` : 'unknown'
    case 'noted': {
      if (s.content.gem === null) return 'empty'
      const e = gemEffect(s.content.row, s.kind)
      return e ? `${s.content.gem}: ${e.name}` : s.content.gem
    }
    case 'closed':
      return s.own ? `built in: ${s.own.name} (socket opens at +${String(s.content.opensAt)})` : `opens at +${String(s.content.opensAt)}`
  }
}
