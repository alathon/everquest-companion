// shared/quests/questTakes.ts — what a step that takes several things takes, and how many are in hand
// (owner, 2026-12-03, on the Graph with Hide complete on: "it was not obvious that i had to turn in 3";
// the held Torn, burnt book had left Rysva To`Biath's hand-in). Hide complete still hides a finished
// input; the step itself says "1 of 3 in hand" and names each input, ticked when done. Pure.
//
// The list is worked out on the FULL graph at build time (`QuestGraphNode.takes`), so the hidden graph
// (questHide.ts drops edges to hidden steps) keeps it. Only what the graph links to the step and the
// step hands over counts: its coin and its own `gives` (`questBringSplit`), never a prerequisite.

import type { QuestGraphNode, QuestNodeInput } from './questGraphTypes'
import { questBringSplit, questYieldHave } from './questGraphView'
import { questNodeFinished } from './questLegend'

/** The step's inputs (coin first, then its `gives`), each done when its own step is finished. */
export function questTakes(n: Pick<QuestGraphNode, 'kids' | 'kidCounts' | 'gives'>, byKey: ReadonlyMap<string, QuestGraphNode>): QuestNodeInput[] {
  return questBringSplit(n, byKey).bring.map(([k, count, item]) => ({
    key: item === undefined || item === k.item ? k.key : k.key + '#' + item.toLowerCase(),
    label: (k.coin ?? item ?? k.lines[1]) + (count > 1 ? ` ×${String(count)}` : ''),
    done: questInputDone(k, item)
  }))
}

/**
 * One input in hand: its step is finished, or, for a step yielding several items (a kill dropping Miragul's
 * Robe and Head), enough of THAT item is held; the step itself is held only once every item it yields is.
 */
export function questInputDone(k: Pick<QuestGraphNode, 'state' | 'have' | 'need' | 'yields' | 'yieldsHave'>, item: string | undefined): boolean {
  if (questNodeFinished(k.state)) return true
  return item !== undefined && (k.yields?.length ?? 0) > 1 && questYieldHave(k, item) >= k.need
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

/** "Gives: Miragul's Robe 1 / 1, Miragul's Head 0 / 1": each item an open step yielding several makes, with
 *  its own have / need (owner 2026-12-03: one Kill Miragul node for both, each counted); '' otherwise. */
export function questYieldsLine(n: Pick<QuestGraphNode, 'yields' | 'yieldsHave' | 'have' | 'need' | 'state'>): string {
  if (n.yields === undefined || n.yields.length < 2 || n.state === 'done') return ''
  return 'Gives: ' + n.yields.map((y) => `${y} ${String(questYieldHave(n, y))} / ${String(n.need)}`).join(', ')
}

/** One thing a step takes, in words, as the overlay's hover card draws it ("Book of Scale (0 of 1; from: Give
 *  … to Rysva To`Biath)"): questFocus.ts words it, questOverlay.ts carries it. */
export interface QuestHandOver {
  label: string
  done: boolean
}

/** Kinds whose node is a step that makes its item (an intermediate item is keyed to the step yielding it). */
const MAKER_KINDS = new Set(['hand', 'kill', 'combine', 'talk'])

/** What a step gives: every item it yields, else its one item; [] for a step that yields nothing or a
 *  plain item row (the row is the item). A quest's own root names its rewards. */
export function questStepGives(n: Pick<QuestGraphNode, 'kind' | 'item' | 'yields' | 'rewards'>): string[] {
  if (!MAKER_KINDS.has(n.kind)) return []
  if (n.yields !== undefined && n.yields.length > 0) return [...n.yields]
  if (n.rewards !== undefined && n.rewards.length > 1) return [...n.rewards]
  return n.item === undefined ? [] : [n.item]
}
