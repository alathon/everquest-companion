// shared/worldMap/routePorts.ts — the ports the World map's route may take (owner 2026-12-04, K1: "sure, and with
// EQL any port spell you can use on all your class combination loadouts from the Rituals tab"). Pure.
//
// THE RITUALS TAB (agent/MEASURED.md, "Rituals"): in EQ Legends every port spell the character has, from ANY of
// its class loadouts, is castable whatever the current loadout. The app cannot read that window; it reads the
// same knowledge two ways, the better first:
//
//   book     the spellbook dump (`/outputfile spellbook`, shared/outputs/spellbook.ts): the character's whole
//            book across loadouts. Exact, as of the day the player typed the command, and said so.
//   classes  no dump: the druid and wizard ports a character with those classes could cast at its level, the
//            classes being every one the log has seen it play (the combo module's loadouts). A guess, and the
//            panel says so with the command that makes it exact.
//
// Owned CLICKABLES (an item port that is not used up, held by the player) join either way: the item is the
// proof. Consumables are left out: the route should not spend a potion without being asked.
//
// GATE AND BIND are not here: Gate lands at the bind point, which the app does not know (the log's
// `You feel yourself bind to the area.` is not read yet). Evacuate spells name their zone and are ordinary rows.

import type { ZonePort } from '../zoneTravel'
import type { SpellbookSnapshot } from '../outputs/spellbook'
import { spellCanonKey } from '../spellKey'

/** What a port leg costs the route, in zone lines: a ritual drains all mana and endurance (players in General,
 *  2026-11-21), so a port is worth a little more than two walks. Two walks or fewer stay walks (the half breaks
 *  the tie the route would otherwise give to whichever it found first); three or more become a port. */
export const PORT_COST = 2.5

/** The mark a port leg wears on the map: the Ports layer's D and W, the Clickables layer's C. */
export type PortMark = 'D' | 'W' | 'C'

/** One port the route can take. */
export interface RoutePort {
  spell: string
  /** a ritual the character has, or an item it holds */
  how: 'ritual' | 'item'
  mark: PortMark
  /** the item clicked, for `how: 'item'` */
  item?: string
  /** the landing zone (a map stem) */
  to: string
  group: boolean
}

/** A hop the route may take from any zone. */
export interface PortHop {
  to: string
  cost: number
  port: RoutePort
}

export type RitualSource =
  /** the spellbook dump of `at` (ISO), the rituals found in it */
  | { kind: 'book'; at: string }
  /** no dump: guessed from these classes at this level */
  | { kind: 'classes'; classes: string[]; level: number }
  /** neither: no dump, and the log has not said a druid or wizard class and a level */
  | { kind: 'none' }

export interface MyPorts {
  hops: PortHop[]
  source: RitualSource
  /** the ritual spells found, A to Z (the panel's list) */
  rituals: string[]
  /** the owned clickables found, A to Z */
  items: string[]
}

export interface MyPortsInput {
  book: SpellbookSnapshot | null
  /** every class the log has seen the character play (three-letter codes) */
  classes: readonly string[]
  level: number | null
  owned: (item: string) => boolean
  /** may the route enter this zone */
  open: (zone: string) => boolean
}

const MARK: Readonly<Record<'druid' | 'wizard', PortMark>> = { druid: 'D', wizard: 'W' }
const CLASS_OF: Readonly<Record<'druid' | 'wizard', string>> = { druid: 'DRU', wizard: 'WIZ' }

/** Which casts are the character's, and on what grounds. */
function ritualsOf(casts: readonly ZonePort[], inp: MyPortsInput): { kept: ZonePort[]; source: RitualSource } {
  if (inp.book !== null) {
    const book = new Set(inp.book.names.map(spellCanonKey))
    return { kept: casts.filter((p) => book.has(spellCanonKey(p.spell))), source: { kind: 'book', at: inp.book.at } }
  }
  const classes: string[] = [...new Set(inp.classes)].filter((c) => c === 'DRU' || c === 'WIZ').sort()
  if (classes.length === 0 || inp.level === null) return { kept: [], source: { kind: 'none' } }
  const level = inp.level
  const kept = casts.filter((p) => p.via !== 'item' && classes.includes(CLASS_OF[p.via]) && (p.level ?? 99) <= level)
  return { kept, source: { kind: 'classes', classes, level } }
}

const portOf = (p: ZonePort): RoutePort =>
  p.via === 'item'
    ? { spell: p.spell, how: 'item', mark: 'C', item: p.item ?? p.spell, to: p.zone, group: p.group }
    : { spell: p.spell, how: 'ritual', mark: MARK[p.via], to: p.zone, group: p.group }

/** The cheaper of two ports to one landing: a ritual before an item, the lower level, then by name. */
function rank(a: ZonePort, b: ZonePort): number {
  return Number(a.via === 'item') - Number(b.via === 'item') || (a.level ?? 99) - (b.level ?? 99) || a.spell.localeCompare(b.spell)
}

/** The ports the route may take, one per landing it may enter, and what they rest on. */
export function myPorts(rows: readonly ZonePort[], inp: MyPortsInput): MyPorts {
  const casts = rows.filter((p) => p.via !== 'item' && inp.open(p.zone))
  const { kept, source } = ritualsOf(casts, inp)
  const clicks = rows.filter((p) => p.via === 'item' && p.consumable !== true && p.item !== undefined && inp.open(p.zone) && inp.owned(p.item))
  const best = new Map<string, ZonePort>()
  for (const p of [...kept, ...clicks]) {
    const held = best.get(p.zone)
    if (held === undefined || rank(p, held) < 0) best.set(p.zone, p)
  }
  const hops = [...best.values()].sort((a, b) => a.zone.localeCompare(b.zone)).map((p) => ({ to: p.zone, cost: PORT_COST, port: portOf(p) }))
  return { hops, source, rituals: [...new Set(kept.map((p) => p.spell))].sort(), items: [...new Set(clicks.map((p) => p.item ?? p.spell))].sort() }
}

/** Every class the combo module has resolved in any loadout interval: the classes the log has seen the
 *  character play. Structural, so this file needs nothing of classCombo.ts at run time. */
export function classesPlayed(intervals: readonly { slots: readonly { candidates: readonly string[] }[] }[]): string[] {
  const out = new Set<string>()
  for (const iv of intervals) for (const s of iv.slots) if (s.candidates.length === 1) out.add(s.candidates[0])
  return [...out].sort()
}

/** "Port: Ring of Lavastorm (ritual) to The Lavastorm Mountains" — the stop list's line for a port leg. */
export function portLegText(p: RoutePort, zoneName: (zone: string) => string): string {
  const how = p.how === 'ritual' ? 'ritual' : `your ${p.item ?? 'item'}`
  return `Port: ${p.spell} (${how}) to ${zoneName(p.to)}`
}

/** What the route's ports rest on, in the panel's words. */
export function ritualSourceText(m: MyPorts, when: (iso: string) => string): string {
  const n = m.rituals.length
  const items = m.items.length === 0 ? '' : ` and ${String(m.items.length)} ${m.items.length === 1 ? 'item' : 'items'} you hold`
  if (m.source.kind === 'book') return `Your ports: ${String(n)} ${n === 1 ? 'ritual' : 'rituals'} in your spellbook export of ${when(m.source.at)}${items}. Type /outputfile spellbook in game after scribing a new one.`
  if (m.source.kind === 'classes')
    return `Your ports are a guess: the ${m.source.classes.join(' and ')} ports a level ${String(m.source.level)} character can cast (${String(n)})${items}, from the classes the log has seen you play. Type /outputfile spellbook in game for the ports you really have.`
  return m.items.length > 0
    ? `Your ports: ${String(m.items.length)} ${m.items.length === 1 ? 'item' : 'items'} you hold. Type /outputfile spellbook in game so the route knows your rituals too.`
    : 'No ports known yet: type /outputfile spellbook in game so the route knows your rituals.'
}
