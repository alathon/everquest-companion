/**
 * Does a quest page say the quest repeats, and which step repeats? PURE (no network), a sibling of
 * questPage.ts, called by scrape-quests.ts `buildCatalog` so a full run and a delta both carry it.
 *
 * THREE SIGNALS, measured on the cached pages (2026-11-21):
 *  - `[[Category: Repeatable Turn-in Quests]]`, with or without the space (19 pages).
 *  - A `!Repeatable:` header row whose value is Yes (2 pages).
 *  - A sentence that says the quest or step repeats AND names faction (The Painting: "This step can
 *    be repeated to easily raise Craftkeepers and Erudin city factions"). A page that merely uses
 *    the word is not marked: "repeat the phrase", "repeat the entire coin part", "cannot repeat".
 * A disambiguation hub with no quest header (Bone Chips Quests) is a list of quests, not one.
 *
 * THE STEP YOU REPEAT is read only for the sentence signal, from the page's own text, in the shape
 * the wiki's walkthroughs use, reading up from the sentence:
 *
 *   Upon handing Palatos four drinks:            <- the hand-in: count, or coin, and the item
 *   : Palatos Kynarn says 'Ahh.. I..  Need..'    <- the NPC
 *   <div class="facblock"> ... </div>            <- what this one hand-in moves
 *   {{YouGainExperience}}
 *   (This step can be repeated to easily ...)
 *
 * A sentence with no block right above it may still sit on a page with exactly one block (Guard
 * Shilster's Stout says it in the Description), and that block is the step. Anything that does not
 * read cleanly gives no step: the page keeps the plain marker. There is no per-page override.
 *
 * TWO MORE SIGNALS (2026-12-05, below `readStatedHandIn`): the hand-in line says it can be made many times
 * (Assist the Great Xelha's "multiple turn-ins as long as its in multiples of 4"), or the NPC posts a standing
 * bounty ("I shall reward you for every four giant rat pelts"). They mark a page only with a step read DOWN from
 * the hand-in, never plainly. A step on a page with one receipt block is the whole quest (`wholeQuest`).
 */
import type { QuestEntry, QuestFactionHit, QuestRepeatStep } from '../../src/shared/types'
import { linkTargets, parseFactionHits, stripMarkup, titleKey, transclusionTargets, type ParsedQuestPage } from './questPage'

const CATEGORY_RE = /\[\[\s*Category\s*:\s*Repeatable[ _]Turn-in[ _]Quests\s*\]\]/i
const FIELD_RE = /^!\s*'*\s*Repeatable\s*:?\s*'*\s*\n\|\s*'*yes\b/im
const REPEATS_RE = /\b(?:can be repeated|repeatable)\b/i
const NEGATED_RE = /\b(?:not|cannot|can't|never|no longer|non)\b/i
const FACTION_WORD_RE = /\bfactions?\b/i

const FILLER_RE = /^(?:\{\{[^{}]*\}\}\s*)*$/
const BLOCK_OPEN_RE = /<div[^>]*facblock/i
const BLOCK_CLOSE_RE = /<\/div>/i
const BLOCK_RE = /<div[^>]*facblock[^>]*>([\s\S]*?)<\/div>/gi
const SPEAKER_RE = /^:*\s*([A-Z][^:'.!?]{1,48}?) says\b/
const HAND_IN_RE = /\b(?:hand|handing|give|giving|turn in|turning in)\b/i
const SECTION_RE = /^\s*={2,6}/
const COIN_RE = /(\d[\d,]*)\s*(gold|platinum|silver|copper|gp|pp|sp|cp)\b/i
const COUNT_RE = /\b(two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+)\b/i

const COIN_UNIT: Record<string, string> = { gp: 'gold', pp: 'platinum', sp: 'silver', cp: 'copper' }
const COUNT_WORDS = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve']

interface Block {
  start: number
  end: number
}

/** The line holding a sentence that says this quest repeats for faction, or -1. */
export function repeatSentenceLine(lines: readonly string[]): number {
  return lines.findIndex((line) =>
    stripMarkup(line)
      .split(/(?<=[.!?])\s+/)
      .some((s) => REPEATS_RE.test(s) && FACTION_WORD_RE.test(s) && !NEGATED_RE.test(s))
  )
}

/** The index of the nearest non-filler line above `at`, or -1. */
function lineAbove(lines: readonly string[], at: number): number {
  let i = at - 1
  while (i >= 0 && FILLER_RE.test(lines[i].trim())) i--
  return i
}

/** The facblock ending right above `at`, or null. */
function blockRightAbove(lines: readonly string[], at: number): Block | null {
  const end = lineAbove(lines, at)
  if (end < 0 || !BLOCK_CLOSE_RE.test(lines[end])) return null
  let start = end
  while (start >= 0 && !BLOCK_OPEN_RE.test(lines[start])) start--
  return start < 0 ? null : { start, end }
}

/** The page's one facblock, when it has exactly one. */
function onlyBlock(lines: readonly string[]): Block | null {
  const opens = lines.flatMap((l, i) => (BLOCK_OPEN_RE.test(l) ? [i] : []))
  if (opens.length !== 1) return null
  const end = lines.findIndex((l, i) => i >= opens[0] && BLOCK_CLOSE_RE.test(l))
  return end < 0 ? null : { start: opens[0], end }
}

/** How many the hand-in line says, when it says more than one. */
function countIn(handIn: string): number | undefined {
  const m = COUNT_RE.exec(handIn)
  if (m === null) return undefined
  const word = COUNT_WORDS.indexOf(m[1].toLowerCase())
  const n = word >= 0 ? word + 2 : Number(m[1])
  return n > 1 ? n : undefined
}

function coinIn(handIn: string): string | undefined {
  const m = COIN_RE.exec(handIn)
  if (m === null) return undefined
  const unit = m[2].toLowerCase()
  return `${m[1].replace(/,/g, '')} ${COIN_UNIT[unit] ?? unit}`
}

/** The distinct item pages one line links or transcludes. */
function itemsIn(line: string, isItem: (t: string) => boolean): string[] {
  return [...linkTargets(line), ...transclusionTargets(line)].filter(isItem)
}

/**
 * The item handed in: the one the hand-in line links, else ("four drinks") the one item the lines
 * above it link, back to the section's start. Two different items there is no answer.
 */
function handedItem(lines: readonly string[], at: number, isItem: (t: string) => boolean): string | null {
  const own = itemsIn(lines[at], isItem)
  const found = own.length > 0 ? own : scanUp(lines, at, isItem)
  const distinct = new Map(found.map((n) => [titleKey(n), n]))
  return distinct.size === 1 ? [...distinct.values()][0] : null
}

function scanUp(lines: readonly string[], at: number, isItem: (t: string) => boolean): string[] {
  const out: string[] = []
  for (let i = at - 1; i >= 0 && !SECTION_RE.test(lines[i]); i--) out.push(...itemsIn(lines[i], isItem))
  return out
}

/**
 * Where the step's NPC stands. The quest's giver stands in its start zone; another NPC's zone must
 * be said on a line naming them, from the page's own zone list. Unread stays unread: the page's
 * start zone beside a different NPC would send the player to the wrong city.
 */
function stepZone(lines: readonly string[], at: number, giver: string, page: ParsedQuestPage): string | undefined {
  if (page.giver !== undefined && titleKey(page.giver) === titleKey(giver)) return page.startZone
  const zones = [page.startZone, ...page.relatedZones].filter((z): z is string => z !== undefined)
  for (let i = at - 1; i >= 0 && !SECTION_RE.test(lines[i]); i--) {
    const text = stripMarkup(lines[i])
    if (!text.includes(giver) && !text.includes(giver.split(' ')[0])) continue
    const zone = zones.find((z) => text.includes(z))
    if (zone !== undefined) return zone
  }
  return undefined
}

/** The hand-in line names the NPC who answers it, by any word of their name. */
function namesSpeaker(handIn: string, speaker: string): boolean {
  const text = handIn.toLowerCase()
  return speaker
    .toLowerCase()
    .split(/\s+/)
    .some((w) => w.length >= 4 && text.includes(w))
}

/** What the player hands over: coin, or one item with its count. Null when it cannot be read. */
function stepCost(
  lines: readonly string[],
  at: number,
  isItem: (t: string) => boolean
): Pick<QuestRepeatStep, 'items' | 'count' | 'coin'> | null {
  const coin = coinIn(lines[at])
  if (coin !== undefined) return { items: [], coin }
  const item = handedItem(lines, at, isItem)
  if (item === null) return null
  const count = countIn(stripMarkup(lines[at]).replace(item, ''))
  return { items: [item], ...(count === undefined ? {} : { count }) }
}

/** The step the repeat sentence on `at` describes, or null when any part of it does not read. */
export function readRepeatStep(
  lines: readonly string[],
  at: number,
  page: ParsedQuestPage,
  isItem: (t: string) => boolean
): QuestRepeatStep | null {
  const block = blockRightAbove(lines, at) ?? onlyBlock(lines)
  if (block === null) return null
  const factions: QuestFactionHit[] = parseFactionHits(lines.slice(block.start, block.end + 1).join('\n'))
  const speakerAt = lineAbove(lines, block.start)
  const speaker = speakerAt < 0 ? null : SPEAKER_RE.exec(stripMarkup(lines[speakerAt]))
  if (factions.length === 0 || speaker === null) return null
  const handInAt = lineAbove(lines, speakerAt)
  if (handInAt < 0 || !HAND_IN_RE.test(lines[handInAt]) || !namesSpeaker(lines[handInAt], speaker[1])) return null
  const cost = stepCost(lines, handInAt, isItem)
  if (cost === null) return null
  const zone = stepZone(lines, handInAt, speaker[1], page)
  return { giver: speaker[1], ...(zone === undefined ? {} : { zone }), ...cost, factions }
}

// ---- the hand-in says it repeats, or the NPC posts a standing bounty (owner, 2026-12-05) ------------------------
//
// Owner, 2026-12-05, on Assist the Great Xelha: "why do we not show this as the recommended and REPEATABLE option
// for getting dismal faction up?" The page states it on the hand-in line itself ("Give her 4 x [[Bone Chips]].
// (Can be stacked and can be multiple turn-ins as long as its in multiples of 4)"), not in a sentence naming
// faction, and carries no category. TWO MORE SIGNALS, each marking a page ONLY when its one hand-in reads (the NPC,
// the item and count, the receipt right below): a page that says one hand-in repeats does not say the quest does.
//
//  - MANY (the page's words): a sentence that says a hand-in can be made again and again: "multiple turn-ins",
//    "(a stack of) any multiple of 4", "stacks in multiples of 3", "hand in more than one", "keep turning in",
//    "four (of these) at a time" with a hand-in verb ("one at a time" is an instruction, never a repeat).
//  - BOUNTY (the game's words): the NPC's own line pays for every N of something ("I shall reward you for every
//    four giant rat pelts returned to me", "I will pay a bounty for every four scorpion pincers"). The hand-in is
//    the first one below it whose item shares a word with that sentence or the one before it, so Styria
//    Fearnon's "reward you for each earring" never reads her Bracers of Erollisi hand-in.
//
// The step is then read DOWN, the shape these pages use: the hand-in line, at most a few prose lines, the NPC who
// answers ("Xelha Nevagon says"), and the receipt right below. No speaker between: the nearest speaker above.

const MANY_RE =
  /\bmultiple (?:turn|hand)[- ]?ins?\b|\bmultiples? of (?:\d+|two|three|four|five|six)\b|\b(?:hand|turn|give)s?\s+in\s+more than one\b|\bkeep (?:turning|handing|giving)\b/i
const BATCH_RE = /\b(?:two|three|four|five|six|eight|ten|twelve|\d+|up to \w+)\b[^.!?]{0,40}\bat a time\b/i
const BATCH_VERB_RE = /\b(?:hand|give|turn|take)\w*\b/i
const MULTIPLE_OF_RE = /\bmultiples? of (\d+|two|three|four|five|six)\b/i
const BOUNTY_RE = /\b(?:for|per)\s+(?:every|each)\b/i
const PAY_RE = /\b(?:reward(?:ed)?|pay|paid|bounty|wages)\b/i
const BOUNTY_COUNT_RE = /\b(?:for|per)\s+every\s+(two|three|four|five|six|\d+)\b/i
const YOU_SAY_RE = /^\s*You say\b/i
/** A spot ("+780, -5440", "84, 404, 15"): never a count. */
const LOC_RE = /[+-]?\d+(?:\.\d+)?\s*,\s*[+-]?\d+(?:\.\d+)?(?:\s*,\s*[+-]?\d+(?:\.\d+)?)?/g
/** Lines the down reading may pass between a hand-in and its answer (Orc Picks' tip line). */
const DOWN_SLACK = 3
/** Lines a bounty may sit above its hand-in. */
const BOUNTY_REACH = 12

/** The sentences of a line's text. */
const sentencesOf = (line: string): string[] => stripMarkup(line).split(/(?<=[.!?])\s+/)

/** A sentence of the line says a hand-in can be made again and again (MANY), not negated. */
export function saysManyHandIns(line: string): boolean {
  return sentencesOf(line).some(
    (s) => !NEGATED_RE.test(s) && (MANY_RE.test(s) || (BATCH_RE.test(s) && BATCH_VERB_RE.test(s)))
  )
}

/** The NPC's bounty sentence and the one before it, and how many one hand-in takes ("for every four": 4; "for
 *  each earring", "for every bashed militia helm": 1), when a speaker line posts one; else null. */
export function bountyWords(line: string): { words: string; count: number } | null {
  const text = stripMarkup(line)
  if (SPEAKER_RE.exec(text) === null) return null
  const ss = text.split(/(?<=[.!?])\s+/)
  const at = ss.findIndex((s) => BOUNTY_RE.test(s) && PAY_RE.test(s) && !NEGATED_RE.test(s))
  if (at < 0) return null
  const m = BOUNTY_COUNT_RE.exec(ss[at])
  return { words: `${at > 0 ? ss[at - 1] : ''} ${ss[at]}`, count: (m === null ? undefined : countIn(m[1])) ?? 1 }
}

const STOP = new Set(
  'every each reward rewarded shall will your their them they this that these those with from have return returned bring four three five eight seven nine twelve bounty pay paid wages also some more pieces piece'.split(' ')
)

/** The words that tie a hand-in to a bounty: four letters or more, plural folded, common words out. */
function tieWords(text: string): Set<string> {
  const words = text.toLowerCase().match(/[a-z]{4,}/g) ?? []
  return new Set(words.map((w) => w.replace(/(?:es|s)$/, '')).filter((w) => !STOP.has(w)))
}

const shareWord = (a: Set<string>, b: Set<string>): boolean => [...a].some((w) => b.has(w))

/** The first line below a bounty, in its section, that hands over an item the bounty names; -1 when none. */
function bountyHandIn(lines: readonly string[], at: number, words: string, isItem: (t: string) => boolean): number {
  const tie = tieWords(words)
  for (let i = at + 1; i < lines.length && i <= at + BOUNTY_REACH; i++) {
    if (SECTION_RE.test(lines[i]) || BLOCK_OPEN_RE.test(lines[i])) return -1
    if (SPEAKER_RE.test(stripMarkup(lines[i]))) continue
    const items = itemsIn(lines[i], isItem)
    if (items.length > 0) return items.some((n) => shareWord(tieWords(n), tie)) ? i : -1
  }
  return -1
}

/** The nearest speaker above `at` in its section, or null. */
function speakerAbove(lines: readonly string[], at: number): string | null {
  for (let i = at - 1; i >= 0 && !SECTION_RE.test(lines[i]); i--) {
    const m = SPEAKER_RE.exec(stripMarkup(lines[i]))
    if (m !== null) return m[1]
  }
  return null
}

/** Below a hand-in: who answers it and the receipt right after. Null when another hand-in, a "You say", a section
 *  or too much prose comes first. */
function answerBelow(lines: readonly string[], at: number, isItem: (t: string) => boolean): { speaker: string | null; block: Block } | null {
  let speaker: string | null = null
  let prose = 0
  for (let i = at + 1; i < lines.length; i++) {
    const line = lines[i]
    if (FILLER_RE.test(line.trim())) continue
    if (BLOCK_OPEN_RE.test(line)) {
      const end = lines.findIndex((l, j) => j >= i && BLOCK_CLOSE_RE.test(l))
      return end < 0 ? null : { speaker, block: { start: i, end } }
    }
    if (SECTION_RE.test(line) || YOU_SAY_RE.test(stripMarkup(line))) return null
    const said = SPEAKER_RE.exec(stripMarkup(line))
    if (said !== null) speaker = said[1]
    else if ((HAND_IN_RE.test(line) && itemsIn(line, isItem).length > 0) || ++prose > DOWN_SLACK) return null
  }
  return null
}

/** The one item a hand-in line hands over, with its count: `count` stated elsewhere wins (a bounty's "every four",
 *  the page's "multiples of 4"); else the line's own figure. Null unless exactly one item. */
function handInCost(line: string, isItem: (t: string) => boolean, count: number | undefined): Pick<QuestRepeatStep, 'items' | 'count'> | null {
  const distinct = new Map(itemsIn(line, isItem).map((n) => [titleKey(n), n]))
  if (distinct.size !== 1) return null
  const item = [...distinct.values()][0]
  const n = count ?? countIn(stripMarkup(line).replace(item, '').replace(LOC_RE, ' '))
  return { items: [item], ...(n === undefined || n < 2 ? {} : { count: n }) }
}

/** The page being read: its parsed header and the item test. */
interface PageRead {
  page: ParsedQuestPage
  isItem: (t: string) => boolean
}

/** The step a hand-in line at `at` describes, read down; null when any part of it does not read. */
function readHandInDown(lines: readonly string[], at: number, { page, isItem }: PageRead, count: number | undefined): QuestRepeatStep | null {
  const cost = handInCost(lines[at], isItem, count)
  const answer = cost === null ? null : answerBelow(lines, at, isItem)
  if (cost === null || answer === null) return null
  const factions = parseFactionHits(lines.slice(answer.block.start, answer.block.end + 1).join('\n'))
  const giver = answer.speaker ?? speakerAbove(lines, at)
  if (factions.length === 0 || giver === null) return null
  const zone = stepZone(lines, at, giver, page)
  return { giver, ...(zone === undefined ? {} : { zone }), ...cost, factions }
}

/** How many one hand-in takes, as a MANY sentence states it ("in multiples of 4"). */
function multipleOf(line: string): number | undefined {
  const m = MULTIPLE_OF_RE.exec(stripMarkup(line))
  return m === null ? undefined : countIn(m[1])
}

/** The first hand-in the page says repeats (MANY) or the NPC pays a bounty for (BOUNTY) whose step reads. */
export function readStatedHandIn(lines: readonly string[], page: ParsedQuestPage, isItem: (t: string) => boolean): QuestRepeatStep | null {
  for (let i = 0; i < lines.length; i++) {
    if (saysManyHandIns(lines[i])) {
      const step = readHandInDown(lines, i, { page, isItem }, multipleOf(lines[i]))
      if (step !== null) return step
    }
    const bounty = bountyWords(lines[i])
    if (bounty === null) continue
    const at = bountyHandIn(lines, i, bounty.words, isItem)
    const step = at < 0 ? null : readHandInDown(lines, at, { page, isItem }, bounty.count)
    if (step !== null) return step
  }
  return null
}

/** The page's facblocks count, for a step that is the page's only receipt. */
const blockCount = (text: string): number => [...text.matchAll(BLOCK_RE)].length

/**
 * The page's receipt blocks move different factions (Deathfist Slashed Belts' good and evil
 * versions), so the catalog's one merged receipt is not what any single repeat pays.
 */
function mixedReceipts(text: string): boolean {
  const receipts = [...text.matchAll(BLOCK_RE)].map((m) =>
    parseFactionHits(m[1])
      .map((h) => `${titleKey(h.name)}:${String(h.up)}`)
      .sort()
      .join('|')
  )
  return new Set(receipts.filter((r) => r !== '')).size > 1
}

/** The catalog fields for one parsed page: nothing unless the page says it repeats. */
export function repeatFields(
  page: ParsedQuestPage,
  wikitext: string,
  isItem: (t: string) => boolean
): Pick<QuestEntry, 'repeatable' | 'repeatMixed' | 'repeatStep'> {
  if (page.disambiguation && !page.hasTopTable) return {}
  const text = wikitext.replace(/\r\n/g, '\n')
  const lines = text.split('\n')
  const at = repeatSentenceLine(lines)
  const whole = (step: QuestRepeatStep): QuestRepeatStep => (blockCount(text) === 1 ? { ...step, wholeQuest: true } : step)
  const sentenceStep = at < 0 ? null : readRepeatStep(lines, at, page, isItem)
  if (sentenceStep !== null) return { repeatable: true, repeatStep: whole(sentenceStep) }
  const stated = at >= 0 || CATEGORY_RE.test(text) || FIELD_RE.test(text)
  const mixed = mixedReceipts(text)
  // A page-wide mark over turn-ins that pay different factions keeps its mixed mark: one step read would drop the rest.
  if (stated && mixed) return { repeatable: true, repeatMixed: true }
  const handIn = readStatedHandIn(lines, page, isItem)
  if (handIn !== null) return { repeatable: true, repeatStep: whole(handIn) }
  return stated ? { repeatable: true } : {}
}
