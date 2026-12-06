/**
 * A spawn tip the page states for an NPC a step meets, as that step's `note` (owner, 2026-12-05, via the coordinator:
 * is Lord Grimrot's spawn tip in our data? The Torrid Corruptor's "It's rumored to be a 3.2-hour spawn. One of the
 * fastest ways to spawn Lord Grimrot is to make a non-respawning instance during daytime between 6am and 6pm. Use /time
 * to see the in-game time." reached no step). Read by rule with no model, on the FINAL steps whoever read them
 * (questPack.ts, before misspelt names are written as our record's, so the page's spelling meets the page's text). PURE.
 *
 * - A SPAWN FACT is a sentence of a prose line (no dialogue, receipt, table, heading or "You say" line; no sentence in
 *   the first person: a writer's tale; none that opens with an act a step makes: "Give X 500pp to spawn Y" is that
 *   step's own text) holding one of a closed list: spawn / respawn / despawn / repop, a placeholder (PH), an instance,
 *   `/time`, day or night time ("during daytime", "at night"), a clock time ("between 6am and 6pm"), a rare spawn, a
 *   timer.
 * - It is about an NPC when the NPC is the FIRST NPC the sentence names (its whole name; the NPCs of the page's steps and
 *   the NPC pages the sentence links), or, in the same line after a sentence where it was first, when the sentence
 *   opens with he / she / it / they (the pronoun refers back, whatever it names later; a pronoun of another gender
 *   than the line's last one for it means someone else), or names no NPC and follows a sentence taken for it. Such a
 *   follow-on sentence that names another party (a capitalised name that is neither the NPC's nor a zone's: "and
 *   Lucan just respawns a week later") is about that party. A sentence that names three or more NPCs of the steps is
 *   a list, about none. An NPC name that only opens a possessive item name ("Zordak Ragefire's Heart") names no NPC.
 *   A lead-in to a quote or a list ("until you loot:", "the following respawn command") is no fact; nor a sentence that
 *   opens with an act a step makes (give, kill, loot, obtain, talk ...: the step's own text, the spawn often another's).
 * - The facts go, in page order and in the page's words, on the FIRST step whose NPC is that NPC, joined to its own
 *   note (`joinNotes`); one a step's text or note on the page already says (most of its words) is left out. The whole
 *   note stays within NOTE_MAX: a sentence that does not fit is cut at a clause end (`,` `;` ` - `) while the kept
 *   part still holds the fact, else left out.
 * A note is outside step ids and `rulesHash`; the review's corpus builds without these notes (`spawnNotes: false`), so
 * no review decision moves. Never a step: a tale gives no step here.
 */
import type { QuestStep } from '../../src/shared/quests/types'
import { joinNotes } from '../../src/shared/quests/questStepRole'
import { zoneEntryFromCatalog } from '../../src/shared/zones'
import { linkTargets, stripMarkup } from './questPage'
import { nameCore, normText } from './questReviewText'

/** A step note holds at most two short facts (validate-data.mts reads this). */
export const NOTE_MAX = 2 * 120 + 2

/** One sentence of a prose line: the page's words with markup off, and the NPC pages it links, in order. */
export interface SpawnSentence {
  text: string
  npcs: string[]
}

/** One prose line that holds a spawn fact. `masks`: the page's linked names that are no NPC (an item, a zone): an NPC
 *  name inside one ("Lord Gimblox's Signet Ring") names no NPC. */
export interface SpawnLine {
  sentences: SpawnSentence[]
  masks: string[]
}

const SPAWN_FACT = [
  /\b(?:re|de)?spawn(?:s|ed|ing)?\b/i,
  /\brepops?\b|\brepopp?(?:ed|ing)\b/i,
  /\bplace ?holders?\b/i,
  /\bPHs?\b/,
  /\binstances?\b/i,
  /\/time\b/i,
  /\b(?:day|night) ?time\b|\bat night\b|\bduring the (?:day|night)\b|\bby (?:day|night)\b|\b(?:day|night)s? only\b|\bonly (?:at|during the) (?:day|night)\b/i,
  /\b\d{1,2}(?::\d{2})?\s?[ap]\.?m\b/i,
  /\brare(?:ly)? spawn|\bvery rare\b|\bis rare\b|\brare (?:mob|named|npc)\b/i,
  /\btimer\b/i
]

/** A line that is no prose: dialogue, a speaker line, the player's own say, a receipt or table line, a heading, a template. */
const NOT_PROSE = /^\s*(?::|\{\||\||!|=|\{\{|<div|<\/div|<blockquote)|\byou say\b|^\s*[*#]*\s*'*\s*[A-Z][^:'.!?]{1,48}? (?:says|whispers|shouts|exclaims)\b|your faction standing/i
/** A writer's tale: first person. */
const FIRST_PERSON = /\b(?:I|I'm|I've|I'd|my|me|we|our|us)\b/
/** A sentence that opens with an act a step makes: that step's own text, not a tip. */
const ACT_OPENING = /^\W*(?:(?:now|then|next|first|finally|also|immediately),?\s+)?(?:give|hand|turn in|take|kill|slay|murder|loot|obtain|attain|collect|gather|buy|purchase|say|tell|ask|hail|talk|speak|return|bring|combine)\b/i
/** A sentence about the NPC the line last named: its pronoun. */
const PRONOUN_OPENING = /^\W*(he|she|it|they)(?:'s|'re)?\b/i
/** A lead-in to the lines after it ("until you loot:", "attempt the following respawn command"): its facts come with them. */
const LEAD_IN = /:\s*$|\bthe following\b/i
const KEEP = String.fromCharCode(0xe000)

const isFact = (s: string): boolean => SPAWN_FACT.some((re) => re.test(s))

/** The page's prose lines that hold a spawn fact, cut into sentences. `isNpc`: is a link target an NPC page of ours? */
export function spawnLines(wikitext: string, isNpc: (name: string) => boolean): SpawnLine[] {
  const out: SpawnLine[] = []
  const masks = [...new Set(linkTargets(wikitext).filter((t) => !isNpc(t) && t.includes(' ')))]
  let inBlock = false
  for (const raw of wikitext.split('\n')) {
    if (/<div[^>]*facblock/i.test(raw)) inBlock = true
    const closes = /<\/div>/i.test(raw)
    const skip = inBlock || NOT_PROSE.test(raw)
    if (closes) inBlock = false
    if (skip) continue
    const safe = raw.replace(/<nowiki>|<\/nowiki>/gi, '').replace(/\[\[[^\]]*\]\]/g, (m) => m.replace(/([.!?])\s/g, `$1${KEEP}`))
    const sentences = safe
      .replace(/^[*#:\s]+/, '')
      .split(/(?<=[.!?](?:'{2,3})?)\s+(?=['"([{<]*[A-Z0-9/])/)
      .map((x) => x.split(KEEP).join(' '))
      .map((x) => ({ text: stripMarkup(x), npcs: linkTargets(x).filter(isNpc) }))
      .filter((x) => x.text !== '')
    if (sentences.some((x) => isFact(x.text))) out.push({ sentences, masks })
  }
  return out
}

/** Every place a name starts in a normalized text (a plural allowed). */
function places(norm: string, name: string): number[] {
  const core = nameCore(name)
  const out: number[] = []
  if (core === '') return out
  for (let i = norm.indexOf(` ${core}`); i >= 0; i = norm.indexOf(` ${core}`, i + 1)) {
    const rest = norm.slice(i + 1 + core.length)
    if (rest.startsWith(' ') || rest.startsWith('s ') || rest.startsWith('es ')) out.push(i)
  }
  return out
}

/** Where a name first starts outside the masked spans, or -1. */
function at(norm: string, name: string, masked: readonly [number, number][]): number {
  return places(norm, name).find((i) => !masked.some(([a, b]) => i >= a && i < b)) ?? -1
}

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Does the name occur only as the possessor that opens a capitalised name ("Zordak Ragefire's Heart": an item)? */
function onlyPossessor(text: string, name: string): boolean {
  const bare = escape(name.replace(/^(?:a|an|the)\s+/i, '')).replace(/\s+/g, '\\s+')
  const found = [...text.matchAll(new RegExp(`\\b${bare}(?:['’]s\\s+(.))?`, 'gi'))]
  // the letter after the possessive is read case-sensitively: "Lord Grimrot's placeholder" is about Grimrot
  const owners = found.filter((m) => m[1] !== undefined && /[A-Z]/.test(m[1])).length
  return owners > 0 && owners === found.length
}

/** The NPCs of `names` (and the NPC pages it links) a sentence names, with where each first starts. */
function namedIn(sentence: SpawnSentence, names: readonly string[], masks: readonly string[]): { name: string; pos: number }[] {
  const norm = normText(sentence.text)
  const masked = masks.flatMap((m) => places(norm, m).map((i): [number, number] => [i, i + 1 + nameCore(m).length]))
  return [...new Set([...sentence.npcs, ...names])]
    .filter((name) => !onlyPossessor(sentence.text, name))
    .map((name) => ({ name, pos: at(norm, name, masked) }))
    .filter((x) => x.pos >= 0)
}

/** The first NPC a sentence names among `names` (the longer name where two start at one place), or undefined. */
function firstNamed(sentence: SpawnSentence, names: readonly string[], masks: readonly string[]): string | undefined {
  let best: { name: string; pos: number } | undefined
  for (const { name, pos } of namedIn(sentence, names, masks)) {
    if (!best || pos < best.pos || (pos === best.pos && nameCore(name).length > nameCore(best.name).length)) best = { name, pos }
  }
  return best?.name
}

/** Title-case runs ("Burning Woods", "Lucan", "Seafarer's Roost"); an all-capital abbreviation (PH, KOS, A.M.) is none. */
const TITLE_RUN = /\b[A-Z][a-z][\w'`’]*(?:\s+(?:of|the)\s+[A-Z][\w'`’]*|\s+[A-Z][a-z][\w'`’]*)*/g

/** Does a follow-on sentence name another party: a capitalised name past its first word that is neither the NPC's, a
 *  zone's, nor inside a name the page links that is no NPC (an item: "the Swirling Sphere of Color")? */
function namesAnother(text: string, npc: string, masks: readonly string[]): boolean {
  const mine = new Set(normText(npc).trim().split(' '))
  const norm = normText(text)
  const masked = masks.flatMap((m) => places(norm, m).map((i): [number, number] => [i, i + 1 + nameCore(m).length]))
  const inMask = (run: string): boolean => {
    const pos = places(norm, run)
    return pos.length > 0 && pos.every((i) => masked.some(([a, b]) => i >= a && i < b))
  }
  const body = text.replace(/^\W*\S+/, '')
  for (const m of body.matchAll(TITLE_RUN)) {
    const run = m[0].replace(/['’]s$/, '')
    if (normText(run).trim().split(' ').every((w) => mine.has(w))) continue
    if (zoneEntryFromCatalog(run) !== null || zoneEntryFromCatalog(run.replace(/^The\s+/, '')) !== null || inMask(run)) continue
    return true
  }
  return false
}

/** Where a line's reading stands: who it is about, the pronoun last used for them, whether the last sentence was taken. */
interface LineState {
  subject?: string
  gender?: string
  taken: boolean
}

const isTip = (t: string): boolean => isFact(t) && !FIRST_PERSON.test(t) && !ACT_OPENING.test(t) && !LEAD_IN.test(t)

/** Moves the line's subject on with one sentence: a pronoun refers back (another gender: someone else), a name opens a new subject. */
function follow(state: LineState, pronoun: string | undefined, named: string | undefined): void {
  if (pronoun === undefined && named !== undefined) [state.subject, state.gender] = [nameCore(named), undefined]
  if (pronoun !== undefined && state.gender !== undefined && pronoun !== state.gender) state.subject = undefined
  if (pronoun !== undefined && state.subject !== undefined) state.gender = pronoun
}

/** Is this sentence about `npc`, the line's state already moved on with it? */
function isAbout(sentence: SpawnSentence, npc: string, state: LineState, ctx: { pronoun?: string; named?: string; stepNpcs: readonly string[]; masks: readonly string[] }): boolean {
  const { pronoun, named, stepNpcs, masks } = ctx
  // three NPCs of the steps or more: a list, about none of them
  const listed = namedIn({ ...sentence, npcs: [] }, stepNpcs, masks).length >= 3
  if (state.subject !== nameCore(npc) || listed) return false
  // a pronoun beside another step NPC's name could be either of them
  if (pronoun !== undefined && stepNpcs.some((o) => nameCore(o) !== state.subject && places(normText(sentence.text), o).length > 0)) return false
  if (pronoun === undefined && named === undefined && !state.taken) return false
  const followOn = pronoun !== undefined || named === undefined
  return !(followOn && namesAnother(sentence.text, npc, masks))
}

/** The spawn facts the page states about one NPC, in page order. `stepNpcs`: every NPC of the page's steps. */
export function spawnFactsOf(npc: string, lines: readonly SpawnLine[], stepNpcs: readonly string[]): string[] {
  const out: string[] = []
  for (const line of lines) {
    const state: LineState = { taken: false }
    for (const sentence of line.sentences) {
      const pronoun = PRONOUN_OPENING.exec(sentence.text)?.[1].toLowerCase()
      const named = firstNamed(sentence, stepNpcs, line.masks)
      follow(state, pronoun, named)
      state.taken = isAbout(sentence, npc, state, { pronoun, named, stepNpcs, masks: line.masks }) && isTip(sentence.text)
      if (state.taken) out.push(sentence.text)
    }
  }
  return [...new Set(out)]
}

/** A sentence cut at a clause end to fit `room`, the fact kept; undefined when no cut both fits and holds it. */
function fitted(sentence: string, room: number): string | undefined {
  if (sentence.length <= room) return sentence
  const cuts = [...sentence.matchAll(/,\s|;\s|\s-\s/g)].map((m) => m.index).filter((i) => i > 0 && i < room)
  for (const cut of cuts.reverse()) {
    const kept = `${sentence.slice(0, cut).trim()}.`
    if (kept.length <= room && isFact(kept)) return kept
  }
  return undefined
}

/** A text's longer words, a plural `s` off ("spawns" is "spawn"). */
const wordsOf = (s: string): string[] => normText(s).trim().split(' ').filter((w) => w.length >= 4).map((w) => (w.length > 4 && w.endsWith('s') ? w.slice(0, -1) : w))

/** Words that say nothing of the fact. */
const PLAIN = new Set(['that', 'this', 'with', 'from', 'will', 'have', 'there', 'they', 'them', 'then', 'when', 'where', 'which', 'also', 'into', 'just', 'level'])

/** Does this text say the fact already: seven in ten of the fact's longer words (plain ones off) in it? */
function says(text: string, fact: string): boolean {
  const words = wordsOf(fact).filter((w) => !PLAIN.has(w))
  const have = new Set(wordsOf(text))
  return words.length === 0 || words.filter((w) => have.has(w)).length >= 0.7 * words.length
}

/** One step's note with the facts joined, within NOTE_MAX; a fact the note says already is left out. */
function noteWith(own: string | undefined, facts: readonly string[]): string | undefined {
  let note = own
  for (const fact of facts) {
    if (note !== undefined && note !== '' && says(note, fact)) continue
    const room = NOTE_MAX - (note === undefined || note === '' ? 0 : note.length + 2)
    const piece = room > 0 ? fitted(fact, room) : undefined
    if (piece === undefined) continue
    const joined = joinNotes(note, piece)
    if (joined.length <= NOTE_MAX) note = joined
  }
  return note
}

/** Does a step's text or note on the page already say this fact? */
const saidOn = (steps: readonly QuestStep[], fact: string): boolean => steps.some((s) => says(s.text, fact) || (s.note !== undefined && says(s.note, fact)))

/** The spawn facts the page states, each NPC's on the first step that meets it. Steps no fact names are the same objects. */
export function withSpawnNotes(steps: readonly QuestStep[], lines: readonly SpawnLine[]): QuestStep[] {
  if (lines.length === 0) return [...steps]
  const npcs = [...new Set(steps.flatMap((s) => (s.npc ? [s.npc] : [])))]
  const first = new Map<string, number>()
  steps.forEach((s, i) => {
    if (s.npc && nameCore(s.npc) !== '' && !first.has(nameCore(s.npc))) first.set(nameCore(s.npc), i)
  })
  const out = [...steps]
  for (const i of first.values()) {
    const s = out[i]
    if (s.npc === undefined) continue
    const facts = spawnFactsOf(s.npc, lines, npcs).filter((f) => !saidOn(steps, f))
    const note = facts.length === 0 ? s.note : noteWith(s.note, facts)
    if (note !== undefined && note !== s.note) out[i] = { ...s, note }
  }
  return out
}
