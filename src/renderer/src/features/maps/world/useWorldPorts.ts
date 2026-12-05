// maps/world/useWorldPorts.ts — the World map's port layers' data (shared/worldMap/ports.ts, itemPorts.ts): the
// Closest port card's port table (one pull per EverQuest folder, `zonePortsPull.ts`), asked for only while a
// port chip (Ports, Clickables, Consumables) or a port filter is on, folded to the zones the map draws: the
// druid and wizard casts, and the item ports with the ones the player holds marked.

import { useEffect, useMemo, useState } from 'react'
import type { ZonePort } from '@shared/zoneTravel'
import type { WorldNet } from '@shared/worldMap/net'
import { worldPorts, type PortsHere } from '@shared/worldMap/ports'
import { worldItemPorts, type ItemPortsHere } from '@shared/worldMap/itemPorts'
import { watchZonePorts } from '../zonePortsPull'

export interface WorldPorts {
  /** zone stem -> the druid and wizard ports that land there */
  spells?: ReadonlyMap<string, PortsHere>
  /** zone stem -> the clickables and consumables that land there */
  items?: ReadonlyMap<string, ItemPortsHere>
  /** the whole table, for the route (undefined while off or until it arrives) */
  rows?: readonly ZonePort[]
}

const NONE: WorldPorts = {}

/** The port layers' data; empty while off or until the table arrives. `owned` says whether the player holds an item. */
export function useWorldPorts(on: boolean, net: WorldNet, owned: (item: string) => boolean): WorldPorts {
  const [rows, setRows] = useState<ZonePort[] | null>(null)
  useEffect(() => (on ? watchZonePorts(setRows) : undefined), [on])
  return useMemo(() => {
    if (!on || rows === null) return NONE
    const drawn = (z: string): boolean => net.byId.has(z)
    return { spells: worldPorts(rows, drawn), items: worldItemPorts(rows, drawn, owned), rows }
  }, [on, rows, net, owned])
}
