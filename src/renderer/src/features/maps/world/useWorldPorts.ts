// maps/world/useWorldPorts.ts — the World map's Ports layer data (shared/worldMap/ports.ts): the Closest port
// card's port table (one pull per EverQuest folder, `zonePortsPull.ts`), asked for only while the Ports chip
// or a port filter is on, folded to the zones the map draws.

import { useEffect, useMemo, useState } from 'react'
import type { ZonePort } from '@shared/zoneTravel'
import type { WorldNet } from '@shared/worldMap/net'
import { worldPorts, type PortsHere } from '@shared/worldMap/ports'
import { watchZonePorts } from '../zonePortsPull'

/** Zone stem -> the druid and wizard ports that land there; undefined while off or until the table arrives. */
export function useWorldPorts(on: boolean, net: WorldNet): ReadonlyMap<string, PortsHere> | undefined {
  const [rows, setRows] = useState<ZonePort[] | null>(null)
  useEffect(() => (on ? watchZonePorts(setRows) : undefined), [on])
  return useMemo(() => (on && rows !== null ? worldPorts(rows, (z) => net.byId.has(z)) : undefined), [on, rows, net])
}
