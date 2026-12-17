// quests/questEdgePath.ts - one graph line as an SVG path: a step's curve, or the flatter one to a "Next" box. The plain
// lines (QuestGraphChart.tsx) and the lit ones over them (QuestGraphHover.tsx) are the same curve.

import type { QuestLayoutEdge } from '@shared/quests/questLayout'

export function questEdgePath(e: QuestLayoutEdge): string {
  if (e.kind === 'usedBy') return `M${String(e.x1)} ${String(e.y1)} C${String(e.x1 + 14)} ${String(e.y1)} ${String(e.x2 - 14)} ${String(e.y2)} ${String(e.x2)} ${String(e.y2)}`
  const mx = (e.x1 + e.x2) / 2
  return `M${String(e.x1)} ${String(e.y1)} C${String(mx)} ${String(e.y1)} ${String(mx)} ${String(e.y2)} ${String(e.x2)} ${String(e.y2)}`
}
