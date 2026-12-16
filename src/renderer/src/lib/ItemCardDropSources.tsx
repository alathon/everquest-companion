import { useMemo, type JSX } from 'react'
import { Box, Typography } from '@mui/material'
import type { ItemKnowledge } from '@shared/types'
import { EQ_ITEM_COLORS } from './ItemWindow'
import { mergeItemSources, sourceItemKey, sourcesFor } from './itemSources'

/** Local catalog sources, independent of quest uses and personal loot history. Mount only in an open card. */
export function ItemCardDropSources({ item, dropsFrom, maxListed }: {
  item: string
  dropsFrom?: ItemKnowledge['dropsFrom']
  maxListed: number
}): JSX.Element | null {
  const sources = useMemo(
    () => mergeItemSources(sourcesFor(sourceItemKey(item)), dropsFrom),
    [item, dropsFrom]
  )
  if (sources.length === 0) return null
  const shown = sources.slice(0, maxListed)
  return (
    <Box data-testid="item-card-drop-sources" sx={{ mt: 0.75, pt: 0.6, borderTop: '1px solid rgba(255,255,255,0.12)' }}>
      <Typography component="div" sx={{ color: EQ_ITEM_COLORS.label, fontSize: 11, lineHeight: 1.4 }}>
        Dropped by (wiki/database):
      </Typography>
      {shown.map((source) => (
        <Typography key={`${source.mobPage ?? ''}:${source.mob}`} component="div"
          sx={{ color: EQ_ITEM_COLORS.text, fontSize: 11, lineHeight: 1.4, mt: 0.25 }}>
          {source.mob}
          {source.zones.length > 0 && (
            <Box component="span" sx={{ color: EQ_ITEM_COLORS.label }}> · {source.zones.join(', ')}</Box>
          )}
        </Typography>
      ))}
      {sources.length > shown.length && (
        <Typography component="div" sx={{ color: EQ_ITEM_COLORS.label, fontSize: 11, lineHeight: 1.4 }}>
          +{sources.length - shown.length} more
        </Typography>
      )}
    </Box>
  )
}
