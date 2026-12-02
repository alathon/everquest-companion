/**
 * Steps and hand-ins read from a walkthrough, for the pages with no checklist. PURE.
 *
 * Only the lines an editor wrote as instructions are read, never the prose around them:
 *
 *   '''Hand in three [[Fire Beetle Eye]]s.'''     a bold-only line (the classic one-turn-in page)
 *   # Kill [[Capt Surestout]] in the [[Ocean of Tears]] at location +800, -5400.     a numbered line
 *
 * Each goes through the checklist's own line reader (questStepLine.ts) and is kept only when it
 * read as a whole act: a hand-in with its NPC, a kill with its mob, a say with its words and NPC,
 * an item to obtain. A hand-in line that names no NPC is to the NPC who spoke last above it
 * (`: Basher Nanrum says '...'`). The step's `text` is written here from what was read ("Give 3x
 * Fire Beetle Eye to Basher Nanrum"): the walkthrough's own sentences are not copied into data.
 *
 * `proseHandIns` is the looser read behind `QuestDetail.handIns` on a page with no steps at all:
 * the linked items of any sentence, cut at its hand-in verb, that reads as a hand-in.
 */
import type { QuestItemNeed, QuestStep } from '../../src/shared/quests/types'
import { normalizeLine } from './questLine'
import { splitSections, stripMarkup, titleKey } from './questPage'
import { readStepLine } from './questStepLine'
import type { StepDraft } from './questStepLine'
import { StepMemory } from './questStepMemory'
import { stepId } from './questSteps'
import type { StepSeeds } from './questSteps'

const REWARD_HEADING_RE = /^(?!.*\bwalkthrough\b).*\brewards?\b/i
const BOLD_LINE_RE = /^\s*'''([^']+(?:'{1,2}[^']+)*)'''\s*(?:\([^)]*\))?\s*(?:<br\s*\/?>)?\s*$/i
/** A numbered line: the wiki's `#` list, or a number the editor typed (`2. Give [[Puab's Token]] to ...`). */
const NUMBERED_RE = /^\s*(?:#(?![#:*])|\d{1,2}[.)]\s)\s*(.+)$/
const SPEAKER_RE = /^[\s:*]*(.{2,60}?)\s+(?:says?|shouts?|replies|responds|exclaims)\b,?\s*['"]/i
const PART_RE = /^\s*;\s*(.+)$/
const FACBLOCK_OPEN_RE = /<div[^>]*facblock/i
const FACBLOCK_CLOSE_RE = /<\/div>/i

function items(list: readonly QuestItemNeed[] | undefined): string {
  return (list ?? []).map((n) => (n.count ? `${String(n.count)}x ${n.item}` : n.item)).join(', ')
}

const yields = (d: StepDraft): string => (d.receives ?? []).join(', ')
const withTail = (lead: string, word: string, tail: string | undefined): string => (tail ? `${lead} ${word} ${tail}` : lead)

/** One kind's sentence, from what the line reader took; '' where a needed part is missing. */
const DESCRIBE: Partial<Record<StepDraft['kind'], (d: StepDraft) => string>> = {
  give: (d) => {
    const given = [items(d.gives), d.coin].filter(Boolean).join(' and ')
    return d.npc && given ? `Give ${given} to ${d.npc}` : ''
  },
  kill: (d) => (d.npc ? withTail(`Kill ${d.npc}`, 'and loot', yields(d)) : ''),
  talk: (d) => (d.npc && d.say ? `Say "${d.say}" to ${d.npc}` : ''),
  get: (d) => (d.needs?.length ? withTail(`Obtain ${items(d.needs)}`, 'from', d.npc) : ''),
  buy: (d) => (d.needs?.length ? `Buy ${items(d.needs)}` : ''),
  loot: (d) => (yields(d) ? `Loot ${yields(d)}` : ''),
  craft: (d) => (yields(d) ? withTail(`Make ${yields(d)}`, 'in', d.container) : '')
}

/** A step's text in our words. Undefined when the line was not a whole act. */
function describe(d: StepDraft): string | undefined {
  const said = DESCRIBE[d.kind]?.(d) ?? ''
  return said === '' ? undefined : said
}

interface Walk {
  seeds: StepSeeds
  known: Map<string, string>
  memory: StepMemory
  steps: QuestStep[]
  seen: Set<string>
  part?: string
  speaker?: string
  inFacblock: boolean
}

function addStep(w: Walk, text: string): void {
  const d = readStepLine(text, { names: w.seeds.names, memory: w.memory, part: w.part })
  // A hand-in that names nobody is to the NPC who spoke last. One that says where to go first
  // ("Return to Davorre and give him ...") names its own, read or not.
  if (d.kind === 'give' && d.npc === undefined && !d.ledIn) d.npc = w.speaker
  pushStep(w, d)
}

function pushStep(w: Walk, d: StepDraft): void {
  const said = describe(d)
  if (said === undefined) return
  const id = stepId(w.part, said)
  if (w.seen.has(id)) return
  w.seen.add(id)
  // No zone or position: in a walkthrough's sentence they belong to whatever its last clause is about
  // (`Hand [[Nultal Malfoot]] 4 [[Skunk Scent Gland]]s, looted from ... the [[Butcherblock Mountains]]`).
  const { headingLike: _h, receiveOnly: _r, prereq: _p, ledIn: _i, text: _t, loc: _l, zone: _z, ...rest } = d
  const step: QuestStep = { ...rest, id, order: w.steps.length, text: said }
  if (w.part !== undefined) step.part = w.part
  w.steps.push(step)
}

function walkLine(w: Walk, line: string): void {
  if (FACBLOCK_OPEN_RE.test(line)) w.inFacblock = true
  if (w.inFacblock) {
    if (FACBLOCK_CLOSE_RE.test(line)) w.inFacblock = false
    return
  }
  const part = PART_RE.exec(line)
  if (part) {
    w.part = stripMarkup(part[1]).replace(/:$/, '').trim() || undefined
    return
  }
  const speaker = SPEAKER_RE.exec(stripMarkup(line))
  if (speaker) {
    w.speaker = w.known.get(titleKey(speaker[1].trim()))
    return
  }
  const instruction = BOLD_LINE_RE.exec(line)?.[1] ?? NUMBERED_RE.exec(line)?.[1]
  if (instruction !== undefined) addStep(w, instruction)
  else if (line.includes('[[')) for (const sentence of line.replace(/^[\s:;*#']+/, '').split(SENTENCE_RE)) proseGive(w, sentence)
}

/**
 * A sentence of the walkthrough's prose that is a whole hand-in by itself: `Go back to [[The Kerran
 * Sha`rr]] and give them the [[Heretic Insurrection Orders]].` Kept only when the NPC is a linked
 * mob page and every item a linked item page: prose has no short forms this reader trusts.
 */
function proseGive(w: Walk, sentence: string): void {
  const names = w.seeds.names
  const text = normalizeLine(sentence)
  const forms = [text, ...handInForms(text)]
  for (const form of forms) {
    const d = readStepLine(form, { names, memory: new StepMemory(), part: w.part })
    const gives = d.gives ?? []
    if (d.kind !== 'give' || d.npc === undefined || !names.isNpc(d.npc) || gives.length === 0) continue
    if (!gives.every((g) => names.isItem(g.item))) continue
    pushStep(w, d)
    return
  }
}

/** The walkthrough's own text: every section but the rewards, the header table off. */
function bodyLines(wikitext: string): string[] {
  const { lead, sections } = splitSections(wikitext.replace(/\r\n/g, '\n'))
  const body = [lead, ...sections.filter((s) => !REWARD_HEADING_RE.test(s.heading)).map((s) => s.text)]
  return body.join('\n').split('\n')
}

/** The steps a page with no checklist states as instructions; [] when it states none that read whole. */
export function stepsFromWalkthrough(wikitext: string, seeds: StepSeeds): QuestStep[] {
  const memory = new StepMemory()
  for (const npc of seeds.npcs) memory.noteNpc(npc)
  const known = new Map(seeds.npcs.map((n) => [titleKey(n), n]))
  const w: Walk = { seeds, known, memory, steps: [], seen: new Set(), inFacblock: false }
  for (const line of bodyLines(wikitext)) walkLine(w, line)
  return w.steps
}

/** The verb of an instruction to hand something over (not `gives`, `gave`, `returned`: those tell what an NPC did). */
const HAND_IN_RE = /\b(?:hand(?:ing)?(?:\s+(?:in|over))?|giv(?:e|ing)|turn(?:ing)?[\s-]in(?:\s+of)?|bring(?:ing)?|return(?:ing)?(?!\s+to\b)|deliver(?:ing)?)\b/gi
/** What may stand right before that verb: the sentence's start, or a word that keeps the player as the one acting. */
const ACTOR_RE = /(?:^|[.;:,(]\s*|\b(?:to|and|then|must|should|can|may|you|now|next|upon|after|once|when|by|simply|just|please|(?:up)?on the)\s+)$/i
/** Before the verb: the sentence warns against the hand-in (`Garuc is not pleased if you give him ...`). */
const WARNING_RE = /\b(?:not|never|don't|do not|cannot|can't|won't|avoid|warning|instead of)\b/i
/** After the verb: the thing goes to the player, so it is no hand-in. */
const TO_PLAYER_RE = /^\s*(?:you|back|it back|out)\b|\b(?:to|for)\s+you\b/i
const SENTENCE_RE = /(?<=[.!?])\s+(?=[A-Z'[])/

/** A sentence re-read from each of its hand-in verbs on, as `Give ...`: the verb the player acts by, not one about the NPC. */
function handInForms(text: string): string[] {
  const out: string[] = []
  for (const verb of text.matchAll(HAND_IN_RE)) {
    const before = text.slice(0, verb.index)
    const after = text.slice(verb.index + verb[0].length)
    if (ACTOR_RE.test(before) && !WARNING_RE.test(before) && !TO_PLAYER_RE.test(after)) out.push(`Give ${after}`)
  }
  return out
}

/** The hand-in a sentence states, read from its first hand-in verb that has one (`Return to X and give ...`: the second). */
function handInOf(sentence: string, seeds: StepSeeds): QuestItemNeed[] {
  for (const form of handInForms(normalizeLine(sentence))) {
    const d = readStepLine(form, { names: seeds.names, memory: new StepMemory(), part: undefined })
    if (d.kind === 'give' && d.gives?.length) return d.gives
  }
  return []
}

/** The hand-ins one line's sentences state. */
function lineHandIns(line: string, seeds: StepSeeds): QuestItemNeed[] {
  return line
    .replace(/^[\s:;*#']+/, '')
    .split(SENTENCE_RE)
    .flatMap((sentence) => handInOf(sentence, seeds))
}

/** Items the page's own sentences say to hand over, with the highest count stated for each. */
export function proseHandIns(wikitext: string, seeds: StepSeeds): QuestItemNeed[] {
  const out = new Map<string, QuestItemNeed>()
  let inFacblock = false
  for (const line of bodyLines(wikitext)) {
    if (FACBLOCK_OPEN_RE.test(line)) inFacblock = true
    const skip = inFacblock || SPEAKER_RE.test(stripMarkup(line))
    if (FACBLOCK_CLOSE_RE.test(line)) inFacblock = false
    if (skip || !line.includes('[[')) continue
    for (const need of lineHandIns(line, seeds)) {
      const prev = out.get(titleKey(need.item))
      if (!prev || (need.count ?? 1) > (prev.count ?? 1)) out.set(titleKey(need.item), need)
    }
  }
  return [...out.values()]
}
