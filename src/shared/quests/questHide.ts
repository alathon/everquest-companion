// shared/quests/questHide.ts — "Hide complete" (owner, 2026-12-02: "and maybe even a HIDE COMPLETE so
// ther graph shrinks as they complete? (when you add this, you neeed a few seconds delay before newly
// chedckmarked complete item hides itself"). Pure, timer-free: the renderer hands in the clock.
//
// WHAT HIDES. A step the player is done WITH: finished (done, held, met: `questNodeFinished`) AND
// everything under it finished too, so a finished sub-tree goes as a whole and no open step is ever
// orphaned (an open step's every ancestor-to-be-hidden would need it finished, which it is not). A
// finished step that directly feeds a step still open STAYS, drawn as finished, so an open hand-in
// always shows everything it takes (owner, 2026-12-03: "with hide complete, it was not obvious that i
// had to turn in 3"; the held Torn, burnt book had left Rysva To`Biath's hand-in). What feeds that
// finished feeder hides as before: its consumer is finished. A quest's final step is finished only
// when the quest is, so it never hides while the quest is open; when every step is done the pane says
// "All done" instead of drawing nothing.
//
// THE DELAY. A step that becomes hideable while the switch is on waits, drawn as finished, so the
// player sees what they did and can untick a slip; unticked within the wait it simply stays. The
// waits SETTLE TOGETHER: nothing pending leaves until `delay` after the NEWEST pending one, so a run
// of ticks re-lays the graph once, not once per tick. Turning the switch on hides what is already
// complete at once: the delay is only for steps completed while it is on.

import type { QuestGraph, QuestGraphNode } from './questGraphTypes'
import { questNodeFinished } from './questLegend'

/** About four seconds: long enough to see the tick land and take a slip back. */
export const QUEST_HIDE_DELAY_MS = 4000

/**
 * Every node that may hide: finished, with every node under it finished, and feeding no step that is
 * still open (a finished input of an open hand-in stays in sight).
 */
export function questHideable(g: Pick<QuestGraph, 'nodes' | 'byKey'>): Set<string> {
  const open = (key: string): boolean => {
    const p = g.byKey.get(key)
    return p !== undefined && !questNodeFinished(p.state)
  }
  return new Set([...questFinishedTrees(g)].filter((k) => !(g.byKey.get(k)?.parents ?? []).some(open)))
}

/** Every node finished with every node under it finished (the overlay's tree leaves these out whole). */
export function questFinishedTrees(g: Pick<QuestGraph, 'nodes' | 'byKey'>): Set<string> {
  const memo = new Map<string, boolean>()
  const done = (key: string, path: Set<string>): boolean => {
    const known = memo.get(key)
    if (known !== undefined) return known
    const n = g.byKey.get(key)
    if (n === undefined || path.has(key)) return false
    path.add(key)
    const ok = questNodeFinished(n.state) && n.kids.every((k) => done(k, path))
    path.delete(key)
    memo.set(key, ok)
    return ok
  }
  return new Set(g.nodes.filter((n) => done(n.key, new Set())).map((n) => n.key))
}

/** Node key -> when it became hideable while the switch was on (epoch ms). */
export type QuestHidePending = Readonly<Record<string, number>>

/**
 * The waiting list after the hideable set moved from `before` to `now`: keys that newly became
 * hideable start waiting at `at`; keys no longer hideable (unticked) stop waiting; keys already
 * waiting keep their time, unless their wait is over (then they are gone, not waiting). `before` null
 * = the switch just turned on: nothing waits.
 */
export function questHidePending(before: ReadonlySet<string> | null, now: ReadonlySet<string>, pending: QuestHidePending, at: number): Record<string, number> {
  if (before === null) return {}
  // a wait already over has let its steps go: they are not waiting any more
  const settled = questHideSettleAt(pending)
  const still = settled !== null && settled <= at ? {} : pending
  const out: Record<string, number> = {}
  for (const k of now) {
    const since = still[k]
    if (since !== undefined) out[k] = since
    else if (!before.has(k)) out[k] = at
  }
  return out
}

/** When the waiting steps leave together: `delay` after the newest one; null when none waits. */
export function questHideSettleAt(pending: QuestHidePending, delay = QUEST_HIDE_DELAY_MS): number | null {
  const times = Object.values(pending)
  return times.length === 0 ? null : Math.max(...times) + delay
}

/** The steps hidden at `at`: every hideable one, less those still waiting. */
export function questHiddenNow(hideable: ReadonlySet<string>, pending: QuestHidePending, at: number, delay = QUEST_HIDE_DELAY_MS): Set<string> {
  const settle = questHideSettleAt(pending, delay)
  const waiting = settle !== null && at < settle
  return new Set([...hideable].filter((k) => !(waiting && pending[k] !== undefined)))
}

/**
 * The graph without the hidden steps, laid out afresh: edges to a hidden step are dropped (nothing
 * dangles), and the columns left empty close up so the graph really shrinks. Order holds: a kid
 * stays left of its parent. The hidden steps' own nodes are untouched objects of the full graph.
 */
export function questHideGraph(g: QuestGraph, hidden: ReadonlySet<string>): QuestGraph {
  if (hidden.size === 0) return g
  const kept = g.nodes.filter((n) => !hidden.has(n.key))
  const cols = [...new Set(kept.map((n) => n.col))].sort((a, b) => a - b)
  const colOf = new Map(cols.map((c, i) => [c, i]))
  const nodes: QuestGraphNode[] = kept.map((n) => {
    const pairs = n.kids.map((k, i) => [k, n.kidCounts[i] ?? 1] as const).filter(([k]) => !hidden.has(k))
    return { ...n, col: colOf.get(n.col) ?? 0, kids: pairs.map(([k]) => k), kidCounts: pairs.map(([, c]) => c), parents: n.parents.filter((p) => !hidden.has(p)) }
  })
  const byKey = new Map(nodes.map((n) => [n.key, n]))
  const roots = g.roots.filter((k) => byKey.has(k))
  return { ...g, nodes, byKey, roots, maxDepth: Math.max(0, cols.length - 1) }
}
