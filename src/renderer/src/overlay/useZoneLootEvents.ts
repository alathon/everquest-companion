// useZoneLootEvents — the log's /con and kill lines, as the Zone & loot overlay hears them (owner,
// 2026-11-28: "A /con or a kill jumps to the mob, opens its row and highlights it"). Read off the
// same modules the con card's list and the Mobs tab read (`consider`, `kills`): a con is a row whose
// time moved, a kill a mob whose last kill moved. The first snapshot of each is the baseline, so
// opening the overlay replays nothing.

import { useEffect, useRef } from 'react'
import type { ConColor } from '@shared/conColor'
import type { KillMap } from '@shared/kills'
import type { ConsiderRow } from '@shared/types'
import type { ZoneLootMob, ZoneLootPack } from '@shared/zoneLoot'
import { findZoneMob, lastConTs, newKills, newestCon } from '@shared/zoneLootView'

export interface ZoneLootEvent {
  kind: 'con' | 'kill'
  /** The name the log wrote. */
  name: string
  /** The zone's mob it names, or null for a name not in this zone's list (a player, a pet). */
  mob: ZoneLootMob | null
  color: ConColor | null
  level?: number
}

export function useZoneLootEvents(
  pack: ZoneLootPack,
  /** null until the module's first snapshot lands (or after a character switch empties it). */
  consider: readonly ConsiderRow[] | null,
  kills: KillMap | null,
  onEvent: (e: ZoneLootEvent) => void
): void {
  const conSeen = useRef<number | null>(null)
  const killsSeen = useRef<KillMap | null>(null)
  const handler = useRef(onEvent)
  handler.current = onEvent
  const packRef = useRef(pack)
  packRef.current = pack

  useEffect(() => {
    if (consider === null) {
      conSeen.current = null
      return
    }
    if (conSeen.current === null) {
      conSeen.current = lastConTs(consider)
      return
    }
    const con = newestCon(consider, conSeen.current)
    if (!con) return
    conSeen.current = con.ts
    handler.current({ kind: 'con', name: con.mob, mob: findZoneMob(packRef.current, con.mob), color: con.color, ...(con.level === undefined ? {} : { level: con.level }) })
  }, [consider])

  useEffect(() => {
    if (kills === null) {
      killsSeen.current = null
      return
    }
    const fresh = newKills(killsSeen.current, kills)
    killsSeen.current = kills
    const last = fresh[fresh.length - 1]
    if (last === undefined) return
    handler.current({ kind: 'kill', name: last.name, mob: findZoneMob(packRef.current, last.name), color: 'red' })
  }, [kills])
}
