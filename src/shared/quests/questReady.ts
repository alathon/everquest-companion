// shared/quests/questReady.ts — what an open step still lacks, and a plan's open steps as one flat
// list with their marks (plan D30's quest overlay reads these: "have a ready (like if there is a gold
// or faction or item needed it won't show it if you don't have that thing)"). Pure; the tab's graph
// and evidence feed it, so the overlay and the tab never disagree.
//
// A step lacks, for each kid not yet done / held / met:
//   item      an item kid not held at its count, or the earlier step that yields it not done
//   standing  a gate kid whose standing is not reached (`unknown` when there is no dump row)
//   coin      a coin kid: the log and the exports cannot show coin, so it is always `unknown`
//   step      a sub-quest to do first

import type { QuestGraph, QuestGraphNode } from './questGraphTypes'
import { graphNeeds, needState, NO_IGNORED, questNodeMarks, type QuestNodeMarks } from './questMarks'
import { standingFor } from './questPageView'

export type QuestLackKind = 'item' | 'standing' | 'coin' | 'step'

export interface QuestLack {
  kind: QuestLackKind
  /** "Glowing Sword Hilt 0 / 1", "Knights of Truth Warmly (you: Amiable)", "50 platinum" */
  label: string
  /** the app cannot tell (no faction dump row, coin): an overlay chooses whether that hides the step */
  unknown?: true
}

const SATISFIED = new Set(['done', 'held', 'met'])

/** What one kid of an open step still lacks; null when it is done, held or met (the step panel's
 *  focus block words each one, questFocus.ts). */
export function questKidLack(kid: QuestGraphNode, standings: Readonly<Record<string, string>>): QuestLack | null {
  if (SATISFIED.has(kid.state)) return null
  if (kid.kind === 'gate') {
    const mine = standingFor(standings, kid.faction)
    const st = needState(kid.standing ?? '', mine, kid.faction !== undefined)
    const label = `${kid.faction ?? 'Standing'} ${kid.standing ?? ''} (you: ${mine ?? '?'})`
    return st === 'unknown' ? { kind: 'standing', label, unknown: true } : { kind: 'standing', label }
  }
  if (kid.kind === 'coin') return { kind: 'coin', label: kid.coin ?? 'coin', unknown: true }
  if (kid.kind === 'quest') return { kind: 'step', label: kid.quest ?? kid.lines[1] }
  // the kid's own have / need (summed over every step taking it, as its node shows): one edge's count
  // read "Bone Chips 1 / 1" as the reason a step was not ready when two steps take one each
  return { kind: 'item', label: kid.item === undefined ? kid.lines[1] : `${kid.item} ${String(Math.min(kid.have, kid.need))} / ${String(kid.need)}` }
}

/** What an open step still lacks before it can be done; [] when it lacks nothing (or is done). */
export function questStepLacks(n: Pick<QuestGraphNode, 'state' | 'kids'>, g: Pick<QuestGraph, 'byKey'>, standings: Readonly<Record<string, string>>): QuestLack[] {
  if (SATISFIED.has(n.state)) return []
  const out: QuestLack[] = []
  for (const k of n.kids) {
    const kid = g.byKey.get(k)
    const lack = kid === undefined ? null : questKidLack(kid, standings)
    if (lack !== null) out.push(lack)
  }
  return out
}

/** Ready: nothing lacking; `strict` also counts an unknown (no dump, coin) as lacking. */
export const questStepReady = (lacks: readonly QuestLack[], strict = false): boolean => lacks.every((l) => !strict && l.unknown === true)

export interface QuestOpenStep {
  key: string
  /** the list's verb line ("Give Note + Testimony to Brother Hayle") */
  verb: string
  zone?: string
  /** quest pages the step serves */
  qs: string[]
  /** 0 = do first */
  col: number
  state: QuestGraphNode['state']
  marks: QuestNodeMarks
  lacks: QuestLack[]
}

/**
 * The open steps (todo or ready, faction gates aside: a gate shows as its step's `needs`) as one
 * flat list in "what is next" order: ready first, then do-first columns first, then by zone and verb.
 */
export function questOpenSteps(g: QuestGraph, standings: Readonly<Record<string, string>>, ignored: ReadonlySet<string> = NO_IGNORED): QuestOpenStep[] {
  const ctx = { needed: graphNeeds(g), ignored }
  return g.nodes
    .filter((n) => (n.state === 'todo' || n.state === 'ready') && n.kind !== 'gate')
    .map((n) => ({
      key: n.key,
      verb: n.verb,
      ...(n.zone === undefined ? {} : { zone: n.zone }),
      qs: n.qs,
      col: n.col,
      state: n.state,
      marks: questNodeMarks(n, g, standings, ctx),
      lacks: questStepLacks(n, g, standings)
    }))
    .sort((a, b) => Number(b.state === 'ready') - Number(a.state === 'ready') || a.col - b.col || (a.zone ?? '~').localeCompare(b.zone ?? '~') || a.verb.localeCompare(b.verb))
}
