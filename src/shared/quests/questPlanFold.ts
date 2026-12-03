// shared/quests/questPlanFold.ts — the one-line summaries the Plan page's two folds show while shut
// (owner, relayed 2026-12-02, on a screenshot of the Plan page with three quests: "there is a BARRAGE
// of information here, can we clean this up somehow?"). The full text moves behind each fold; the line
// keeps what changes play in sight: how many order notes and which quest to do before which, how many
// factions the plan lowers (ignored ones left out, plan D32), how many it needs and how many of those
// the player does not meet (each unmet need is drawn by name under the line). Pure.

import type { QuestConflict } from './questPlan'
import type { QuestFactionSummary, QuestNeedMark } from './questMarks'

export interface QuestOrderFold {
  /** every order note the fold holds */
  count: number
  /** "do <first> before <then>", each pair once, in note order (the notes' own "do B first") */
  before: { first: string; then: string }[]
  /** notes that say to budget a loss instead of reordering (the quest that needs the faction needs the other one first) */
  budget: number
  /** the line: "4 notes · do A and B before C · 1 loss to budget" */
  text: string
}

const plural = (n: number, one: string, many: string): string => `${String(n)} ${n === 1 ? one : many}`

/** The "Order matters" fold's line over the plan's conflicts; `name` turns a page into its quest name. */
export function questOrderFold(conflicts: readonly QuestConflict[], name: (page: string) => string): QuestOrderFold {
  const before: { first: string; then: string }[] = []
  let budget = 0
  for (const c of conflicts) {
    if (c.bNeedsA) {
      budget++
      continue
    }
    // the conflict's advice is "do B first": B (whose gate needs the faction) before A (who lowers it)
    const pair = { first: name(c.b), then: name(c.a) }
    if (!before.some((p) => p.first === pair.first && p.then === pair.then)) before.push(pair)
  }
  // one phrase per later quest: "do A and B before C"
  const thens = [...new Set(before.map((p) => p.then))]
  const advice = thens.map((t) => `do ${before.filter((p) => p.then === t).map((p) => p.first).join(' and ')} before ${t}`)
  const parts = [plural(conflicts.length, 'note', 'notes'), ...advice, ...(budget > 0 ? [plural(budget, 'loss to budget', 'losses to budget')] : [])]
  return { count: conflicts.length, before, budget, text: conflicts.length === 0 ? '' : parts.join(' · ') }
}

export interface QuestFactionFold {
  /** factions lowered that the player cares about (ignored ones are not counted) */
  lowers: number
  /** lowered factions the player marked don't care */
  ignored: number
  needs: number
  /** the needs the player's standing does not reach: shown by name while folded */
  unmet: QuestNeedMark[]
  /** quests whose page states hits it ties to no step ("At some step of ...") */
  unpinned: number
  /** the line: "Lowers 22 · Needs 6, 3 not met · 1 ignored · 2 quests with hits not tied to a step" */
  text: string
}

/** The faction fold's line over the plan's faction summary (questFactionSummary, with the ignored set). */
export function questFactionFold(s: Pick<QuestFactionSummary, 'lowers' | 'ignoredLowers' | 'needs' | 'unpinned'>): QuestFactionFold {
  const unmet = s.needs.filter((n) => n.state === 'unmet')
  const needs = s.needs.length === 0 ? '' : `Needs ${String(s.needs.length)}${unmet.length > 0 ? `, ${String(unmet.length)} not met` : ''}`
  const parts = [
    s.lowers.length > 0 ? `Lowers ${String(s.lowers.length)}` : '',
    needs,
    s.ignoredLowers.length > 0 ? `${String(s.ignoredLowers.length)} ignored` : '',
    s.unpinned.length > 0 ? `${plural(s.unpinned.length, 'quest', 'quests')} with hits not tied to a step` : ''
  ]
  return { lowers: s.lowers.length, ignored: s.ignoredLowers.length, needs: s.needs.length, unmet, unpinned: s.unpinned.length, text: parts.filter((p) => p !== '').join(' · ') }
}

/** One need in words, as the full line says it: "Dismal Rage Kindly (you: Indifferent)". */
export const questNeedText = (n: QuestNeedMark): string => `${n.faction ?? 'Faction'} ${n.standing} (you: ${n.mine ?? '?'})`
