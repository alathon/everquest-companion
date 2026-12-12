// bosses/useBossFacts.ts — one boss as every surface of the board reads it: the catalog facts (raidIntel.ts),
// the drops it shows (bossDrops.ts), and the marks they make for YOU - the quests that need it, the ones
// offered to one of your classes (the gold i), and the drops on your wish list (the gold star). One hook,
// so a row, a tile, the panel and the Tile summary say the same thing.

import { useMemo } from 'react'
import type { RaidTarget } from '@shared/types'
import { hasWish } from '@shared/planner/wishlist'
import type { ClassAbbr } from '@shared/classCombo'
import { sourceItemKey } from '../../lib/itemSources'
import { useCurrentClasses } from '../profiles/ClassComboData'
import { useWishlist } from '../wishlist/useWishlist'
import { useBossDrops, type ShownDrops } from './bossDrops'
import { bossFacts, type BossFacts, type BossIntel } from './raidIntel'
import { useRaidIntel, type RaidIntel } from './useRaidIntel'

/** The current loadout's resolved classes: "your classes" for the gold i and the blue loot names. */
export function useMyClasses(): readonly ClassAbbr[] {
  return useCurrentClasses()
}

/** The wish list as a predicate over item names (false until the list has loaded). */
export function useIsWished(): (item: string) => boolean {
  const wishlist = useWishlist()
  return useMemo(() => (item: string) => wishlist.ready && hasWish(wishlist.list, sourceItemKey(item)), [wishlist])
}

export interface BossView {
  raid: RaidIntel
  intel: BossIntel
  drops: ShownDrops
  facts: BossFacts
}

/** One boss, read once for every surface; null until the catalogs have loaded. */
export function useBossFacts(target: RaidTarget): BossView | null {
  const raid = useRaidIntel()
  const intel = raid?.of(target)
  const drops = useBossDrops(intel?.page, intel?.drops)
  const mine = useMyClasses()
  const isWished = useIsWished()
  return useMemo(() => {
    if (!raid || !intel) return null
    const facts = bossFacts(intel, drops.shown, { byItem: raid.byItem, classesOf: raid.classesOf, mine, isWished })
    return { raid, intel, drops, facts }
  }, [raid, intel, drops, mine, isWished])
}
