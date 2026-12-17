// shared/quests/questGraphOptions.ts - a page that is a list of options (`QuestDetail.options`, owner 2026-12-11: Bard
// Lambent Gems, Lambent Armor Quests): an input shared by several options is asked the most one option asks, not
// their sum; and every node's need, which asks it. Split out of questGraph.ts at the file ceiling. Pure.

import type { QuestGraphInput, QuestGraphNode } from './questGraphTypes'
import { parentsNeed } from './questGraphStandIn'
import type { QuestItemNeed } from './types'
import { questYieldsAsked, questYieldsNeed } from './questYieldSplit'

/** The quests in view whose page is a list of options (`QuestDetail.options`) and that have roots. */
export function optionQuests(input: Pick<QuestGraphInput, 'quests' | 'details'>, rootKeys: Record<string, string[]>): string[] {
  return input.quests.filter((q) => input.details[q.page]?.options === true && rootKeys[q.page] !== undefined).map((q) => q.page)
}

/** The one option root each node under a list of options belongs to (a node reached from two roots belongs to none). */
export function optionOwners(optionRoots: ReadonlySet<string>, byKey: ReadonlyMap<string, QuestGraphNode>): Map<string, string | null> {
  const owner = new Map<string, string | null>()
  for (const root of optionRoots) {
    const seen = new Set<string>()
    const walk = (key: string): void => {
      if (seen.has(key)) return
      seen.add(key)
      owner.set(key, owner.has(key) && owner.get(key) !== root ? null : root)
      for (const kid of byKey.get(key)?.kids ?? []) walk(kid)
    }
    walk(root)
  }
  return owner
}

/** A node asked by steps of two or more options: the most any one option asks, else undefined (its parents' sum). */
export function optionAsked(n: QuestGraphNode, byKey: ReadonlyMap<string, QuestGraphNode>, owner: ReadonlyMap<string, string | null>): number | undefined {
  if (n.parents.length < 2) return undefined
  const per = new Map<string, number>()
  for (const p of n.parents) {
    const o = owner.get(p)
    if (o === undefined || o === null) return undefined
    per.set(o, (per.get(o) ?? 0) + parentsNeed({ ...n, parents: [p] }, byKey))
  }
  return per.size > 1 ? Math.max(...per.values()) : undefined
}

/**
 * Needs multiplied down the graph, parents first: a kid's need is, over every parent edge, the edge's
 * count times that parent's need (SoulFire x2 in a plan makes Drom's Champagne 4 x 2 = 8). A step yielding several
 * items is run as often as its most-asked item needs (questYieldSplit.ts `questYieldsNeed`), not once per consumer.
 */
export function multiplyNeeds(nodes: readonly QuestGraphNode[], byKey: ReadonlyMap<string, QuestGraphNode>, takes: (key: string) => ReadonlyMap<string, QuestItemNeed[]> | undefined, optionRoots: ReadonlySet<string> = new Set()): void {
  const optionOf = optionOwners(optionRoots, byKey)
  for (const n of nodes) {
    // a standing or a coin cost is one requirement however many steps ask for it
    if (!n.parents.length || n.kind === 'gate' || n.kind === 'coin') continue
    // a quest's link to a planned quest and its copied hand-in ask once (questGraphStandIn.ts parentsNeed)
    // only options ask it (a list of options, owner 2026-12-11): one need, the most any one option asks (all its steps summed), not the options' sum
    const asked = optionAsked(n, byKey, optionOf)
    n.need = Math.max(1, questYieldsNeed(n, byKey, takes(n.key)) ?? asked ?? parentsNeed(n, byKey))
    const each = questYieldsAsked(n, byKey, takes(n.key), n.need)
    if (each?.some((c) => c !== n.need) === true) n.yieldsNeed = each
  }
}
