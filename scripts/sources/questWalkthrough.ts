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
import { normalizeLine, tokenize } from './questLine'
import { splitSections, stripMarkup, titleKey } from './questPage'
import { readStepLine } from './questStepLine'
import type { StepDraft } from './questStepLine'
import { StepMemory } from './questStepMemory'
import { withoutMadeVia } from './questCombine'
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

/** The sentence only says what the one before it yields: the line reader took it with that one. */
const RESULT_RE = /^(?:you\s+)?(?:will\s+)?(?:rec(?:ei|ie)ves?|loots?)\b/i

/** A later sentence hands something to "him" or "her": the NPC the line named. `Bring them back along with ...` names nobody. */
const TO_THEM_RE = /\b(?:give|hand|bring|offer|deliver)s?\s+(?:(?:it|them|this|that)\s+)?(?:(?:back|over)\s+)?(?:to\s+)?(?:him|her)\b|\bto\s+(?:him|her)\b/i

/** The last NPC a sentence links: who a "her" in the next sentence of the same line means. */
function npcNamedIn(w: Walk, sentence: string): string | undefined {
  const names = w.seeds.names
  return tokenize(normalizeLine(sentence))
    .links.filter((l) => names.isNpc(l.target) && !names.isItem(l.target) && !names.isZone(l.target))
    .at(-1)?.target
}

/**
 * One instruction line, sentence by sentence: `Travel to ... [[Serna Tasknon]] is located at ... Give
 * her the Inert Potion.` A hand-in that names nobody is to the NPC who spoke last when it opens the
 * line, and to the NPC the line itself named when it comes later; one that says where to go first
 * ("Return to Davorre and give him ...") names its own, read or not.
 */
function addStep(w: Walk, text: string): void {
  const ctx = { names: w.seeds.names, memory: w.memory, part: w.part }
  let near: string | undefined
  normalizeLine(text)
    .split(SENTENCE_RE)
    .forEach((sentence, i, all) => {
      if (i === 1 && RESULT_RE.test(sentence)) return
      // The first sentence is read with the one after it, which may be its result (`... Receive [[X]].`).
      const d = readStepLine(i === 0 ? all.slice(0, 2).join(' ') : sentence, ctx)
      if (d.kind === 'give' && d.npc === undefined && !d.ledIn) d.npc = i === 0 ? w.speaker : TO_THEM_RE.test(sentence) ? near : undefined
      pushStep(w, d)
      near = npcNamedIn(w, sentence) ?? d.npc ?? near
    })
}

function pushStep(w: Walk, d: StepDraft): void {
  // A hand-in with a thing left unread would be written here as less than the page asks for.
  const said = d.kind === 'give' && d.unread ? undefined : describe(d)
  if (said === undefined) return
  const id = stepId(w.part, said)
  if (w.seen.has(id)) return
  w.seen.add(id)
  // No zone or position: in a walkthrough's sentence they belong to whatever its last clause is about
  // (`Hand [[Nultal Malfoot]] 4 [[Skunk Scent Gland]]s, looted from ... the [[Butcherblock Mountains]]`).
  const { headingLike: _h, receiveOnly: _r, prereq: _p, ledIn: _i, wanted: _w, unread: _u, text: _t, loc: _l, zone: _z, ...rest } = d
  const step: QuestStep = { ...rest, id, order: w.steps.length, text: said }
  if (w.part !== undefined) step.part = w.part
  w.steps.push(step)
}

/** A `;Heading` names the part from here on; an NPC's own line names who spoke last. Neither is an instruction. */
function namesPartOrSpeaker(w: Walk, line: string): boolean {
  // `;You say, 'What lost skulls?'` is a say line set in bold by its `;`, not the name of a part.
  const part = /^\s*;\s*You say\b/i.test(line) ? null : PART_RE.exec(line)
  const speaker = part ? null : SPEAKER_RE.exec(stripMarkup(line))
  if (part) w.part = stripMarkup(part[1]).replace(/:$/, '').trim() || undefined
  if (speaker) w.speaker = w.known.get(titleKey(speaker[1].trim()))
  return part !== null || speaker !== null
}

function walkLine(w: Walk, line: string): void {
  if (FACBLOCK_OPEN_RE.test(line)) w.inFacblock = true
  if (w.inFacblock) {
    if (FACBLOCK_CLOSE_RE.test(line)) w.inFacblock = false
    return
  }
  if (namesPartOrSpeaker(w, line)) return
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
  for (const item of seeds.items ?? []) memory.noteNamed(item)
  const known = new Map(seeds.npcs.map((n) => [titleKey(n), n]))
  const w: Walk = { seeds, known, memory, steps: [], seen: new Set(), inFacblock: false }
  for (const line of bodyLines(wikitext)) walkLine(w, line)
  return w.steps
}

/** The verb of an instruction to hand something over (not `gives`, `gave`, `returned`: those tell what an NPC did). */
const HAND_IN_RE = /\b(?:hand(?:ing)?(?:\s+(?:in|over))?|giv(?:e|ing)|offer(?:ing)?|turn(?:ing)?[\s-]in(?:\s+of)?|bring(?:ing)?|return(?:ing)?(?!\s+to\b)|deliver(?:ing)?)\b/gi
/** What may stand right before that verb: the sentence's start, or a word that keeps the player as the one acting. */
const ACTOR_RE = /(?:^|[.;:,(]\s*|\b(?:to|and|then|must|should|can|may|you|now|next|upon|after|once|when|by|simply|just|please|(?:up)?on the)\s+)$/i
/** Before the verb: the sentence warns against the hand-in (`Garuc is not pleased if you give him ...`). */
const WARNING_RE = /\b(?:not|never|don't|do not|cannot|can't|won't|avoid|warning|instead of)\b/i
/** Before the verb: the sentence tells how the quest is come by, and the hand-in is an earlier quest's (`This quest is sometimes given to you after you return 4 [[Bone Chips]] ...`). */
const EARLIER_RE = /\b(?:quest|task)\s+(?:is|was|can be|may be)\s+(?:\w+\s+)?(?:given|offered|started|unlocked|available)\b/i
/** After the verb: the thing goes to the player, so it is no hand-in. */
const TO_PLAYER_RE = /^\s*(?:you|back|it back|out)\b|\b(?:to|for)\s+you\b/i
const SENTENCE_RE = /(?<=[.!?])\s+(?=[A-Z'[])/
/** Where a hand-in's sentence turns to what comes of it: `The reward when you turn in two [[Liver]] is a [[Bladder]]`. */
const OUTCOME_RE = /\b(?:is|are)\s+(?:a|an|the|your)\b/i

/** A sentence re-read from each of its hand-in verbs on, as `Give ...`: the verb the player acts by, not one about the NPC. */
function handInForms(text: string): string[] {
  const out: string[] = []
  for (const verb of text.matchAll(HAND_IN_RE)) {
    const before = text.slice(0, verb.index)
    const after = text.slice(verb.index + verb[0].length)
    if (ACTOR_RE.test(before) && !WARNING_RE.test(before) && !EARLIER_RE.test(before) && !TO_PLAYER_RE.test(after)) out.push(`Give ${after.split(OUTCOME_RE)[0]}`)
  }
  return out
}

/** The game's own line for a hand-in, quoted on the page: `You give the note to [[Harbinger Glosk]]`, `You offered 1 Emissary Head to ...`. */
const LOG_GIVE_RE = /^[\s:*']*You (?:give|gave|hand|handed|offer|offered)\b/i
const LOG_PAST_RE = /^[\s:*']*You (?:gave|handed|offered)\b/i
const LINK_RE = /\[\[\s*([^\]|#]+)/g

/**
 * How many different hand-ins the walkthrough's instruction lines state: its bold and numbered
 * lines and the game's own `You give ...` lines, each sentence that tells the player to hand
 * something over, counted once per set of things it links.
 */
export function statedHandIns(wikitext: string): number {
  const seen = new Set<string>()
  let inFacblock = false
  for (const line of bodyLines(wikitext)) {
    if (FACBLOCK_OPEN_RE.test(line)) inFacblock = true
    const skip = inFacblock || SPEAKER_RE.test(stripMarkup(line))
    if (FACBLOCK_CLOSE_RE.test(line)) inFacblock = false
    if (!skip) for (const key of handInKeys(line)) seen.add(key)
  }
  return seen.size
}

/** One key per hand-in sentence of an instruction line: the things it links, else its words. */
function handInKeys(line: string): string[] {
  const instruction = BOLD_LINE_RE.exec(line)?.[1] ?? NUMBERED_RE.exec(line)?.[1] ?? (LOG_GIVE_RE.test(line) ? line : '')
  const out: string[] = []
  for (const sentence of instruction.split(SENTENCE_RE)) {
    const said = normalizeLine(sentence).replace(LOG_PAST_RE, 'You give')
    if (handInForms(said).length === 0) continue
    const links = [...sentence.matchAll(LINK_RE)].map((m) => titleKey(m[1])).sort()
    out.push(links.length > 0 ? links.join('|') : titleKey(stripMarkup(sentence)))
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
  // `[[Metal Bits]] (made via ... 2 [[Small Pieces of Ore]] ...`: what an item is made of is no hand-in (questCombine.ts)
  return withoutMadeVia(line)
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
