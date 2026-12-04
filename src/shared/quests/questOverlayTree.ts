// shared/quests/questOverlayTree.ts — the Quests overlay's "Next" sort as the plan's step tree (owner,
// 2026-12-02: "I meant a tree view list, with indented substeps"), drawn in DOING order (owner, the same
// day, on the first tree: "Ready should HIDE quests that are not doable"; "This tree view makes me feel
// like I need to do 3 things before I can do the 500 platinum turn-in"). Pure. Two halves, so the
// overlay window still derives nothing from the graph:
//
//   questOverlayTree      (main window, the publisher) the plan as tree rows, built from the SAME tree
//                         the tab's List view draws (`questTree`, one `shown` set across the plan's
//                         quests, so a shared step is expanded once and "(shown above)" after): a header
//                         row per planned quest, then its final hand-in, then under each step the steps
//                         that feed it, with their depth. A finished sub-tree is left out whole
//                         (`questFinishedTrees`). Faction gates are not rows (they are the
//                         step's needs mark).
//   questOverlayTreeView  (the overlay window) turns that round: per quest, a step's feeders BEFORE it
//                         (post-order), the final hand-in last, a quiet "then" line after each run of rows
//                         that feed one step. This zone, then Ready, then Focus pick the steps; no greyed
//                         ancestors are drawn (the "then" line is the context).

import type { QuestGraph, QuestGraphNode } from './questGraphTypes'
import { questTree, QUEST_TREE_MAX_LEVEL, type QuestTreeItem } from './questGraphView'
import { questFinishedTrees } from './questHide'
import { questNodeFinished } from './questLegend'
import type { QuestOverlayRow } from './questOverlay'
import { questFocusRows, questOverlayRowReady, questRowHere } from './questOverlayView'

export type QuestOverlayTreeKind = 'quest' | 'step' | 'context' | 'repeat'

/** One row of the published tree. A `step` row's words, box and marks are its `QuestOverlayRow` (same key). */
export interface QuestOverlayTreeRow {
  /** the graph node key; `q:<page>` on a quest header */
  key: string
  kind: QuestOverlayTreeKind
  /** 0 a quest header; a step 1 + its depth under the quest's final step, one level per depth (an only
   *  child is indented too, unlike the tab's List view: at the overlay's size a chain must read as one),
   *  capped at 1 + QUEST_TREE_MAX_LEVEL */
  level: number
  /** the true nesting (0 the header, 1 the final step, ...), uncapped: what is under what. Absent in a
   *  row from before it existed: `level` stands in */
  depth?: number
  /** the planned quest it sits under (its page) */
  quest: string
  /** context, repeat and quest rows carry their own words (a step's are on its row) */
  verb?: string
  /** a context row's state (done / held / met / todo) */
  state?: QuestGraphNode['state']
  /** a quest header: its steps done and in all */
  done?: number
  total?: number
}

const isGate = (n: QuestGraphNode | undefined): boolean => n?.kind === 'gate'

/** The plan as tree rows (see the header). `rows` are the overlay's step rows (open steps and the
 *  steps ticked from the overlay this session); `quests` the plan in order. */
export function questOverlayTree(x: { graph: QuestGraph; quests: readonly { page: string; name: string }[]; rows: readonly QuestOverlayRow[] }): QuestOverlayTreeRow[] {
  const g = x.graph
  const stepKeys = new Set(x.rows.map((r) => r.key))
  // a finished sub-tree goes as a whole, except a step ticked here a moment ago. Not Hide complete's
  // keep-the-feeder rule: the overlay draws open steps only, and a hand-in's own words name all it takes
  const hidden = new Set([...questFinishedTrees(g)].filter((k) => !stepKeys.has(k)))
  const shown = new Set<string>()
  const out: QuestOverlayTreeRow[] = []
  for (const q of x.quests) {
    const mine = g.nodes.filter((n) => n.qs.includes(q.page) && !isGate(n))
    out.push({ key: `q:${q.page}`, kind: 'quest', level: 0, depth: 0, quest: q.page, verb: q.name, done: mine.filter((n) => questNodeFinished(n.state)).length, total: mine.length })
    const walk = (it: QuestTreeItem, depth: number): void => {
      const n = g.byKey.get(it.key)
      if (n === undefined || isGate(n) || hidden.has(it.key)) return
      const level = 1 + Math.min(QUEST_TREE_MAX_LEVEL, depth)
      const at = { level, depth: depth + 1, quest: q.page }
      if (it.repeat) {
        out.push({ key: it.key, kind: 'repeat', ...at, verb: n.verb })
        return
      }
      if (stepKeys.has(it.key)) out.push({ key: it.key, kind: 'step', ...at })
      else out.push({ key: it.key, kind: 'context', ...at, verb: n.verb, state: n.state })
      for (const kid of it.kids) walk(kid, depth + 1)
    }
    for (const it of questTree(g, g.questRootKeys[q.page] ?? [], shown)) walk(it, 0)
  }
  return out
}

// ---- the overlay window's view -------------------------------------------------------------------

export type QuestOverlayTreeLineKind = 'quest' | 'step' | 'repeat' | 'then'

export interface QuestOverlayTreeLine {
  kind: QuestOverlayTreeLineKind
  /** the tree row it draws (a "then" line: the step it names) */
  tree: QuestOverlayTreeRow
  /** the indent: 0 with Ready on (a flat list); with Ready off, how many levels of feeders the step has
   *  (do-first at the left edge, a step that needs the rows above it stepped in), capped */
  level: number
  /** a step: its row */
  row?: QuestOverlayRow
  /** a "then" line: the words of the step the rows above lead to */
  then?: string
  /** a quest header: folded by the player */
  collapsed?: boolean
  /** a quest header with Ready on: its steps held back */
  notReady?: number
  /** a quest header: its held-back steps are shown (the player opened them) */
  revealed?: boolean
}

export interface QuestOverlayTreeView {
  lines: QuestOverlayTreeLine[]
  /** steps Ready left out (the foot's "N more not ready") */
  hidden: number
  /** steps Focus left out */
  later: number
  /** with This zone on: open steps with no fixed zone, left out */
  noZone: number
  /** steps shown */
  shown: number
}

export interface QuestOverlayTreeOptions {
  ready: boolean
  focus: boolean
  /** This zone: keep only steps in the player's zone (`questRowHere`) */
  here?: string
  /** quest pages folded to their header */
  collapsed?: ReadonlySet<string>
  /** quest pages whose held-back steps the player opened from the header's "N not ready" (owner,
   *  2026-12-02): with Ready on, that quest shows them in place, dimmed; the others stay Ready-only */
  revealed?: ReadonlySet<string>
}

/** Which steps a switch keeps, in This zone, Ready, Focus order (Focus counts in doing order); and what
 *  each one left out. */
function pickSteps(rows: readonly QuestOverlayRow[], doing: ReadonlyMap<string, number>, o: QuestOverlayTreeOptions): { keep: Set<string>; notReady: Set<string>; noZone: number; later: number } {
  const here = o.here
  const inZone = here === undefined ? [...rows] : rows.filter((r) => questRowHere(r, here))
  const noZone = here === undefined ? 0 : rows.filter((r) => r.state !== 'done' && r.zone === undefined).length
  const ready = o.ready ? inZone.filter(questOverlayRowReady) : inZone
  const notReady = new Set(inZone.filter((r) => !ready.includes(r)).map((r) => r.key))
  const inOrder = [...ready].sort((a, b) => (doing.get(a.key) ?? Number.MAX_SAFE_INTEGER) - (doing.get(b.key) ?? Number.MAX_SAFE_INTEGER))
  const focused = o.focus ? questFocusRows(inOrder) : inOrder
  return { keep: new Set(focused.map((r) => r.key)), notReady, noZone, later: ready.length - focused.length }
}

/**
 * The tree's rows as the overlay draws them (owner, 2026-12-02, on the first tree: "Ready should HIDE
 * quests that are not doable"; "This tree view makes me feel like I need to do 3 things before I can do
 * the 500 platinum turn-in"). Per planned quest, in DOING order: a step's feeders before it, the final
 * hand-in last. After a run of rows that feed one step, a quiet "then" line names that step. Ready on:
 * only doable steps, flat, no greyed parents; a quest with nothing doable has no header (the foot still
 * counts its steps); the header says how many are held back. Ready off: every open step in place, the
 * not-ready ones dimmed, indented by how many levels of feeders they have. Focus and This zone keep only
 * their steps, with the "then" line as the context.
 */
export function questOverlayTreeView(tree: readonly QuestOverlayTreeRow[], rows: readonly QuestOverlayRow[], o: QuestOverlayTreeOptions): QuestOverlayTreeView {
  const shape = treeShape(tree)
  const pick = pickSteps(rows, doingIndex(tree, shape), o)
  const ctx: Emit = { tree, shape, byKey: new Map(rows.map((r) => [r.key, r])), keep: pick.keep, notReady: pick.notReady, o, repeats: !o.ready && !o.focus && o.here === undefined }
  const lines = shape.quests.flatMap((q) => questLines(q, ctx))
  return { lines, hidden: pick.notReady.size, later: pick.later, noZone: pick.noZone, shown: pick.keep.size }
}

const depthOf = (t: QuestOverlayTreeRow): number => t.depth ?? t.level

interface TreeShape {
  parent: number[]
  kids: number[][]
  /** levels of feeders under a row (0 for a step nothing feeds) */
  height: number[]
  /** per quest header: its index and its rows in doing order (post-order) */
  quests: { header: number; order: number[] }[]
}

/** Parents from the published depths, children, feeder heights, and each quest's doing order. */
function treeShape(tree: readonly QuestOverlayTreeRow[]): TreeShape {
  const parent: number[] = []
  const kids: number[][] = tree.map(() => [])
  const stack: number[] = []
  tree.forEach((t, i) => {
    while (stack.length > 0 && depthOf(tree[stack[stack.length - 1]]) >= depthOf(t)) stack.pop()
    const p = stack.length > 0 ? stack[stack.length - 1] : -1
    parent.push(p)
    if (p >= 0) kids[p].push(i)
    stack.push(i)
  })
  const height = tree.map(() => 0)
  const post = (i: number, out: number[]): void => {
    for (const k of kids[i]) post(k, out)
    height[i] = kids[i].reduce((h, k) => Math.max(h, height[k] + 1), 0)
    out.push(i)
  }
  const quests = tree.flatMap((t, i) => {
    if (t.kind !== 'quest') return []
    const order: number[] = []
    for (const k of kids[i]) post(k, order)
    return [{ header: i, order }]
  })
  return { parent, kids, height, quests }
}

/** Each step's place in doing order across the plan (its first appearance). */
function doingIndex(tree: readonly QuestOverlayTreeRow[], shape: TreeShape): Map<string, number> {
  const out = new Map<string, number>()
  let n = 0
  for (const q of shape.quests) for (const i of q.order) if (tree[i].kind === 'step' && !out.has(tree[i].key)) out.set(tree[i].key, n++)
  return out
}

interface Emit {
  tree: readonly QuestOverlayTreeRow[]
  shape: TreeShape
  byKey: ReadonlyMap<string, QuestOverlayRow>
  keep: ReadonlySet<string>
  notReady: ReadonlySet<string>
  o: QuestOverlayTreeOptions
  /** "(shown above)" repeats are drawn: only while nothing narrows the list */
  repeats: boolean
}

/** The words of the step a row leads to (its tree parent), or undefined for a quest's final step. */
function thenWords(i: number, c: Emit): string | undefined {
  const p = c.shape.parent[i]
  if (p < 0 || c.tree[p].kind === 'quest') return undefined
  const t = c.tree[p]
  return c.byKey.get(t.key)?.verb ?? t.verb
}

/** One quest's lines: its header (unless nothing of it is drawn), then its rows in doing order with
 *  their "then" lines. */
function questLines(q: { header: number; order: number[] }, c: Emit): QuestOverlayTreeLine[] {
  const head = c.tree[q.header]
  const isStep = (i: number): boolean => c.tree[i].kind === 'step'
  const doable = q.order.filter((i) => (isStep(i) && c.keep.has(c.tree[i].key)) || (c.repeats && c.tree[i].kind === 'repeat'))
  const held = c.o.ready ? q.order.filter((i) => isStep(i) && c.notReady.has(c.tree[i].key)).length : 0
  if (doable.length === 0) return []
  // opened from the header: this quest's held-back steps join in place (Ready stays on for the others)
  const open = held > 0 && !c.o.focus && c.o.revealed?.has(head.quest) === true
  const picked = open ? q.order.filter((i) => doable.includes(i) || (isStep(i) && c.notReady.has(c.tree[i].key))) : doable
  const folded = c.o.collapsed?.has(head.quest) === true
  const header: QuestOverlayTreeLine = { kind: 'quest', tree: head, level: 0, ...(folded ? { collapsed: true } : {}), ...(held > 0 ? { notReady: held } : {}), ...(open ? { revealed: true } : {}) }
  if (folded) return [header]
  const out: QuestOverlayTreeLine[] = [header]
  const flat = c.o.ready && !open
  picked.forEach((i, n) => {
    const t = c.tree[i]
    const level = flat ? 0 : Math.min(QUEST_TREE_MAX_LEVEL, c.shape.height[i])
    const row = c.byKey.get(t.key)
    out.push({ kind: t.kind === 'repeat' ? 'repeat' : 'step', tree: t, level, ...(row === undefined ? {} : { row }) })
    // a run of rows feeding one step shares one "then" line, after the last of them
    const next = picked[n + 1]
    const then = thenWords(i, c)
    if (then !== undefined && (next === undefined || c.shape.parent[next] !== c.shape.parent[i])) out.push({ kind: 'then', tree: c.tree[c.shape.parent[i]], level, then })
  })
  return out
}

/** The planned quests the tree holds (its header rows' pages). */
export function questTreePages(tree: readonly QuestOverlayTreeRow[]): Set<string> {
  return new Set(tree.filter((t) => t.kind === 'quest').map((t) => t.quest))
}

/** "6 steps with no fixed zone" beside "N more not ready", while This zone is on. */
export function questNoZoneText(n: number): string {
  return n > 0 ? `${String(n)} ${n === 1 ? 'step' : 'steps'} with no fixed zone` : ''
}

/** The title bar's count while This zone is on: "4 here of 28". */
export function questHereTail(rows: readonly QuestOverlayRow[], here: string): string {
  const open = rows.filter((r) => r.state !== 'done')
  return `${String(open.filter((r) => questRowHere(r, here)).length)} here of ${String(open.length)}`
}

/** The empty line while This zone leaves nothing: "Nothing to do in X for your plan", with the nearest
 *  zone that has steps when the zone graph names one. */
export function questHereEmptyText(here: string, rows: readonly QuestOverlayRow[]): string {
  const near = questNearestZone(rows)
  return `Nothing to do in ${here} for your plan.${near === undefined ? '' : ` Nearest: ${near}.`}`
}

/** The nearest zone with steps when This zone leaves nothing ("Nothing to do in X for your plan"). */
export function questNearestZone(rows: readonly QuestOverlayRow[]): string | undefined {
  let best: QuestOverlayRow | undefined
  for (const r of rows) if (r.state !== 'done' && r.zone !== undefined && r.hops !== undefined && r.hops > 0 && (best?.hops === undefined || r.hops < best.hops)) best = r
  return best?.zone
}
