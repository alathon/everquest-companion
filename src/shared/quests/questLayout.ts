// shared/quests/questLayout.ts — pure geometry for the quest graph (the mockup's `layout` + `renderGraph`).
//
// Layered left to right: column = maxDepth - depth, so what to do first is on the left and the reward on
// the right. Rows come from the leaves (a parent sits at the mean of its kids), then each column is
// pushed apart so no two nodes share a spot. An optional "used by" column sits right of the root. Zone
// bubbles (grouped mode) are in questBubbles.ts; rows and columns are spaced wider than two bubble
// paddings there, so padded boxes never meet.

import { zoneBubbles, type BubbleMetrics, type QuestBubble } from './questBubbles'
import type { QuestGraphNode } from './questGraphTypes'

export type { QuestBubble, QuestBubbleRect, Rect } from './questBubbles'

/** What the layout reads of a graph (the property tests build these by hand). */
export interface LayoutGraph {
  nodes: readonly Pick<QuestGraphNode, 'key' | 'kids' | 'col' | 'zone'>[]
  roots: readonly string[]
  maxDepth: number
}

export interface QuestLayoutOptions {
  /** draw zone bubbles (and sort kids by zone so same-zone steps sit together) */
  grouped?: boolean
  /** quest pages that need this quest's reward: a column right of the root */
  usedBy?: readonly string[]
  /** the width the graph may take before it scrolls sideways (default 1000) */
  availWidth?: number
  /** node box (default 176 x 66: three fixed-height lines, padding and border, 3px slack) */
  nodeW?: number
  nodeH?: number
  /** bubble padding at the sides and bottom (8) and the label band on top (22) */
  bubblePad?: number
  bubbleTop?: number
  /** outer padding (14) and the widest column step (204) */
  pad?: number
  colMax?: number
}

export interface QuestLayoutNode {
  key: string
  x: number
  y: number
  w: number
  h: number
  col: number
  /** fractional row: a parent sits at its kids' mean */
  row: number
}

export interface QuestLayoutUsed {
  page: string
  x: number
  y: number
  w: number
  h: number
}

export interface QuestLayoutEdge {
  /** the kid (left end) */
  from: string
  /** the parent (right end), or `used:<page>` */
  to: string
  x1: number
  y1: number
  x2: number
  y2: number
  kind: 'need' | 'usedBy'
}

export interface QuestLayout {
  width: number
  height: number
  nodes: QuestLayoutNode[]
  byKey: Map<string, QuestLayoutNode>
  usedBy: QuestLayoutUsed[]
  edges: QuestLayoutEdge[]
  bubbles: QuestBubble[]
}

type LNode = LayoutGraph['nodes'][number]

/**
 * Rows from the leaves up, with a next-free row PER COLUMN (one global leaf counter made the graph as
 * tall as its leaf count). A parent sits at its kids' mean, a leaf level with its previous sibling,
 * never above its column's next free row. Shifted so the top row is 0; grouped mode visits kids zone
 * by zone.
 */
export function assignRows(g: LayoutGraph, grouped: boolean): Map<string, number> {
  const byKey = new Map(g.nodes.map((n) => [n.key, n]))
  const row = new Map<string, number>()
  const nextFree = new Map<number, number>()
  const done = new Set<string>()
  const zKey = (k: string): string => byKey.get(k)?.zone ?? '~'
  const visit = (key: string, hint: number): void => {
    const n = byKey.get(key)
    if (!n || done.has(key)) return
    done.add(key)
    const kids = grouped ? [...n.kids].sort((a, b) => zKey(a).localeCompare(zKey(b))) : n.kids
    let h = hint
    for (const k of kids) {
      visit(k, h)
      if (row.has(k)) h = row.get(k) ?? h
    }
    const placed = n.kids.flatMap((k) => (row.has(k) ? [row.get(k) ?? 0] : []))
    const want = placed.length ? placed.reduce((s, y) => s + y, 0) / placed.length : hint
    const r = Math.max(want, nextFree.get(n.col) ?? 0)
    row.set(key, r)
    nextFree.set(n.col, r + 1)
  }
  g.roots.forEach((k) => visit(k, 0))
  g.nodes.forEach((n) => visit(n.key, 0))
  const top = row.size ? Math.min(...row.values()) : 0
  for (const [k, r] of row) row.set(k, r - top)
  pushApart(g.nodes, row)
  return row
}

/** No two nodes on one spot: within a column, each row at least one below the last. */
function pushApart(nodes: readonly LNode[], row: Map<string, number>): void {
  const cols = new Map<number, LNode[]>()
  for (const n of nodes) cols.set(n.col, [...(cols.get(n.col) ?? []), n])
  for (const c of cols.values()) {
    c.sort((a, b) => (row.get(a.key) ?? 0) - (row.get(b.key) ?? 0))
    for (let i = 1; i < c.length; i++) {
      const prev = row.get(c[i - 1].key) ?? 0
      if ((row.get(c[i].key) ?? 0) < prev + 1) row.set(c[i].key, prev + 1)
    }
  }
}

interface Metrics extends BubbleMetrics {
  RH: number
  PAD: number
  PADT: number
  CW: number
}

function metrics(o: QuestLayoutOptions, cols: number): Metrics {
  const grouped = !!o.grouped
  const NW = o.nodeW ?? 176
  const NH = o.nodeH ?? 66
  const BP = o.bubblePad ?? 8
  const BT = o.bubbleTop ?? 22
  const PAD = o.pad ?? 14
  const minGap = grouped ? 2 * BP + 8 : 14
  const fit = Math.floor(((o.availWidth ?? 1000) - PAD * 2 - NW) / Math.max(1, cols - 1))
  return {
    NW,
    NH,
    BP,
    BT,
    RH: grouped ? NH + BT + BP + 6 : NH + 12,
    PAD,
    PADT: grouped ? BT + 8 : PAD,
    CW: Math.max(NW + minGap, Math.min(o.colMax ?? 204, fit))
  }
}

/** The used-by column: centred on the root's row, kept inside the rows the graph has. */
function usedByBoxes(pages: readonly string[], at: { rootRow: number; rows: number; x: number }, m: Metrics): QuestLayoutUsed[] {
  const total = Math.max(at.rows, pages.length)
  const start = Math.max(0, Math.min(total - pages.length, Math.round(at.rootRow - (pages.length - 1) / 2)))
  return pages.map((page, i) => ({ page, x: at.x, y: m.PADT + (start + i) * m.RH, w: m.NW, h: m.NH }))
}

/** One edge per kid -> parent link: from the kid's right middle to the parent's left middle. */
function edgesOf(byKey: Map<string, QuestLayoutNode>, g: LayoutGraph): QuestLayoutEdge[] {
  const out: QuestLayoutEdge[] = []
  for (const src of g.nodes) {
    const parent = byKey.get(src.key)
    for (const k of src.kids) {
      const kid = byKey.get(k)
      if (!kid || !parent) continue
      out.push({ from: k, to: src.key, x1: kid.x + kid.w, y1: kid.y + kid.h / 2, x2: parent.x, y2: parent.y + parent.h / 2, kind: 'need' })
    }
  }
  return out
}

/** Lay the graph out: node boxes, edges, used-by boxes, zone bubbles, total size. */
export function layoutQuestGraph(g: LayoutGraph, o: QuestLayoutOptions = {}): QuestLayout {
  const usedPages = o.usedBy ?? []
  const row = assignRows(g, !!o.grouped)
  const rows = Math.max(0, ...row.values()) + 1
  const m = metrics(o, g.maxDepth + 1 + (usedPages.length ? 1 : 0))
  const nodes = g.nodes.map((n) => {
    const r = row.get(n.key) ?? 0
    return { key: n.key, x: m.PAD + n.col * m.CW, y: m.PADT + r * m.RH, w: m.NW, h: m.NH, col: n.col, row: r }
  })
  const byKey = new Map(nodes.map((n) => [n.key, n]))
  const root = g.roots.length ? byKey.get(g.roots[0]) : undefined
  const usedBy = usedByBoxes(usedPages, { rootRow: root?.row ?? 0, rows, x: m.PAD + (g.maxDepth + 1) * m.CW }, m)
  const edges = edgesOf(byKey, g)
  if (root) {
    for (const u of usedBy) {
      edges.push({ from: root.key, to: 'used:' + u.page, x1: root.x + root.w, y1: root.y + root.h / 2, x2: u.x, y2: u.y + u.h / 2, kind: 'usedBy' })
    }
  }
  const cols = g.maxDepth + 1 + (usedPages.length ? 1 : 0)
  const width = m.PAD * 2 + (cols - 1) * m.CW + m.NW
  const height = m.PADT + Math.max(rows, usedPages.length) * m.RH - (m.RH - m.NH) + m.PAD + m.BP
  const zones = new Map(g.nodes.map((n) => [n.key, n.zone]))
  const bubbles = o.grouped ? zoneBubbles(nodes, zones, usedBy, m) : []
  return { width, height, nodes, byKey, usedBy, edges, bubbles }
}
