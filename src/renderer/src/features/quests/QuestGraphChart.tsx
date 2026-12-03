// quests/QuestGraphChart.tsx — the step graph (the mockup's `renderGraph`): node buttons placed over an
// SVG of curved edges, from layoutQuestGraph. Full height, no inner vertical scroll (requirement: the
// chart extends as far down as it needs); it scrolls sideways only when the layout is wider than the
// pane. A "Used by" column right of the reward opens the quests that need it.

import { type JSX, type RefObject, memo, useEffect, useMemo, useRef } from 'react'
import { Box } from '@mui/material'
import type { QuestGraph, QuestNodeState } from '@shared/quests/questGraphTypes'
import { layoutQuestGraph, type QuestLayout, type QuestLayoutEdge, type QuestLayoutUsed } from '@shared/quests/questLayout'
import { planDots, questTabOrder, scrollToShow } from '@shared/quests/questGraphView'
import type { QuestColors } from './questColors'
import { QuestGraphBubbles } from './QuestGraphBubbles'
import { QuestGraphNodeBox } from './QuestGraphNode'
import { useQuestMarkColors } from './questMarkColors'
import { useGraphMarks } from './questMarksUi'
import { QUEST_PANEL_ROOM, useQuestPanelView } from './questPanelContext'

export interface QuestGraphChartProps {
  graph: QuestGraph
  /** the pane's inner width (0 until measured) */
  width: number
  grouped: boolean
  usedBy: readonly string[]
  usedByName: (page: string) => string
  plan: readonly string[] | undefined
  colors: QuestColors
  onNode: (key: string) => void
  onOpenQuest: (page: string) => void
}

const SATISFIED = new Set<QuestNodeState>(['done', 'held', 'met'])

function edgePath(e: QuestLayoutEdge): string {
  if (e.kind === 'usedBy') return `M${String(e.x1)} ${String(e.y1)} C${String(e.x1 + 14)} ${String(e.y1)} ${String(e.x2 - 14)} ${String(e.y2)} ${String(e.x2)} ${String(e.y2)}`
  const mx = (e.x1 + e.x2) / 2
  return `M${String(e.x1)} ${String(e.y1)} C${String(mx)} ${String(e.y1)} ${String(mx)} ${String(e.y2)} ${String(e.x2)} ${String(e.y2)}`
}

function Edges({ edges, graph, colors: c, width, height }: { edges: readonly QuestLayoutEdge[]; graph: QuestGraph; colors: QuestColors; width: number; height: number }): JSX.Element {
  const stroke = (e: QuestLayoutEdge): string => {
    if (e.kind === 'usedBy') return c.edgeUsed
    const kid = graph.byKey.get(e.from)
    return kid !== undefined && SATISFIED.has(kid.state) ? c.edgeDone : c.edge
  }
  return (
    <svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none' }} aria-hidden>
      {edges.map((e) => (
        <path key={`${e.from}>${e.to}`} d={edgePath(e)} fill="none" stroke={stroke(e)} strokeWidth={1.5} strokeDasharray={e.kind === 'usedBy' ? '4 3' : undefined} />
      ))}
    </svg>
  )
}

function UsedByBox({ u, name, colors: c, onOpen }: { u: QuestLayoutUsed; name: string; colors: QuestColors; onOpen: (page: string) => void }): JSX.Element {
  const line = { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as const
  return (
    <Box
      component="button"
      type="button"
      onClick={() => onOpen(u.page)}
      aria-label={`Used by ${name}: open that quest`}
      title={name}
      data-testid="quest-used-by"
      data-page={u.page}
      sx={{
        position: 'absolute',
        left: u.x,
        top: u.y,
        width: u.w,
        height: u.h,
        boxSizing: 'border-box',
        border: `1px solid ${c.gold}`,
        boxShadow: `inset 0 0 0 2px ${c.ground}, inset 0 0 0 3px ${c.gold}73`,
        borderRadius: '7px',
        bgcolor: c.paper,
        color: 'text.primary',
        font: 'inherit',
        textAlign: 'left',
        px: 1,
        py: '5px',
        m: 0,
        cursor: 'pointer',
        '&:focus-visible': { outline: `2px solid ${c.gold}`, outlineOffset: '1px' }
      }}
    >
      <Box sx={{ ...line, fontSize: 11, lineHeight: '16px', color: 'text.secondary' }}>Used by</Box>
      <Box sx={{ ...line, fontSize: 13, lineHeight: '19px', fontWeight: 600 }}>{name}</Box>
      <Box sx={{ ...line, fontSize: 11, lineHeight: '16px', color: 'text.secondary' }}>open quest</Box>
    </Box>
  )
}

/** On a panel opening on a node, scroll the pane so that node sits left of the panel. */
function useKeepInView(pane: RefObject<HTMLDivElement | null>, lay: QuestLayout, nodeKey: string | null): void {
  useEffect(() => {
    const el = pane.current
    const box = nodeKey === null ? undefined : lay.byKey.get(nodeKey)
    if (el === null || box === undefined) return
    const r = el.getBoundingClientRect()
    const wide = window.innerWidth >= 600
    const panelLeft = wide ? window.innerWidth - QUEST_PANEL_ROOM : Number.POSITIVE_INFINITY
    el.scrollLeft = scrollToShow({ boxX: box.x, boxW: box.w, scrollLeft: el.scrollLeft, paneLeft: r.left, paneRight: r.right, panelLeft })
  }, [pane, lay, nodeKey])
}

export const QuestGraphChart = memo(function QuestGraphChart(p: QuestGraphChartProps): JSX.Element {
  const { graph, width, grouped, usedBy, colors: c } = p
  const lay = useMemo(() => layoutQuestGraph(graph, { availWidth: width > 0 ? width - 2 : 1000, grouped, usedBy }), [graph, width, grouped, usedBy])
  const order = useMemo(() => questTabOrder(lay), [lay])
  const pane = useRef<HTMLDivElement>(null)
  const panel = useQuestPanelView()
  const marks = useGraphMarks(graph)
  const markColors = useQuestMarkColors()
  useKeepInView(pane, lay, panel.nodeKey)
  // with the panel open, room on the right so the last column can scroll clear of it
  const room = panel.open && lay.width > width - QUEST_PANEL_ROOM ? QUEST_PANEL_ROOM : 0
  return (
    <Box ref={pane} data-testid="quest-graph" sx={{ overflowX: 'auto', overflowY: 'hidden', border: 1, borderColor: 'divider', borderRadius: 2, bgcolor: c.ground }}>
      <Box sx={{ position: 'relative', width: lay.width + room, height: lay.height }}>
        <QuestGraphBubbles bubbles={lay.bubbles} width={lay.width} height={lay.height} colors={c} />
        <Edges edges={lay.edges} graph={graph} colors={c} width={lay.width} height={lay.height} />
        {order.map((key) => {
          const n = graph.byKey.get(key)
          const box = lay.byKey.get(key)
          if (n === undefined || box === undefined) return null
          const mk = marks.get(key)
          return <QuestGraphNodeBox key={key} node={n} box={box} colors={c} markColors={markColors} {...(mk === undefined ? {} : { marks: mk })} dots={planDots(n.qs, p.plan)} plan={p.plan} onClick={p.onNode} />
        })}
        {lay.usedBy.map((u) => (
          <UsedByBox key={u.page} u={u} name={p.usedByName(u.page)} colors={c} onOpen={p.onOpenQuest} />
        ))}
      </Box>
    </Box>
  )
})
