// shared/worldMap/itemPorts.ts — the World map's Clickables and Consumables layers (owner 2026-12-04, K2:
// "sure their own mark/chip maybe? (Ports) (clickables) (consumables)?"). Pure.
//
// THE DATA IS THE CLOSEST PORT CARD'S TABLE (`main/zonePorts.ts`), its item rows: an item whose click is a
// spell whose effect names the zone it lands in. A CONSUMABLE is an item the game uses up (`EXPENDABLE`
// in its item window: the port potions and vials); every other item port is a CLICKABLE (a cloak, a
// wand, greaves with charges). Items held by the player (the Quests tab's held count: the inventory dump
// and the loot log) are marked as owned and listed first.
//
// ITS OWN FILE, NOT ports.ts: ports.ts sits in the chunk the Factions tab loads (filters.ts imports it), and
// nothing here is the Factions tab's business.

import type { ZonePort } from '../zoneTravel'

export type ItemPortKind = 'click' | 'consumable'

export const ITEM_PORT_KINDS: readonly ItemPortKind[] = ['click', 'consumable']

export const ITEM_PORT_LABEL: Readonly<Record<ItemPortKind, string>> = { click: 'Clickables', consumable: 'Consumables' }

/** One item whose click lands in a zone. */
export interface ItemPort {
  /** the item's page title */
  item: string
  /** the spell it clicks */
  spell: string
  /** the whole group goes */
  group: boolean
  /** the player holds one */
  owned: boolean
}

/** The item ports that land in one zone, per kind, owned first, and each kind's hover. */
export interface ItemPortsHere {
  click: ItemPort[]
  consumable: ItemPort[]
  /** "Thulian Wand (Cazic Portal, group, you have it), Leatherfoot Raider Skullcap (Ring of Commons)" */
  title: Record<ItemPortKind, string>
  /** the player holds at least one item of the kind */
  owned: Record<ItemPortKind, boolean>
}

/** "Thulian Wand (Cazic Portal, group, you have it)" */
export function itemPortText(p: ItemPort): string {
  return `${p.item} (${[p.spell, ...(p.group ? ['group'] : []), ...(p.owned ? ['you have it'] : [])].join(', ')})`
}

const byOwned = (a: ItemPort, b: ItemPort): number => Number(b.owned) - Number(a.owned) || a.item.localeCompare(b.item)

/** Zone stem -> the clickables and consumables that land there, for the zones the map draws. */
export function worldItemPorts(ports: readonly ZonePort[], drawn: (zone: string) => boolean, owned: (item: string) => boolean): Map<string, ItemPortsHere> {
  const acc = new Map<string, Record<ItemPortKind, Map<string, ItemPort>>>()
  for (const p of ports) {
    if (p.via !== 'item' || p.item === undefined || !drawn(p.zone)) continue
    let here = acc.get(p.zone)
    if (here === undefined) acc.set(p.zone, (here = { click: new Map(), consumable: new Map() }))
    const kind: ItemPortKind = p.consumable === true ? 'consumable' : 'click'
    if (!here[kind].has(p.item)) here[kind].set(p.item, { item: p.item, spell: p.spell, group: p.group, owned: owned(p.item) })
  }
  const out = new Map<string, ItemPortsHere>()
  for (const [zone, here] of acc) {
    const click = [...here.click.values()].sort(byOwned)
    const consumable = [...here.consumable.values()].sort(byOwned)
    out.set(zone, {
      click,
      consumable,
      title: { click: click.map(itemPortText).join(', '), consumable: consumable.map(itemPortText).join(', ') },
      owned: { click: click.some((x) => x.owned), consumable: consumable.some((x) => x.owned) }
    })
  }
  return out
}

/** The marks the map draws: only the kinds whose chip is on, zones with none of them left out; undefined
 *  when both chips are off or the table has not arrived. */
export function shownItemPorts(all: ReadonlyMap<string, ItemPortsHere> | undefined, on: Readonly<Record<ItemPortKind, boolean>>): Map<string, ItemPortsHere> | undefined {
  if (all === undefined || (!on.click && !on.consumable)) return undefined
  const out = new Map<string, ItemPortsHere>()
  for (const [zone, here] of all) {
    const kept: ItemPortsHere = { ...here, click: on.click ? here.click : [], consumable: on.consumable ? here.consumable : [] }
    if (kept.click.length > 0 || kept.consumable.length > 0) out.set(zone, kept)
  }
  return out
}
