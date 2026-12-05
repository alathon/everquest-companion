// maps/world/useMyPorts.ts — the ports the World map's route may take (shared/worldMap/routePorts.ts; owner
// 2026-12-04, K1): the character's spellbook dump (asked fresh each time the route wants ports: the player
// rewrites it on purpose), else the classes the log has seen it play at its stated level, plus the clickables
// it holds, and Gate to the bind the log saw when the book has Gate (M3). Asked for only while Plan quests, the
// route and Use my ports are all on.

import { useEffect, useMemo, useState } from 'react'
import type { ZonePort } from '@shared/zoneTravel'
import type { SpellbookSnapshot } from '@shared/outputs/spellbook'
import type { WorldNet } from '@shared/worldMap/net'
import { classesPlayed, myPorts, type MyPorts } from '@shared/worldMap/routePorts'
import { useComboSnap } from '../../profiles/ClassComboData'
import type { WorldBind } from './useWorldData'

/** The character's ports, or undefined while off or until the port table and the book have answered. */
export function useMyPorts(on: boolean, x: { rows: readonly ZonePort[] | undefined; net: WorldNet; owned: (item: string) => boolean; level: number | null; bind: WorldBind | null }): MyPorts | undefined {
  const [book, setBook] = useState<SpellbookSnapshot | null | undefined>(undefined)
  useEffect(() => {
    if (!on) return undefined
    let live = true
    void window.eq.getSpellbook().then(
      (b) => live && setBook(b),
      () => live && setBook(null)
    )
    return () => {
      live = false
    }
  }, [on])
  const intervals = useComboSnap().intervals
  const classes = useMemo(() => classesPlayed(intervals), [intervals])
  const { rows, net, owned, level } = x
  const bindZone = x.bind === null ? undefined : x.bind.zone
  return useMemo(() => {
    if (!on || rows === undefined || book === undefined) return undefined
    return myPorts(rows, { book, classes, level, owned, open: (z) => net.byId.has(z), bind: bindZone === undefined ? null : { zone: bindZone } })
  }, [on, rows, book, classes, level, owned, net, bindZone])
}
