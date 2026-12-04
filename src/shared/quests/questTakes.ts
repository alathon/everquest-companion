// shared/quests/questTakes.ts — what a step that takes several things takes, and how many are in hand
// (owner, 2026-12-03, on the Graph with Hide complete on: "it was not obvious that i had to turn in 3";
// the held Torn, burnt book had left Rysva To`Biath's hand-in). Hide complete still hides a finished
// input; the step itself says "1 of 3 in hand" and names each input, ticked when done. Pure.
//
// The list is worked out on the FULL graph at build time (`QuestGraphNode.takes`), so the hidden graph
// (questHide.ts drops edges to hidden steps) keeps it. Only what the graph links to the step and the
// step hands over counts: its coin and its own `gives` (`questBringSplit`), never a prerequisite.

import type { QuestGraphNode, QuestNodeInput } from './questGraphTypes'
import { questBringSplit } from './questGraphView'
import { questNodeFinished } from './questLegend'

/** The step's inputs (coin first, then its `gives`), each done when its own step is finished. */
export function questTakes(n: Pick<QuestGraphNode, 'kids' | 'kidCounts' | 'gives'>, byKey: ReadonlyMap<string, QuestGraphNode>): QuestNodeInput[] {
  return questBringSplit(n, byKey).bring.map(([k, count]) => ({
    key: k.key,
    label: (k.coin ?? k.item ?? k.lines[1]) + (count > 1 ? ` ×${String(count)}` : ''),
    done: questNodeFinished(k.state)
  }))
}

/** "1 of 3 in hand" on an open step that takes two or more things; '' otherwise. */
export function questInHand(n: Pick<QuestGraphNode, 'takes' | 'state'>): string {
  const t = n.takes ?? []
  if (t.length < 2 || questNodeFinished(n.state)) return ''
  return `${String(t.filter((x) => x.done).length)} of ${String(t.length)} in hand`
}

/** The hover's lines: "Takes, 1 of 3 in hand:" then each input, ticked when done. */
export function questTakesLines(n: Pick<QuestGraphNode, 'takes' | 'state'>): string[] {
  const head = questInHand(n)
  if (head === '') return []
  return [`Takes, ${head}:`, ...(n.takes ?? []).map((x) => `${x.done ? '✓' : '○'} ${x.label}`)]
}

/** One thing a step hands over, as the overlay's hover card says it ("Book of Scale (0 of 1; from: Give …
 *  to Rysva To`Biath)"). */
export interface QuestHandOver {
  label: string
  done: boolean
}

/** Kinds whose node is a step that makes its item (an intermediate item is keyed to the step yielding it). */
const MAKER_KINDS = new Set(['hand', 'kill', 'combine', 'talk'])

/**
 * What a step hands over (owner, 2026-12-03, on the overlay's Oracle of K`Arnon card: "is it missing some
 * information?"): its coin and its own `gives`, as `questTakes` counts them, each with its have / need
 * (the input's own, summed over every step taking it, as its node and the "Missing:" line show). An input
 * whose own step is done but is not counted in hand says "done" (a hand-in the log saw before an inventory
 * export); an unmet one an earlier step makes names that step. A coin carries no count: the app cannot see
 * coin, so it says "ticked" only when ticked.
 */
export function questHandsOver(n: Pick<QuestGraphNode, 'kids' | 'kidCounts' | 'gives'>, byKey: ReadonlyMap<string, QuestGraphNode>): QuestHandOver[] {
  return questBringSplit(n, byKey).bring.map(([k]) => {
    const done = questNodeFinished(k.state)
    if (k.kind === 'coin' || k.item === undefined) return { label: (k.coin ?? k.lines[1]) + (done ? ' (ticked)' : ''), done }
    const tally = done && k.have < k.need ? 'done' : `${String(Math.min(k.have, k.need))} of ${String(k.need)}`
    const from = !done && MAKER_KINDS.has(k.kind) && k.verb !== '' ? `; from: ${k.verb}` : ''
    return { label: `${k.item} (${tally}${from})`, done }
  })
}

/** What a step gives: every item it yields, else its one item; [] for a step that yields nothing or a
 *  plain item row (the row is the item). A quest's own root names its rewards. */
export function questStepGives(n: Pick<QuestGraphNode, 'kind' | 'item' | 'yields' | 'rewards'>): string[] {
  if (!MAKER_KINDS.has(n.kind)) return []
  if (n.yields !== undefined && n.yields.length > 0) return [...n.yields]
  if (n.rewards !== undefined && n.rewards.length > 1) return [...n.rewards]
  return n.item === undefined ? [] : [n.item]
}
