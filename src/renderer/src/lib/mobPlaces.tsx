// lib/mobPlaces.ts — the place chips' lookup for a dropper: open world, Dungeon Crawl, raid (shared/mobPlace.ts says
// how). Built for an open hover: the player's loot history folded by corpse once per snapshot (and crawl runs), the
// raid roster and the catalog once per window.

import { useMemo, type JSX } from 'react'
import { perObject } from '@shared/gapMemo'
import { mobPlaces, seenPlacesByMob, type MobPlaces } from '@shared/mobPlace'
import { mobKey, raidFactsOf, type RaidFacts } from '@shared/planner/itemSupply'
import type { LootEvent } from '@shared/types'
import { getBossData } from '../data'
import { useLootHistory } from '../features/loot/useLootHistory'
import { catalogMob } from './itemSources'
import { useCrawlStays } from './lootedByYou'
import { PlaceChips } from './PlaceChips'

let ROSTER: RaidFacts | null = null
const roster = (): RaidFacts => (ROSTER ??= raidFactsOf(getBossData().targets))

/** One fold per (history, crawl runs) pair: the corpse map changes only when either does. */
const seenFor = perObject((history: readonly LootEvent[]) => perObject((crawls: ReadonlySet<number>) => seenPlacesByMob(history, crawls)))

/** `(mob) => its places`, for every source line an open hover draws. */
export function useMobPlaces(): (mob: string) => MobPlaces {
  const history = useLootHistory()
  const crawls = useCrawlStays()
  return useMemo(() => {
    const seen = seenFor(history)(crawls)
    return (mob: string) => mobPlaces(mob, { mob: catalogMob(mob), roster: roster(), seen: seen.get(mobKey(mob)) })
  }, [history, crawls])
}

/** A dropper's place chips, after its source line; nothing for a mob nothing places. */
export function MobPlaceChips({ mob }: { mob: string }): JSX.Element | null {
  const at = useMobPlaces()(mob)
  return <PlaceChips places={at.places} titles={at.titles} />
}
