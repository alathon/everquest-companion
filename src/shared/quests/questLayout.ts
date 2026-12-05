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
  /** the next quests in the chain (shared/quests/questNextChain.ts), each beside the final steps it
   *  comes from; wins over `usedBy` */
  next?: readonly { page: string; from: readonly string[]; via?: readonly string[]; more?: number }[]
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
  /** '' on a "+N more" box */
  page: string
  x: number
  y: number
  w: number
  h: number
  /** the root keys its edges come from */
  from: string[]
  /** a "+N more" box: how many more */
  more?: number
  /** the source quest it comes from first (a "+N more" box opens that source's rest) */
  via?: string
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
 * Grouped mode's kid order: the kids of the parent's own zone FIRST, so the first one sits on the
 * parent's row and the zone's run reads as one level line, then the others zone by zone (zoneless
 * last), so same-zone siblings stay side by side. (Measured on the 913 quest pages, 2026-12-04: own
 * kids first gave fewer bubble pieces and a lower total height than own kids in the middle or last.)
 */
function zoneOrder(n: LNode, byKey: ReadonlyMap<string, LNode>): string[] {
  const zone = (k: string): string | undefined => byKey.get(k)?.zone
  const own = n.zone ? n.kids.filter((k) => zone(k) === n.zone) : []
  const others = n.kids.filter((k) => !own.includes(k))
  // zoneless last, then a plain code-unit compare (Intl collation sorts punctuation before letters)
  const zKey = (k: string): [number, string] => [zone(k) ? 0 : 1, zone(k) ?? '']
  others.sort((x, y) => {
    const [a, b] = [zKey(x), zKey(y)]
    return a[0] - b[0] || (a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0)
  })
  return [...own, ...others]
}

/**
 * Grouped mode's parent row from its own zone's kids' rows: their mean while some kid sits within half
 * a row of it (a bubble bridge needs the two boxes to overlap that much), else the row of the kid
 * nearest the mean; `all` (the mean of every kid) when it has none.
 */
function wantRow(own: readonly number[], all: number): number {
  if (own.length === 0) return all
  const mean = own.reduce((s, y) => s + y, 0) / own.length
  const near = own.reduce((b, y) => (Math.abs(y - mean) < Math.abs(b - mean) ? y : b))
  return Math.abs(near - mean) <= 0.5 ? mean : near
}

/** The most rows grouped mode moves a sub-tree down to keep a zone's line level (`assignRows`). */
const MAX_SHIFT = 2

/**
 * Rows from the leaves up, with a next-free row PER COLUMN (one global leaf counter made the graph as
 * tall as its leaf count). A parent sits at its kids' mean, a leaf level with its previous sibling,
 * never above its column's next free row. Shifted so the top row is 0.
 *
 * Grouped mode (zone bubbles) keeps each zone's run in one piece where the order allows (owner,
 * 2026-12-04: a same-zone feeder a row off the step it feeds broke the bubble): kids go in
 * `zoneOrder`; a parent sits by its OWN zone's kids when it has any (`wantRow`); and when its
 * column's next free row pushes such a parent at most `MAX_SHIFT` rows below them, the sub-tree just
 * laid out for it moves down with it, so the zone's line stays level. That sub-tree holds the newest
 * nodes of each of its columns, so moving it down never meets a node. Columns (the dependency order)
 * never change.
 */
export function assignRows(g: LayoutGraph, grouped: boolean): Map<string, number> {
  const byKey = new Map(g.nodes.map((n) => [n.key, n]))
  const row = new Map<string, number>()
  const nextFree = new Map<number, number>()
  const done = new Set<string>()
  /** placement order (and each key's place in it): a visit's sub-tree is a slice of it */
  const laid: string[] = []
  const at = new Map<string, number>()
  const rowsOf = (keys: readonly string[]): number[] => keys.flatMap((k) => (row.has(k) ? [row.get(k) ?? 0] : []))
  const meanOf = (keys: readonly string[]): number | undefined => {
    const ys = rowsOf(keys)
    return ys.length ? ys.reduce((s, y) => s + y, 0) / ys.length : undefined
  }
  /**
   * Grouped mode's row for `n`, whose sub-tree was laid from `start` on: by its own zone's kids, and
   * when its column's next free row is below that, the sub-tree moves down to meet it. Only for an
   * own kid laid in this visit, and only a short way: a long move stacked up through deep chains
   * (Warrior Pike Quests grew 2.8x tall).
   */
  const keepLevel = (n: LNode, start: number, hint: number): number => {
    const own = n.zone ? n.kids.filter((k) => byKey.get(k)?.zone === n.zone) : []
    const wantOf = (): number => wantRow(rowsOf(own), meanOf(n.kids) ?? hint)
    const want = wantOf()
    const d = (nextFree.get(n.col) ?? 0) - want
    if (d <= 0 || d > MAX_SHIFT || !own.some((k) => (at.get(k) ?? -1) >= start)) return want
    for (const k of laid.slice(start)) {
      const r = (row.get(k) ?? 0) + d
      row.set(k, r)
      const c = byKey.get(k)?.col ?? 0
      nextFree.set(c, Math.max(nextFree.get(c) ?? 0, r + 1))
    }
    return wantOf()
  }
  const visit = (key: string, hint: number): void => {
    const n = byKey.get(key)
    if (!n || done.has(key)) return
    done.add(key)
    const kids = grouped ? zoneOrder(n, byKey) : n.kids
    const start = laid.length
    let h = hint
    for (const k of kids) {
      visit(k, h)
      if (row.has(k)) h = row.get(k) ?? h
    }
    const want = grouped ? keepLevel(n, start, hint) : (meanOf(n.kids) ?? hint)
    const r = Math.max(want, nextFree.get(n.col) ?? 0)
    row.set(key, r)
    nextFree.set(n.col, r + 1)
    at.set(key, laid.length)
    laid.push(key)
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

type NextLink = NonNullable<QuestLayoutOptions['next']>[number]

/**
 * The next-quest column: each source's boxes as one block centred on the mean row of the final steps
 * they come from (a shared box at the mean of all its sources), blocks in row order, each pushed below
 * the one above so none overlap, kept inside the rows the graph has where they fit.
 */
function usedByBoxes(links: readonly NextLink[], at: { rowOf: (key: string) => number | undefined; rows: number; x: number }, m: Metrics): QuestLayoutUsed[] {
  const blocks = new Map<string, { want: number; links: NextLink[] }>()
  for (const l of links) {
    const rows = l.from.map(at.rowOf).filter((r): r is number => r !== undefined)
    if (rows.length === 0) continue
    const want = rows.reduce((a, b) => a + b, 0) / rows.length
    const k = l.from.join('|')
    const b = blocks.get(k)
    if (b) b.links.push(l)
    else blocks.set(k, { want, links: [l] })
  }
  const total = Math.max(at.rows, links.length)
  const out: QuestLayoutUsed[] = []
  let next = 0
  for (const b of [...blocks.values()].sort((a, c) => a.want - c.want)) {
    const start = Math.max(next, Math.max(0, Math.min(total - b.links.length, Math.round(b.want - (b.links.length - 1) / 2))))
    b.links.forEach((l, i) => out.push({ page: l.page, x: at.x, y: m.PADT + (start + i) * m.RH, w: m.NW, h: m.NH, from: [...l.from], ...(l.more === undefined ? {} : { more: l.more }), ...(l.via?.[0] === undefined ? {} : { via: l.via[0] }) }))
    next = start + b.links.length
  }
  return out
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
  const root0 = g.roots[0]
  const usedPages: readonly NextLink[] = o.next ?? (root0 === undefined ? [] : (o.usedBy ?? []).map((page) => ({ page, from: [root0] })))
  const row = assignRows(g, !!o.grouped)
  const rows = Math.max(0, ...row.values()) + 1
  const m = metrics(o, g.maxDepth + 1 + (usedPages.length ? 1 : 0))
  const nodes = g.nodes.map((n) => {
    const r = row.get(n.key) ?? 0
    return { key: n.key, x: m.PAD + n.col * m.CW, y: m.PADT + r * m.RH, w: m.NW, h: m.NH, col: n.col, row: r }
  })
  const byKey = new Map(nodes.map((n) => [n.key, n]))
  const usedBy = usedByBoxes(usedPages, { rowOf: (k) => byKey.get(k)?.row, rows, x: m.PAD + (g.maxDepth + 1) * m.CW }, m)
  const edges = edgesOf(byKey, g)
  for (const u of usedBy) {
    for (const k of u.from) {
      const root = byKey.get(k)
      if (root) edges.push({ from: root.key, to: 'used:' + (u.page === '' ? `more:${k}` : u.page), x1: root.x + root.w, y1: root.y + root.h / 2, x2: u.x, y2: u.y + u.h / 2, kind: 'usedBy' })
    }
  }
  const cols = g.maxDepth + 1 + (usedBy.length ? 1 : 0)
  const width = m.PAD * 2 + (cols - 1) * m.CW + m.NW
  const usedRows = usedBy.length === 0 ? 0 : Math.max(...usedBy.map((u) => (u.y - m.PADT) / m.RH)) + 1
  const height = m.PADT + Math.max(rows, usedRows) * m.RH - (m.RH - m.NH) + m.PAD + m.BP
  const zones = new Map(g.nodes.map((n) => [n.key, n.zone]))
  const bubbles = o.grouped ? zoneBubbles(nodes, zones, usedBy, m) : []
  return { width, height, nodes, byKey, usedBy, edges, bubbles }
}
