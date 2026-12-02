/**
 * A page's checklist lines -> the steps the Quests tab lists and links. PURE.
 *
 * Two passes. The first reads every line in page order (questStepLine.ts), so a short form
 * resolves against what the lines above it named. The second decides what each line is:
 *
 *  - A top line with lines under it that reads as a title is a PART, not a step: plain words
 *    ("The Hilt"), a bold line, a bare item or "Obtain [[Tattered Toupee]]" whose sub-lines say how
 *    to get it. The same shape is a STEP when a sub-line hands its item over or combines it
 *    ("Forage [[Fresh Tree Sap]]" with "Give the [[Fresh Tree Sap]] ... to [[Pythic Urson]]"
 *    under it), as is a top line that is itself an act (`Loot [[Crown]] from [[Lord Bergurgle]]`).
 *    A title deeper in the tree is dropped as a step; the part stays the top one. A title whose
 *    item no sub-line yields is both: the part's name and a step (`isGoal`).
 *  - A heading or bold line inside the block (questChecklist.ts) names the part where the list
 *    itself is flat.
 *  - `Receive [[X]]` on its own line is what the step before it yields (the Warrior Epic's
 *    checklist writes every hand-in that way).
 *  - `id` is a hash of the part and the line's text, so it survives a reorder; a line repeated
 *    word for word in one part gets `-2`, `-3`.
 */
import { createHash } from 'node:crypto'
import type { QuestItemNeed, QuestStep } from '../../src/shared/quests/types'
import { isBoldLine, shown } from './questChecklist'
import type { ChecklistLine } from './questChecklist'
import type { QuestNames } from './questNames'
import { readStepLine } from './questStepLine'
import type { StepDraft } from './questStepLine'
import { StepMemory } from './questStepMemory'

/** The longest text a step or a checklist line carries; the page has the rest. */
export const MAX_LINE = 260

export function clipText(text: string): string {
  return text.length <= MAX_LINE ? text : text.slice(0, MAX_LINE - 1).trimEnd() + '…'
}

export interface StepsResult {
  steps: QuestStep[]
  checklist: [number, string][]
  /** every checklist line in full (`checklist` clips the long ones) */
  checklistText: string[]
  /** quest pages a line says to complete first */
  prereq: string[]
  /** the items of blocks whose lead-in says they are handed in (`Turn-ins to [[NPC]]`, `She wants the following`) */
  turnIns: QuestItemNeed[]
}

export interface StepSeeds {
  names: QuestNames
  /** NPCs the page's header names: a line may use their short names */
  npcs: readonly string[]
  /** the quest's reward items: a title that names one is the goal, not a thing to fetch */
  rewards?: readonly string[]
}

export function stepId(part: string | undefined, text: string): string {
  const norm = `${part ?? ''}\n${text}`.toLowerCase().replace(/[^a-z0-9\n]+/g, ' ').trim()
  return createHash('sha1').update(norm).digest('hex').slice(0, 8)
}

/** A part's name: the line as shown, without the note, colon or full stop a title may end in. */
function partName(line: ChecklistLine): string {
  const text = shown(line.raw)
  return clipText(text.replace(/^;\s*/, '').replace(/\s*\(.*\)\s*$/, '').replace(/[:.]$/, '').trim() || text)
}

interface Node {
  line: ChecklistLine
  draft: StepDraft
  /** index of the last line under this one (itself when it has none) */
  end: number
}

/** Is `next` a line under `line`: deeper, in the same block, with no heading in between? */
function isUnder(next: ChecklistLine | undefined, line: ChecklistLine): boolean {
  if (next?.block !== line.block) return false
  return next.depth > line.depth && next.heading === line.heading
}

/** Pass 1: every line read in page order. Lines under one top line, or one heading, share a part. */
function readLines(lines: readonly ChecklistLine[], seeds: StepSeeds): Node[] {
  const memory = new StepMemory()
  for (const npc of seeds.npcs) memory.noteNpc(npc)
  let top = 0
  return lines.map((line, i) => {
    if (line.depth === 1) top = i
    const nested = line.depth > 1 || (lines[i + 1]?.depth ?? 1) > 1
    const heading = `${String(line.block)}|${line.heading ?? ''}`
    const part = nested ? `${heading}|${String(top)}` : heading
    let end = i
    while (isUnder(lines[end + 1], line)) end++
    return { line, draft: readStepLine(line.raw, { names: seeds.names, memory, part }), end }
  })
}

/** Does a line under `node` hand over or combine an item `node` says to get? */
function usedBelow(nodes: readonly Node[], at: number): boolean {
  const wanted = new Set((nodes[at].draft.needs ?? []).map((n) => n.item))
  if (wanted.size === 0) return false
  return nodes.slice(at + 1, nodes[at].end + 1).some((n) => {
    const taken = [...(n.draft.gives ?? []), ...(n.draft.kind === 'craft' ? (n.draft.needs ?? []) : [])]
    return taken.some((t) => wanted.has(t.item))
  })
}

/** A line with lines under it that names them rather than being one of them. */
function isTitle(nodes: readonly Node[], at: number): boolean {
  const n = nodes[at]
  if (n.end === at) return false
  if (isBoldLine(n.line.raw)) return true
  return n.draft.headingLike && !usedBelow(nodes, at)
}

interface Build {
  steps: QuestStep[]
  ids: Map<string, number>
  /** the last top line: the part it names (its own title, else its heading) and where it stands */
  open?: { part: string | undefined; block: number; heading: string | undefined }
  /** the step before, with its depth and block: a `Receive` line adds to it */
  last?: { depth: number; block: number; step: QuestStep }
}

function uniqueId(b: Build, part: string | undefined, text: string): string {
  const id = stepId(part, text)
  const n = (b.ids.get(id) ?? 0) + 1
  b.ids.set(id, n)
  return n === 1 ? id : `${id}-${String(n)}`
}

function toStep(b: Build, d: StepDraft, part: string | undefined): QuestStep {
  const { headingLike: _h, receiveOnly: _r, prereq: _p, ledIn: _l, text, kind, ...rest } = d
  const step: QuestStep = { id: uniqueId(b, part, text), order: b.steps.length, kind, text: clipText(text) }
  if (part !== undefined) step.part = part
  return { ...step, ...rest }
}

/** `Receive [[X]]` under a hand-in, a kill, a talk or a combine that named no yield: X is that step's. */
function foldReceive(b: Build, line: ChecklistLine, d: StepDraft): boolean {
  const prev = b.last
  if (!d.receiveOnly || !d.receives?.length || !prev) return false
  if (prev.depth !== line.depth || prev.block !== line.block) return false
  if (prev.step.receives !== undefined || !['give', 'kill', 'talk', 'craft'].includes(prev.step.kind)) return false
  prev.step.receives = d.receives
  return true
}

/**
 * A title that is also something to do: `Obtain [[A Wooden Heart]]` whose sub-lines say where to
 * look but never yield it. It stays a step, so the item is not lost. Not when a sub-line yields the
 * item (`... (to receive [[Tattered Toupee]])`: that line is the step), and not for the quest's own
 * reward (`Get the [[Torrid Corruptor]]` names the goal).
 */
function isGoal(nodes: readonly Node[], at: number, rewards: ReadonlySet<string>): boolean {
  const n = nodes[at]
  const needs = (n.draft.needs ?? []).map((x) => x.item)
  if (n.draft.kind !== 'get' || needs.length === 0 || isBoldLine(n.line.raw)) return false
  const yielded = new Set(nodes.slice(at + 1, n.end + 1).flatMap((c) => c.draft.receives ?? []))
  return !needs.some((item) => yielded.has(item) || rewards.has(item.toLowerCase()))
}

/** The part a line is in: under a top line, that line's; a heading in between starts its own. */
function partOf(b: Build, line: ChecklistLine): string | undefined {
  const under = line.depth > 1 && b.open?.block === line.block && b.open.heading === line.heading
  return under ? (b.open?.part ?? line.heading) : line.heading
}

/** Pass 2, one line: a title becomes the part, a `Receive` line folds, anything else is a step. */
function placeLine(b: Build, nodes: readonly Node[], i: number, rewards: ReadonlySet<string>): void {
  const n = nodes[i]
  const title = isTitle(nodes, i)
  if (title && isGoal(nodes, i, rewards)) b.steps.push(toStep(b, n.draft, partOf(b, n.line)))
  if (n.line.depth === 1) b.open = { part: title ? partName(n.line) : n.line.heading, block: n.line.block, heading: n.line.heading }
  if (title || foldReceive(b, n.line, n.draft)) return
  const step = toStep(b, n.draft, partOf(b, n.line))
  b.steps.push(step)
  b.last = { depth: n.line.depth, block: n.line.block, step }
}

/** Pass 2: titles become parts, `Receive` lines fold, the rest are steps. */
function buildSteps(nodes: readonly Node[], rewards: ReadonlySet<string>): QuestStep[] {
  const b: Build = { steps: [], ids: new Map() }
  nodes.forEach((_n, i) => placeLine(b, nodes, i, rewards))
  return b.steps
}

/** The steps a page's checklist lines make. */
export function stepsFromChecklist(lines: readonly ChecklistLine[], seeds: StepSeeds): StepsResult {
  const nodes = readLines(lines, seeds)
  const checklist = lines.map((l): [number, string] => [l.depth, clipText(shown(l.raw))])
  const prereq = [...new Set(nodes.flatMap((n) => n.draft.prereq ?? []))]
  const rewards = new Set((seeds.rewards ?? []).map((r) => r.toLowerCase()))
  // Under a lead-in that says so, a line that is an item is an item to hand in.
  const turnIns = nodes.flatMap((n, i) => (n.line.turnIn && n.draft.kind === 'get' && !isTitle(nodes, i) ? (n.draft.needs ?? []) : []))
  return { steps: buildSteps(nodes, rewards), checklist, checklistText: lines.map((l) => shown(l.raw)), prereq, turnIns }
}
