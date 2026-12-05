// shared/quests/questStoryNote.ts — the page's story, kept out of a step's note. PURE.
//
// Owner, 2026-12-04, on step notes such as "She sends you to Nomsoe Jusagta" and "The author got no reward":
// "filter them out, but make sure our AI agents extract anything important from it." A note is for a fact
// the player acts on (a timer, an attack, a faction, a time of day, a place, a condition). A sentence of a
// note is STORY only in a closed list of shapes (an NPC's reply told, "he sends you to X", "she wants X", a
// hand-back, an event with no consequence, the page writer's own tale, a line the page itself calls
// narrative), and only when it carries nothing a later step does not already say:
//   - no word of the fact list (`FACT`: attack, spawn, despawn, night, only, must, faction, if, kill ...);
//   - every name in it (a capitalised word, a number) is said by a step after it, or by the step's own
//     items or NPC: "She sends you to Nomsoe Jusagta" is story when the next step talks to Nomsoe Jusagta,
//     and stays when no step does (it is then the only pointer). "inside the Lion's Mane" names a place no
//     step says: it stays.
//   - "she wants X": every word of X is said by a later step (the step that hands X over).
// Anything else is kept: the shapes are closed, so a line the rules cannot tell stays a note. Dropped words
// are never lost: a linked step keeps its whole line as its words, and a line that leaves the steps keeps
// its text in the step's folded page lines ("The page says").
//
// An AI reading's `role: 'story'` (questStepRole.ts) drops a whole line whatever these rules say.

import type { QuestStep } from './types'

/** Words of a fact a player acts on: any one keeps the sentence. */
const FACT =
  /\b(?:attack\w*|aggro\w*|turns? on|kos|hostile|spawn\w*|despawn\w*|depops?|respawn\w*|repops?|pops?|timer|nights?|daytime|dawn|dusk|hours?|minutes?|mins?|seconds?|only|must|factions?|do not|don'?t|never|careful|beware|warning|danger\w*|unless|if|until|before|after|kills?|killed|die|dies|death|deaths|dead|corpse|charm\w*|invis\w*|sneak\w*|hid(?:e|den)|feign\w*|group|raid|level|lore|no ?drop|soulbound|charges?|camp\w*|fail\w*|lost|lose|eats?|keep|save|wait|runs?|flees?|forage\w*|requires?|required)\b/i

const PRONOUN = '(?:he|she|they|it)'
/** An NPC's reply told, not quoted: "He says more slaying is needed", "She thanks you". */
const SPEECH = new RegExp(`^${PRONOUN}\\s+(?:says|said|tells you|told you|explains|mentions|replies|remarks|thanks you|gives (?:his|her|their) thanks|nods|smiles|laughs|sighs|weeps|cries)\\b`, 'i')
/** "He sends you to Rodgar". */
const POINTER = /^(?:he|she|they)\s+(?:sends|directs|refers|points)\s+you\b/i
/** "He has none", "his brother Bidl holds it". */
const HOLDER = /^(?:(?:he|she|they)\s+(?:has|have)\s+(?:none|nothing)\b|(?:his|her|their)\s+[\w`']+(?:\s+[\w`']+)?\s+(?:holds|has)\s+(?:it|one|them)\b)/i
/** "She wants a Potion of Sorrow and 1000 gold": story only when a later step hands every word of it over. */
const ASK = /^(?:he|she|they)\s+(?:asks(?: you)? for|wants|requests|needs)\b/i
/** An event with no consequence: "He tosses the teeth into a cask", "Its body turns to dust", "It was stolen". */
const EVENT = new RegExp(
  `^(?:(?:he|she|they)\\s+(?:tosses|prepares|puts|places|thanks|is grateful|is pleased)\\b|its body (?:turns|crumbles) to dust\\b|(?:${PRONOUN}|the [\\w' -]+?)\\s+(?:was|were|has been|had been) stolen\\b)`,
  'i'
)
/** What the NPC hands back: the step's Reward names it. "He gives you a Sealed Note", "The X is returned". */
const HAND_BACK = new RegExp(`^(?:(?:he|she|they)\\s+(?:gives?|hands?|returns?)\\b|you will (?:receive|get)\\b|(?:${PRONOUN}|the [\\w' -]+?)\\s+(?:is|are)\\s+(?:returned|given back|handed back)\\b|which is returned\\b)`, 'i')
/** The page writer's own tale: "The author got no reward". */
const AUTHOR = /^(?:the\s+)?(?:page\s+)?author\b/i
/** A line the page itself calls narrative. */
const NARRATIVE = /\(narrative\b|\bflavou?r text\b/i
/** A summary with nothing in it: "LOTS of running around and giving people stuff". */
const SUMMARY = /^(?:lots|a lot|plenty) of (?:running(?: around)?|travel(?:l)?ing|walking|work|steps|turn-?ins)\b/i

/** Words an asked-for thing carries that say nothing of it. */
const FILLER = new Set(
  'the and for one some any more with from your you his her its their them that this few all are was were has have may might can will about into onto just also then'.split(' ')
)

/** What the steps after a line say (lower case): its words are no news on that line. */
export type StoryCover = string

const lower = (s: string): string => s.toLowerCase()

/** The cover for a line: the steps after it (their words, NPC, zone, items, the page lines folded into them),
 *  and the line's own step's NPC and items (never its own words: the note was cut from them). */
export function storyCover(steps: readonly QuestStep[], at: number, notes: ReadonlyMap<string, readonly string[]> = new Map(), from = at + 1): StoryCover {
  const own = steps[at] as QuestStep | undefined
  const parts: string[] = own ? stepNames(own) : []
  for (const s of steps.slice(Math.max(from, 0))) parts.push(s.text, ...stepNames(s), ...(notes.get(s.id) ?? []))
  return lower(parts.join(' \n '))
}

function stepNames(s: QuestStep): string[] {
  return [s.npc ?? '', s.zone ?? '', ...(s.gives ?? []).map((g) => g.item), ...(s.receives ?? []), ...(s.needs ?? []).map((n) => n.item)]
}

/** A word's bare form: possessive and punctuation off. */
const bareWord = (w: string): string => lower(w.replace(/['’]s$/i, '').replace(/^[^\w`]+|[^\w`]+$/g, ''))

/** The names a clause carries: capitalised words past its first, and numbers. */
function namesOf(clause: string): string[] {
  return clause
    .split(/\s+/)
    .slice(1)
    .filter((w) => /^[("']?[A-Z0-9]/.test(w) && w !== 'I')
    .map(bareWord)
    .filter((w) => w.length > 1)
}

/** Every word of what is asked for, past the verb. */
function askedWords(clause: string): string[] {
  const rest = clause.replace(ASK, '')
  return rest
    .split(/\s+/)
    .map(bareWord)
    .filter((w) => w.length > 2 && !FILLER.has(w))
}

const uncovered = (words: readonly string[], cover: StoryCover): string[] => words.filter((w) => !cover.includes(w))

const NEGATION = /\b(?:not|no|never|none|nothing|cannot|can'?t|won'?t|don'?t|doesn'?t|didn'?t|isn'?t|without)\b/i

/** A note's words that carry something: four letters or more, or a number; filler off. */
const contentWords = (s: string): string[] =>
  s
    .split(/[^\w`']+/)
    .map(bareWord)
    .filter((w) => (w.length >= 4 || /^\d+$/.test(w)) && !FILLER.has(w))

/**
 * `note` says nothing `known` does not: the same fact in other words. A reader's note beside the page's own
 * tail on one step ("only the character that turned in the Phylactery can receive the Head and Robe from
 * Miragul" and "Only to whoever turned in the Phylactery!"; "The turn-in requires the living version." and
 * "MUST BE THE LIVING VERSION!"). Every name and number of `note` is in `known` (a shouted line has none),
 * at least two of its words are and at most one is not (a word swapped: "whoever" for "the character that",
 * "must" for "requires"; "including your raid" left out is news), and both or neither say no.
 */
export function restates(known: string, note: string): boolean {
  if (NEGATION.test(known) !== NEGATION.test(note)) return false
  const knownWords = new Set(known.split(/\s+/).map(bareWord))
  const names = /[a-z]/.test(note) ? namesOf(note) : []
  if (names.some((n) => !knownWords.has(n))) return false
  const has = new Set(contentWords(known))
  const words = contentWords(note)
  const said = words.filter((w) => has.has(w)).length
  return said >= 2 && words.length - said <= 1
}

/** Why a clause is story or not: `story`, `fact` (a word of the fact list), `news` (a name or asked word no
 *  later step says), or `plain` (no story shape: kept). `why` names the word or shape. */
export interface StoryVerdict {
  verdict: 'story' | 'fact' | 'news' | 'plain'
  why?: string
}

const SHAPES: [string, RegExp][] = [
  ['speech', SPEECH],
  ['pointer', POINTER],
  ['holder', HOLDER],
  ['event', EVENT],
  ['hand-back', HAND_BACK],
  ['author', AUTHOR]
]

export function storyVerdict(raw: string, cover: StoryCover): StoryVerdict {
  const c = raw.trim().replace(/[.!?…]+$/, '').trim()
  if (c === '') return { verdict: 'story', why: 'empty' }
  // the page's own "(narrative, not required)" wins over its words
  if (NARRATIVE.test(c)) return { verdict: 'story', why: 'narrative' }
  const fact = FACT.exec(c)
  if (fact) return { verdict: 'fact', why: fact[0] }
  if (SUMMARY.test(c)) return { verdict: 'story', why: 'summary' }
  const shape = ASK.test(c) ? 'ask' : SHAPES.find(([, re]) => re.test(c))?.[0]
  if (shape === undefined) return { verdict: 'plain' }
  const left = uncovered(shape === 'ask' ? askedWords(c) : namesOf(c), cover)
  return left.length ? { verdict: 'news', why: `${shape}: ${left.join(', ')}` } : { verdict: 'story', why: shape }
}

/** One clause of a note: story only in a closed shape, with no fact word and nothing a later step does not say. */
export const isStoryClause = (raw: string, cover: StoryCover): boolean => storyVerdict(raw, cover).verdict === 'story'

/** A sentence's clauses: cut at a semicolon, and at a comma or "and" before a new subject ("He has none, his brother ..."). */
const CLAUSE_CUT = /;\s*|,\s+(?=(?:he|she|it|they|his|her|its|their)\b)|,?\s+and\s+(?=(?:he|she|it|they|his|her|its|their)\b)/i

/** A note's sentences ("It was stolen. He attacks!"). */
const sentencesOf = (s: string): string[] => s.split(/(?<=[.!?])\s+(?=[A-Z[(])/).filter((t) => t.trim() !== '')

/** A sentence is story when every clause of it is. */
export const isStorySentence = (sentence: string, cover: StoryCover): boolean => sentence.split(CLAUSE_CUT).every((c) => isStoryClause(c, cover))

export interface StorySplit {
  /** the note's words with the story sentences off ('' when only story was there) */
  kept: string
  /** the story sentences, in order */
  dropped: string[]
}

/** A note with its story sentences off. */
export function withoutStory(note: string, cover: StoryCover): StorySplit {
  const kept: string[] = []
  const dropped: string[] = []
  for (const s of sentencesOf(note)) (isStorySentence(s, cover) ? dropped : kept).push(s.trim())
  return { kept: kept.join(' ').trim(), dropped }
}
