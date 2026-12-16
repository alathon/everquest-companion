// lib/ItemCardDropSources.tsx - WHO DROPS IT, on the shared item card (PR #36, alathon): the wiki's and the mob
// database's droppers, beside the player's own "You looted it" (lootedByYou.tsx) and whether or not the item has a use.
// The words are the Gear tab's (`shared/planner/sourceText.ts`) and so are the Open world / Raid chips. Mount only inside
// an open card: the lookup is one read of the window's source index.

import { useMemo, type JSX } from 'react'
import type { ItemKnowledge } from '@shared/types'
import { cardDrops } from '../../../shared/planner/sourceText'
import { CardSection, MoreLine, TEXT_STYLE } from './hoverCards'
import { sourceItemKey, sourcesFor } from './itemSources'
import { MobPlaceChips } from './mobPlaces'

/** The item card's own text size (KnownItemTooltip's uses and recipes). */
const LINE_STYLE: React.CSSProperties = { ...TEXT_STYLE, fontSize: 11 }

export function ItemCardDropSources({ item, dropsFrom, maxListed }: {
  item: string
  dropsFrom?: ItemKnowledge['dropsFrom']
  maxListed: number
}): JSX.Element | null {
  const drops = useMemo(() => cardDrops(sourcesFor(sourceItemKey(item)), dropsFrom, maxListed), [item, dropsFrom, maxListed])
  if (drops.total === 0) return null
  return (
    <div data-testid="item-card-drop-sources">
      <CardSection label="Dropped by (wiki/database):">
        {drops.lines.map((line) => (
          <div key={line.text} style={LINE_STYLE}>
            {line.text}
            <MobPlaceChips mob={line.mob} />
          </div>
        ))}
        <MoreLine total={drops.total} shown={drops.lines.length} />
      </CardSection>
    </div>
  )
}
