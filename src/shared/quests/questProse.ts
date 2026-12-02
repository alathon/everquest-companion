// shared/quests/questProse.ts — page lines that are not steps of their own (pure). Found by the review
// (2026-12-02): 291 "other" nodes, 136 of them prose; on 22 quests the first Next tile was a line like
// "Note: If you are in a group...".
//
// A "Note:" line draws no node: its text rides on the next step (the panel shows it). A travel line
// that names an NPC ("Go to Merko in West Freeport") draws no node either: it lends its zone to the
// next step, and its NPC to a next step that talks to or hands to someone. Its text rides along too.

import type { QuestStep } from './types'

const NOTE = /^\s*(note|tip|hint)\b\s*[:.-]/i

const NPC_KINDS = new Set<QuestStep['kind']>(['talk', 'give'])

/** A line that only tells, never asks for anything. */
function isNote(s: QuestStep): boolean {
  return NOTE.test(s.text) && !s.gives?.length && !s.receives?.length && !s.needs?.length && !s.gate
}

/** A "go to X" line naming its NPC. */
function isLendingTravel(s: QuestStep): boolean {
  return s.kind === 'travel' && !!s.npc && !s.gives?.length && !s.receives?.length && !s.needs?.length
}

/** A step with a travel line's zone, and its NPC when the step talks or hands to someone. */
function withLend(s: QuestStep, lend: Pick<QuestStep, 'zone' | 'npc'>): QuestStep {
  const npc = s.npc ?? (NPC_KINDS.has(s.kind) ? lend.npc : undefined)
  const zone = s.zone ?? lend.zone
  return { ...s, ...(npc === undefined ? {} : { npc }), ...(zone === undefined ? {} : { zone }) }
}

export interface FoldedSteps {
  steps: QuestStep[]
  /** step id -> the folded lines that came before it (or after the last step) */
  notes: Map<string, string[]>
}

/** The steps that draw nodes, with notes and travel lines folded into the step after them. */
export function foldProse(steps: readonly QuestStep[]): FoldedSteps {
  const out: QuestStep[] = []
  const notes = new Map<string, string[]>()
  let held: string[] = []
  let lend: Pick<QuestStep, 'zone' | 'npc'> = {}
  for (const s of steps) {
    if (isNote(s) || isLendingTravel(s)) {
      held.push(s.text)
      if (isLendingTravel(s)) lend = { zone: s.zone, npc: s.npc }
      continue
    }
    out.push(withLend(s, lend))
    if (held.length) notes.set(s.id, held)
    held = []
    lend = {}
  }
  const last = out[out.length - 1]
  if (held.length && last) notes.set(last.id, [...(notes.get(last.id) ?? []), ...held])
  return { steps: out, notes }
}
