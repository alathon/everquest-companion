// shared/quests/questPlanFold.ts — the one-line summaries the Plan page's two folds show while shut
// (owner, relayed 2026-12-02, on a screenshot of the Plan page with three quests: "there is a BARRAGE
// of information here, can we clean this up somehow?"). The full text moves behind each fold; the line
// keeps what changes play in sight: how many order notes and which quest to do before which, how many
// factions the plan lowers (ignored ones left out, plan D32), how many it needs and how many of those
// the player does not meet (each unmet need is drawn by name under the line). Pure.
//
// THE FACTIONS FOLD, CALMER (owner, 2026-12-03, on the open fold: "lots of noise here. Needs should be on
// a new bullet point or line, and don't show things we need that we already meet"): the needs come first,
// one per line, and only the ones the player does not meet (a standing the dump does not hold counts as
// not met and says so); a need already met is counted, never listed. The lowered factions are a short
// wrapped list (the first `QUEST_LOWERS_TOP`, then "Show all N", the Foraging tile's top-N pattern), and
// the "At some step" lines are their own list under one label. The header counts what the body shows.

import { factionNameKey } from '../outputs/factions'
import type { QuestGraph } from './questGraphTypes'
import type { QuestConflict } from './questPlan'
import { needYou, type QuestFactionSummary, type QuestNeedMark } from './questMarks'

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

/** One faction need the plan does not meet, as the Factions fold lists it (one per line). */
export interface QuestPlanNeed {
  faction: string
  standing: string
  /** the player's standing, when the faction dump holds one */
  mine?: string
  /** a need already met is never listed */
  state: 'unmet' | 'unknown'
  /** "you: 300 points (≈ Amiable before race/deity)", "your /con: indifferent", or the unknown words */
  you: string
  /** which quests and steps need it: "for Shaman Epic Quest (Give to Neh`Ashiir; Final: Spirit Sentinel)"; '' when the graph does not say */
  where: string
}

export interface QuestFactionFold {
  /** factions lowered that the player cares about (ignored ones are not counted) */
  lowers: number
  /** lowered factions the player marked don't care */
  ignored: number
  /** every need the plan has, met or not */
  needs: number
  /** needs the player already meets: counted, never listed (owner, 2026-12-03) */
  met: number
  /** the needs to show, one per line: not met first, then standing unknown (counted as not met, said so) */
  unmet: QuestPlanNeed[]
  /** "All 5 faction needs met." when the plan has needs and every one is met; else '' */
  allMet: string
  /** quests whose page states hits it ties to no step ("At some step of ...") */
  unpinned: number
  /** the header: "Needs 4 not met · Lowers 22 · 1 ignored · 2 quests with hits not tied to a step" */
  text: string
}

/** The app's words for a standing the faction dump does not hold (questMarks `needWords`, the step panel's hint). */
export const QUEST_STANDING_UNKNOWN = 'your standing is unknown: load a faction dump with /outputfile faction'

/** What the graph says about who needs a faction: the steps whose gate asks for it at that standing. */
type NeedGraph = Pick<QuestGraph, 'nodes' | 'byKey'>

/** The gate nodes asking for `n`'s faction at `n`'s standing. */
function needGates(g: NeedGraph, n: QuestNeedMark & { faction: string }): QuestGraph['nodes'] {
  const key = factionNameKey(n.faction)
  return g.nodes.filter((gate) => gate.kind === 'gate' && gate.faction !== undefined && gate.standing === n.standing && factionNameKey(gate.faction) === key)
}

/** A step's short name: its kind line ("Final: Luxio Nulsis"), else its own line. */
const stepLabel = (p: QuestGraph['nodes'][number]): string => (p.lines[0] !== '' ? p.lines[0] : (p.text ?? ''))

/** Quest page -> the steps (by label) behind one gate; a gate with no parent step names only its quests. */
function addGateSteps(g: NeedGraph, gate: QuestGraph['nodes'][number], byPage: Map<string, string[]>): void {
  const parents = gate.parents.map((k) => g.byKey.get(k)).filter((p) => p !== undefined)
  if (parents.length === 0) for (const page of gate.own) if (!byPage.has(page)) byPage.set(page, [])
  for (const p of parents) {
    const page = p.step?.page ?? p.own[0] ?? gate.own[0]
    if (page === undefined) continue
    const steps = byPage.get(page) ?? []
    const label = stepLabel(p)
    if (label !== '' && !steps.includes(label)) steps.push(label)
    byPage.set(page, steps)
  }
}

/** "for The Torrid Corruptor (Final: Luxio Nulsis)": each quest once, its steps by their kind line. */
function needWhere(g: NeedGraph | undefined, n: QuestNeedMark, name: (page: string) => string): string {
  if (g === undefined || n.faction === undefined) return ''
  const byPage = new Map<string, string[]>()
  for (const gate of needGates(g, { ...n, faction: n.faction })) addGateSteps(g, gate, byPage)
  const parts = [...byPage].map(([page, steps]) => (steps.length === 0 ? name(page) : `${name(page)} (${steps.join('; ')})`))
  return parts.length === 0 ? '' : `for ${parts.join(', ')}`
}

/** "for The Torrid Corruptor (Final: Luxio Nulsis)" for one faction gate of a plan's graph ('' when it does not say). */
export function questGateWhere(g: NeedGraph | undefined, gate: { faction?: string; standing: string }, name: (page: string) => string): string {
  const mark: QuestNeedMark = { ...(gate.faction === undefined ? {} : { faction: gate.faction }), standing: gate.standing, state: 'unknown' }
  return needWhere(g, mark, name)
}

const STATE_ORDER = { unmet: 0, unknown: 1 } as const

/** The needs the player does not meet, not met first then unknown, each with who needs it. */
export function questPlanNeeds(needs: readonly QuestNeedMark[], g?: NeedGraph, name: (page: string) => string = (p) => p): QuestPlanNeed[] {
  const out: QuestPlanNeed[] = []
  for (const n of needs) {
    if (n.state === 'met') continue
    const you = n.state === 'unknown' ? QUEST_STANDING_UNKNOWN : needYou(n)
    out.push({ faction: n.faction ?? 'Faction', standing: n.standing, ...(n.mine === undefined ? {} : { mine: n.mine }), state: n.state, you, where: needWhere(g, n, name) })
  }
  return out.sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state])
}

/**
 * The faction fold's header and needs over the plan's faction summary (questFactionSummary, with the
 * ignored set). `g` (the plan's graph) and `name` (a page to its quest name) say which quest and step
 * needs each faction; without them a need says only the faction and the standings.
 */
export function questFactionFold(s: Pick<QuestFactionSummary, 'lowers' | 'ignoredLowers' | 'needs' | 'unpinned'>, g?: NeedGraph, name?: (page: string) => string): QuestFactionFold {
  const unmet = questPlanNeeds(s.needs, g, name)
  const met = s.needs.length - unmet.length
  const needs = s.needs.length === 0 ? '' : unmet.length > 0 ? `Needs ${String(unmet.length)} not met` : 'Needs all met'
  const parts = [
    needs,
    s.lowers.length > 0 ? `Lowers ${String(s.lowers.length)}` : '',
    s.ignoredLowers.length > 0 ? `${String(s.ignoredLowers.length)} ignored` : '',
    s.unpinned.length > 0 ? `${plural(s.unpinned.length, 'quest', 'quests')} with hits not tied to a step` : ''
  ]
  // met by points alone is likely, not confirmed (owner, 2026-12-04): the line says so
  const byPoints = s.needs.some((n) => n.state === 'met' && n.con === undefined) ? ' by points: /con to confirm' : ''
  const allMet = s.needs.length > 0 && unmet.length === 0 ? (s.needs.length === 1 ? `The one faction need is met${byPoints}.` : `All ${String(s.needs.length)} faction needs met${byPoints}.`) : ''
  return { lowers: s.lowers.length, ignored: s.ignoredLowers.length, needs: s.needs.length, met, unmet, allMet, unpinned: s.unpinned.length, text: parts.filter((p) => p !== '').join(' · ') }
}

/** One need in words, as the quest page's open line says it: "Dismal Rage Kindly (you: Indifferent)". */
export const questNeedText = (n: QuestNeedMark): string => `${n.faction ?? 'Faction'} ${n.standing} (${needYou(n)})`

/** How many lowered factions the fold names before "Show all N" (the Foraging tile shows its top 5 the same way). */
export const QUEST_LOWERS_TOP = 8

export interface QuestLowersShown {
  /** "Lowers 18 factions" */
  label: string
  /** the names drawn now */
  names: string[]
  /** "Show all 18" / "Show fewer", or '' when every name fits under the cap */
  toggle: string
}

/** The lowered factions as the fold draws them: the first few, or all of them once asked. */
export function questLowersShown(lowers: readonly string[], all: boolean): QuestLowersShown {
  const more = lowers.length > QUEST_LOWERS_TOP
  return {
    label: `Lowers ${plural(lowers.length, 'faction', 'factions')}`,
    names: all || !more ? [...lowers] : lowers.slice(0, QUEST_LOWERS_TOP),
    toggle: more ? (all ? 'Show fewer' : `Show all ${String(lowers.length)}`) : ''
  }
}

/** The label over the hits a quest's page states but ties to no step. */
export const QUEST_UNPINNED_LABEL = 'At some step (the page does not say which)'
