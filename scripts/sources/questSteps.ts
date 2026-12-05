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
 *    word for word in one part gets `-2`, `-3`. The hash is src/shared/quests/questStepId.ts, which
 *    the loader uses too: the committed file holds an id only where the loader's rule would not
 *    give this one (a line cut at MAX_LINE is hashed whole here), questPack.ts `slimQuestPack`.
 */
import type { QuestItemNeed, QuestStep } from '../../src/shared/quests/types'
import { isBoldLine, shown } from './questChecklist'
import { normalizeLine, tokenize } from './questLine'
import type { ChecklistLine } from './questChecklist'
import type { QuestNames } from './questNames'
import { readStepLine } from './questStepLine'
import type { StepDraft } from './questStepLine'
import { M, re } from './questStepShared'
import { StepMemory } from './questStepMemory'
import { stepId } from '../../src/shared/quests/questStepId'
import { rewardOfPart, setParts, turnInStep } from './questTurnIn'
import type { TurnInGroup } from './questTurnIn'

/** The longest text a step or a checklist line carries; the page has the rest. */
export { stepId } from '../../src/shared/quests/questStepId'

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
  /** two parts or more are each named after a different reward (questTurnIn.ts) */
  setPage: boolean
}

export interface StepSeeds {
  names: QuestNames
  /** NPCs the page's header names: a line may use their short names */
  npcs: readonly string[]
  /** the quest's reward items: a title that names one is the goal, not a thing to fetch */
  rewards?: readonly string[]
  /** items the page names anywhere (required items and rewards): a line may spell one out with no link */
  items?: readonly string[]
  /** the quest's giver, when the header names exactly one NPC */
  giver?: string
  /** every NPC the header's giver cell names */
  givers?: readonly string[]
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
  for (const item of seeds.items ?? []) memory.noteNamed(item)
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
  /** the parts of blocks whose lead-in says their items are handed in */
  groups: TurnInGroup[]
  rewards: readonly string[]
}

function uniqueId(b: Build, part: string | undefined, text: string): string {
  const id = stepId(part, text)
  const n = (b.ids.get(id) ?? 0) + 1
  b.ids.set(id, n)
  return n === 1 ? id : `${id}-${String(n)}`
}

function toStep(b: Build, d: StepDraft, part: string | undefined): QuestStep {
  const { headingLike: _h, receiveOnly: _r, prereq: _p, ledIn: _l, wanted: _w, unread: _u, text, kind, ...rest } = d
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

const NOTE_RE = /^\W*notes?\b\s*[:-]/i

/** The part a line is in: under a top line, that line's; a heading in between starts its own. */
function partOf(b: Build, line: ChecklistLine): string | undefined {
  const under = line.depth > 1 && b.open?.block === line.block && b.open.heading === line.heading
  return under ? (b.open?.part ?? line.heading) : line.heading
}

/** Pass 2, one line: a title becomes the part, a `Receive` line folds, anything else is a step. */
function placeLine(b: Build, nodes: readonly Node[], i: number, rewards: ReadonlySet<string>): void {
  const n = nodes[i]
  // `Note: If you are in a group ...` says something about the step above; it stays in `checklist` only.
  if (NOTE_RE.test(shown(n.line.raw))) return
  const title = isTitle(nodes, i)
  if (title && isGoal(nodes, i, rewards)) b.steps.push(toStep(b, n.draft, partOf(b, n.line)))
  if (n.line.depth === 1) b.open = { part: title ? partName(n.line) : n.line.heading, block: n.line.block, heading: n.line.heading }
  if (!title && !foldReceive(b, n.line, n.draft)) {
    const step = toStep(b, n.draft, partOf(b, n.line))
    b.steps.push(step)
    b.last = { depth: n.line.depth, block: n.line.block, step }
  }
  noteTurnIn(b, n, title)
}

function groupOf(b: Build, line: ChecklistLine, part: string | undefined, make: boolean): TurnInGroup | undefined {
  const found = b.groups.find((g) => g.block === line.block && g.part === part && g.intro === line.intro)
  if (found || !make) return found
  const g: TurnInGroup = { part, block: line.block, intro: line.intro ?? '', needs: [], depth: Number.MAX_SAFE_INTEGER, at: b.steps.length }
  b.groups.push(g)
  return g
}

/**
 * Under a lead-in that says so, a line's item is one to hand in. It counts for the part the line
 * is in: the piece a top line names (that line is the piece, not a thing to bring), else the
 * heading; an item with a sub-list of its own counts for the heading, its sub-list for nothing.
 */
function noteTurnIn(b: Build, n: Node, title: boolean): void {
  const { line, draft } = n
  if (!line.turnIn || line.intro === undefined) return
  const top = title && line.depth === 1
  const piece = top && rewardOfPart(partName(line), b.rewards) !== undefined
  const part = turnInPart(b, line, top, piece)
  const g = groupOf(b, line, part, true)
  if (!g) return
  g.at = b.steps.length
  const outer = rewardOfPart(part, b.rewards) === undefined && part !== line.heading ? groupOf(b, line, line.heading, false) : undefined
  if (outer) outer.at = b.steps.length
  if (line.depth <= g.depth) addWanted(g, line.depth, piece ? undefined : wantedOf(draft))
}

function turnInPart(b: Build, line: ChecklistLine, top: boolean, piece: boolean): string | undefined {
  if (!top) return partOf(b, line)
  return piece ? partName(line) : line.heading
}

/** The item a line under a turn-in lead-in is for: the item it names, or the one its note says how to get. */
function wantedOf(draft: StepDraft): QuestItemNeed[] {
  return draft.wanted ?? (draft.kind === 'get' ? (draft.needs ?? []) : [])
}

/** `wanted` undefined: the line is the piece itself. Empty: a line that named nothing, so the list is not known whole. */
function addWanted(g: TurnInGroup, depth: number, wanted: QuestItemNeed[] | undefined): void {
  if (wanted === undefined) return
  if (wanted.length === 0) {
    g.partial = true
    return
  }
  if (depth < g.depth) g.needs = []
  g.depth = depth
  g.needs.push(...wanted)
}

/** Each turn-in part's hand-in, put after the part's last step. Returns the items of the parts that got none. */
function addTurnIns(b: Build, seeds: StepSeeds): QuestItemNeed[] {
  const left: QuestItemNeed[] = []
  const turn = { names: seeds.names, npcs: seeds.npcs, giver: seeds.giver, rewards: b.rewards }
  for (const g of [...b.groups].sort((x, y) => y.at - x.at)) {
    const made = turnInStep(g, turn)
    const stated = made !== undefined && b.steps.some((s) => s.kind === 'give' && s.part === made.part && s.npc === made.npc)
    if (made === undefined || stated) left.unshift(...g.needs)
    else b.steps.splice(g.at, 0, { ...made, id: uniqueId(b, made.part, made.text), order: 0 })
  }
  b.steps.forEach((s, i) => (s.order = i))
  return left
}

/** On a set page a part's last hand-in, when it is to a giver, is what yields the piece. */
function crownSetParts(steps: QuestStep[], seeds: StepSeeds): boolean {
  const parts = setParts(steps, seeds.rewards ?? [])
  const givers = new Set(seeds.givers ?? [])
  for (const [part, reward] of parts) {
    const last = steps.filter((s) => s.part === part && s.kind === 'give').at(-1)
    if (last?.npc !== undefined && givers.has(last.npc) && last.receives === undefined) last.receives = [reward]
  }
  return parts.size > 0
}

/**
 * A block further down that names again, and only, what one part above already named is the same
 * list a second time (the long walkthrough's ingredient list after the short one's): not read.
 */
function withoutRepeats(lines: readonly ChecklistLine[]): ChecklistLine[] {
  const named = new Map<string, Set<string>>()
  const dropped = new Set<number>()
  const linksOf = (l: ChecklistLine): string[] => tokenize(normalizeLine(l.raw)).links.map((x) => x.target.toLowerCase())
  for (const block of new Set(lines.map((l) => l.block))) {
    const own = lines.filter((l) => l.block === block)
    const links = new Set(own.flatMap(linksOf))
    const repeat = !own.some((l) => l.turnIn) && links.size >= 2 && [...named.values()].some((p) => [...links].every((x) => p.has(x)))
    if (repeat) dropped.add(block)
    else for (const l of own) addTo(named, `${String(block)}|${l.heading ?? ''}`, linksOf(l))
  }
  return lines.filter((l) => !dropped.has(l.block))
}

function addTo(sets: Map<string, Set<string>>, key: string, values: readonly string[]): void {
  const set = sets.get(key) ?? new Set<string>()
  for (const v of values) set.add(v)
  sets.set(key, set)
}

const YIELDING = new Set<QuestStep['kind']>(['kill', 'give', 'craft'])

/**
 * A title names one item (`Get the [[Burning Soul of the Pious]]`) and nothing under it says where
 * the item comes from: the last kill, hand-in or combine under it is what yields it (`Kill Hayle for
 * the Soul`), when that line names no yield of its own.
 */
function yieldTitles(nodes: readonly Node[]): number {
  let n = 0
  nodes.forEach((node, at) => {
    const named = [...(node.draft.kind === 'get' ? (node.draft.needs ?? []).map((x) => x.item) : []), ...(node.draft.receives ?? [])]
    if (named.length !== 1 || !isTitle(nodes, at)) return
    const under = nodes.slice(at + 1, node.end + 1)
    if (under.some((c) => (c.draft.receives ?? []).includes(named[0]))) return
    const last = under.filter((c) => YIELDING.has(c.draft.kind)).at(-1)
    // Not the line that hands the item itself over, and not one that already says what it yields.
    if (!last || last.draft.receives?.length || (last.draft.gives ?? []).some((g) => g.item === named[0])) return
    last.draft.receives = [named[0]]
    n++
  })
  return n
}

/** A line that is one item and nothing else: `[[Torn Page of Mastery Wind]].`, `A [[Withered 3 Inch Finger]]`. */
const ITEM_ONLY_RE = re(String.raw`^[\s\W]*(?:(?:an?|the|some)\s+)?${M}[^\w]*$`)

/** The one item a `get` draft names, once and with no one to get it from, else undefined. */
function soleItem(draft: StepDraft): string | undefined {
  const needs = draft.needs ?? []
  if (draft.kind !== 'get' || needs.length !== 1 || (needs[0].count ?? 1) > 1) return undefined
  return draft.npc === undefined && !draft.gives?.length && !draft.receives?.length ? needs[0].item : undefined
}

function isItemOnly(nodes: readonly Node[], at: number, depth: number): boolean {
  const { line, draft, end } = nodes[at]
  const item = soleItem(draft)
  if (line.depth !== depth || end !== at || item === undefined) return false
  const tok = tokenize(normalizeLine(line.raw))
  const one = ITEM_ONLY_RE.exec(tok.t)
  return one !== null && tok.links[Number(one[1])]?.target === item
}

/**
 * A kill whose drops are the lines under it: `Kill [[A Magician]] ... until you have the:` over four
 * torn pages, `Kill [[a goblin penkeeper]] ... and loot` over three keys. The items are what the kill
 * yields and the lines under it are no steps of their own (Malkil 2026-12-05, on the Magician Epic: the
 * lead-in drew a kill step beside four item steps it duplicated). Only when the kill names
 * no yield itself, no line is under a turn-in lead-in, and every line under it is one item, once, with
 * nothing under it. Returns the lines folded into a kill.
 */
function yieldLists(nodes: readonly Node[]): Set<number> {
  const folded = new Set<number>()
  nodes.forEach((node, at) => {
    if (node.draft.kind !== 'kill' || node.draft.npc === undefined || node.draft.receives?.length || node.end === at) return
    const under = nodes.slice(at + 1, node.end + 1)
    if (node.line.turnIn || under.some((c) => c.line.turnIn)) return
    if (!under.every((_c, i) => isItemOnly(nodes, at + 1 + i, node.line.depth + 1))) return
    const items = under.map((c) => (c.draft.needs ?? [])[0].item)
    if (new Set(items).size !== items.length) return
    node.draft.receives = items
    for (let i = at + 1; i <= node.end; i++) folded.add(i)
  })
  return folded
}

/** The same for a part named by a heading that is an item's name (`'''Orb of Frozen Water'''`). */
function yieldHeadings(steps: QuestStep[], isItem: (name: string) => boolean): number {
  let n = 0
  for (const part of new Set(steps.map((s) => s.part))) {
    if (part === undefined || !isItem(part)) continue
    const own = steps.filter((s) => s.part === part)
    const named = (s: QuestStep): boolean => [...(s.receives ?? []), ...(s.gives ?? []).map((g) => g.item)].some((x) => x.toLowerCase() === part.toLowerCase())
    const last = own.filter((s) => YIELDING.has(s.kind)).at(-1)
    if (!last || last.receives?.length || own.some(named)) continue
    last.receives = [part]
    n++
  }
  return n
}

/** Pass 2: titles become parts, `Receive` lines fold, the rest are steps. */
function buildSteps(nodes: readonly Node[], seeds: StepSeeds, folded: ReadonlySet<number>): { steps: QuestStep[]; left: QuestItemNeed[] } {
  const rewards = new Set((seeds.rewards ?? []).map((r) => r.toLowerCase()))
  const b: Build = { steps: [], ids: new Map(), groups: [], rewards: seeds.rewards ?? [] }
  nodes.forEach((_n, i) => {
    if (!folded.has(i)) placeLine(b, nodes, i, rewards)
  })
  return { steps: b.steps, left: addTurnIns(b, seeds) }
}

/** The steps a page's checklist lines make. */
export function stepsFromChecklist(all: readonly ChecklistLine[], seeds: StepSeeds): StepsResult {
  const lines = withoutRepeats(all)
  const nodes = readLines(lines, seeds)
  const folded = yieldLists(nodes)
  yieldTitles(nodes)
  const checklist = lines.map((l): [number, string] => [l.depth, clipText(shown(l.raw))])
  const prereq = [...new Set(nodes.flatMap((n) => n.draft.prereq ?? []))]
  const built = buildSteps(nodes, seeds, folded)
  const setPage = crownSetParts(built.steps, seeds)
  const pageItems = new Set((seeds.items ?? []).map((i) => i.toLowerCase()))
  yieldHeadings(built.steps, (name) => pageItems.has(name.toLowerCase()))
  return { steps: built.steps, checklist, checklistText: lines.map((l) => shown(l.raw)), prereq, turnIns: built.left, setPage }
}
