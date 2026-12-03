// shared/quests/questOverlayTree.ts — the Quests overlay's list as a TREE in the "Next" sort (owner,
// 2026-12-02, on a screenshot of the flat overlay: "I meant a tree view list, with indented substeps").
// Pure. Two halves, so the overlay window still derives nothing from the graph:
//
//   questOverlayTree      (main window, the publisher) the plan as indented rows, built from the SAME
//                         tree the tab's List view draws (`questTree`, one `shown` set across the plan's
//                         quests, so a shared step is expanded once and "(shown above)" after): a header
//                         row per planned quest, then its final hand-in, then under each step the steps
//                         that feed it. A finished sub-tree is left out by the tab's Hide complete rule
//                         (`questHideable`); a finished step with open steps under it stays as dimmed
//                         context. Faction gates are not rows (they are the step's needs mark).
//   questOverlayTreeView  (the overlay window) which of those rows show under its switches, in this
//                         order: This zone (owner: "should be able to hae a chip/button/filter for "this
//                         zone""), then Ready, then Focus. A step a switch leaves out still shows as a
//                         dimmed context row while something under it shows, so every step keeps its
//                         place; a step Ready hides with nothing under it showing is counted on its
//                         parent ("2 not ready"); a collapsed quest shows its header only.

import type { QuestGraph, QuestGraphNode } from './questGraphTypes'
import { questTree, QUEST_TREE_MAX_LEVEL, type QuestTreeItem } from './questGraphView'
import { questHideable } from './questHide'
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
  // a finished sub-tree goes as a whole (Hide complete's rule), except a step ticked here a moment ago
  const hidden = new Set([...questHideable(g)].filter((k) => !stepKeys.has(k)))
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

export type QuestOverlayTreeLineKind = 'quest' | 'step' | 'context' | 'repeat' | 'notReady'

export interface QuestOverlayTreeLine {
  kind: QuestOverlayTreeLineKind
  /** the tree row it draws (a not-ready line: its parent's) */
  tree: QuestOverlayTreeRow
  level: number
  /** a step (or a step shown as context): its row */
  row?: QuestOverlayRow
  /** a not-ready line: how many steps it stands for */
  count?: number
  /** a quest header: folded by the player */
  collapsed?: boolean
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
}

/** Which steps a switch keeps, in This zone, Ready, Focus order; and what each one left out. */
function pickSteps(rows: readonly QuestOverlayRow[], o: QuestOverlayTreeOptions): { keep: Set<string>; notReady: Set<string>; noZone: number; later: number } {
  const here = o.here
  const inZone = here === undefined ? [...rows] : rows.filter((r) => questRowHere(r, here))
  const noZone = here === undefined ? 0 : rows.filter((r) => r.state !== 'done' && r.zone === undefined).length
  const ready = o.ready ? inZone.filter(questOverlayRowReady) : inZone
  const notReady = new Set(inZone.filter((r) => !ready.includes(r)).map((r) => r.key))
  const focused = o.focus ? questFocusRows(ready) : ready
  return { keep: new Set(focused.map((r) => r.key)), notReady, noZone, later: ready.length - focused.length }
}

/** The tree rows as the overlay draws them under its switches (see the header). */
export function questOverlayTreeView(tree: readonly QuestOverlayTreeRow[], rows: readonly QuestOverlayRow[], o: QuestOverlayTreeOptions): QuestOverlayTreeView {
  const pick = pickSteps(rows, o)
  const parents = parentIndexes(tree)
  const show = shownRows(tree, parents, pick.keep, !o.focus && o.here === undefined)
  const notReadyUnder = notReadyCounts(tree, parents, show, pick.notReady)
  const ctx: Collect = { byKey: new Map(rows.map((r) => [r.key, r])), show, notReadyUnder, keep: pick.keep, sayNotReady: o.ready && !o.focus, collapsed: o.collapsed ?? new Set() }
  return { lines: collect(tree, ctx), hidden: pick.notReady.size, later: pick.later, noZone: pick.noZone, shown: pick.keep.size }
}

const depthOf = (t: QuestOverlayTreeRow): number => t.depth ?? t.level

/** Each row's parent row index (the nearest row above with a smaller depth), or -1. */
function parentIndexes(tree: readonly QuestOverlayTreeRow[]): number[] {
  const stack: number[] = []
  return tree.map((t, i) => {
    while (stack.length > 0 && depthOf(tree[stack[stack.length - 1]]) >= depthOf(t)) stack.pop()
    const parent = stack.length > 0 ? stack[stack.length - 1] : -1
    stack.push(i)
    return parent
  })
}

/** A kept step shows, and so does every row above it (as context); a repeat shows under a shown parent
 *  only while no switch narrows the list. */
function shownRows(tree: readonly QuestOverlayTreeRow[], parents: readonly number[], keep: ReadonlySet<string>, repeats: boolean): boolean[] {
  const show = new Array<boolean>(tree.length).fill(false)
  tree.forEach((t, i) => {
    if (t.kind !== 'step' || !keep.has(t.key)) return
    for (let a = i; a >= 0 && !show[a]; a = parents[a]) show[a] = true
  })
  if (repeats) tree.forEach((t, i) => {
    if (t.kind === 'repeat' && parents[i] >= 0 && show[parents[i]]) show[i] = true
  })
  return show
}

/** A step Ready hid, with nothing under it on screen, counts on its nearest shown ancestor (or its quest). */
function notReadyCounts(tree: readonly QuestOverlayTreeRow[], parents: readonly number[], show: readonly boolean[], notReady: ReadonlySet<string>): number[] {
  const out = new Array<number>(tree.length).fill(0)
  tree.forEach((t, i) => {
    if (t.kind !== 'step' || show[i] || !notReady.has(t.key)) return
    let a = parents[i]
    while (a >= 0 && !show[a] && tree[a].kind !== 'quest') a = parents[a]
    if (a >= 0) out[a]++
  })
  return out
}

interface Collect {
  byKey: ReadonlyMap<string, QuestOverlayRow>
  show: readonly boolean[]
  notReadyUnder: readonly number[]
  /** the steps the switches kept: drawn as steps; every other shown row is context */
  keep: ReadonlySet<string>
  sayNotReady: boolean
  collapsed: ReadonlySet<string>
}

function notReadyLine(t: QuestOverlayTreeRow, count: number): QuestOverlayTreeLine {
  return { kind: 'notReady', tree: t, level: Math.min(t.level + 1, QUEST_TREE_MAX_LEVEL + 1), count }
}

function lineOf(t: QuestOverlayTreeRow, c: Collect): QuestOverlayTreeLine {
  const row = c.byKey.get(t.key)
  const kind: QuestOverlayTreeLineKind = t.kind === 'repeat' ? 'repeat' : t.kind === 'step' && row !== undefined && c.keep.has(t.key) ? 'step' : 'context'
  return { kind, tree: t, level: t.level, ...(row === undefined ? {} : { row }) }
}

function collect(tree: readonly QuestOverlayTreeRow[], c: Collect): QuestOverlayTreeLine[] {
  const lines: QuestOverlayTreeLine[] = []
  // rows whose "N not ready" line waits for the end of their sub-tree
  const open: number[] = []
  const flush = (upTo: number): void => {
    while (open.length > 0 && depthOf(tree[open[open.length - 1]]) >= upTo) {
      const p = open.pop() ?? 0
      lines.push(notReadyLine(tree[p], c.notReadyUnder[p]))
    }
  }
  let folded = false
  tree.forEach((t, i) => {
    flush(depthOf(t))
    if (t.kind === 'quest') {
      folded = c.collapsed.has(t.quest)
      if (c.show[i] || c.notReadyUnder[i] > 0) lines.push({ kind: 'quest', tree: t, level: 0, ...(folded ? { collapsed: true } : {}) })
    } else if (!folded && c.show[i]) lines.push(lineOf(t, c))
    if (!folded && c.sayNotReady && c.notReadyUnder[i] > 0) open.push(i)
  })
  flush(0)
  return lines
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
