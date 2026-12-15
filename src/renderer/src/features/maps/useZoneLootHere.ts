// useZoneLootHere.ts — the Zone page's loot for the current character: the "Loot here" list, the marks on a mob card's
// drops and the upgrade marker on a mob row, from ONE derivation per zone and character (owner, 2026-12-14;
// requirements/map-improvements.md; the ranking is shared/lootHere.ts).
//
// THE INPUTS, each the app's own: the zone's mobs and drops are the Zone & loot overlay's pack (main/zoneLootPack.ts,
// `getZoneLoot`, committed data only); the era gate is the Maps tab's Era chip, through the same `mobCountsInEra` the
// mob list and its pins ask (mobPins.ts `mobRows`); the wish list is `useWishlist`; an upgrade is the Best in slot
// board against what is worn (gear/useWornUpgrades.ts).
//
// WHERE IT RUNS. The Best in slot sheet is a search (50 to 200 ms), and the map re-renders on every pan frame. So the
// work lives in `ZoneLootHereSource`, a memoized component with one string prop that renders nothing and hands its
// answer up; MapBody mounts it a deferred render after the map's first paint and passes the answer down through
// `ZoneLootHereContext`, which only the rows, the cards and the Loot here list read. A hover reads maps.

import { createContext, memo, useContext, useEffect, useMemo, useState } from 'react'
import { onScreenView } from '@shared/eraView'
import { sourceItemKey } from '@shared/itemSources'
import { EMPTY_LOOT_HERE, buildLootHere, marksOf, type LootHere, type LootHereLookups, type LootMarks, type LootUpgrade } from '@shared/lootHere'
import { metVersion } from '@shared/metInLog'
import { mobKey as supplyMobKey } from '@shared/planner/itemSupply'
import type { ZoneLootPack } from '@shared/zoneLoot'
import { mobCountsInEra } from '@shared/zoneLevels'
import { useMetVersion } from '../../lib/useMetInLog'
import { useWornUpgrades } from '../gear/useWornUpgrades'
import { MOB_CATALOG } from '../mobs/mobSearch'
import { mobsInZone } from '../mobs/mobZone'
import { useWishlist } from '../wishlist/useWishlist'
import { useMapsEra } from './useMapData'

export interface ZoneLootHereState {
  /** the zone's drops, ranked (shared/lootHere.ts) */
  loot: LootHere
  /** a drop's marks for this character, by item name (the mob card); undefined when it has none */
  markOf: (item: string) => LootMarks | undefined
  /** the best upgrade a mob drops, by the mob's name (the mob list's marker) */
  mobUpgradeOf: (mob: string) => { item: string; upgrade: LootUpgrade } | undefined
  /** this character has an inventory export: without it no item can be called an upgrade */
  hasDump: boolean
  /** the zone's pack and the item data have both arrived */
  ready: boolean
}

export const EMPTY_ZONE_LOOT_HERE: ZoneLootHereState = {
  loot: EMPTY_LOOT_HERE,
  markOf: () => undefined,
  mobUpgradeOf: () => undefined,
  hasDump: false,
  ready: false
}

export const ZoneLootHereContext = createContext<ZoneLootHereState>(EMPTY_ZONE_LOOT_HERE)

/** What the Zone page knows of its loot (the context's value). */
export function useZoneLoot(): ZoneLootHereState {
  return useContext(ZoneLootHereContext)
}

/** A pack mob's key from a name as the catalog writes it: the overlay's fold (zoneLootBuild.ts), first of a slashed pair. */
export const packMobKey = (name: string): string => supplyMobKey(name.split(' / ')[0])

/** The zone's pack from main, asked once per zone (main keeps the last few); null while it is on the way. */
function useZonePack(zone: string | null): ZoneLootPack | null {
  const [pack, setPack] = useState<{ zone: string; pack: ZoneLootPack } | null>(null)
  // The era scope moves the pack's out-of-era marks (main/zoneLootPack.ts): ask again.
  const era = useMetVersion()
  useEffect(() => {
    if (zone === null) return
    let alive = true
    void window.eq.getZoneLoot(zone).then(
      (p) => {
        if (alive) setPack({ zone, pack: p })
      },
      () => undefined
    )
    return () => {
      alive = false
    }
  }, [zone, era])
  return pack !== null && pack.zone === zone ? pack.pack : null
}

/** The pack's mobs the Maps Era chip lists here: the in-era catalog rows of the zone, by the pack's mob key. */
function useShownMobs(zone: string | null): ReadonlySet<string> {
  const era = useMapsEra()
  useMetVersion()
  const met = metVersion()
  return useMemo(() => {
    void met // the log's evidence moves the era verdicts `mobCountsInEra` reads
    if (zone === null) return new Set<string>()
    const view = onScreenView(zone, era)
    return new Set(mobsInZone(zone, MOB_CATALOG, (m) => mobCountsInEra(m, view)).map((m) => packMobKey(m.name)))
  }, [zone, era, met])
}

/** The whole derivation (file header). */
export function useZoneLootHere(zone: string | null): ZoneLootHereState {
  const pack = useZonePack(zone)
  const shown = useShownMobs(zone)
  const wishlist = useWishlist().list
  const wished = useMemo(() => new Set(wishlist.entries.map((e) => e.itemKey)), [wishlist.entries])
  const upgrades = useWornUpgrades()
  const look = useMemo<LootHereLookups>(() => ({ upgrade: (key) => upgrades.of(key), wished }), [upgrades, wished])
  const loot = useMemo(() => (pack === null ? EMPTY_LOOT_HERE : buildLootHere(pack.mobs, (m) => shown.has(m.key), look)), [pack, shown, look])
  return useMemo(() => {
    const markOf = (item: string): LootMarks | undefined => {
      const m = marksOf(sourceItemKey(item), item, look)
      return Object.keys(m).length === 0 ? undefined : m
    }
    return {
      loot,
      markOf,
      mobUpgradeOf: (mob) => loot.mobUpgrade.get(packMobKey(mob)),
      hasDump: upgrades.hasDump,
      ready: pack !== null && upgrades.ready
    }
  }, [loot, look, upgrades.hasDump, upgrades.ready, pack])
}

/**
 * THE WORK, OFF THE MAP'S RENDER PATH (file header): renders nothing; hands each new answer to `onState`. Memoized on
 * its two props, so a pan frame of the map never reaches the Best in slot sheet.
 */
export const ZoneLootHereSource = memo(function ZoneLootHereSource({ zone, onState }: { zone: string | null; onState: (s: ZoneLootHereState) => void }): null {
  const state = useZoneLootHere(zone)
  useEffect(() => {
    onState(state)
  }, [state, onState])
  return null
})
