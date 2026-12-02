// quests/QuestGraphBubbles.tsx — Group by zone: a tinted bubble under each run of same-zone steps,
// drawn from the layout's bubbles (questBubbles.ts keeps them apart and gives each label its own band).
// Two opaque layers, an outline then the fill, so a bubble's pieces overlap without a seam.

import { type JSX, memo } from 'react'
import { Box } from '@mui/material'
import type { QuestBubble } from '@shared/quests/questLayout'
import { mixHex, zoneTintIndex } from '@shared/quests/questGraphView'
import type { QuestColors } from './questColors'

export interface QuestGraphBubblesProps {
  bubbles: readonly QuestBubble[]
  width: number
  height: number
  colors: QuestColors
}

export const zoneTint = (c: QuestColors, zone: string): string => c.zone[zoneTintIndex(zone, c.zone.length)]

export const QuestGraphBubbles = memo(function QuestGraphBubbles({ bubbles, width, height, colors: c }: QuestGraphBubblesProps): JSX.Element | null {
  if (bubbles.length === 0) return null
  return (
    <>
      <svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }} data-testid="quest-bubbles" data-count={bubbles.length} aria-hidden>
        {bubbles.map((b, bi) =>
          b.rects.map((r, i) => (
            <rect key={`o${String(bi)}-${String(i)}`} x={r.x1 - 1} y={r.y1 - 1} width={r.x2 - r.x1 + 2} height={r.y2 - r.y1 + 2} rx={r.node ? 13 : 0} fill={mixHex(c.ground, zoneTint(c, b.zone), 0.5)} />
          ))
        )}
        {bubbles.map((b, bi) =>
          b.rects.map((r, i) => (
            <rect key={`f${String(bi)}-${String(i)}`} x={r.x1} y={r.y1} width={r.x2 - r.x1} height={r.y2 - r.y1} rx={r.node ? 12 : 0} fill={mixHex(c.ground, zoneTint(c, b.zone), 0.1)} />
          ))
        )}
      </svg>
      {bubbles.map((b, bi) => (
        <Box
          key={`l${String(bi)}`}
          component="span"
          data-testid="quest-bubble-label"
          sx={{ position: 'absolute', left: b.label.x, top: b.label.y, maxWidth: b.label.maxWidth, fontSize: 11, lineHeight: '15px', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', pointerEvents: 'none', color: zoneTint(c, b.zone) }}
        >
          {b.zone}
        </Box>
      ))}
    </>
  )
})
