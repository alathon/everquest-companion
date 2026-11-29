// leveling/guide/useGuideWishes.ts — the character's wishlist as drop zones for the guide: each
// wished item's sources from the mob catalog (`sourcesFor`, the index the wish route reads), keyed
// by zone through zones.ts so a wiki spelling meets the game's printed name.

import { useMemo } from 'react'
import { wishZoneIndex, type WishIndex } from '@shared/levelingGuideZones'
import { useWishlist } from '../../wishlist/useWishlist'
import { sourcesFor } from '../../../lib/itemSources'

export function useGuideWishes(): WishIndex {
  const { list } = useWishlist()
  return useMemo(() => wishZoneIndex(list.entries.map((e) => ({ item: e.name, sources: sourcesFor(e.itemKey) }))), [list.entries])
}
