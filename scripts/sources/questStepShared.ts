/**
 * What the step-line readers share (questStepLine.ts): the draft a line becomes, what a link can
 * stand for, and the parts every kind of line states the same way: its place, its sentence, the
 * quests it says to do first. PURE.
 */
import type { QuestFactionGate, QuestItemNeed, QuestLoc, QuestStepKind } from '../../src/shared/quests/types'
import { MARK } from './questLine'
import type { LineLink, LineTokens } from './questLine'
import type { QuestNames } from './questNames'
import type { StepMemory } from './questStepMemory'

export interface StepDraft {
  kind: QuestStepKind
  text: string
  npc?: string
  zone?: string
  loc?: QuestLoc
  gives?: QuestItemNeed[]
  receives?: string[]
  needs?: QuestItemNeed[]
  gate?: QuestFactionGate
  say?: string
  coin?: string
  container?: string
  optional?: boolean
  /** quest pages the line says to complete */
  prereq?: string[]
  /** a bare `Receive [[X]]` line: what the step before it yields */
  receiveOnly?: boolean
  /** the line opened with a lead-in that says where or to whom ("Return to Davorre and ...") */
  ledIn?: boolean
  /** a thing the line hands over named nothing this reader knows: `gives` is not the whole hand-in */
  unread?: boolean
  /** the item the line is for, when the line is how to get it (`[[Icon]] (Give [[Flute]] to [[Lianna]])`) */
  wanted?: QuestItemNeed[]
  /** reads as a heading when sub-lines follow it (plain words, a bare item, "Obtain X") */
  headingLike: boolean
}

export interface LineContext {
  names: QuestNames
  memory: StepMemory
  part: string | undefined
}

export interface Line {
  tok: LineTokens
  ctx: LineContext
  /** the NPC a lead-in names ("Return to [[Dorian G`Wyn]] and give them ...") */
  leadNpc?: string
  /** the zone the line opens with (`Skyshrine: Hail Oglard, ...`) */
  zoneLead?: string
  /** the line had a lead-in, read or not: its "him" is whoever that names, nobody else */
  ledIn?: boolean
}

export type Fields = Partial<StepDraft> & { kind: QuestStepKind }

export const M = MARK
export const re = (source: string, flags = 'i'): RegExp => new RegExp(source, flags)
export const MARK_G = re(M, 'g')

// ---- what a link can stand for ----------------------------------------------------------------

export function known(names: QuestNames, t: string): boolean {
  return names.isItem(t) || names.isNpc(t) || names.isZone(t) || names.isFaction(t) || names.isQuest(t) || names.isOther(t)
}
/** An item page, or a name no list knows (an item with no page). */
export const itemLike = (names: QuestNames, l: LineLink): boolean => names.isItem(l.target) || !known(names, l.target)
/** A mob page, or a name no list knows. */
export const npcLike = (names: QuestNames, l: LineLink): boolean => names.isNpc(l.target) || !known(names, l.target)

const ARTICLE_RE = /^\s*(?:(?:the|a|an|your|his|her|this|that)\s+)+/i

/**
 * An item page's title written out with no link (`for the Symbol of the Apprentice`): two words at
 * least, and a page that is an item and nothing else. One word (`Head`, `Note`) is too easily just a word.
 */
export function itemPage(names: QuestNames, text: string): string | undefined {
  const name = text.replace(ARTICLE_RE, '').replace(/[\s.,;:!]+$/, '').trim()
  if (name.split(/\s+/).length < 2 || !names.isItem(name)) return undefined
  return names.isNpc(name) || names.isZone(name) || names.isQuest(name) ? undefined : name
}

// ---- coin --------------------------------------------------------------------------------------

const COIN_RE = /^(?:a\s+)?(\d[\d,]*)\s*(pp|gp|sp|cp|plat|platinum|gold|silver|copper)\b/i
const COIN_UNIT: Record<string, string> = { pp: 'platinum', plat: 'platinum', gp: 'gold', sp: 'silver', cp: 'copper' }

/** `500pp`, `10 gold`: a coin amount as words, or undefined. */
export function coinOf(plain: string): string | undefined {
  const m = COIN_RE.exec(plain)
  if (!m) return undefined
  const unit = m[2].toLowerCase()
  return `${m[1].replace(/,/g, '')} ${COIN_UNIT[unit] ?? unit}`
}

// ---- how much of a line is one step ------------------------------------------------------------

const NEXT_SENTENCE_RE = /\.\s+(?=\S)/
const RESULT_SENTENCE_RE = /^(?:you\s+)?(?:will\s+)?(?:rec(?:ei|ie)ves?|loots?)\b/i

export function firstSentence(text: string): string {
  const end = text.search(/\.\s+\S/)
  return end < 0 ? text : text.slice(0, end)
}

/**
 * How much of a line one step is: its first sentence, and the next when that is the result
 * (`Give the letter to [[Ganelorn Oast]]. Receive [[Albino Rattlesnake Eggs]].`, `Kill [[Neh'Ashiir]]
 * in the City of Mist. Loot the [[Torch of the Elements]].`). A longer line goes on to other things.
 */
export function scope(whole: string): string {
  // A bracketed aside between the two is no sentence of its own: `... in Butcherblock. (You can MQ this step). Receive ...`
  const text = whole.replace(/(\.\s+)\([^()]*\)\.?\s*(?=[A-Z])/g, '$1')
  const end = NEXT_SENTENCE_RE.exec(text)
  if (!end) return text
  const next = text.slice(end.index + end[0].length)
  if (!RESULT_SENTENCE_RE.test(next)) return text.slice(0, end.index)
  const after = NEXT_SENTENCE_RE.exec(next)
  return text.slice(0, end.index + end[0].length + (after ? after.index : next.length))
}

// ---- where ------------------------------------------------------------------------------------

const IN_PLACE_RE = /\b(?:in|at)\s+(?:the\s+)?(?=[A-Z])/g

const AFTER_IN_RE = /\bin\s+(?:the\s+)?$/i

/** The first zone link of a stretch. A name that is also a mob's (`Najena`) is the zone when "in" stands before it. */
function zoneLink(line: Line, taken: Fields, text: string): string | undefined {
  const names = line.ctx.names
  const used = new Set([taken.npc, taken.container, ...(taken.receives ?? [])])
  for (const m of text.matchAll(MARK_G)) {
    const target = line.tok.links[Number(m[1])].target
    if (!names.isZone(target) || used.has(target)) continue
    if (!names.isNpc(target) || AFTER_IN_RE.test(text.slice(0, m.index))) return target
  }
  return undefined
}

function zoneOf(line: Line, taken: Fields, text: string): string | undefined {
  const link = zoneLink(line, taken, text)
  if (link !== undefined) return link
  for (const m of text.matchAll(IN_PLACE_RE)) {
    const zone = line.ctx.names.zoneAtStart(text.slice(m.index + m[0].length, m.index + m[0].length + 60))
    if (zone) return zone
  }
  return undefined
}

/** Where a line that only sends the player somewhere stops being about that place: `Run to Rivervale and buy ... then ...`. */
const NEXT_CLAUSE_RE = /,|\band\b|\bthen\b|\bbuy\b|\bkill\b/i

/** The zone a line states: its first zone link, else a zone name written after "in". */
export function zoneIn(line: Line, taken: Fields): string | undefined {
  // The place is the first sentence's: a later one is about something else ("Give the note to
  // Turgan in [[Lake Rathetear]]"). So is a bracketed aside ("(go to [[Kerra Isle]] for faction)");
  // only a line that is an item and its source reads the brackets ("[[Icon]] (drops in [[Befallen]])").
  const first = firstSentence(line.tok.t)
  const outside = first.replace(/\([^)]*\)?/g, ' ')
  if (taken.kind === 'travel') return zoneOf(line, taken, firstClause(outside))
  return zoneOf(line, taken, outside) ?? (taken.kind === 'get' || taken.wanted !== undefined ? zoneOf(line, taken, first) : undefined)
}

/** A line's first clause: up to its first comma, "and", "then" or second act. */
function firstClause(text: string): string {
  const end = text.search(NEXT_CLAUSE_RE)
  return end < 0 ? text : text.slice(0, end)
}

// ---- what comes first --------------------------------------------------------------------------

const DONE_FIRST_RE = /\b(?:complete|completing|finish|do|via)\b[^.,;()]*$|\b(?:quest|subquest)(?:\s+for)?\s+(?:the\s+)?$/i
const QUEST_AFTER_RE = /^\s*(?:quest|subquest)/i

/** Quest pages the line says to do: `Complete quest for [[X]]`, `via the [[X]] quest`. */
export function prereqIn(line: Line): string[] {
  const names = line.ctx.names
  const out: string[] = []
  for (const m of line.tok.t.matchAll(MARK_G)) {
    const link = line.tok.links[Number(m[1])]
    if (!names.isQuest(link.target) || names.isItem(link.target)) continue
    const before = line.tok.t.slice(0, m.index)
    if (DONE_FIRST_RE.test(before) || QUEST_AFTER_RE.test(line.tok.t.slice(m.index + m[0].length))) out.push(link.target)
  }
  return out
}
